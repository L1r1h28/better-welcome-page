import * as vscode from 'vscode';
import * as path from 'path';
import { execFile } from 'child_process';
import {
    buildLocalContributionCalendar,
    fetchGitHubDashboardData,
    GitHubDashboardData,
    mergeLocalOnlyCommits,
    signInGitHubSession
} from './githubService';
import {
    BranchItem,
    DashboardPayload,
    DashboardSettings,
    DashboardViewState,
    GitBranchInfo,
    GitFileItem,
    TodoItem
} from './types';
import {
    getBranchesAndPrs,
    getGitRemoteSlug,
    getLocalContributionDates,
    getRecentWorkspaces,
    getUnpushedCommitDates,
    getWorkspaceOverview
} from './workspaceService';
import { resolveLocale } from './i18n';

// Minimal type definitions for VS Code's built-in vscode.git extension API (v1)
interface GitExtension {
    getAPI(version: 1): GitAPI;
}

interface GitAPI {
    repositories: GitRepository[];
    onDidOpenRepository: vscode.Event<GitRepository>;
}

interface GitRepository {
    rootUri: vscode.Uri;
    state: GitRepositoryState;
    diff(cached?: boolean): Promise<string>;
}

interface GitBranchHead {
    name?: string;
    ahead?: number;
    behind?: number;
}

interface GitRepositoryState {
    HEAD?: GitBranchHead;
    indexChanges: GitChange[];
    workingTreeChanges: GitChange[];
    onDidChange: vscode.Event<void>;
}

interface GitChange {
    uri: vscode.Uri;
    status: number;
}

export class WelcomePanel {
    public static currentPanel: WelcomePanel | undefined;
    private readonly _panel: vscode.WebviewPanel;
    private readonly _context: vscode.ExtensionContext;
    private readonly _extensionUri: vscode.Uri;
    private _disposables: vscode.Disposable[] = [];
    private _isDisposed = false;
    private _gitRefreshTimer: ReturnType<typeof setTimeout> | undefined;
    private _saveRefreshTimer: ReturnType<typeof setTimeout> | undefined;
    private _watchedRepos = new WeakSet<GitRepository>();

    public static createOrShow(context: vscode.ExtensionContext): void {
        const column = vscode.window.activeTextEditor
            ? vscode.window.activeTextEditor.viewColumn
            : undefined;

        if (WelcomePanel.currentPanel) {
            WelcomePanel.currentPanel._panel.reveal(column);
            WelcomePanel.currentPanel.refreshData();
            return;
        }

        const panel = vscode.window.createWebviewPanel(
            'workspaceDashboard',
            'Workspace Home',
            column || vscode.ViewColumn.One,
            {
                enableScripts: true,
                retainContextWhenHidden: true,
                localResourceRoots: [
                    vscode.Uri.joinPath(context.extensionUri, 'media'),
                    vscode.Uri.joinPath(context.extensionUri, 'assets', 'symbols')
                ]
            }
        );

        panel.iconPath = vscode.Uri.joinPath(context.extensionUri, 'images', 'icon.png');

        WelcomePanel.currentPanel = new WelcomePanel(panel, context);
    }

