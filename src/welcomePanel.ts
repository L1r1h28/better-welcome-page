import * as vscode from 'vscode';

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

export interface ContributionDay {
    date: string;
    contributionCount: number;
    contributionLevel: 'NONE' | 'FIRST_QUARTILE' | 'SECOND_QUARTILE' | 'THIRD_QUARTILE' | 'FOURTH_QUARTILE';
}

export interface ContributionWeek {
    contributionDays: ContributionDay[];
}

export interface GitFileItem {
    path: string;
    status: 'M' | 'U' | 'A' | 'D';
    additions: number;
    deletions: number;
    staged: boolean;
}

export interface TodoItem {
    file: string;
    line: number;
    tag: string;
    text: string;
}

export interface DashboardSettings {
    fontSize: number;
    panels: {
        githubContributions: boolean;
        sourceControl: boolean;
        todoTree: boolean;
    };
    todoTags: string[];
}

export interface GitBranchInfo {
    name: string;
    ahead: number;
    behind: number;
}

export interface DashboardViewState {
    gitViewMode?: 'tree' | 'list';
    todoViewMode?: 'tree' | 'list';
    todoGroupByTag?: boolean;
}

export interface DashboardPayload {
    contributions: { weeks: ContributionWeek[] } | null;
    githubAuthStatus?: 'ok' | 'unauthenticated' | 'error';
    githubAuthMessage?: string;
    gitBranch: GitBranchInfo | null;
    gitFiles: GitFileItem[];
    todos: TodoItem[];
    settings: DashboardSettings;
    viewState: DashboardViewState;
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
                localResourceRoots: [vscode.Uri.joinPath(context.extensionUri, 'media')]
            }
        );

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
                        case 'signInGitHub':
                            await this._signInGitHub();
                            break;
                        case 'newFile':
                            await vscode.commands.executeCommand('workbench.action.files.newUntitledFile');
                            break;
                        case 'openFolder':
                            await vscode.commands.executeCommand('workbench.action.files.openFolder');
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
            panels: {
                githubContributions: config.get<boolean>('panels.githubContributions', true),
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
            console.log('Refreshing dashboard data...');
            const fullSettings = this._getSettings();
            let githubAuthStatus: DashboardPayload['githubAuthStatus'] = 'ok';
            let githubAuthMessage: string | undefined;

            const [contributions, gitResult, todos] = await Promise.all([
                fullSettings.panels.githubContributions
                    ? this._fetchGitHubContributions(false).catch((err) => {
                          console.warn('GitHub contributions skipped:', err?.message ?? err);
                          if (err?.message === 'GITHUB_AUTH_REQUIRED') {
                              githubAuthStatus = 'unauthenticated';
                          } else {
                              githubAuthStatus = 'error';
                              githubAuthMessage = err?.message ?? String(err);
                          }
                          return null;
                      })
                    : Promise.resolve(null),
                fullSettings.panels.sourceControl
                    ? this._getWorkspaceGitStatus()
                    : Promise.resolve({ branch: null, files: [] }),
                fullSettings.panels.todoTree
                    ? this._scanWorkspaceTodos(fullSettings)
                    : Promise.resolve([])
            ]);

            if (this._isDisposed) {
                return;
            }

            const viewState = this._context.globalState.get<DashboardViewState>('dashboardViewState', {});

            const payload: DashboardPayload = {
                contributions,
                githubAuthStatus,
                githubAuthMessage,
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

    private async _signInGitHub(): Promise<void> {
        try {
            await vscode.authentication.getSession('github', ['read:user'], { createIfNone: true });
            await this.refreshData();
        } catch (err: any) {
            vscode.window.showWarningMessage(`GitHub sign-in cancelled or failed: ${err?.message ?? err}`);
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

    private async _fetchGitHubContributions(interactive = false): Promise<{ weeks: ContributionWeek[] }> {
        const session = await vscode.authentication.getSession(
            'github',
            ['read:user'],
            interactive ? { createIfNone: true } : { silent: true }
        );
        if (!session) {
            throw new Error('GITHUB_AUTH_REQUIRED');
        }

        const query = `
            query {
                viewer {
                    contributionsCollection {
                        contributionCalendar {
                            weeks {
                                contributionDays {
                                    date
                                    contributionCount
                                    contributionLevel
                                }
                            }
                        }
                    }
                }
            }
        `;

        const res = await fetch('https://api.github.com/graphql', {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${session.accessToken}`,
                'Content-Type': 'application/json',
                'User-Agent': 'VSCode-Better-Welcome-Page'
            },
            body: JSON.stringify({ query })
        });

        if (!res.ok) {
            throw new Error(`GitHub GraphQL error: ${res.status}`);
        }

        const json: any = await res.json();
        if (json.errors?.length) {
            throw new Error(json.errors[0].message || 'GitHub GraphQL returned an error');
        }
        const weeks = json.data?.viewer?.contributionsCollection?.contributionCalendar?.weeks;
        if (!weeks) {
            throw new Error('Unexpected GitHub GraphQL response');
        }
        return { weeks };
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
        // vscode.git Status enum:
        // 0: INDEX_MODIFIED, 1: INDEX_ADDED, 2: INDEX_DELETED, 3: INDEX_RENAMED, 4: INDEX_COPIED
        // 5: MODIFIED, 6: DELETED, 7: UNTRACKED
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
        const scriptUri = webview.asWebviewUri(vscode.Uri.joinPath(this._extensionUri, 'media', 'dashboard.js'));
        const styleUri = webview.asWebviewUri(vscode.Uri.joinPath(this._extensionUri, 'media', 'dashboard.css'));
        const nonce = getNonce();

        return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src ${webview.cspSource} 'unsafe-inline'; script-src 'nonce-${nonce}';">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <link href="${styleUri}" rel="stylesheet">
  <title>Workspace Dashboard</title>
</head>
<body>
  <div class="dashboard">
    <header class="header">
      <h1>Workspace Dashboard</h1>
      <div class="header-actions">
        <button class="btn" id="btnRefresh">Refresh</button>
        <button class="btn" id="btnNewFile">New File</button>
        <button class="btn" id="btnOpenFolder">Open Folder</button>
      </div>
    </header>

    <section class="card card-contrib" id="cardContrib">
      <div class="card-header">
        <span class="card-title">GitHub Contributions</span>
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
        <span id="contribSummary">Last 52 weeks activity</span>
        <div class="legend">
          <span>Less</span>
          <span class="legend-cell level-NONE"></span>
          <span class="legend-cell level-FIRST_QUARTILE"></span>
          <span class="legend-cell level-SECOND_QUARTILE"></span>
          <span class="legend-cell level-THIRD_QUARTILE"></span>
          <span class="legend-cell level-FOURTH_QUARTILE"></span>
          <span>More</span>
        </div>
      </div>
    </section>

    <div class="two-col-grid">
      <section class="card card-panel" id="cardGit">
        <div class="card-header">
          <div class="card-title-group">
            <span class="card-title">Source Control</span>
            <span class="branch-badge" id="gitBranchBadge" style="display: none;"></span>
          </div>
          <div class="card-actions">
            <button class="icon-btn" id="btnGitCollapseToggle" title="Collapse All" aria-label="Collapse or expand all Source Control groups"></button>
            <button class="icon-btn" id="btnGitViewToggle" title="View as List" aria-label="Toggle Source Control view mode"></button>
          </div>
        </div>
        <div class="vscode-tree" id="gitStatusContainer"></div>
      </section>

      <section class="card card-panel" id="cardTodo">
        <div class="card-header">
          <div class="card-title-group">
            <span class="card-title">Todo Tree</span>
          </div>
          <div class="card-actions">
            <input type="text" class="filter-input" id="todoFilterInput" placeholder="Filter TODOs..." aria-label="Filter TODO items" />
            <button class="icon-btn" id="btnTodoCollapseToggle" title="Collapse All" aria-label="Collapse or expand all Todo Tree groups"></button>
            <button class="icon-btn" id="btnTodoGroupToggle" title="Group by Tag" aria-label="Toggle Group Todo Tree by Tag"></button>
            <button class="icon-btn" id="btnTodoViewToggle" title="View as List" aria-label="Toggle Todo Tree view mode"></button>
          </div>
        </div>
        <div class="vscode-tree" id="todoTreeContainer"></div>
      </section>
    </div>
  </div>

  <div class="tooltip" id="tooltip"></div>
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