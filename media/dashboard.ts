interface VsCodeApi {
    postMessage(message: unknown): void;
    getState(): unknown;
    setState(newState: unknown): void;
}

declare function acquireVsCodeApi(): VsCodeApi;
declare const BWP_I18N: {
    resolveLocale(lang?: string): string;
    createTranslator(locale?: string): (key: string, vars?: Record<string, string | number>) => string;
    applyI18nToDom(rootEl: Document | HTMLElement, t: (key: string, vars?: Record<string, string | number>) => string): void;
};

let t = BWP_I18N.createTranslator('en');

interface ContributionDay {
    date: string;
    contributionCount: number;
    contributionLevel: 'NONE' | 'FIRST_QUARTILE' | 'SECOND_QUARTILE' | 'THIRD_QUARTILE' | 'FOURTH_QUARTILE';
    localOnly?: boolean;
}

interface ContributionWeek {
    contributionDays: ContributionDay[];
}

interface GitHubProfile {
    login: string;
    name?: string;
    url: string;
    avatarUrl?: string;
}

type CiStatus = 'pass' | 'fail' | 'pending' | 'none';

interface GitHubRepoItem {
    name: string;
    nameWithOwner: string;
    desc: string;
    lang: string;
    langColor: string;
    stars: number;
    issues: number;
    prs: number;
    ci: CiStatus;
    pushed: string;
    weekly: number[];
    current?: boolean;
}

interface BranchPrInfo {
    number: number;
    title: string;
    ci: CiStatus;
    note?: string;
    opened: string;
    comments: number;
}

interface BranchItem {
    name: string;
    current?: boolean;
    ahead: number;
    behind: number;
    review?: boolean;
    author?: string;
    pr: BranchPrInfo | null;
}

interface WorkspaceOverview {
    name: string;
    path: string;
    commit: { hash: string; message: string; when: string } | null;
    files: number;
    lines: number;
    editors: number;
    langs: Array<[string, number, string?]>;
    recent: Array<{ path: string; when: string }>;
}

interface RecentWorkspaceItem {
    name: string;
    path: string;
    uri: string;
}

interface GitFileItem {
    path: string;
    status: 'M' | 'U' | 'A' | 'D';
    additions: number;
    deletions: number;
    staged: boolean;
}

interface TodoItem {
    file: string;
    line: number;
    tag: string;
    text: string;
}

interface GitBranchInfo {
    name: string;
    ahead: number;
    behind: number;
}

interface DashboardViewState {
    gitViewMode?: 'tree' | 'list';
    todoViewMode?: 'tree' | 'list';
    todoGroupByTag?: boolean;
}

interface DashboardSettings {
    fontSize: number;
    panels: {
        githubContributions: boolean;
        githubProjects: boolean;
        branchesAndPrs: boolean;
        sourceControl: boolean;
        todoTree: boolean;
    };
    todoTags: string[];
}

interface DashboardPayload {
    locale?: 'en' | 'zh-tw' | 'zh-cn';
    hasWorkspace: boolean;
    githubProfile: GitHubProfile | null;
    contributions: { weeks: ContributionWeek[] } | null;
    contributionsSource: 'github' | 'local' | 'none';
    githubAuthStatus?: 'ok' | 'unauthenticated' | 'error';
    githubAuthMessage?: string;
    githubReviewRequestedCount: number;
    githubRepos: GitHubRepoItem[];
    workspaceOverview: WorkspaceOverview | null;
    recentWorkspaces: RecentWorkspaceItem[];
    branches: BranchItem[];
    gitBranch: GitBranchInfo | null;
    gitFiles: GitFileItem[];
    todos: TodoItem[];
    settings: DashboardSettings;
    viewState: DashboardViewState;
}

interface TreeNode<T> {
    name?: string;
    children: Record<string, TreeNode<T>>;
    files: Array<T & { fileName: string }>;
}

const vscode = acquireVsCodeApi();
const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const TREE_INDENT = 8;
const tooltip = document.getElementById('tooltip') as HTMLDivElement;
let tipTimer: ReturnType<typeof setTimeout> | undefined;

function showTooltip(target: HTMLElement, text: string): void {
    tooltip.textContent = text;
    tooltip.style.opacity = '1';
    if (tipTimer) clearTimeout(tipTimer);
    tipTimer = setTimeout(hideTooltip, 2500);
    const rect = target.getBoundingClientRect();
    const tipWidth = tooltip.offsetWidth;
    const tipHeight = tooltip.offsetHeight;
    let left = rect.left + rect.width / 2 - tipWidth / 2;
    left = Math.max(8, Math.min(window.innerWidth - tipWidth - 8, left));
    let top = rect.top - tipHeight - 6;
    if (top < 8) top = rect.bottom + 6;
    tooltip.style.left = `${left}px`;
    tooltip.style.top = `${top}px`;
}

function hideTooltip(): void {
    tooltip.style.opacity = '0';
}

function attachHoverTip(el: HTMLElement, getText: string | (() => string)): void {
    el.addEventListener('mouseenter', () => {
        const text = typeof getText === 'function' ? getText() : getText;
        if (text) showTooltip(el, text);
    });
    el.addEventListener('mouseleave', hideTooltip);
}

function makeEl<K extends keyof HTMLElementTagNameMap>(
    tag: K,
    cls?: string,
    text?: string
): HTMLElementTagNameMap[K] {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined) e.textContent = text;
    return e;
}

const initialLocalState = (vscode.getState() as DashboardViewState | undefined) || {};

let currentGitFiles: GitFileItem[] = [];
let gitViewMode: 'tree' | 'list' = initialLocalState.gitViewMode || 'tree';
let gitAllExpanded = true;

let currentTodos: TodoItem[] = [];
let todoViewMode: 'tree' | 'list' = initialLocalState.todoViewMode || 'tree';
let todoGroupByTag = !!initialLocalState.todoGroupByTag;
let todoAllExpanded = true;
let todoFilterQuery = '';
let configuredTodoTags: string[] = ['TODO', 'FIXME', 'NOTE'];
let hasHydratedHostState = false;
let reposExpanded = false;
let prOpen = true;
let currentProfileLogin = 'you';

function persistViewState(): void {
    const state: DashboardViewState = { gitViewMode, todoViewMode, todoGroupByTag };
    vscode.setState(state);
    vscode.postMessage({ command: 'saveViewState', state });
}