    private constructor(panel: vscode.WebviewPanel, context: vscode.ExtensionContext) {
        this._panel = panel;
        this._context = context;
        this._extensionUri = context.extensionUri;

        this._panel.webview.html = this._getHtmlForWebview(this._panel.webview);
        this._setupGitWatcher();
        this._disposables.push(
            vscode.authentication.onDidChangeSessions((e) => {
                if (e.provider.id === 'github') {
                    this.refreshData();
                }
            }),
            vscode.workspace.onDidChangeConfiguration((e) => {
                if (e.affectsConfiguration('betterWelcome')) {
                    this.refreshData();
                }
            }),
            vscode.workspace.onDidSaveTextDocument(() => {
                if (this._saveRefreshTimer) {
                    clearTimeout(this._saveRefreshTimer);
                }
                this._saveRefreshTimer = setTimeout(() => {
                    this.refreshData();
                }, 300);
            })
        );
        this.refreshData();

        this._panel.onDidDispose(() => this.dispose(), null, this._disposables);

        this._panel.webview.onDidReceiveMessage(
            async (message) => {
                try {
                    switch (message.command) {
                        case 'refreshDashboard':
                            await this.refreshData();
                            break;
                        case 'signInGitHub': {
                            const ok = await signInGitHubSession();
                            if (ok) {
                                await this.refreshData();
                            }
                            break;
                        }
                        case 'newFile':
                            await vscode.commands.executeCommand('workbench.action.files.newUntitledFile');
                            break;
                        case 'openFolder':
                            await vscode.commands.executeCommand('workbench.action.files.openFolder');
                            break;
                        case 'openWorkspaceFolder':
                            if (typeof message.uri === 'string' && message.uri) {
                                await vscode.commands.executeCommand(
                                    'vscode.openFolder',
                                    vscode.Uri.parse(message.uri)
                                );
                            }
                            break;
                        case 'openFile':
                            await this._openWorkspaceFile(message.path);
                            break;
                        case 'openDiff':
                            await this._openGitDiff(message.path);
                            break;
                        case 'openFileAtLine':
                            await this._openWorkspaceFile(message.path, message.line);
                            break;
                        case 'saveViewState':
                            await this._context.globalState.update('dashboardViewState', message.state);
                            break;
                        case 'updateSetting': {
                            const allowed = new Set([
                                'language',
                                'fontSize',
                                'openOnStartup',
                                'panels.githubContributions',
                                'panels.githubProjects',
                                'panels.branchesAndPrs',
                                'panels.sourceControl',
                                'panels.todoTree'
                            ]);
                            if (typeof message.key === 'string' && allowed.has(message.key)) {
                                await vscode.workspace
                                    .getConfiguration('betterWelcome')
                                    .update(message.key, message.value, vscode.ConfigurationTarget.Global);
                                await this.refreshData();
                            }
                            break;
                        }
                        case 'openVscodeSettings':
                            await vscode.commands.executeCommand('workbench.action.openSettings', 'betterWelcome');
                            break;
                        case 'openRepoInWindow':
                            if (typeof message.path === 'string' && message.path) {
                                await vscode.commands.executeCommand(
                                    'vscode.openFolder',
                                    vscode.Uri.file(message.path),
                                    { forceNewWindow: !!message.newWindow }
                                );
                            }
                            break;
                        case 'pickRepoPath': {
                            const repoKey = typeof message.repoKey === 'string' ? message.repoKey : '';
                            const picked = await vscode.window.showOpenDialog({
                                canSelectFiles: false,
                                canSelectFolders: true,
                                canSelectMany: false,
                                openLabel: 'Link Local Folder'
                            });
                            if (picked && picked[0] && repoKey) {
                                const fsPath = picked[0].fsPath;
                                const state = this._context.globalState.get<DashboardViewState>('dashboardViewState', {});
                                const repoPrefs = { ...(state.repoPrefs || {}) };
                                repoPrefs[repoKey] = { ...(repoPrefs[repoKey] || {}), localPath: fsPath };
                                await this._context.globalState.update('dashboardViewState', { ...state, repoPrefs });
                                await this.refreshData();
                            }
                            break;
                        }
                        case 'addLocalProject': {
                            const picked = await vscode.window.showOpenDialog({
                                canSelectFiles: false,
                                canSelectFolders: true,
                                canSelectMany: false,
                                openLabel: 'Add Local Project'
                            });
                            if (picked && picked[0]) {
                                const fsPath = picked[0].fsPath;
                                const name = path.basename(fsPath) || fsPath;
                                const branch = await new Promise<string>((resolve) => {
                                    execFile('git', ['rev-parse', '--abbrev-ref', 'HEAD'], { cwd: fsPath, timeout: 3000 }, (err, stdout) => {
                                        const b = !err && stdout ? stdout.trim() : '';
                                        resolve(b || 'main');
                                    });
                                });
                                const state = this._context.globalState.get<DashboardViewState>('dashboardViewState', {});
                                const hiddenRepos = (state.hiddenRepos || []).filter((k) => k !== fsPath && k !== name);
                                const customRepos = (state.customRepos || []).filter((r) => r.localPath !== fsPath && r.nameWithOwner !== fsPath);
                                customRepos.unshift({
                                    name,
                                    nameWithOwner: fsPath,
                                    desc: 'Local workspace project',
                                    lang: 'Other',
                                    langColor: '',
                                    stars: 0,
                                    issues: 0,
                                    prs: 0,
                                    ci: 'none',
                                    pushed: 'just now',
                                    weekly: [],
                                    local: true,
                                    localPath: fsPath,
                                    branch
                                });
                                await this._context.globalState.update('dashboardViewState', {
                                    ...state,
                                    hiddenRepos,
                                    customRepos
                                });
                                await this.refreshData();
                            }
                            break;
                        }
                        case 'addGithubProject': {
                            const raw = typeof message.slug === 'string' ? message.slug.trim() : '';
                            if (!raw) break;
                            const m = raw.replace(/\.git$/, '').match(/(?:github\.com\/)?([^/\s]+\/[^/\s]+)$/i);
                            if (!m) break;
                            const slug = m[1];
                            const shortName = slug.split('/')[1] || slug;
                            let desc = `GitHub repository (${slug})`;
                            let lang = 'Other';
                            let stars = 0;
                            let issues = 0;
                            let pushed = 'recently';
                            try {
                                const res = await fetch(`https://api.github.com/repos/${slug}`, {
                                    headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'better-welcome-page-vscode' }
                                });
                                if (res.ok) {
                                    const data = (await res.json()) as Record<string, unknown>;
                                    if (typeof data.description === 'string' && data.description) desc = data.description;
                                    if (typeof data.language === 'string' && data.language) lang = data.language;
                                    if (typeof data.stargazers_count === 'number') stars = data.stargazers_count;
                                    if (typeof data.open_issues_count === 'number') issues = data.open_issues_count;
                                    if (typeof data.pushed_at === 'string') pushed = new Date(data.pushed_at).toLocaleDateString();
                                }
                            } catch {
                                // Offline / rate-limited fallback
                            }
                            const state = this._context.globalState.get<DashboardViewState>('dashboardViewState', {});
                            const hiddenRepos = (state.hiddenRepos || []).filter((k) => k !== slug && k !== shortName);
                            const customRepos = (state.customRepos || []).filter((r) => r.nameWithOwner !== slug);
                            customRepos.unshift({
                                name: shortName,
                                nameWithOwner: slug,
                                desc,
                                lang,
                                langColor: '',
                                stars,
                                issues,
                                prs: 0,
                                ci: 'none',
                                pushed,
                                weekly: [],
                                local: false
                            });
                            await this._context.globalState.update('dashboardViewState', {
                                ...state,
                                hiddenRepos,
                                customRepos
                            });
                            await this.refreshData();
                            break;
                        }
                    }
                } catch (err) {
                    console.error('Error handling webview message:', message?.command, err);
                }
            },
            null,
            this._disposables
        );
    }

    private _getSettings(): DashboardSettings & { todoRegex: string; todoCaseSensitive: boolean } {
        const config = vscode.workspace.getConfiguration('betterWelcome');
        const fontSize = Math.min(24, Math.max(10, Number(config.get<number>('fontSize', 13)) || 13));
        const rawTags = config.get<unknown>('todoTree.tags', ['TODO', 'FIXME', 'NOTE']);
        const todoTags = Array.isArray(rawTags)
            ? rawTags.filter((t): t is string => typeof t === 'string').map((t) => t.trim()).filter(Boolean)
            : ['TODO', 'FIXME', 'NOTE'];

        return {
            fontSize,
            language: config.get<'auto' | 'en' | 'zh-tw' | 'zh-cn'>('language', 'auto'),
            openOnStartup: config.get<'noWorkspace' | 'always' | 'never'>('openOnStartup', 'noWorkspace'),
            panels: {
                githubContributions: config.get<boolean>('panels.githubContributions', true),
                githubProjects: config.get<boolean>('panels.githubProjects', true),
                branchesAndPrs: config.get<boolean>('panels.branchesAndPrs', true),
                sourceControl: config.get<boolean>('panels.sourceControl', true),
                todoTree: config.get<boolean>('panels.todoTree', true)
            },
            todoTags: todoTags.length > 0 ? todoTags : ['TODO', 'FIXME', 'NOTE'],
            todoRegex: config.get<string>(
                'todoTree.regex',
                '(?://|#|/\\*|^\\s*\\*|<!--|--|;)\\s*\\b($TAGS)\\b\\s*:?\\s*(.*?)(?:\\*/|-->)?$'
            ),
            todoCaseSensitive: config.get<boolean>('todoTree.regexCaseSensitive', true)
        };
    }

    public async refreshData(): Promise<void> {
        if (this._isDisposed) {
            return;
        }
        try {
            const fullSettings = this._getSettings();
            const rootFolder = vscode.workspace.workspaceFolders?.[0];
            const hasWorkspace = !!rootFolder;
            const rootPath = rootFolder?.uri.fsPath;
            const currentRepoSlug = rootPath ? await getGitRemoteSlug(rootPath) : null;

            const ghPromise: Promise<GitHubDashboardData> =
                fullSettings.panels.githubContributions ||
                fullSettings.panels.githubProjects ||
                fullSettings.panels.branchesAndPrs
                    ? fetchGitHubDashboardData({
                          fetchContributions: fullSettings.panels.githubContributions,
                          fetchProjects: fullSettings.panels.githubProjects,
                          fetchPrs: fullSettings.panels.branchesAndPrs && hasWorkspace,
                          currentRepoSlug
                      }).catch((err): GitHubDashboardData => ({
                          profile: null,
                          contributions: null,
                          repos: [],
                          reviewRequestedCount: 0,
                          currentRepoPrs: [],
                          authStatus: 'error',
                          authMessage: err?.message ?? String(err)
                      }))
                    : Promise.resolve({
                          profile: null,
                          contributions: null,
                          repos: [],
                          reviewRequestedCount: 0,
                          currentRepoPrs: [],
                          authStatus: 'ok'
                      });

            const [
                ghData,
                gitResult,
                todos,
                workspaceOverview,
                recentWorkspaces,
                unpushedDates
            ] = await Promise.all([
                ghPromise,
                hasWorkspace && fullSettings.panels.sourceControl
                    ? this._getWorkspaceGitStatus()
                    : Promise.resolve({ branch: null, files: [] }),
                hasWorkspace && fullSettings.panels.todoTree
                    ? this._scanWorkspaceTodos(fullSettings)
                    : Promise.resolve([]),
                rootFolder ? getWorkspaceOverview(rootFolder) : Promise.resolve(null),
                !hasWorkspace ? getRecentWorkspaces() : Promise.resolve([]),
                rootPath && fullSettings.panels.githubContributions
                    ? getUnpushedCommitDates(rootPath)
                    : Promise.resolve(new Set<string>())
            ]);

            if (this._isDisposed) {
                return;
            }

            let contributions = ghData.contributions;
            let contributionsSource: DashboardPayload['contributionsSource'] = contributions ? 'github' : 'none';

            if (contributions && unpushedDates.size > 0) {
                contributions = {
                    weeks: mergeLocalOnlyCommits(contributions.weeks, unpushedDates)
                };
            } else if (
                !contributions &&
                ghData.authStatus === 'unauthenticated' &&
                fullSettings.panels.githubContributions &&
                rootPath
            ) {
                const localDates = await getLocalContributionDates(rootPath);
                if (localDates.size > 0) {
                    contributions = buildLocalContributionCalendar(localDates);
                    contributionsSource = 'local';
                }
            }

            let branches: BranchItem[] = [];
            if (rootPath && fullSettings.panels.branchesAndPrs) {
                branches = await getBranchesAndPrs(rootPath, ghData.currentRepoPrs);
            }

            if (this._isDisposed) {
                return;
            }

            const viewState = this._context.globalState.get<DashboardViewState>('dashboardViewState', {});

            const config = vscode.workspace.getConfiguration('betterWelcome');
            const configuredLang = config.get<string>('language', 'auto');
            const locale = resolveLocale(configuredLang === 'auto' ? vscode.env.language : configuredLang);

            const payload: DashboardPayload = {
                locale,
                hasWorkspace,
                githubProfile: ghData.profile,
                contributions,
                contributionsSource,
                githubAuthStatus: ghData.authStatus,
                githubAuthMessage: ghData.authMessage,
                githubReviewRequestedCount: ghData.reviewRequestedCount,
                githubRepos: ghData.repos,
                workspaceOverview,
                recentWorkspaces,
                branches,
                gitBranch: gitResult.branch,
                gitFiles: gitResult.files,
                todos,
                settings: {
                    fontSize: fullSettings.fontSize,
                    panels: fullSettings.panels,
                    todoTags: fullSettings.todoTags
                },
                viewState
            };

            this._panel.webview.postMessage({
                command: 'updateDashboard',
                payload
            });
        } catch (err) {
            console.error('Failed to refresh dashboard:', err);
        }
    }

    private async _openGitDiff(relativePath: string): Promise<void> {
        const rootFolder = vscode.workspace.workspaceFolders?.[0];
        if (!rootFolder) {
            return;
        }
        const fileUri = vscode.Uri.joinPath(rootFolder.uri, relativePath);
        try {
            await vscode.commands.executeCommand('git.openChange', fileUri);
        } catch (err) {
            console.warn('git.openChange failed, falling back to openFile:', err);
            await this._openWorkspaceFile(relativePath);
        }
    }

    private async _openWorkspaceFile(relativePath: string, line?: number): Promise<void> {
        const rootFolder = vscode.workspace.workspaceFolders?.[0];
        if (!rootFolder) {
            return;
        }
        const fileUri = vscode.Uri.joinPath(rootFolder.uri, relativePath);
        const doc = await vscode.workspace.openTextDocument(fileUri);
        const editor = await vscode.window.showTextDocument(doc);

        if (typeof line === 'number' && line > 0) {
            const pos = new vscode.Position(line - 1, 0);
            editor.selection = new vscode.Selection(pos, pos);
            editor.revealRange(new vscode.Range(pos, pos), vscode.TextEditorRevealType.InCenter);
        }
    }

    private async _getGitApi(): Promise<GitAPI | undefined> {
        const gitExt = vscode.extensions.getExtension<GitExtension>('vscode.git');
        if (!gitExt) {
            return undefined;
        }
        const exports = gitExt.isActive ? gitExt.exports : await gitExt.activate();
        return exports?.getAPI(1);
    }

    private async _setupGitWatcher(): Promise<void> {
        const git = await this._getGitApi();
        if (!git) {
            return;
        }

        const watchRepo = (repo: GitRepository) => {
            if (this._watchedRepos.has(repo)) {
                return;
            }
            this._watchedRepos.add(repo);
            this._disposables.push(
                repo.state.onDidChange(() => {
                    if (this._gitRefreshTimer) {
                        clearTimeout(this._gitRefreshTimer);
                    }
                    this._gitRefreshTimer = setTimeout(() => {
                        this.refreshData();
                    }, 300);
                })
            );
        };

        git.repositories.forEach(watchRepo);
        this._disposables.push(
            git.onDidOpenRepository((repo) => {
                watchRepo(repo);
                this.refreshData();
            })
        );
    }

    private _mapGitStatus(status: number, staged: boolean): GitFileItem['status'] {
        if (status === 7) {
            return 'U';
        }
        if (status === 1 || status === 12 || status === 13 || status === 16) {
            return 'A';
        }
        if (status === 2 || status === 6 || status === 11 || status === 14 || status === 15) {
            return 'D';
        }
        return staged && status === 1 ? 'A' : 'M';
    }

    private _parseUnifiedDiffStats(diffText: string): Record<string, { add: number; del: number }> {
        const map: Record<string, { add: number; del: number }> = {};
        if (!diffText) {
            return map;
        }

        let currentFile: string | undefined;
        for (const line of diffText.split(/\r?\n/)) {
            if (line.startsWith('diff --git ')) {
                const match = line.match(/^diff --git a\/.+ b\/(.+)$/);
                currentFile = match ? match[1] : undefined;
                if (currentFile && !map[currentFile]) {
                    map[currentFile] = { add: 0, del: 0 };
                }
            } else if (currentFile) {
                if (line.startsWith('+') && !line.startsWith('+++ ')) {
                    map[currentFile].add++;
                } else if (line.startsWith('-') && !line.startsWith('--- ')) {
                    map[currentFile].del++;
                }
            }
        }
        return map;
    }

    private async _getWorkspaceGitStatus(): Promise<{ branch: GitBranchInfo | null; files: GitFileItem[] }> {
        const rootUri = vscode.workspace.workspaceFolders?.[0]?.uri;
        if (!rootUri) {
            return { branch: null, files: [] };
        }

        try {
            const git = await this._getGitApi();
            if (!git || git.repositories.length === 0) {
                return { branch: null, files: [] };
            }

            const repo =
                git.repositories.find((r) => r.rootUri.fsPath === rootUri.fsPath) ??
                git.repositories[0];

            const head = repo.state.HEAD;
            const branch: GitBranchInfo | null = head?.name
                ? {
                      name: head.name,
                      ahead: head.ahead ?? 0,
                      behind: head.behind ?? 0
                  }
                : null;

            const [stagedDiffRaw, unstagedDiffRaw] = await Promise.all([
                repo.diff(true).catch(() => ''),
                repo.diff(false).catch(() => '')
            ]);

            const stagedStats = this._parseUnifiedDiffStats(stagedDiffRaw);
            const unstagedStats = this._parseUnifiedDiffStats(unstagedDiffRaw);
            const items: GitFileItem[] = [];

            const toRelPath = (uri: vscode.Uri): string =>
                vscode.workspace.asRelativePath(uri, false).replace(/\\/g, '/');

            for (const change of repo.state.indexChanges) {
                const relPath = toRelPath(change.uri);
                const stat = stagedStats[relPath] || { add: 0, del: 0 };
                items.push({
                    path: relPath,
                    status: this._mapGitStatus(change.status, true),
                    additions: stat.add,
                    deletions: stat.del,
                    staged: true
                });
            }

            for (const change of repo.state.workingTreeChanges) {
                const relPath = toRelPath(change.uri);
                const stat = unstagedStats[relPath] || { add: 0, del: 0 };
                items.push({
                    path: relPath,
                    status: this._mapGitStatus(change.status, false),
                    additions: stat.add,
                    deletions: stat.del,
                    staged: false
                });
            }

            return { branch, files: items };
        } catch (err) {
            console.warn('Failed to read git status via vscode.git API:', err);
            return { branch: null, files: [] };
        }
    }

    private _buildTodoRegex(tags: string[], pattern: string, caseSensitive: boolean): RegExp {
        const escapedTags = tags
            .map((tag) => tag.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
            .join('|');
        const expanded = pattern.replace(/\$TAGS/g, escapedTags);
        const flags = caseSensitive ? '' : 'i';
        try {
            return new RegExp(expanded, flags);
        } catch (err) {
            console.warn('Invalid betterWelcome.todoTree.regex, falling back to default:', err);
            return new RegExp(
                `(?://|#|/\\*|^\\s*\\*|<!--|--|;)\\s*\\b(${escapedTags})\\b\\s*:?\\s*(.*?)(?:\\*/|-->)?$`,
                flags
            );
        }
    }

    private async _scanWorkspaceTodos(
        settings: { todoTags: string[]; todoRegex: string; todoCaseSensitive: boolean }
    ): Promise<TodoItem[]> {
        if (!vscode.workspace.workspaceFolders?.length) {
            return [];
        }

        const files = await vscode.workspace.findFiles(
            '**/*.{ts,tsx,js,jsx,mjs,cjs,vue,svelte,html,css,scss,less,py,go,rs,java,kt,swift,dart,c,cpp,h,hpp,cs,php,rb,lua,gd,sh,sql,md,yaml,yml}',
            '{**/node_modules/**,**/.git/**,**/dist/**,**/build/**,**/out/**,**/.next/**,**/target/**,**/vendor/**,**/__pycache__/**,**/.venv/**}',
            2000
        );

        const todos: TodoItem[] = [];
        const regex = this._buildTodoRegex(
            settings.todoTags,
            settings.todoRegex,
            settings.todoCaseSensitive
        );
        const decoder = new TextDecoder('utf-8');
        const MAX_FILE_BYTES = 512 * 1024;
        const MAX_LINE_LENGTH = 1000;
        const BATCH_SIZE = 25;

        for (let start = 0; start < files.length; start += BATCH_SIZE) {
            if (this._isDisposed) {
                return [];
            }
            const batch = files.slice(start, start + BATCH_SIZE);
            await Promise.all(
                batch.map(async (fileUri) => {
                    try {
                        const bytes = await vscode.workspace.fs.readFile(fileUri);
                        if (bytes.byteLength > MAX_FILE_BYTES) {
                            return;
                        }
                        const content = decoder.decode(bytes);
                        const relativePath = vscode.workspace.asRelativePath(fileUri, false).replace(/\\/g, '/');
                        const lines = content.split(/\r?\n/);

                        for (let i = 0; i < lines.length; i++) {
                            const line = lines[i];
                            if (line.length > MAX_LINE_LENGTH) {
                                continue;
                            }
                            const match = line.match(regex);
                            if (match) {
                                const matchedTag = this._extractMatchedTag(
                                    match,
                                    settings.todoTags,
                                    settings.todoCaseSensitive
                                );
                                const rawText =
                                    match.length >= 3 && typeof match[2] === 'string' && match[1]?.toUpperCase() === matchedTag
                                        ? match[2]
                                        : line.slice((match.index ?? 0) + match[0].length);
                                const matchedText = rawText
                                    .replace(/^\s*:?\s*/, '')
                                    .replace(/\s*(?:\*\/|-->)?\s*$/, '')
                                    .trim();
                                todos.push({
                                    file: relativePath,
                                    line: i + 1,
                                    tag: matchedTag,
                                    text: matchedText
                                });
                            }
                        }
                    } catch {
                        // Skip unreadable files
                    }
                })
            );
        }

        todos.sort((a, b) => a.file.localeCompare(b.file) || a.line - b.line);
        return todos;
    }

    private _extractMatchedTag(
        match: RegExpMatchArray,
        tags: string[],
        caseSensitive: boolean
    ): string {
        const candidates = [match[1], ...match.slice(2), match[0]].filter(
            (v): v is string => typeof v === 'string' && v.length > 0
        );
        for (const tag of tags) {
            const found = candidates.some((c) =>
                caseSensitive ? c.includes(tag) : c.toUpperCase().includes(tag.toUpperCase())
            );
            if (found) {
                return tag.toUpperCase();
            }
        }
        return (match[1] || tags[0] || 'TODO').toUpperCase();
    }

    public dispose(): void {
        if (this._isDisposed) {
            return;
        }
        this._isDisposed = true;
        WelcomePanel.currentPanel = undefined;
        if (this._gitRefreshTimer) {
            clearTimeout(this._gitRefreshTimer);
            this._gitRefreshTimer = undefined;
        }
        if (this._saveRefreshTimer) {
            clearTimeout(this._saveRefreshTimer);
            this._saveRefreshTimer = undefined;
        }
        this._panel.dispose();
        while (this._disposables.length) {
            const d = this._disposables.pop();
            if (d) {
                d.dispose();
            }
        }
    }

    private _getHtmlForWebview(webview: vscode.Webview): string {
        const i18nUri = webview.asWebviewUri(vscode.Uri.joinPath(this._extensionUri, 'media', 'i18n.js'));
        const symbolsMapUri = webview.asWebviewUri(vscode.Uri.joinPath(this._extensionUri, 'assets', 'symbols', 'iconMap.js'));
        const symbolsBaseUri = webview.asWebviewUri(vscode.Uri.joinPath(this._extensionUri, 'assets', 'symbols'));
        const scriptUri = webview.asWebviewUri(vscode.Uri.joinPath(this._extensionUri, 'media', 'dashboard.js'));
        const styleUri = webview.asWebviewUri(vscode.Uri.joinPath(this._extensionUri, 'media', 'dashboard.css'));
        const nonce = getNonce();

        return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src ${webview.cspSource} https: data:; style-src ${webview.cspSource} 'unsafe-inline'; script-src 'nonce-${nonce}';">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <link href="${styleUri}" rel="stylesheet">
  <title>Workspace Dashboard</title>
</head>
<body data-symbols-base="${symbolsBaseUri}">
  <div class="dashboard">
    <header class="page-head">
      <div class="avatar" id="pageAvatar" aria-hidden="true">GH</div>
      <div class="page-id">
        <h1 class="page-title" id="pageTitle">Workspace Home</h1>
        <div class="stat" id="pageSubtitle"></div>
      </div>
      <button class="btn" id="btnSignInGithub" data-i18n="connectGithub" hidden>Connect GitHub</button>
      <button class="btn btn-ghost" id="btnRefresh" data-i18n="refresh">Refresh</button>
      <div class="settings-wrap">
        <button class="icon-btn settings-trigger" id="btnSettings" aria-label="Settings" aria-expanded="false" title="Settings">
          <svg viewBox="0 0 16 16" fill="currentColor" aria-hidden="true"><path d="M9.1 4.4 8.6 2H7.4l-.5 2.4-.7.3-2-1.3-.9.8 1.3 2-.3.7-2.4.5v1.2l2.4.5.3.7-1.3 2 .8.8 2-1.3.7.3.5 2.4h1.2l.5-2.4.7-.3 2 1.3.8-.8-1.3-2 .3-.7 2.4-.5V7.4l-2.4-.5-.3-.7 1.3-2-.8-.8-2 1.3-.7-.3ZM8 10a2 2 0 1 1 0-4 2 2 0 0 1 0 4Z"/></svg>
        </button>
        <div class="settings-menu" id="settingsMenu" hidden>
          <div class="repo-menu-title" data-i18n="settingsLanguage">Language</div>
          <div class="settings-seg" id="langSeg">
            <button type="button" class="repo-pos-btn" data-lang="auto" data-i18n="settingsAuto">Auto</button>
            <button type="button" class="repo-pos-btn" data-lang="en">EN</button>
            <button type="button" class="repo-pos-btn" data-lang="zh-tw">繁中</button>
            <button type="button" class="repo-pos-btn" data-lang="zh-cn">简中</button>
          </div>
          <div class="settings-row">
            <span data-i18n="settingsFontSize">Font size</span>
            <div class="settings-stepper">
              <button type="button" class="repo-pos-btn" id="btnFontDec" aria-label="Decrease font size">−</button>
              <span class="settings-stepper-val" id="fontSizeVal">13px</span>
              <button type="button" class="repo-pos-btn" id="btnFontInc" aria-label="Increase font size">+</button>
            </div>
          </div>
          <div class="repo-menu-divider"></div>
          <div class="repo-menu-title" data-i18n="settingsOpenOnStartup">Open on startup</div>
          <div class="settings-seg" id="startupSeg">
            <button type="button" class="repo-pos-btn" data-startup="noWorkspace" data-i18n="settingsNoFolder">No folder</button>
            <button type="button" class="repo-pos-btn" data-startup="always" data-i18n="settingsAlways">Always</button>
            <button type="button" class="repo-pos-btn" data-startup="never" data-i18n="settingsNever">Never</button>
          </div>
          <div class="repo-menu-divider"></div>
          <div class="repo-menu-title" data-i18n="settingsPanels">Panels</div>
          <div class="settings-panel-list">
            <button type="button" class="settings-check-opt active" data-panel-toggle="githubContributions"><span class="repo-path-check">✓</span><span data-i18n="githubContributions">GitHub contributions</span></button>
            <button type="button" class="settings-check-opt active" data-panel-toggle="githubProjects"><span class="repo-path-check">✓</span><span data-i18n="projects">Projects</span></button>
            <button type="button" class="settings-check-opt active" data-panel-toggle="branchesAndPrs"><span class="repo-path-check">✓</span><span data-i18n="branchesAndPrs">Branches and pull requests</span></button>
            <button type="button" class="settings-check-opt active" data-panel-toggle="sourceControl"><span class="repo-path-check">✓</span><span data-i18n="sourceControl">Source Control</span></button>
            <button type="button" class="settings-check-opt active" data-panel-toggle="todoTree"><span class="repo-path-check">✓</span><span data-i18n="todoTree">Todo Tree</span></button>
          </div>
          <div class="repo-menu-divider"></div>
          <button type="button" class="settings-footer-btn" id="btnOpenVscodeSettings"><span data-i18n="settingsMore">More settings in VS Code…</span><span>↗</span></button>
        </div>
      </div>
    </header>

    <section class="block" id="sectionGithub">
      <h2 class="block-title" data-i18n="githubSection">GitHub</h2>
      <section class="status-strip" id="ghStrip"></section>
      <section class="card card-contrib" id="cardContrib">
        <div class="card-header">
          <span class="card-title" id="contribTitle" data-i18n="githubContributions">GitHub contributions</span>
          <span class="stat" id="contribSummary"></span>
        </div>
        <div class="contrib-scroll">
          <div class="contrib-wrapper">
            <div class="months-row" id="monthsRow"></div>
            <div class="days-col">
              <span></span><span>Mon</span><span></span><span>Wed</span><span></span><span>Fri</span><span></span>
            </div>
            <div class="grid-container" id="gridContainer"></div>
          </div>
        </div>
        <div class="contrib-footer">
          <span data-i18n="last52Weeks">Last 52 weeks</span>
          <div class="legend">
            <span data-i18n="less">Less</span>
            <span class="legend-cell level-NONE"></span>
            <span class="legend-cell level-FIRST_QUARTILE"></span>
            <span class="legend-cell level-SECOND_QUARTILE"></span>
            <span class="legend-cell level-THIRD_QUARTILE"></span>
            <span class="legend-cell level-FOURTH_QUARTILE"></span>
            <span data-i18n="more">More</span>
            <span class="legend-cell day-local legend-local"></span><span data-i18n="localOnly">Local only</span>
          </div>
        </div>
      </section>
      <div class="card-header repo-head" id="repoHead">
        <div class="card-title-group">
          <span class="card-title" data-i18n="projects">Projects</span>
          <span class="count" id="repoCount">0</span>
        </div>
        <div class="add-repo-wrap">
          <button type="button" class="icon-btn" id="btnAddLocalRepo" aria-label="Add project" aria-expanded="false" title="Add project">
            <svg width="14" height="14" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true"><path d="M7.75 2a.75.75 0 0 1 .75.75V7h4.25a.75.75 0 0 1 0 1.5H8.5v4.25a.75.75 0 0 1-1.5 0V8.5H2.75a.75.75 0 0 1 0-1.5H7V2.75A.75.75 0 0 1 7.75 2Z"/></svg>
          </button>
          <div class="add-repo-menu" id="addRepoMenu" hidden>
            <button type="button" class="repo-path-option" id="btnAddLocalOpt">
              <svg width="14" height="14" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true"><path d="M1.75 1A1.75 1.75 0 0 0 0 2.75v10.5C0 14.216.784 15 1.75 15h12.5A1.75 1.75 0 0 0 16 13.25v-8.5A1.75 1.75 0 0 0 14.25 3H7.5a.25.25 0 0 1-.2-.1l-.9-1.2C6.07 1.26 5.55 1 5 1H1.75Z"/></svg>
              <span data-i18n="addLocalFolder">Add local folder…</span>
            </button>
            <button type="button" class="repo-path-option" id="btnAddGithubOpt">
              <svg width="14" height="14" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true"><path d="M8 0c4.42 0 8 3.58 8 8a8.013 8.013 0 0 1-5.45 7.59c-.4.08-.55-.17-.55-.38 0-.27.01-1.13.01-2.2 0-.75-.25-1.23-.54-1.48 1.78-.2 3.65-.88 3.65-3.95 0-.88-.31-1.59-.82-2.15.08-.2.36-1.02-.08-2.12 0 0-.67-.22-2.2.82-.64-.18-1.32-.27-2-.27-.68 0-1.36.09-2 .27-1.53-1.03-2.2-.82-2.2-.82-.44 1.1-.16 1.92-.08 2.12-.51.56-.82 1.28-.82 2.15 0 3.06 1.86 3.75 3.64 3.95-.23.2-.44.55-.51 1.07-.46.21-1.61.55-2.33-.66-.15-.24-.6-.83-1.23-.82-.67.01-.27.38.01.53.34.19.73.9.82 1.13.16.45.68 1.31 2.69.94 0 .67.01 1.3.01 1.49 0 .21-.15.45-.55.38A7.995 7.995 0 0 1 0 8c0-4.42 3.58-8 8-8Z"/></svg>
              <span data-i18n="addGithubRepo">Add GitHub repository…</span>
            </button>
            <div class="add-gh-form" id="addGhForm" hidden>
              <div class="repo-menu-divider"></div>
              <input type="text" class="filter-input" id="addGhInput" placeholder="owner/repo or GitHub URL" />
              <div class="repo-logo-menu-actions">
                <button type="button" class="repo-btn" id="btnCancelAddGh" data-i18n="cancelBtn">Cancel</button>
                <button type="button" class="repo-btn primary" id="btnConfirmAddGh" data-i18n="addBtn">Add</button>
              </div>
            </div>
          </div>
        </div>
      </div>
      <div class="repo-grid" id="repoGrid"></div>
      <button class="btn btn-ghost repo-toggle" id="repoToggle" hidden></button>
    </section>

    <section class="block" id="sectionLocal">
      <div class="header">
        <div class="header-main">
          <h2 data-i18n="localWorkspace">Local workspace</h2>
        </div>
        <div class="header-actions">
          <button class="btn" id="btnOpenFolder" data-i18n="openFolder">Open Folder</button>
          <button class="btn btn-primary" id="btnNewFile" data-i18n="newFile">New File</button>
        </div>
      </div>

      <section class="status-strip" id="statusStrip"></section>

      <section class="card" id="recentWorkspacesCard" hidden>
        <div class="card-header">
          <div class="card-title-group">
            <span class="card-title" data-i18n="recentWorkspaces">Recent workspaces</span>
            <span class="count" id="recentWorkspacesCount">0</span>
          </div>
        </div>
        <div class="ws-recent" id="recentWorkspacesList"></div>
      </section>

      <section class="card ws-card" id="wsCard">
        <div class="ws-main">
          <div class="ws-name-row">
            <h3 class="ws-name" id="wsName"></h3>
          </div>
          <div class="ws-path" id="wsPath"></div>
          <div class="ws-commit" id="wsCommit"></div>
          <div class="ws-facts" id="wsFacts"></div>
          <div>
            <div class="lang-bar" id="langBar"></div>
            <div class="lang-legend" id="langLegend"></div>
          </div>
        </div>
        <div class="ws-side">
          <div class="ws-side-title" data-i18n="recentlyModified">Recently modified</div>
          <div class="ws-recent" id="wsRecent"></div>
        </div>
      </section>

      <section class="gh-box" id="cardPr">
        <div class="gh-box-head">
          <button class="icon-btn" id="prToggle" aria-label="Collapse or expand branches"><span class="br-chev open" id="prChev"></span></button>
          <span class="card-title" data-i18n="branchesAndPrs">Branches and pull requests</span>
          <span class="count" id="prCount">0</span>
        </div>
        <div class="br-list" id="prList"></div>
      </section>

      <div class="two-col-grid">
        <div class="col-panel" id="colGit">
          <div class="card-header">
            <div class="card-title-group">
              <button class="icon-btn" id="gitFilesToggle" aria-label="Collapse or expand Source Control"><span class="br-chev open" id="gitFilesChev"></span></button>
              <span class="card-title" data-i18n="sourceControl">Source Control</span>
            </div>
            <div class="card-actions">
              <button class="icon-btn" id="btnGitCollapseToggle" aria-label="Collapse or expand all Source Control groups"></button>
              <button class="icon-btn" id="btnGitViewToggle" aria-label="Toggle Source Control tree or list"></button>
            </div>
          </div>
          <section class="card card-panel" id="cardGit">
            <div class="scm-summary" id="gitSummary" hidden></div>
            <div class="vscode-tree" id="gitStatusContainer"></div>
          </section>
        </div>

        <div class="col-panel" id="colTodo">
          <div class="card-header">
            <div class="card-title-group">
              <button class="icon-btn" id="todoItemsToggle" aria-label="Collapse or expand Todo Tree"><span class="br-chev open" id="todoItemsChev"></span></button>
              <span class="card-title" data-i18n="todoTree">Todo Tree</span>
            </div>
            <div class="card-actions">
              <input type="text" class="filter-input" id="todoFilterInput" placeholder="Filter TODOs..." data-i18n-placeholder="filterTodosPlaceholder" aria-label="Filter TODO items" />
              <button class="icon-btn" id="btnTodoCollapseToggle" aria-label="Collapse or expand all Todo Tree groups"></button>
              <button class="icon-btn" id="btnTodoGroupToggle" aria-label="Group Todo Tree by tag"></button>
              <button class="icon-btn" id="btnTodoViewToggle" aria-label="Toggle Todo Tree tree or list"></button>
            </div>
          </div>
          <section class="card card-panel" id="cardTodo">
            <div class="todo-summary" id="todoSummary" hidden></div>
            <div class="vscode-tree" id="todoTreeContainer"></div>
          </section>
        </div>
      </div>
    </section>
  </div>

  <div class="confirm-backdrop" id="confirmBackdrop" hidden>
    <div class="confirm-dialog" role="dialog" aria-modal="true" aria-labelledby="confirmTitle">
      <div class="confirm-title" id="confirmTitle" data-i18n="removeProjectTitle">Remove project?</div>
      <div class="confirm-desc" id="confirmDesc"></div>
      <div class="confirm-actions">
        <button type="button" class="repo-btn" id="btnConfirmCancel" data-i18n="cancelBtn">Cancel</button>
        <button type="button" class="repo-btn danger" id="btnConfirmOk" data-i18n="removeBtn">Remove</button>
      </div>
    </div>
  </div>

  <div class="tooltip" id="tooltip"></div>
  <script nonce="${nonce}" src="${i18nUri}"></script>
  <script nonce="${nonce}" src="${symbolsMapUri}"></script>
  <script nonce="${nonce}" src="${scriptUri}"></script>
</body>
</html>`;
    }
}

function getNonce(): string {
    let text = '';
    const possible = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
    for (let i = 0; i < 32; i++) {
        text += possible.charAt(Math.floor(Math.random() * possible.length));
    }
    return text;
}
