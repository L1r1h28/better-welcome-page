import { execFile } from 'child_process';
import * as path from 'path';
import { promisify } from 'util';
import * as vscode from 'vscode';
import { GitHubPrWithMeta } from './githubService';
import { EXT_TO_LANG, FILENAME_TO_LANG, LANG_COLORS } from './linguistLanguages';
import { BranchItem, RecentWorkspaceItem, WorkspaceOverview } from './types';

const execFileAsync = promisify(execFile);

async function runGit(cwd: string, args: string[]): Promise<string | null> {
    try {
        const { stdout } = await execFileAsync('git', args, {
            cwd,
            timeout: 4000,
            maxBuffer: 2 * 1024 * 1024
        });
        return stdout;
    } catch {
        return null;
    }
}

export function formatRelativeTimestamp(unixSeconds: number): string {
    const ms = Date.now() - unixSeconds * 1000;
    if (!Number.isFinite(ms) || ms < 0) return 'just now';
    const minutes = Math.floor(ms / 60000);
    if (minutes < 1) return 'just now';
    if (minutes < 60) return `${minutes} min ago`;
    const hours = Math.floor(minutes / 60);
    if (hours < 24) return `${hours} ${hours === 1 ? 'hour' : 'hours'} ago`;
    const days = Math.floor(hours / 24);
    if (days < 14) return `${days} ${days === 1 ? 'day' : 'days'} ago`;
    const weeks = Math.floor(days / 7);
    if (weeks < 5) return `${weeks} ${weeks === 1 ? 'week' : 'weeks'} ago`;
    const months = Math.floor(days / 30);
    return `${months} ${months === 1 ? 'month' : 'months'} ago`;
}

export async function getGitRemoteSlug(rootPath: string): Promise<string | null> {
    const raw = await runGit(rootPath, ['remote', 'get-url', 'origin']);
    if (!raw) return null;
    const url = raw.trim();
    const match = url.match(/github\.com[:/]([^/]+\/[^/]+?)(?:\.git)?$/i);
    return match ? match[1] : null;
}

export async function getUnpushedCommitDates(rootPath: string): Promise<Set<string>> {
    const raw = await runGit(rootPath, ['log', '--branches', '--not', '--remotes', '--format=%ad', '--date=short']);
    const dates = new Set<string>();
    if (!raw) return dates;
    for (const line of raw.split(/\r?\n/)) {
        const trimmed = line.trim();
        if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
            dates.add(trimmed);
        }
    }
    return dates;
}

export async function getLocalContributionDates(rootPath: string): Promise<Map<string, number>> {
    const raw = await runGit(rootPath, ['log', '--since=52 weeks ago', '--format=%ad', '--date=short']);
    const counts = new Map<string, number>();
    if (!raw) return counts;
    for (const line of raw.split(/\r?\n/)) {
        const trimmed = line.trim();
        if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
            counts.set(trimmed, (counts.get(trimmed) ?? 0) + 1);
        }
    }
    return counts;
}