const ICONS = {
    chevronDown: `<svg width="12" height="12" viewBox="0 0 16 16" fill="currentColor"><path d="M7.976 10.072l4.357-4.357.62.618L8.284 11h-.618L3 6.333l.619-.618 4.357 4.357z"/></svg>`,
    chevronRight: `<svg width="12" height="12" viewBox="0 0 16 16" fill="currentColor"><path d="M10.072 8.024L5.715 3.667l.618-.62L11 7.716v.618L6.333 13l-.618-.619 4.357-4.357z"/></svg>`,
    branch: `<svg width="11" height="11" viewBox="0 0 16 16" fill="currentColor"><path d="M11.5 3a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3zm-7 0a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3zm0 7a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3zM4 6v4h1V6H4zm7 0v1.5A1.5 1.5 0 0 1 9.5 9H5v1h4.5A2.5 2.5 0 0 0 12 7.5V6h-1z"/></svg>`,
    listTree: `<svg width="15" height="15" viewBox="0 0 16 16" fill="currentColor"><path d="M4 3h9v1H4V3zm2 3h7v1H6V6zm2 3h5v1H8V9zm-2 3h7v1H6v-1zM2 3h1v1H2V3zm2 3h1v1H4V6zm2 3h1v1H6V9zm-2 3h1v1H4v-1z"/></svg>`,
    listFlat: `<svg width="15" height="15" viewBox="0 0 16 16" fill="currentColor"><path d="M2 3h12v1H2V3zm0 3h12v1H2V6zm0 3h12v1H2V9zm0 3h12v1H2v-1z"/></svg>`,
    tagGroup: `<svg width="15" height="15" viewBox="0 0 16 16" fill="currentColor"><path d="M2 2.5A.5.5 0 0 1 2.5 2h4.586a1 1 0 0 1 .707.293l5.914 5.914a1 1 0 0 1 0 1.414l-4.086 4.086a1 1 0 0 1-1.414 0L2.293 7.793A1 1 0 0 1 2 7.086V2.5zm1 .5v4.086l5.914 5.914L13 8.914 7.086 3H3zm2.5 1.5a1 1 0 1 1 0 2 1 1 0 0 1 0-2z"/></svg>`,
    collapseAll: `<svg width="14" height="14" viewBox="0 0 16 16" fill="currentColor"><path d="M9 9H4v1h5V9z"/><path d="M5 3l1-1h7l1 1v7l-1 1h-2v2l-1 1H3l-1-1V6l1-1h2V3zm1 2h4l1 1v4h2V3H6v2zm4 1H3v7h7V6z"/></svg>`,
    expandAll: `<svg width="14" height="14" viewBox="0 0 16 16" fill="currentColor"><path d="M7 7V5H6v2H4v1h2v2h1V8h2V7H7z"/><path d="M5 3l1-1h7l1 1v7l-1 1h-2v2l-1 1H3l-1-1V6l1-1h2V3zm1 2h4l1 1v4h2V3H6v2zm4 1H3v7h7V6z"/></svg>`,
    openFile: `<svg width="13" height="13" viewBox="0 0 16 16" fill="currentColor"><path d="M13.5 1h-11l-.5.5v13l.5.5h11l.5-.5v-13l-.5-.5zM13 14H3V2h10v12zM5 4h6v1H5V4zm0 3h6v1H5V7zm0 3h4v1H5v-1z"/></svg>`,
    folder: `<svg width="14" height="14" viewBox="0 0 16 16" fill="#dcb67a"><path d="M14.5 3H7.71l-.85-.85L6.51 2h-5l-.5.5v11l.5.5h13l.5-.5v-10L14.5 3zm-.51 8.49V13h-12V7h4.49l.35-.15.86-.86H14v5.5zM6.51 6l-.35.15-.86.86H2v-4h4.29l.85.85.36.15H14v1H6.51z"/></svg>`,
    file: `<svg width="14" height="14" viewBox="0 0 16 16" fill="var(--text-secondary)"><path d="M13.71 4.29l-3-3L10 1H4L3 2v12l1 1h9l1-1V5l-.29-.71zM13 14H4V2h5v4h4v8zm-3-9V2l3 3h-3z"/></svg>`,
    todo: `<svg width="13" height="13" viewBox="0 0 16 16" fill="var(--todo-color)"><path d="M8 1a7 7 0 1 0 0 14A7 7 0 0 0 8 1zm0 13A6 6 0 1 1 8 2a6 6 0 0 1 0 12zm3.36-8.65l.7.71-4.71 4.71-2.71-2.71.71-.7 2 2 4.01-4.01z"/></svg>`,
    fixme: `<svg width="13" height="13" viewBox="0 0 16 16" fill="var(--fixme-color)"><path d="M8 1a7 7 0 1 0 0 14A7 7 0 0 0 8 1zm0 13A6 6 0 1 1 8 2a6 6 0 0 1 0 12zm-.5-9h1v4h-1V5zm0 5h1v1h-1v-1z"/></svg>`,
    note: `<svg width="13" height="13" viewBox="0 0 16 16" fill="var(--note-color)"><path d="M8 1a7 7 0 1 0 0 14A7 7 0 0 0 8 1zm0 13A6 6 0 1 1 8 2a6 6 0 0 1 0 12zm-.5-7h1v4h-1V7zm0-2h1v1h-1V5z"/></svg>`,
    tagDefault: `<svg width="13" height="13" viewBox="0 0 16 16" fill="var(--custom-tag-color)"><path d="M8 1a7 7 0 1 0 0 14A7 7 0 0 0 8 1zm0 13A6 6 0 1 1 8 2a6 6 0 0 1 0 12zm-1-9h2v6H7V5z"/></svg>`
};

const octicon = (d: string): string =>
    `<svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true"><path d="${d}"/></svg>`;

const OCTICON = {
    pr: 'M1.5 3.25a2.25 2.25 0 1 1 3 2.122v5.256a2.251 2.251 0 1 1-1.5 0V5.372A2.25 2.25 0 0 1 1.5 3.25Zm5.677-.177L9.573.677A.25.25 0 0 1 10 .854V2.5h1A2.5 2.5 0 0 1 13.5 5v5.628a2.251 2.251 0 1 1-1.5 0V5a1 1 0 0 0-1-1h-1v1.646a.25.25 0 0 1-.427.177L7.177 3.427a.25.25 0 0 1 0-.354ZM3.75 2.5a.75.75 0 1 0 0 1.5.75.75 0 0 0 0-1.5Zm0 9.5a.75.75 0 1 0 0 1.5.75.75 0 0 0 0-1.5Zm8.25.75a.75.75 0 1 0 1.5 0 .75.75 0 0 0-1.5 0Z',
    branch: 'M9.5 3.25a2.25 2.25 0 1 1 3 2.122V6A2.5 2.5 0 0 1 10 8.5H6a1 1 0 0 0-1 1v1.128a2.251 2.251 0 1 1-1.5 0V5.372a2.25 2.25 0 1 1 1.5 0v1.836A2.493 2.493 0 0 1 6 7h4a1 1 0 0 0 1-1v-.628A2.25 2.25 0 0 1 9.5 3.25Zm-6 0a.75.75 0 1 0 1.5 0 .75.75 0 0 0-1.5 0Zm8.25-.75a.75.75 0 1 0 0 1.5.75.75 0 0 0 0-1.5ZM4.25 12a.75.75 0 1 0 0 1.5.75.75 0 0 0 0-1.5Z',
    check: 'M13.78 4.22a.75.75 0 0 1 0 1.06l-7.25 7.25a.75.75 0 0 1-1.06 0L2.22 9.28a.75.75 0 0 1 1.06-1.06L6 10.94l6.72-6.72a.75.75 0 0 1 1.06 0Z',
    x: 'M3.72 3.72a.75.75 0 0 1 1.06 0L8 6.94l3.22-3.22a.75.75 0 1 1 1.06 1.06L9.06 8l3.22 3.22a.75.75 0 1 1-1.06 1.06L8 9.06l-3.22 3.22a.75.75 0 0 1-1.06-1.06L6.94 8 3.72 4.78a.75.75 0 0 1 0-1.06Z',
    dot: 'M8 4a4 4 0 1 1 0 8 4 4 0 0 1 0-8Z',
    comment: 'M1 2.75C1 1.784 1.784 1 2.75 1h10.5c.966 0 1.75.784 1.75 1.75v7.5A1.75 1.75 0 0 1 13.25 12H9.06l-2.573 2.573A1.458 1.458 0 0 1 4 13.543V12H2.75A1.75 1.75 0 0 1 1 10.25Zm1.75-.25a.25.25 0 0 0-.25.25v7.5c0 .138.112.25.25.25h2a.75.75 0 0 1 .75.75v2.19l2.72-2.72a.749.749 0 0 1 .53-.22h4.5a.25.25 0 0 0 .25-.25v-7.5a.25.25 0 0 0-.25-.25Z'
};

const iconEl = (cls: string, d: string): HTMLSpanElement => {
    const e = makeEl('span', cls);
    e.innerHTML = octicon(d);
    return e;
};

function getTodoTagIcon(tag: string): string {
    const upper = tag.toUpperCase();
    if (upper === 'FIXME' || upper === 'BUG') return ICONS.fixme;
    if (upper === 'NOTE') return ICONS.note;
    if (upper === 'TODO') return ICONS.todo;
    return ICONS.tagDefault;
}

function getTodoTagColorClass(tag: string): string {
    const upper = tag.toUpperCase();
    if (upper === 'FIXME' || upper === 'BUG') return 'tag-color-FIXME';
    if (upper === 'NOTE') return 'tag-color-NOTE';
    if (upper === 'TODO') return 'tag-color-TODO';
    return 'tag-color-CUSTOM';
}

function compactTree<T>(node: TreeNode<T>): void {
    const nextChildren: Record<string, TreeNode<T>> = {};
    Object.values(node.children).forEach((child) => {
        let current = child;
        while (current.files.length === 0 && Object.keys(current.children).length === 1) {
            const [onlyChild] = Object.values(current.children);
            current = {
                name: `${current.name}/${onlyChild.name}`,
                children: onlyChild.children,
                files: onlyChild.files
            };
        }
        compactTree(current);
        nextChildren[current.name || ''] = current;
    });
    node.children = nextChildren;
}

function buildPathTree<T>(items: T[], getPath: (item: T) => string): TreeNode<T> {
    const root: TreeNode<T> = { children: {}, files: [] };
    items.forEach((item) => {
        const parts = getPath(item).split('/');
        const fileName = parts.pop() || '';
        let current = root;
        parts.forEach((dir) => {
            if (!current.children[dir]) {
                current.children[dir] = { name: dir, children: {}, files: [] };
            }
            current = current.children[dir];
        });
        current.files.push({ ...item, fileName });
    });
    compactTree(root);
    return root;
}

function renderPageHead(profile: GitHubProfile | null, authStatus?: string): void {
    const avatarEl = document.getElementById('pageAvatar') as HTMLDivElement;
    const titleEl = document.getElementById('pageTitle') as HTMLHeadingElement;
    const subEl = document.getElementById('pageSubtitle') as HTMLDivElement;
    const signInBtn = document.getElementById('btnSignInGithub') as HTMLButtonElement;

    avatarEl.innerHTML = '';
    if (profile) {
        currentProfileLogin = profile.login;
        if (profile.avatarUrl) {
            const img = document.createElement('img');
            img.src = profile.avatarUrl;
            img.alt = profile.login;
            avatarEl.appendChild(img);
        } else {
            avatarEl.textContent = profile.login.slice(0, 2).toUpperCase();
        }
        titleEl.textContent = profile.name || profile.login;
        subEl.textContent = `github.com/${profile.login}`;
        signInBtn.hidden = true;
    } else {
        currentProfileLogin = 'you';
        avatarEl.textContent = 'GH';
        titleEl.textContent = 'Workspace Home';
        subEl.textContent = authStatus === 'error' ? 'GitHub connection error' : 'Not signed in to GitHub';
        signInBtn.hidden = false;
    }
}

function renderContributions(
    data: { weeks: ContributionWeek[] } | null,
    source: 'github' | 'local' | 'none',
    authStatus?: string,
    authMessage?: string
): void {
    const titleEl = document.getElementById('contribTitle') as HTMLSpanElement;
    const gridContainer = document.getElementById('gridContainer') as HTMLDivElement;
    const monthsRow = document.getElementById('monthsRow') as HTMLDivElement;
    const summaryEl = document.getElementById('contribSummary') as HTMLSpanElement;
    const scrollEl = document.querySelector('.contrib-scroll') as HTMLDivElement;

    gridContainer.innerHTML = '';
    monthsRow.innerHTML = '';
    titleEl.textContent = source === 'local' ? t('localContributions') : t('githubContributions');

    if (!data || !data.weeks || data.weeks.length === 0) {
        summaryEl.textContent =
            authStatus === 'error' && authMessage
                ? `Failed to load GitHub contributions: ${authMessage}`
                : 'Sign in to GitHub or open a Git repository to view activity';
        return;
    }

    let totalContributions = 0;
    let lastMonth = -1;

    data.weeks.forEach((week, weekIndex) => {
        const firstDay = week.contributionDays[0];
        if (firstDay) {
            const monthIndex = new Date(`${firstDay.date}T00:00:00`).getMonth();
            if (monthIndex !== lastMonth) {
                const label = makeEl('span', 'month-label', MONTH_NAMES[monthIndex]);
                label.style.left = `${(weekIndex / data.weeks.length) * 100}%`;
                monthsRow.appendChild(label);
                lastMonth = monthIndex;
            }
        }

        week.contributionDays.forEach((day) => {
            totalContributions += day.contributionCount;
            const cell = makeEl(
                'div',
                `day-cell level-${day.contributionLevel}${day.localOnly ? ' day-local' : ''}`
            );
            const suffix = day.localOnly ? ' (local commits)' : '';
            attachHoverTip(
                cell,
                `${day.contributionCount} contribution${day.contributionCount === 1 ? '' : 's'} on ${day.date}${suffix}`
            );
            gridContainer.appendChild(cell);
        });
    });

    summaryEl.textContent = `${totalContributions.toLocaleString()} contributions in the last year`;
    scrollEl.scrollLeft = 99999;
}