async function detectDefaultBranch(rootPath: string): Promise<string | null> {
    const sym = await runGit(rootPath, ['symbolic-ref', 'refs/remotes/origin/HEAD', '--short']);
    if (sym?.trim()) {
        return sym.trim().replace(/^origin\//, '');
    }
    for (const candidate of ['main', 'master']) {
        const check = await runGit(rootPath, ['rev-parse', '--verify', candidate]);
        if (check !== null) return candidate;
    }
    return null;
}

export async function getBranchesAndPrs(
    rootPath: string,
    prs: GitHubPrWithMeta[]
): Promise<BranchItem[]> {
    const rawRefs = await runGit(rootPath, [
        'for-each-ref',
        '--sort=-committerdate',
        '--format=%(refname:short)|%(HEAD)',
        'refs/heads/'
    ]);

    const defaultBranch = await detectDefaultBranch(rootPath);
    const prByBranch = new Map<string, GitHubPrWithMeta>();
    for (const pr of prs) {
        if (!prByBranch.has(pr.headRefName)) {
            prByBranch.set(pr.headRefName, pr);
        }
    }

    const items: BranchItem[] = [];
    const seenPrNumbers = new Set<number>();

    if (rawRefs) {
        const lines = rawRefs.split(/\r?\n/).filter(Boolean).slice(0, 15);
        await Promise.all(
            lines.map(async (line) => {
                const [name, headFlag] = line.split('|');
                if (!name) return;
                const current = headFlag === '*';
                let ahead = 0;
                let behind = 0;

                if (defaultBranch && name !== defaultBranch) {
                    const counts = await runGit(rootPath, [
                        'rev-list',
                        '--left-right',
                        '--count',
                        `${defaultBranch}...${name}`
                    ]);
                    if (counts) {
                        const parts = counts.trim().split(/\s+/);
                        behind = Number(parts[0]) || 0;
                        ahead = Number(parts[1]) || 0;
                    }
                } else {
                    const upstreamCounts = await runGit(rootPath, [
                        'rev-list',
                        '--left-right',
                        '--count',
                        `${name}@{upstream}...${name}`
                    ]);
                    if (upstreamCounts) {
                        const parts = upstreamCounts.trim().split(/\s+/);
                        behind = Number(parts[0]) || 0;
                        ahead = Number(parts[1]) || 0;
                    }
                }

                const matchedPr = prByBranch.get(name) ?? null;
                if (matchedPr) {
                    seenPrNumbers.add(matchedPr.number);
                }

                items.push({
                    name,
                    current,
                    ahead,
                    behind,
                    review: matchedPr?.isReviewRequested || false,
                    author: matchedPr?.author,
                    pr: matchedPr
                        ? {
                              number: matchedPr.number,
                              title: matchedPr.title,
                              ci: matchedPr.ci,
                              note: matchedPr.note,
                              opened: matchedPr.opened,
                              comments: matchedPr.comments
                          }
                        : null
                });
            })
        );
    }

    // Also include review-requested PRs in this repo that don't have a local branch
    for (const pr of prs) {
        if (pr.isReviewRequested && !seenPrNumbers.has(pr.number)) {
            items.push({
                name: pr.headRefName,
                ahead: 0,
                behind: 0,
                review: true,
                author: pr.author,
                pr: {
                    number: pr.number,
                    title: pr.title,
                    ci: pr.ci,
                    note: pr.note,
                    opened: pr.opened,
                    comments: pr.comments
                }
            });
        }
    }

    // Current branch first, then review-requested, then others
    items.sort((a, b) => {
        if (a.current !== b.current) return a.current ? -1 : 1;
        if (!!a.review !== !!b.review) return a.review ? -1 : 1;
        return 0;
    });

    return items;
}

export async function getWorkspaceOverview(
    folder: vscode.WorkspaceFolder
): Promise<WorkspaceOverview> {
    const rootPath = folder.uri.fsPath;
    const editors = vscode.window.tabGroups.all.reduce((n, g) => n + g.tabs.length, 0);

    const [commitRaw, uris, recentGitRaw] = await Promise.all([
        runGit(rootPath, ['log', '-1', '--format=%h%n%s%n%ct']),
        vscode.workspace.findFiles(
            '**/*',
            '{**/node_modules/**,**/.git/**,**/dist/**,**/build/**,**/out/**,**/.next/**,**/target/**,**/vendor/**,**/__pycache__/**,**/.venv/**}',
            2000
        ),
        runGit(rootPath, ['log', '-n', '20', '--name-only', '--format=__COMMIT__%ct'])
    ]);

    let commit: WorkspaceOverview['commit'] = null;
    if (commitRaw) {
        const [hash, message, ts] = commitRaw.trim().split(/\r?\n/);
        if (hash && message) {
            commit = {
                hash,
                message,
                when: ts ? formatRelativeTimestamp(Number(ts)) : ''
            };
        }
    }

    const langLines = new Map<string, number>();
    let totalLines = 0;
    const decoder = new TextDecoder('utf-8');
    const MAX_SCAN_FILES = 350;
    const MAX_FILE_BYTES = 256 * 1024;
    const filesToRead = uris.slice(0, MAX_SCAN_FILES);

    const mtimeList: Array<{ path: string; mtimeMs: number }> = [];

    for (let i = 0; i < filesToRead.length; i += 25) {
        const batch = filesToRead.slice(i, i + 25);
        await Promise.all(
            batch.map(async (uri) => {
                const baseName = path.basename(uri.fsPath);
                const ext = path.extname(uri.fsPath).slice(1).toLowerCase();
                const lang = FILENAME_TO_LANG[baseName] ?? EXT_TO_LANG[ext];
                if (!lang) return;
                try {
                    const stat = await vscode.workspace.fs.stat(uri);
                    const rel = vscode.workspace.asRelativePath(uri, false).replace(/\\/g, '/');
                    mtimeList.push({ path: rel, mtimeMs: stat.mtime });
                    if (stat.size > MAX_FILE_BYTES) return;
                    const bytes = await vscode.workspace.fs.readFile(uri);
                    const text = decoder.decode(bytes);
                    const lineCount = text.split(/\r?\n/).length;
                    totalLines += lineCount;
                    langLines.set(lang, (langLines.get(lang) ?? 0) + lineCount);
                } catch {
                    // ignore unreadable
                }
            })
        );
    }

    const sortedLangs = Array.from(langLines.entries()).sort((a, b) => b[1] - a[1]);
    const langs: Array<[string, number, string?]> = [];
    if (totalLines > 0) {
        const top = sortedLangs.slice(0, 3);
        let usedPct = 0;
        for (const [name, count] of top) {
            const pct = Math.max(1, Math.round((count / totalLines) * 100));
            langs.push([name, pct, LANG_COLORS[name]]);
            usedPct += pct;
        }
        if (sortedLangs.length > 3 && usedPct < 100) {
            langs.push(['Other', Math.max(1, 100 - usedPct)]);
        }
    }

    const recent: Array<{ path: string; when: string }> = [];
    const seenRecent = new Set<string>();
    if (mtimeList.length > 0) {
        mtimeList.sort((a, b) => b.mtimeMs - a.mtimeMs);
        for (const item of mtimeList) {
            if (seenRecent.has(item.path)) continue;
            seenRecent.add(item.path);
            recent.push({
                path: item.path,
                when: formatRelativeTimestamp(Math.floor(item.mtimeMs / 1000))
            });
            if (recent.length >= 5) break;
        }
    } else if (recentGitRaw) {
        let currentTs = 0;
        for (const line of recentGitRaw.split(/\r?\n/)) {
            if (line.startsWith('__COMMIT__')) {
                currentTs = Number(line.slice(10)) || 0;
            } else if (line.trim() && !seenRecent.has(line.trim())) {
                seenRecent.add(line.trim());
                recent.push({
                    path: line.trim(),
                    when: currentTs ? formatRelativeTimestamp(currentTs) : ''
                });
                if (recent.length >= 5) break;
            }
        }
    }

    return {
        name: folder.name,
        path: rootPath,
        commit,
        files: uris.length,
        lines: totalLines,
        editors,
        langs,
        recent
    };
}

export async function getRecentWorkspaces(): Promise<RecentWorkspaceItem[]> {
    try {
        const result = await vscode.commands.executeCommand<{
            workspaces?: Array<{
                folderUri?: vscode.Uri;
                workspace?: { configPath: vscode.Uri };
                label?: string;
            }>;
        }>('_workbench.getRecentlyOpened');

        if (!result?.workspaces) return [];

        const items: RecentWorkspaceItem[] = [];
        for (const entry of result.workspaces) {
            const uri = entry.folderUri ?? entry.workspace?.configPath;
            if (!uri) continue;
            const fsPath = uri.fsPath || uri.toString();
            const name = entry.label || path.basename(fsPath) || fsPath;
            items.push({
                name,
                path: fsPath,
                uri: uri.toString()
            });
            if (items.length >= 8) break;
        }
        return items;
    } catch {
        return [];
    }
}