function fillTiles(id: string, tiles: Array<{ cls: string; main: string; sub: string }>): void {
    const strip = document.getElementById(id) as HTMLElement;
    strip.innerHTML = '';
    tiles.forEach((t) => {
        const tile = makeEl('div', `tile ${t.cls}`);
        tile.append(makeEl('div', 'tile-main', t.main), makeEl('div', 'tile-sub', t.sub));
        strip.appendChild(tile);
    });
}

function renderStatusStrips(payload: DashboardPayload): void {
    const ghStrip = document.getElementById('ghStrip') as HTMLElement;
    if (payload.contributions?.weeks?.length) {
        const days = payload.contributions.weeks.flatMap((w) => w.contributionDays);
        const today = days[days.length - 1];
        const noCommitToday = !!today && today.contributionCount === 0;
        let i = days.length - (noCommitToday ? 2 : 1);
        let streak = 0;
        while (i >= 0 && days[i].contributionCount > 0) {
            streak++;
            i--;
        }

        const tiles: Array<{ cls: string; main: string; sub: string }> = [
            {
                cls: noCommitToday ? 'warn' : 'ok',
                main: t('streakDays', { count: streak }),
                sub: noCommitToday ? t('noCommitToday') : t('committedToday')
            }
        ];
        if (payload.githubAuthStatus === 'ok') {
            const reviews = payload.githubReviewRequestedCount;
            const openPrs = payload.githubRepos.reduce((n, r) => n + r.prs, 0);
            const prRepos = payload.githubRepos.filter((r) => r.prs > 0).length;
            tiles.push(
                { cls: reviews ? 'info' : 'ok', main: t('reviewRequested', { count: reviews }), sub: t('waitingOnYou') },
                { cls: 'info', main: t('openPullRequests', { count: openPrs }), sub: t('acrossProjects', { count: prRepos }) }
            );
        }
        fillTiles('ghStrip', tiles);
        ghStrip.hidden = false;
    } else {
        ghStrip.innerHTML = '';
        ghStrip.hidden = true;
    }

    const statusStrip = document.getElementById('statusStrip') as HTMLElement;
    if (payload.hasWorkspace) {
        const staged = payload.gitFiles.filter((f) => f.staged).length;
        const own = payload.branches.filter((b) => !b.review);
        const unpushed = own.reduce((n, b) => n + b.ahead, 0);
        const unpushedBranches = own.filter((b) => b.ahead > 0).length;
        const tiles: Array<{ cls: string; main: string; sub: string }> = [];
        if (payload.gitBranch?.name) {
            const { ahead, behind } = payload.gitBranch;
            tiles.push({
                cls: ahead > 0 ? 'warn' : 'ok',
                main: payload.gitBranch.name,
                sub: ahead > 0 || behind > 0 ? t('aheadBehind', { ahead, behind }) : t('upToDate')
            });
        }
        tiles.push(
            {
                cls: unpushed ? 'warn' : 'ok',
                main: t('commitsNotPushed', { count: unpushed }),
                sub: t('acrossBranches', { count: unpushedBranches })
            },
            {
                cls: payload.gitFiles.length ? 'info' : 'ok',
                main: t('changedFilesSub', { count: payload.gitFiles.length }),
                sub: t('stagedUnstagedSub', { staged, unstaged: payload.gitFiles.length - staged })
            }
        );
        fillTiles('statusStrip', tiles);
        statusStrip.hidden = false;
    } else {
        statusStrip.innerHTML = '';
        statusStrip.hidden = true;
    }
}

function renderRepos(repos: GitHubRepoItem[]): void {
    const grid = document.getElementById('repoGrid') as HTMLDivElement;
    const toggle = document.getElementById('repoToggle') as HTMLButtonElement;
    const countEl = document.getElementById('repoCount') as HTMLSpanElement;

    grid.innerHTML = '';
    countEl.textContent = String(repos.length);

    const LIMIT = 3;
    toggle.hidden = repos.length <= LIMIT;
    toggle.textContent = reposExpanded ? 'Show fewer' : `Show all ${repos.length} projects`;
    toggle.onclick = () => {
        reposExpanded = !reposExpanded;
        renderRepos(repos);
    };

    if (repos.length === 0) {
        grid.innerHTML = '<div class="stat">Sign in to GitHub to view your recent repositories.</div>';
        return;
    }

    const ciTips: Record<CiStatus, string> = {
        pass: 'Checks passing',
        fail: 'Checks failing',
        pending: 'Checks running',
        none: 'No CI configured'
    };

    (reposExpanded ? repos : repos.slice(0, LIMIT)).forEach((r) => {
        const card = makeEl('div', `repo-card${r.current ? ' current' : ''}`);
        const top = makeEl('div', 'repo-top');
        const dot = makeEl('span', `ci ci-${r.ci}`);
        attachHoverTip(dot, ciTips[r.ci]);
        top.append(makeEl('span', 'repo-name', r.name), dot);

        const spark = makeEl('div', 'spark');
        const max = Math.max(...r.weekly, 1);
        r.weekly.forEach((v) => {
            const bar = document.createElement('i');
            bar.style.setProperty('--h', `${(v / max) * 100}%`);
            spark.appendChild(bar);
        });
        attachHoverTip(spark, `Commits per week, last ${r.weekly.length} weeks`);

        const meta = makeEl('div', 'repo-meta');
        meta.append(makeEl('span', '', r.lang), makeEl('span', '', `★ ${r.stars}`));
        if (r.issues) meta.appendChild(makeEl('span', '', `${r.issues} issues`));
        if (r.prs) meta.appendChild(makeEl('span', '', `${r.prs} PRs`));

        const foot = makeEl('div', 'repo-foot');
        foot.appendChild(makeEl('span', '', `Pushed ${r.pushed}`));
        if (r.current) {
            foot.appendChild(makeEl('span', 'repo-badge', 'Current workspace'));
        }

        card.append(top, makeEl('div', 'repo-desc', r.desc), spark, meta, foot);
        grid.appendChild(card);
    });
}

function renderWorkspace(ws: WorkspaceOverview | null, _branch: GitBranchInfo | null): void {
    const wsCard = document.getElementById('wsCard') as HTMLElement;
    if (!ws) {
        wsCard.hidden = true;
        return;
    }
    wsCard.hidden = false;

    (document.getElementById('wsName') as HTMLElement).textContent = ws.name;
    (document.getElementById('wsPath') as HTMLElement).textContent = ws.path;

    const commit = document.getElementById('wsCommit') as HTMLDivElement;
    commit.innerHTML = '';
    if (ws.commit) {
        commit.append(
            makeEl('div', 'ws-commit-msg', ws.commit.message),
            makeEl('div', 'ws-commit-sub', `${ws.commit.hash}  ${ws.commit.when}`)
        );
    } else {
        commit.append(makeEl('div', 'ws-commit-sub', 'No git commits yet'));
    }

    const facts = document.getElementById('wsFacts') as HTMLDivElement;
    facts.innerHTML = '';
    [
        [ws.files.toLocaleString(), 'files'],
        [ws.lines.toLocaleString(), 'lines'],
        [ws.editors, 'editors open']
    ].forEach(([n, label]) => {
        const f = makeEl('span');
        f.append(makeEl('b', '', String(n)), ` ${label}`);
        facts.appendChild(f);
    });

    const shades = [70, 45, 28, 16];
    const bar = document.getElementById('langBar') as HTMLDivElement;
    const legend = document.getElementById('langLegend') as HTMLDivElement;
    bar.innerHTML = '';
    legend.innerHTML = '';
    ws.langs.forEach(([name, pct, langColor], idx) => {
        const color = langColor || `color-mix(in srgb, var(--text-primary) ${shades[Math.min(idx, shades.length - 1)]}%, transparent)`;
        const seg = document.createElement('i');
        seg.style.flex = `${pct} 0 0`;
        seg.style.setProperty('--c', color);
        bar.appendChild(seg);
        const item = makeEl('span');
        const sw = document.createElement('i');
        sw.style.setProperty('--c', color);
        item.append(sw, `${name} ${pct}%`);
        legend.appendChild(item);
    });

    const recent = document.getElementById('wsRecent') as HTMLDivElement;
    recent.innerHTML = '';
    if (ws.recent.length === 0) {
        recent.appendChild(makeEl('div', 'stat', 'No recent files found'));
        return;
    }
    ws.recent.forEach((r) => {
        const slash = r.path.lastIndexOf('/');
        const row = makeEl('div', 'recent-row');
        const name = slash >= 0 ? r.path.slice(slash + 1) : r.path;
        const dir = slash >= 0 ? r.path.slice(0, slash) : '';
        row.append(
            makeEl('span', 'recent-name', name),
            makeEl('span', 'recent-dir', dir),
            makeEl('span', 'recent-when', r.when)
        );
        row.addEventListener('click', () => {
            vscode.postMessage({ command: 'openFile', path: r.path });
        });
        recent.appendChild(row);
    });
}

function renderRecentWorkspaces(items: RecentWorkspaceItem[]): void {
    const card = document.getElementById('recentWorkspacesCard') as HTMLElement;
    const list = document.getElementById('recentWorkspacesList') as HTMLDivElement;
    const count = document.getElementById('recentWorkspacesCount') as HTMLSpanElement;

    list.innerHTML = '';
    count.textContent = String(items.length);

    if (items.length === 0) {
        list.appendChild(makeEl('div', 'stat', 'No recent workspaces found. Click Open Folder to get started.'));
        return;
    }

    items.forEach((item) => {
        const row = makeEl('div', 'recent-row');
        row.append(
            makeEl('span', 'recent-name', item.name),
            makeEl('span', 'recent-dir', item.path)
        );
        row.addEventListener('click', () => {
            vscode.postMessage({ command: 'openWorkspaceFolder', uri: item.uri });
        });
        list.appendChild(row);
    });
    card.hidden = false;
}

function renderBranches(branches: BranchItem[]): void {
    const list = document.getElementById('prList') as HTMLDivElement;
    const card = document.getElementById('cardPr') as HTMLElement;
    const chev = document.getElementById('prChev') as HTMLSpanElement;
    const toggle = document.getElementById('prToggle') as HTMLButtonElement;

    list.innerHTML = '';
    (document.getElementById('prCount') as HTMLSpanElement).textContent = String(branches.length);
    list.hidden = !prOpen;
    card.classList.toggle('collapsed', !prOpen);
    chev.classList.toggle('open', prOpen);
    toggle.onclick = () => {
        prOpen = !prOpen;
        renderBranches(branches);
    };

    if (branches.length === 0) {
        list.innerHTML = '<div class="stat" style="padding: 12px 14px;">No local branches or open pull requests found.</div>';
        return;
    }

    const ciInfo: Record<CiStatus, [string, string, string]> = {
        pass: [OCTICON.check, 'Checks passing', ''],
        fail: [OCTICON.x, 'Checks failing', ' fail'],
        pending: [OCTICON.dot, 'Checks running', ''],
        none: [OCTICON.dot, 'No CI configured', '']
    };

    branches.forEach((b) => {
        const row = makeEl('div', 'gh-row');
        row.appendChild(iconEl(`gh-ico${b.pr ? ' open' : ''}`, b.pr ? OCTICON.pr : OCTICON.branch));

        const main = makeEl('div', 'gh-main');
        const titleLine = makeEl('div', 'gh-titleline');
        titleLine.appendChild(makeEl('span', `gh-title${b.pr ? '' : ' mono'}`, b.pr ? b.pr.title : b.name));
        if (b.current) titleLine.appendChild(makeEl('span', 'chip', t('currentChip')));
        if (b.pr?.note) titleLine.appendChild(makeEl('span', `chip${b.pr.ci === 'fail' ? ' bad' : ''}`, b.pr.note));
        if (!b.pr) titleLine.appendChild(makeEl('span', 'chip', t('noPrChip')));

        const meta = makeEl('div', 'gh-meta');
        if (b.pr) {
            meta.appendChild(
                makeEl('span', '', `#${b.pr.number} · ${b.review ? (b.author || 'unknown') : currentProfileLogin} · ${b.pr.opened}`)
            );
            meta.appendChild(makeEl('span', 'ref', b.name));
        }
        if (!b.review) {
            const syncParts: string[] = [];
            if (b.ahead > 0) syncParts.push(`↑${b.ahead}`);
            if (b.behind > 0) syncParts.push(`↓${b.behind}`);
            meta.appendChild(makeEl('span', '', syncParts.length ? syncParts.join(' ') : t('upToDate')));
        }
        main.append(titleLine, meta);
        row.appendChild(main);

        if (b.pr) {
            const side = makeEl('div', 'gh-side');
            if (b.pr.comments > 0) {
                const c = makeEl('span', '');
                c.append(iconEl('', OCTICON.comment), String(b.pr.comments));
                side.appendChild(c);
            }
            const [d, tip, extra] = ciInfo[b.pr.ci];
            const ci = iconEl(`gh-ci${extra}`, d);
            attachHoverTip(ci, tip);
            side.appendChild(ci);
            row.appendChild(side);
        }
        list.appendChild(row);
    });
}

function renderGitStatus(files: GitFileItem[]): void {
    currentGitFiles = files || [];
    (document.getElementById('gitCount') as HTMLSpanElement).textContent = String(currentGitFiles.length);
    const container = document.getElementById('gitStatusContainer') as HTMLDivElement;
    container.innerHTML = '';

    if (currentGitFiles.length === 0) {
        container.innerHTML = `<div style="color: var(--text-secondary); padding: 4px 8px;">${t('workingTreeClean')}</div>`;
        return;
    }

    const stagedFiles = currentGitFiles.filter((f) => f.staged);
    const unstagedFiles = currentGitFiles.filter((f) => !f.staged);

    if (stagedFiles.length > 0) {
        renderScmParentGroup(t('stagedChanges'), stagedFiles, container);
    }
    if (unstagedFiles.length > 0) {
        renderScmParentGroup(t('changes'), unstagedFiles, container);
    }
}

function renderScmParentGroup(groupTitle: string, groupFiles: GitFileItem[], container: HTMLElement): void {
    let expanded = gitAllExpanded;
    const groupRow = makeEl('div', 'scm-group-row');

    const twistie = makeEl('span', 'twistie');
    twistie.innerHTML = expanded ? ICONS.chevronDown : ICONS.chevronRight;

    const titleSpan = makeEl('span', '', groupTitle);
    const countSpan = makeEl('span', 'scm-group-count', `${groupFiles.length}`);

    groupRow.append(twistie, titleSpan, countSpan);
    container.appendChild(groupRow);

    const groupContent = document.createElement('div');
    groupContent.style.display = expanded ? 'block' : 'none';
    container.appendChild(groupContent);

    groupRow.addEventListener('click', () => {
        expanded = !expanded;
        twistie.innerHTML = expanded ? ICONS.chevronDown : ICONS.chevronRight;
        groupContent.style.display = expanded ? 'block' : 'none';
    });

    if (gitViewMode === 'list') {
        groupFiles.forEach((file) => {
            const parts = file.path.split('/');
            const fileName = parts.pop() || file.path;
            const dirPath = parts.join('/');
            groupContent.appendChild(createGitFileRow(file, fileName, dirPath, 1));
        });
    } else {
        const tree = buildPathTree(groupFiles, (f) => f.path);
        renderGitTreeNode(tree, groupContent, 1);
    }
}

function renderGitTreeNode(node: TreeNode<GitFileItem>, container: HTMLElement, depth: number): void {
    Object.values(node.children).forEach((dirNode) => {
        let expanded = gitAllExpanded;
        const dirRow = makeEl('div', 'tree-row');
        dirRow.style.paddingLeft = `${depth * TREE_INDENT + 4}px`;

        const twistie = makeEl('span', 'twistie');
        twistie.innerHTML = expanded ? ICONS.chevronDown : ICONS.chevronRight;

        const icon = makeEl('span', 'node-icon');
        icon.innerHTML = ICONS.folder;

        const label = makeEl('span', 'node-label', dirNode.name || '');

        dirRow.append(twistie, icon, label);
        container.appendChild(dirRow);

        const childContainer = document.createElement('div');
        childContainer.style.display = expanded ? 'block' : 'none';
        container.appendChild(childContainer);

        dirRow.addEventListener('click', () => {
            expanded = !expanded;
            twistie.innerHTML = expanded ? ICONS.chevronDown : ICONS.chevronRight;
            childContainer.style.display = expanded ? 'block' : 'none';
        });

        renderGitTreeNode(dirNode, childContainer, depth + 1);
    });

    node.files.forEach((file) => {
        container.appendChild(createGitFileRow(file, file.fileName, '', depth));
    });
}

function createGitFileRow(file: GitFileItem, fileName: string, dirPath: string, depth: number): HTMLDivElement {
    const row = makeEl('div', 'tree-row');
    row.style.paddingLeft = `${depth * TREE_INDENT + (gitViewMode === 'list' ? 6 : 16)}px`;

    const icon = makeEl('span', 'node-icon');
    icon.innerHTML = ICONS.file;

    const label = makeEl('span', `node-label${file.status === 'D' ? ' file-deleted' : ''}`, fileName);
    row.append(icon, label);

    if (dirPath) {
        row.appendChild(makeEl('span', 'node-subpath', dirPath));
    }

    const rightBox = makeEl('div', 'row-right');

    if (file.status !== 'D') {
        const actionsBox = makeEl('div', 'row-actions');
        const openBtn = makeEl('button', 'row-action-btn');
        openBtn.innerHTML = ICONS.openFile;
        attachHoverTip(openBtn, 'Open file');
        openBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            vscode.postMessage({ command: 'openFile', path: file.path });
        });
        actionsBox.appendChild(openBtn);
        rightBox.appendChild(actionsBox);
    }

    if (file.additions > 0 || file.deletions > 0) {
        const diffEl = makeEl('span', 'diff-stats');
        if (file.additions > 0) diffEl.appendChild(makeEl('span', 'diff-add', `+${file.additions}`));
        if (file.deletions > 0) diffEl.appendChild(makeEl('span', 'diff-del', `-${file.deletions}`));
        rightBox.appendChild(diffEl);
    }

    rightBox.appendChild(makeEl('span', `git-letter status-${file.status}`, file.status));
    row.appendChild(rightBox);

    attachHoverTip(row, file.status === 'U' ? `Open file: ${file.path}` : `Open diff: ${file.path}`);

    row.addEventListener('click', () => {
        if (file.status === 'U') {
            vscode.postMessage({ command: 'openFile', path: file.path });
        } else {
            vscode.postMessage({ command: 'openDiff', path: file.path });
        }
    });

    return row;
}

function renderTodoTree(todos: TodoItem[]): void {
    currentTodos = todos || [];
    (document.getElementById('todoCount') as HTMLSpanElement).textContent = String(currentTodos.length);
    const container = document.getElementById('todoTreeContainer') as HTMLDivElement;
    container.innerHTML = '';

    const q = todoFilterQuery.trim().toLowerCase();
    const filtered = q
        ? currentTodos.filter(
              (t) =>
                  t.tag.toLowerCase().includes(q) ||
                  t.text.toLowerCase().includes(q) ||
                  t.file.toLowerCase().includes(q)
          )
        : currentTodos;

    if (filtered.length === 0) {
        container.innerHTML = `<div style="color: var(--text-secondary); padding: 4px 8px;">${
            q ? 'No TODO comments match this filter.' : 'No TODO comments found.'
        }</div>`;
        return;
    }

    if (!todoGroupByTag) {
        renderTodoItemsGroup(filtered, container, 0);
        return;
    }

    const tagMap: Record<string, TodoItem[]> = {};
    filtered.forEach((t) => {
        const key = t.tag.toUpperCase();
        if (!tagMap[key]) tagMap[key] = [];
        tagMap[key].push(t);
    });

    const configuredOrder = configuredTodoTags.map((t) => t.toUpperCase());
    const sortedTags = Object.keys(tagMap).sort((a, b) => {
        const ia = configuredOrder.indexOf(a);
        const ib = configuredOrder.indexOf(b);
        if (ia !== -1 && ib !== -1) return ia - ib;
        if (ia !== -1) return -1;
        if (ib !== -1) return 1;
        return a.localeCompare(b);
    });

    sortedTags.forEach((tag) => {
        const groupItems = tagMap[tag];
        let expanded = todoAllExpanded;
        const groupRow = makeEl('div', 'scm-group-row');

        const twistie = makeEl('span', 'twistie');
        twistie.innerHTML = expanded ? ICONS.chevronDown : ICONS.chevronRight;

        const tagIcon = makeEl('span', 'node-icon');
        tagIcon.innerHTML = getTodoTagIcon(tag);

        const titleSpan = makeEl('span', getTodoTagColorClass(tag), tag);
        const countSpan = makeEl('span', 'scm-group-count', `${groupItems.length}`);

        groupRow.append(twistie, tagIcon, titleSpan, countSpan);
        container.appendChild(groupRow);

        const groupContent = document.createElement('div');
        groupContent.style.display = expanded ? 'block' : 'none';
        container.appendChild(groupContent);

        groupRow.addEventListener('click', () => {
            expanded = !expanded;
            twistie.innerHTML = expanded ? ICONS.chevronDown : ICONS.chevronRight;
            groupContent.style.display = expanded ? 'block' : 'none';
        });

        renderTodoItemsGroup(groupItems, groupContent, 1);
    });
}

function renderTodoItemsGroup(items: TodoItem[], container: HTMLElement, baseDepth: number): void {
    const fileMap: Record<string, { path: string; todos: TodoItem[] }> = {};
    items.forEach((t) => {
        if (!fileMap[t.file]) fileMap[t.file] = { path: t.file, todos: [] };
        fileMap[t.file].todos.push(t);
    });

    if (todoViewMode === 'list') {
        Object.values(fileMap).forEach((fileObj) => {
            const parts = fileObj.path.split('/');
            const fileName = parts.pop() || fileObj.path;
            const dirPath = parts.join('/');
            renderTodoFileGroup(fileObj, fileName, dirPath, container, baseDepth);
        });
    } else {
        const tree = buildPathTree(Object.values(fileMap), (f) => f.path);
        renderTodoTreeNode(tree, container, baseDepth);
    }
}

function renderTodoFileGroup(
    fileObj: { path: string; todos: TodoItem[] },
    fileName: string,
    dirPath: string,
    container: HTMLElement,
    depth: number
): void {
    let expanded = todoAllExpanded;
    const fileRow = makeEl('div', 'tree-row');
    fileRow.style.paddingLeft = `${depth * TREE_INDENT + 4}px`;

    const twistie = makeEl('span', 'twistie');
    twistie.innerHTML = expanded ? ICONS.chevronDown : ICONS.chevronRight;

    const icon = makeEl('span', 'node-icon');
    icon.innerHTML = ICONS.file;

    const label = makeEl('span', 'node-label', fileName);
    fileRow.append(twistie, icon, label);
    if (dirPath) {
        fileRow.appendChild(makeEl('span', 'node-subpath', dirPath));
    }
    container.appendChild(fileRow);

    const itemsContainer = document.createElement('div');
    itemsContainer.style.display = expanded ? 'block' : 'none';
    container.appendChild(itemsContainer);

    fileRow.addEventListener('click', () => {
        expanded = !expanded;
        twistie.innerHTML = expanded ? ICONS.chevronDown : ICONS.chevronRight;
        itemsContainer.style.display = expanded ? 'block' : 'none';
    });

    fileObj.todos.forEach((todo) => {
        const todoRow = makeEl('div', 'tree-row');
        todoRow.style.paddingLeft = `${(depth + 1) * TREE_INDENT + 12}px`;

        const tagIcon = makeEl('span', 'node-icon');
        tagIcon.innerHTML = getTodoTagIcon(todo.tag);

        const tagText = makeEl('span', `todo-tag-text ${getTodoTagColorClass(todo.tag)}`, todo.tag);
        const desc = makeEl('span', 'todo-desc', todo.text);

        todoRow.append(tagIcon, tagText, desc);
        attachHoverTip(todoRow, `${fileObj.path}:${todo.line} — ${todo.tag}: ${todo.text}`);

        todoRow.addEventListener('click', () => {
            vscode.postMessage({ command: 'openFileAtLine', path: fileObj.path, line: todo.line });
        });

        itemsContainer.appendChild(todoRow);
    });
}

function renderTodoTreeNode(
    node: TreeNode<{ path: string; todos: TodoItem[] }>,
    container: HTMLElement,
    depth: number
): void {
    Object.values(node.children).forEach((dirNode) => {
        let expanded = todoAllExpanded;
        const dirRow = makeEl('div', 'tree-row');
        dirRow.style.paddingLeft = `${depth * TREE_INDENT + 4}px`;

        const twistie = makeEl('span', 'twistie');
        twistie.innerHTML = expanded ? ICONS.chevronDown : ICONS.chevronRight;

        const icon = makeEl('span', 'node-icon');
        icon.innerHTML = ICONS.folder;

        const label = makeEl('span', 'node-label', dirNode.name || '');

        dirRow.append(twistie, icon, label);
        container.appendChild(dirRow);

        const childContainer = document.createElement('div');
        childContainer.style.display = expanded ? 'block' : 'none';
        container.appendChild(childContainer);

        dirRow.addEventListener('click', () => {
            expanded = !expanded;
            twistie.innerHTML = expanded ? ICONS.chevronDown : ICONS.chevronRight;
            childContainer.style.display = expanded ? 'block' : 'none';
        });

        renderTodoTreeNode(dirNode, childContainer, depth + 1);
    });

    node.files.forEach((fileObj) => {
        renderTodoFileGroup(fileObj, fileObj.fileName, '', container, depth);
    });
}

// --- Controls ---
let gitFilesOpen = true;
let todoItemsOpen = true;
const cardGitToggleEl = document.getElementById('cardGit') as HTMLElement;
const gitFilesChevEl = document.getElementById('gitFilesChev') as HTMLElement;
document.getElementById('gitFilesToggle')?.addEventListener('click', () => {
    gitFilesOpen = !gitFilesOpen;
    cardGitToggleEl.hidden = !gitFilesOpen;
    gitFilesChevEl.classList.toggle('open', gitFilesOpen);
});
const cardTodoToggleEl = document.getElementById('cardTodo') as HTMLElement;
const todoItemsChevEl = document.getElementById('todoItemsChev') as HTMLElement;
document.getElementById('todoItemsToggle')?.addEventListener('click', () => {
    todoItemsOpen = !todoItemsOpen;
    cardTodoToggleEl.hidden = !todoItemsOpen;
    todoItemsChevEl.classList.toggle('open', todoItemsOpen);
});

const btnGitViewToggle = document.getElementById('btnGitViewToggle') as HTMLButtonElement;
const btnGitCollapseToggle = document.getElementById('btnGitCollapseToggle') as HTMLButtonElement;
const btnTodoViewToggle = document.getElementById('btnTodoViewToggle') as HTMLButtonElement;
const btnTodoGroupToggle = document.getElementById('btnTodoGroupToggle') as HTMLButtonElement;
const btnTodoCollapseToggle = document.getElementById('btnTodoCollapseToggle') as HTMLButtonElement;
const todoFilterInput = document.getElementById('todoFilterInput') as HTMLInputElement;

function syncButtons(): void {
    btnGitViewToggle.innerHTML = gitViewMode === 'tree' ? ICONS.listFlat : ICONS.listTree;
    btnGitViewToggle.title = gitViewMode === 'tree' ? 'View as List' : 'View as Tree';
    btnGitCollapseToggle.innerHTML = gitAllExpanded ? ICONS.collapseAll : ICONS.expandAll;
    btnGitCollapseToggle.title = gitAllExpanded ? 'Collapse All' : 'Expand All';

    btnTodoViewToggle.innerHTML = todoViewMode === 'tree' ? ICONS.listFlat : ICONS.listTree;
    btnTodoViewToggle.title = todoViewMode === 'tree' ? 'View as List' : 'View as Tree';
    btnTodoGroupToggle.innerHTML = ICONS.tagGroup;
    btnTodoGroupToggle.classList.toggle('active', todoGroupByTag);
    btnTodoCollapseToggle.innerHTML = todoAllExpanded ? ICONS.collapseAll : ICONS.expandAll;
    btnTodoCollapseToggle.title = todoAllExpanded ? 'Collapse All' : 'Expand All';
}

syncButtons();

btnGitViewToggle.addEventListener('click', () => {
    gitViewMode = gitViewMode === 'tree' ? 'list' : 'tree';
    persistViewState();
    syncButtons();
    renderGitStatus(currentGitFiles);
});

btnGitCollapseToggle.addEventListener('click', () => {
    gitAllExpanded = !gitAllExpanded;
    syncButtons();
    renderGitStatus(currentGitFiles);
});

btnTodoViewToggle.addEventListener('click', () => {
    todoViewMode = todoViewMode === 'tree' ? 'list' : 'tree';
    persistViewState();
    syncButtons();
    renderTodoTree(currentTodos);
});

btnTodoGroupToggle.addEventListener('click', () => {
    todoGroupByTag = !todoGroupByTag;
    persistViewState();
    syncButtons();
    renderTodoTree(currentTodos);
});

btnTodoCollapseToggle.addEventListener('click', () => {
    todoAllExpanded = !todoAllExpanded;
    syncButtons();
    renderTodoTree(currentTodos);
});

todoFilterInput.addEventListener('input', (e) => {
    todoFilterQuery = (e.target as HTMLInputElement).value;
    renderTodoTree(currentTodos);
});

document.getElementById('btnSignInGithub')?.addEventListener('click', () => {
    vscode.postMessage({ command: 'signInGitHub' });
});
document.getElementById('btnRefresh')?.addEventListener('click', () => {
    vscode.postMessage({ command: 'refreshDashboard' });
});
document.getElementById('btnNewFile')?.addEventListener('click', () => {
    vscode.postMessage({ command: 'newFile' });
});
document.getElementById('btnOpenFolder')?.addEventListener('click', () => {
    vscode.postMessage({ command: 'openFolder' });
});

function applySettings(settings?: DashboardSettings): void {
    if (!settings) return;
    document.documentElement.style.setProperty('--dashboard-font-size', `${settings.fontSize}px`);
    if (Array.isArray(settings.todoTags) && settings.todoTags.length > 0) {
        configuredTodoTags = settings.todoTags;
    }

    const showContrib = settings.panels.githubContributions;
    const showProjects = settings.panels.githubProjects;
    (document.getElementById('cardContrib') as HTMLElement).hidden = !showContrib;
    (document.getElementById('repoHead') as HTMLElement).hidden = !showProjects;
    (document.getElementById('repoGrid') as HTMLElement).hidden = !showProjects;
    if (!showProjects) {
        (document.getElementById('repoToggle') as HTMLButtonElement).hidden = true;
    }
    (document.getElementById('sectionGithub') as HTMLElement).hidden = !showContrib && !showProjects;
}

window.addEventListener('message', (event: MessageEvent) => {
    const message = event.data;
    if (message?.command !== 'updateDashboard') return;

    const payload = message.payload as DashboardPayload;
    if (payload.locale) {
        t = BWP_I18N.createTranslator(payload.locale);
        BWP_I18N.applyI18nToDom(document, t);
    }
    if (!hasHydratedHostState && payload.viewState) {
        hasHydratedHostState = true;
        if (payload.viewState.gitViewMode) gitViewMode = payload.viewState.gitViewMode;
        if (payload.viewState.todoViewMode) todoViewMode = payload.viewState.todoViewMode;
        if (typeof payload.viewState.todoGroupByTag === 'boolean') todoGroupByTag = payload.viewState.todoGroupByTag;
        syncButtons();
    }

    applySettings(payload.settings);
    renderPageHead(payload.githubProfile, payload.githubAuthStatus);
    renderStatusStrips(payload);

    if (payload.settings.panels.githubContributions) {
        renderContributions(
            payload.contributions,
            payload.contributionsSource,
            payload.githubAuthStatus,
            payload.githubAuthMessage
        );
    }

    if (payload.settings.panels.githubProjects) {
        renderRepos(payload.githubRepos);
    }

    const recentCard = document.getElementById('recentWorkspacesCard') as HTMLElement;
    const cardPr = document.getElementById('cardPr') as HTMLElement;
    const colGit = document.getElementById('colGit') as HTMLElement;
    const colTodo = document.getElementById('colTodo') as HTMLElement;

    if (payload.hasWorkspace) {
        recentCard.hidden = true;
        renderWorkspace(payload.workspaceOverview, payload.gitBranch);

        cardPr.hidden = !payload.settings.panels.branchesAndPrs;
        if (payload.settings.panels.branchesAndPrs) {
            renderBranches(payload.branches);
        }

        colGit.hidden = !payload.settings.panels.sourceControl;
        if (payload.settings.panels.sourceControl) {
            renderGitStatus(payload.gitFiles);
        }

        colTodo.hidden = !payload.settings.panels.todoTree;
        if (payload.settings.panels.todoTree) {
            renderTodoTree(payload.todos);
        }
    } else {
        (document.getElementById('wsCard') as HTMLElement).hidden = true;
        cardPr.hidden = true;
        colGit.hidden = true;
        colTodo.hidden = true;
        renderRecentWorkspaces(payload.recentWorkspaces);
    }
});
