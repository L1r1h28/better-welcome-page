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
declare const BWP_SYMBOLS: {
    resolveFile(fileName: string, baseUri: string): string;
    resolveFolder(folderName: string, baseUri: string): string;
    setIcon(el: HTMLElement, src: string, fallbackSvg: string): void;
} | undefined;

const SYMBOLS_BASE = document.body?.dataset?.symbolsBase || '';

function setSymbolFileIcon(el: HTMLElement, fileName: string): void {
    if (typeof BWP_SYMBOLS !== 'undefined' && SYMBOLS_BASE) {
        BWP_SYMBOLS.setIcon(el, BWP_SYMBOLS.resolveFile(fileName, SYMBOLS_BASE), ICONS.file);
    } else {
        el.innerHTML = ICONS.file;
    }
}

function setSymbolFolderIcon(el: HTMLElement, folderName: string): void {
    if (typeof BWP_SYMBOLS !== 'undefined' && SYMBOLS_BASE) {
        BWP_SYMBOLS.setIcon(el, BWP_SYMBOLS.resolveFolder(folderName, SYMBOLS_BASE), ICONS.folder);
    } else {
        el.innerHTML = ICONS.folder;
    }
}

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

interface RepoCardPrefs {
    logoText?: string;
    logoImage?: string;
    logoBg?: string;
    accentPositions?: string[];
    accentColor?: string;
    localPath?: string;
}

interface GitHubRepoItem {
    name: string;
    nameWithOwner: string;
    desc: string;
    lang: string;
    langColor: string;
    langs?: Array<[string, number, string?]>;
    stars: number;
    issues: number;
    prs: number;
    ci: CiStatus;
    pushed: string;
    weekly: number[];
    current?: boolean;
    local?: boolean;
    localPath?: string;
    branch?: string;
    localWorkspaces?: Array<{ path: string; branch: string }>;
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
    reposExpanded?: boolean;
    prOpen?: boolean;
    gitFilesOpen?: boolean;
    todoItemsOpen?: boolean;
    repoPrefs?: Record<string, RepoCardPrefs>;
    customRepos?: GitHubRepoItem[];
    hiddenRepos?: string[];
}

interface DashboardSettings {
    fontSize: number;
    language?: 'auto' | 'en' | 'zh-tw' | 'zh-cn';
    openOnStartup?: 'noWorkspace' | 'always' | 'never';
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
let reposExpanded = !!initialLocalState.reposExpanded;
let prOpen = initialLocalState.prOpen !== false;
let gitFilesOpen = initialLocalState.gitFilesOpen !== false;
let todoItemsOpen = initialLocalState.todoItemsOpen !== false;
let repoPrefs: Record<string, RepoCardPrefs> = initialLocalState.repoPrefs ? { ...initialLocalState.repoPrefs } : {};
let customRepos: GitHubRepoItem[] = Array.isArray(initialLocalState.customRepos) ? [...initialLocalState.customRepos] : [];
let hiddenRepos: string[] = Array.isArray(initialLocalState.hiddenRepos) ? [...initialLocalState.hiddenRepos] : [];
let lastGithubRepos: GitHubRepoItem[] = [];
let currentWorkspacePath = '';
let currentWorkspaceBranch = '';
let currentProfileLogin = 'you';

function persistViewState(): void {
    const state: DashboardViewState = {
        gitViewMode,
        todoViewMode,
        todoGroupByTag,
        reposExpanded,
        prOpen,
        gitFilesOpen,
        todoItemsOpen,
        repoPrefs,
        customRepos,
        hiddenRepos
    };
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
                : t('signInToViewActivity');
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

const LANG_COLORS: Record<string, string> = {
    TypeScript: '#3178c6',
    CSS: '#663399',
    HTML: '#e34c26',
    JavaScript: '#f1e05a',
    Go: '#00ADD8',
    Shell: '#89e051',
    Rust: '#dea584',
    Astro: '#ff5a03',
    Python: '#3572A5',
    Vue: '#41b883'
};

function getLangColor(name: string, idx: number, explicitColor?: string): string {
    if (explicitColor) return explicitColor;
    if (LANG_COLORS[name]) return LANG_COLORS[name];
    const shades = [70, 45, 28, 16];
    return `color-mix(in srgb, var(--text-primary) ${shades[Math.min(idx, shades.length - 1)]}%, transparent)`;
}

function getRepoLogoSvg(lang: string): string {
    const icons: Record<string, string> = {
        TypeScript: '<svg viewBox="0 0 16 16" fill="currentColor"><path d="M4.72 3.22a.75.75 0 0 1 0 1.06L2.06 6.94l2.66 2.66a.749.749 0 1 1-1.06 1.06L.47 7.47a.75.75 0 0 1 0-1.06l3.19-3.19a.75.75 0 0 1 1.06 0Zm6.56 0a.75.75 0 0 1 1.06 0l3.19 3.19a.75.75 0 0 1 0 1.06l-3.19 3.19a.749.749 0 1 1-1.06-1.06l2.66-2.66-2.66-2.66a.75.75 0 0 1 0-1.06ZM9.5 2.75a.75.75 0 0 1 .56.9l-2.5 9.5a.75.75 0 1 1-1.45-.38l2.5-9.5a.75.75 0 0 1 .89-.52Z"/></svg>',
        Go: '<svg viewBox="0 0 16 16" fill="currentColor"><path d="M0 4.75C0 3.784.784 3 1.75 3h12.5c.966 0 1.75.784 1.75 1.75v6.5A1.75 1.75 0 0 1 14.25 13H1.75A1.75 1.75 0 0 1 0 11.25v-6.5Zm1.75-.25a.25.25 0 0 0-.25.25v6.5c0 .138.112.25.25.25h12.5a.25.25 0 0 0 .25-.25v-6.5a.25.25 0 0 0-.25-.25H1.75ZM3 6.75A.75.75 0 0 1 3.75 6h3.5a.75.75 0 0 1 0 1.5h-3.5A.75.75 0 0 1 3 6.75Zm0 2.5a.75.75 0 0 1 .75-.75h5.5a.75.75 0 0 1 0 1.5h-5.5A.75.75 0 0 1 3 9.25Z"/></svg>',
        Shell: '<svg viewBox="0 0 16 16" fill="currentColor"><path d="M0 2.75C0 1.784.784 1 1.75 1h12.5c.966 0 1.75.784 1.75 1.75v10.5A1.75 1.75 0 0 1 14.25 15H1.75A1.75 1.75 0 0 1 0 13.25V2.75Zm1.75-.25a.25.25 0 0 0-.25.25v10.5c0 .138.112.25.25.25h12.5a.25.25 0 0 0 .25-.25V2.75a.25.25 0 0 0-.25-.25H1.75ZM7.25 8a.749.749 0 0 1-.22.53l-2.25 2.25a.749.749 0 1 1-1.06-1.06L5.44 8 3.72 6.28a.749.749 0 1 1 1.06-1.06l2.25 2.25c.141.14.22.331.22.53Zm1.5 1.5h3a.75.75 0 0 1 0 1.5h-3a.75.75 0 0 1 0-1.5Z"/></svg>',
        Rust: '<svg viewBox="0 0 16 16" fill="currentColor"><path d="M8 0a8 8 0 1 1 0 16A8 8 0 0 1 8 0ZM1.5 8a6.5 6.5 0 1 0 13 0 6.5 6.5 0 0 0-13 0Zm4.879-2.773L4.26 7.345a.25.25 0 0 0 0 .354l2.119 2.118a.749.749 0 1 1-1.06 1.06L3.2 8.758a1.75 1.75 0 0 1 0-2.475l2.118-2.118a.749.749 0 1 1 1.06 1.06Zm3.242 0a.749.749 0 1 1 1.06-1.06l2.119 2.118a1.75 1.75 0 0 1 0 2.475l-2.119 2.119a.749.749 0 1 1-1.06-1.06l2.118-2.119a.25.25 0 0 0 0-.354L9.621 5.227Z"/></svg>',
        Astro: '<svg viewBox="0 0 16 16" fill="currentColor"><path d="M14.064 0h.186C15.216 0 16 .784 16 1.75v.186a8.752 8.752 0 0 1-2.564 6.186l-.458.459c-.314.314-.641.616-.979.904v3.207c0 .608-.315 1.172-.833 1.49l-2.293 1.41a.75.75 0 0 1-1.142-.639v-2.852l-1.958.979a1.75 1.75 0 0 1-2.018-.327l-.567-.567a1.75 1.75 0 0 1-.327-2.018l.979-1.958H1.25a.75.75 0 0 1-.639-1.142l1.41-2.293A1.75 1.75 0 0 1 3.51 4h3.207c.288-.338.59-.665.904-.979l.459-.458A8.749 8.749 0 0 1 14.064 0Z"/></svg>',
        Python: '<svg viewBox="0 0 16 16" fill="currentColor"><path d="M7.53 1.282a.5.5 0 0 1 .94 0l.478 1.306a7.492 7.492 0 0 0 4.464 4.464l1.305.478a.5.5 0 0 1 0 .94l-1.305.478a7.492 7.492 0 0 0-4.464 4.464l-.478 1.305a.5.5 0 0 1-.94 0l-.478-1.305a7.492 7.492 0 0 0-4.464-4.464L1.282 8.47a.5.5 0 0 1 0-.94l1.306-.478a7.492 7.492 0 0 0 4.464-4.464Z"/></svg>'
    };
    return icons[lang] || '<svg viewBox="0 0 16 16" fill="currentColor"><path d="M1.75 1A1.75 1.75 0 0 0 0 2.75v10.5C0 14.216.784 15 1.75 15h12.5A1.75 1.75 0 0 0 16 13.25v-8.5A1.75 1.75 0 0 0 14.25 3H7.5a.25.25 0 0 1-.2-.1l-.9-1.2C6.07 1.26 5.55 1 5 1H1.75Z"/></svg>';
}

function closeAllRepoMenus(): void {
    document.querySelectorAll<HTMLElement>('.repo-path-menu, .repo-style-menu, .add-repo-menu').forEach((m) => {
        m.hidden = true;
    });
    document.querySelectorAll<HTMLElement>('.repo-branch-trigger, .repo-logo, .repo-style-trigger, #btnAddLocalRepo').forEach((b) => {
        b.setAttribute('aria-expanded', 'false');
    });
}
document.addEventListener('click', closeAllRepoMenus);

let pendingConfirmAction: (() => void) | null = null;
const confirmBackdrop = document.getElementById('confirmBackdrop') as HTMLElement | null;
const confirmDescEl = document.getElementById('confirmDesc') as HTMLElement | null;
function openDeleteConfirm(repoName: string, onConfirm: () => void): void {
    if (!confirmBackdrop || !confirmDescEl) return;
    pendingConfirmAction = onConfirm;
    confirmDescEl.textContent = t('removeProjectDesc', { name: repoName });
    confirmBackdrop.hidden = false;
}
function closeDeleteConfirm(): void {
    if (confirmBackdrop) confirmBackdrop.hidden = true;
    pendingConfirmAction = null;
}
document.getElementById('btnConfirmCancel')?.addEventListener('click', closeDeleteConfirm);
confirmBackdrop?.addEventListener('click', (e) => {
    if (e.target === confirmBackdrop) closeDeleteConfirm();
});
document.getElementById('btnConfirmOk')?.addEventListener('click', () => {
    const fn = pendingConfirmAction;
    closeDeleteConfirm();
    if (fn) fn();
});
document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && confirmBackdrop && !confirmBackdrop.hidden) closeDeleteConfirm();
});

(function initAddProjectMenu(): void {
    const btnAdd = document.getElementById('btnAddLocalRepo');
    const menu = document.getElementById('addRepoMenu');
    const ghForm = document.getElementById('addGhForm');
    const ghInput = document.getElementById('addGhInput') as HTMLInputElement | null;
    if (!btnAdd || !menu) return;

    const closeMenu = (): void => {
        menu.hidden = true;
        if (ghForm) ghForm.hidden = true;
        btnAdd.setAttribute('aria-expanded', 'false');
    };
    btnAdd.addEventListener('click', (e) => {
        e.stopPropagation();
        const willOpen = menu.hidden;
        closeAllRepoMenus();
        if (willOpen) {
            if (ghForm) ghForm.hidden = true;
            menu.hidden = false;
            btnAdd.setAttribute('aria-expanded', 'true');
        }
    });
    menu.addEventListener('click', (e) => e.stopPropagation());

    document.getElementById('btnAddLocalOpt')?.addEventListener('click', () => {
        closeMenu();
        vscode.postMessage({ command: 'addLocalProject' });
    });
    document.getElementById('btnAddGithubOpt')?.addEventListener('click', () => {
        if (ghForm) {
            ghForm.hidden = false;
            ghInput?.focus();
        }
    });
    document.getElementById('btnCancelAddGh')?.addEventListener('click', closeMenu);
    const submitGh = (): void => {
        const slug = (ghInput?.value || '').trim();
        if (!slug) return;
        if (ghInput) ghInput.value = '';
        closeMenu();
        vscode.postMessage({ command: 'addGithubProject', slug });
    };
    document.getElementById('btnConfirmAddGh')?.addEventListener('click', submitGh);
    ghInput?.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') submitGh();
    });
})();

function applyCardAccent(card: HTMLElement, prefs: RepoCardPrefs, styleBtn?: HTMLElement): void {
    const pos = Array.isArray(prefs.accentPositions) ? prefs.accentPositions : [];
    const color = prefs.accentColor || '#3794ff';
    const active = pos.length > 0;

    const shadows: string[] = [];
    if (pos.includes('all')) {
        card.style.borderColor = color;
        shadows.push(`inset 0 0 0 1px ${color}`);
    } else {
        card.style.borderColor = '';
        if (pos.includes('top')) shadows.push(`inset 0 3px 0 ${color}`);
        if (pos.includes('right')) shadows.push(`inset -3px 0 0 ${color}`);
        if (pos.includes('bottom')) shadows.push(`inset 0 -3px 0 ${color}`);
        if (pos.includes('left')) shadows.push(`inset 3px 0 0 ${color}`);
    }
    card.style.boxShadow = shadows.join(', ');

    const cornerMap: Record<string, [string, string]> = {
        tl: [`linear-gradient(135deg, ${color} 50%, transparent 50%)`, '0 0'],
        tr: [`linear-gradient(225deg, ${color} 50%, transparent 50%)`, '100% 0'],
        bl: [`linear-gradient(45deg, ${color} 50%, transparent 50%)`, '0 100%'],
        br: [`linear-gradient(315deg, ${color} 50%, transparent 50%)`, '100% 100%']
    };
    const bgImgs: string[] = [];
    const bgPos: string[] = [];
    const bgSizes: string[] = [];
    Object.keys(cornerMap).forEach((k) => {
        if (pos.includes(k)) {
            bgImgs.push(cornerMap[k][0]);
            bgPos.push(cornerMap[k][1]);
            bgSizes.push('28px 28px');
        }
    });
    card.style.backgroundImage = bgImgs.join(', ');
    card.style.backgroundPosition = bgPos.join(', ');
    card.style.backgroundSize = bgSizes.join(', ');
    if (styleBtn) styleBtn.classList.toggle('has-accent', active);
}

function renderRepos(repos: GitHubRepoItem[]): void {
    lastGithubRepos = repos;
    const grid = document.getElementById('repoGrid') as HTMLDivElement;
    const toggle = document.getElementById('repoToggle') as HTMLButtonElement;
    const countEl = document.getElementById('repoCount') as HTMLSpanElement;

    const hiddenSet = new Set(hiddenRepos);
    const seen = new Set<string>();
    const merged: GitHubRepoItem[] = [];
    [...customRepos, ...repos].forEach((item) => {
        const key = item.nameWithOwner || item.name;
        if (hiddenSet.has(key) || hiddenSet.has(item.name) || seen.has(key)) return;
        seen.add(key);
        merged.push(item);
    });

    grid.innerHTML = '';
    countEl.textContent = String(merged.length);

    const LIMIT = 3;
    toggle.hidden = merged.length <= LIMIT;
    toggle.textContent = reposExpanded ? t('showFewer') : t('showAllProjects', { count: merged.length });
    toggle.onclick = () => {
        reposExpanded = !reposExpanded;
        persistViewState();
        renderRepos(lastGithubRepos);
    };

    if (merged.length === 0) {
        grid.innerHTML = `<div class="stat">${t('signInProjectsEmpty')}</div>`;
        return;
    }

    const winIcon = '<svg viewBox="0 0 16 16" fill="currentColor" aria-hidden="true"><path d="M2 2.5A1.5 1.5 0 0 1 3.5 1h9A1.5 1.5 0 0 1 14 2.5v11a1.5 1.5 0 0 1-1.5 1.5h-9A1.5 1.5 0 0 1 2 13.5v-11ZM3.5 2a.5.5 0 0 0-.5.5V5h10V2.5a.5.5 0 0 0-.5-.5h-9ZM3 6v7.5a.5.5 0 0 0 .5.5h9a.5.5 0 0 0 .5-.5V6H3Z"/></svg>';
    const newWinIcon = '<svg viewBox="0 0 16 16" fill="currentColor" aria-hidden="true"><path d="M3.75 2h3.5a.75.75 0 0 1 0 1.5h-3.5a.25.25 0 0 0-.25.25v8.5c0 .138.112.25.25.25h8.5a.25.25 0 0 0 .25-.25v-3.5a.75.75 0 0 1 1.5 0v3.5A1.75 1.75 0 0 1 12.25 14h-8.5A1.75 1.75 0 0 1 2 12.25v-8.5C2 2.784 2.784 2 3.75 2Zm6.854-1h4.146a.25.25 0 0 1 .25.25v4.146a.25.25 0 0 1-.427.177L13.03 4.03 9.28 7.78a.751.751 0 0 1-1.042-.018.751.751 0 0 1-.018-1.042l3.75-3.75-1.543-1.543A.25.25 0 0 1 10.604 1Z"/></svg>';
    const folderIcon = '<svg viewBox="0 0 16 16" fill="currentColor" aria-hidden="true"><path d="M1.75 1A1.75 1.75 0 0 0 0 2.75v10.5C0 14.216.784 15 1.75 15h12.5A1.75 1.75 0 0 0 16 13.25v-8.5A1.75 1.75 0 0 0 14.25 3H7.5a.25.25 0 0 1-.2-.1l-.9-1.2C6.07 1.26 5.55 1 5 1H1.75Z"/></svg>';
    const gearSvg = '<svg viewBox="0 0 16 16" fill="currentColor" aria-hidden="true"><path d="M8 0a8.2 8.2 0 0 1 .701.031C9.444.095 9.99.645 10.162 1.4l.148.647c.08.352.326.64.656.774l.204.084c.33.136.705.098 1-.102l.554-.37a1.75 1.75 0 0 1 2.212.238l.392.392a1.75 1.75 0 0 1 .238 2.212l-.37.554c-.2.295-.238.67-.102 1l.084.204c.134.33.422.576.774.656l.647.148c.755.172 1.305.718 1.369 1.461A8.2 8.2 0 0 1 16 8c0 .236-.01.47-.031.701-.064.743-.614 1.289-1.369 1.461l-.647.148a1.02 1.02 0 0 0-.774.656l-.084.204a1.02 1.02 0 0 0 .102 1l.37.554a1.75 1.75 0 0 1-.238 2.212l-.392.392a1.75 1.75 0 0 1-2.212.238l-.554-.37a1.02 1.02 0 0 0-1 .102l-.204.084a1.02 1.02 0 0 0-.656.774l-.148.647c-.172.755-.718 1.305-1.461 1.369A8.2 8.2 0 0 1 8 16c-.236 0-.47-.01-.701-.031-.743-.064-1.289-.614-1.461-1.369l-.148-.647a1.02 1.02 0 0 0-.656-.774l-.204-.084a1.02 1.02 0 0 0-1 .102l-.554.37a1.75 1.75 0 0 1-2.212-.238l-.392-.392a1.75 1.75 0 0 1-.238-2.212l.37-.554a1.02 1.02 0 0 0 .102-1l-.084-.204a1.02 1.02 0 0 0-.774-.656l-.647-.148C.645 9.99.095 9.444.031 8.701A8.2 8.2 0 0 1 0 8c0-.236.01-.47.031-.701.064-.743.614-1.289 1.369-1.461l.647-.148a1.02 1.02 0 0 0 .774-.656l.084-.204a1.02 1.02 0 0 0-.102-1l-.37-.554a1.75 1.75 0 0 1 .238-2.212l.392-.392a1.75 1.75 0 0 1 2.212-.238l.554.37c.295.2.67.238 1 .102l.204-.084a1.02 1.02 0 0 0 .656-.774l.148-.647C6.01.645 6.556.095 7.299.031A8.2 8.2 0 0 1 8 0ZM8 5.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5Z"/></svg>';
    const trashSvg = '<svg viewBox="0 0 16 16" fill="currentColor" aria-hidden="true"><path d="M11 1.75V3h2.25a.75.75 0 0 1 0 1.5H2.75a.75.75 0 0 1 0-1.5H5V1.75C5 .784 5.784 0 6.75 0h2.5C10.216 0 11 .784 11 1.75ZM4.496 6.675l.66 6.6a.25.25 0 0 0 .249.225h5.19a.25.25 0 0 0 .249-.225l.66-6.6a.75.75 0 0 1 1.492.149l-.66 6.6A1.748 1.748 0 0 1 10.595 15h-5.19a1.75 1.75 0 0 1-1.741-1.575l-.66-6.6a.75.75 0 1 1 1.492-.15ZM6.5 1.75V3h3V1.75a.25.25 0 0 0-.25-.25h-2.5a.25.25 0 0 0-.25.25Z"/></svg>';

    const sorted = [...merged].sort((a, b) => {
        if (!!a.current !== !!b.current) return a.current ? -1 : 1;
        const aKey = a.nameWithOwner || a.name;
        const bKey = b.nameWithOwner || b.name;
        const aLocal = !!(repoPrefs[aKey]?.localPath || a.localPath || a.local || a.current);
        const bLocal = !!(repoPrefs[bKey]?.localPath || b.localPath || b.local || b.current);
        if (aLocal !== bLocal) return aLocal ? -1 : 1;
        return 0;
    });

    (reposExpanded ? sorted : sorted.slice(0, LIMIT)).forEach((r) => {
        const repoKey = r.nameWithOwner || r.name;
        const prefs: RepoCardPrefs = repoPrefs[repoKey] || (repoPrefs[repoKey] = {});
        const savePrefs = (): void => {
            repoPrefs[repoKey] = prefs;
            persistViewState();
        };

        const card = makeEl('div', `repo-card${r.current ? ' current' : ''}`);
        const header = makeEl('div', 'repo-header');
        const logo = makeEl('button', 'repo-logo') as HTMLButtonElement;
        logo.type = 'button';
        attachHoverTip(logo, 'Customize card icon & border');

        const renderLogoContent = (): void => {
            logo.innerHTML = '';
            logo.style.backgroundColor = prefs.logoBg || '';
            if (prefs.logoImage) {
                const img = document.createElement('img');
                img.src = prefs.logoImage;
                img.alt = r.name;
                img.onerror = () => {
                    logo.innerHTML = getRepoLogoSvg(r.lang);
                };
                logo.appendChild(img);
            } else if (prefs.logoText) {
                const span = makeEl(
                    'span',
                    `repo-logo-text${prefs.logoText.length > 2 ? ' short' : ''}`,
                    prefs.logoText.slice(0, 3)
                );
                logo.appendChild(span);
            } else {
                logo.innerHTML = getRepoLogoSvg(r.lang);
            }
        };
        renderLogoContent();

        const headMain = makeEl('div', 'repo-head-main');
        const top = makeEl('div', 'repo-top');
        top.appendChild(makeEl('span', 'repo-name', r.name));

        const styleWrap = makeEl('div', 'repo-style-wrap');
        const styleBtn = makeEl('button', 'repo-style-trigger') as HTMLButtonElement;
        styleBtn.type = 'button';
        styleBtn.setAttribute('aria-expanded', 'false');
        styleBtn.innerHTML = gearSvg;
        attachHoverTip(styleBtn, 'Customize card icon & border');
        applyCardAccent(card, prefs, styleBtn);

        const styleMenu = makeEl('div', 'repo-style-menu');
        styleMenu.hidden = true;
        styleMenu.onclick = (e) => e.stopPropagation();

        styleMenu.appendChild(makeEl('div', 'repo-menu-title', 'Project icon'));
        const inputRow = makeEl('div', 'repo-logo-menu-row');
        const textInput = document.createElement('input');
        textInput.type = 'text';
        textInput.className = 'filter-input';
        textInput.placeholder = 'Emoji or text (e.g. 🚀)';
        textInput.value = prefs.logoText || '';
        textInput.maxLength = 4;

        const applyBtn = makeEl('button', 'repo-btn primary', 'Save') as HTMLButtonElement;
        applyBtn.type = 'button';
        const applyTextLogo = (): void => {
            const val = textInput.value.trim();
            prefs.logoText = val || '';
            if (val) prefs.logoImage = '';
            renderLogoContent();
            savePrefs();
        };
        applyBtn.onclick = applyTextLogo;
        textInput.onkeydown = (e) => {
            if (e.key === 'Enter') applyTextLogo();
        };
        inputRow.append(textInput, applyBtn);
        styleMenu.appendChild(inputRow);

        const emojiStrip = makeEl('div', 'repo-emoji-strip');
        ['⚡', '🚀', '📦', '🛠️', '✨', '🔥'].forEach((em) => {
            const pick = makeEl('button', 'repo-emoji-pick', em) as HTMLButtonElement;
            pick.type = 'button';
            pick.onclick = () => {
                prefs.logoText = em;
                prefs.logoImage = '';
                textInput.value = em;
                renderLogoContent();
                savePrefs();
            };
            emojiStrip.appendChild(pick);
        });
        styleMenu.appendChild(emojiStrip);

        const fileInput = document.createElement('input');
        fileInput.type = 'file';
        fileInput.accept = 'image/*';
        fileInput.hidden = true;
        fileInput.onchange = () => {
            const file = fileInput.files && fileInput.files[0];
            if (!file) return;
            const reader = new FileReader();
            reader.onload = () => {
                prefs.logoImage = String(reader.result || '');
                prefs.logoText = '';
                textInput.value = '';
                renderLogoContent();
                savePrefs();
            };
            reader.readAsDataURL(file);
        };

        const actionsRow = makeEl('div', 'repo-logo-menu-actions');
        const importBtn = makeEl('button', 'repo-btn', 'Upload image…') as HTMLButtonElement;
        importBtn.type = 'button';
        importBtn.onclick = () => fileInput.click();

        const logoBgRow = makeEl('div', 'repo-color-row');
        const syncLogoBgUI = (): void => {
            logoBgRow.querySelectorAll<HTMLElement>('.repo-swatch').forEach((sw) => {
                sw.classList.toggle('active', (prefs.logoBg || '').toLowerCase() === (sw.dataset.hex || ''));
            });
        };

        const resetBtn = makeEl('button', 'repo-btn', 'Reset icon') as HTMLButtonElement;
        resetBtn.type = 'button';
        resetBtn.onclick = () => {
            prefs.logoText = '';
            prefs.logoImage = '';
            prefs.logoBg = '';
            textInput.value = '';
            syncLogoBgUI();
            renderLogoContent();
            savePrefs();
        };
        actionsRow.append(importBtn, resetBtn);

        const logoBgTitle = makeEl('div', 'repo-menu-title', 'Icon background');
        const logoBgPalette = ['', '#1f6feb', '#238636', '#8957e5', '#9e6a03', '#da3633', '#bf4b8a', '#30363d'];
        logoBgPalette.forEach((hex) => {
            const sw = makeEl('button', 'repo-swatch') as HTMLButtonElement;
            sw.type = 'button';
            sw.dataset.hex = hex.toLowerCase();
            if (hex) {
                sw.style.setProperty('--sw', hex);
            } else {
                sw.style.setProperty('--sw', 'var(--bg-primary)');
                sw.style.borderColor = 'var(--border-color)';
                sw.title = 'Default';
            }
            sw.onclick = () => {
                prefs.logoBg = hex;
                renderLogoContent();
                syncLogoBgUI();
                savePrefs();
            };
            logoBgRow.appendChild(sw);
        });
        const customLogoBg = document.createElement('input');
        customLogoBg.type = 'color';
        customLogoBg.className = 'repo-color-custom';
        customLogoBg.value = prefs.logoBg || '#1f6feb';
        customLogoBg.oninput = () => {
            prefs.logoBg = customLogoBg.value;
            renderLogoContent();
            syncLogoBgUI();
            savePrefs();
        };
        logoBgRow.appendChild(customLogoBg);

        styleMenu.append(actionsRow, logoBgTitle, logoBgRow, fileInput, makeEl('div', 'repo-menu-divider'));

        styleMenu.appendChild(makeEl('div', 'repo-menu-title', 'Edge / Corner (multi-select)'));
        const posGrid = makeEl('div', 'repo-pos-grid');
        const positions: Array<[string, string]> = [
            ['none', 'Off'], ['top', 'Top'], ['right', 'Right'], ['bottom', 'Btm'], ['left', 'Left'],
            ['all', 'All'], ['tl', '⌜ TL'], ['tr', '⌝ TR'], ['bl', '⌞ BL'], ['br', '⌟ BR']
        ];
        const posBtns = new Map<string, HTMLButtonElement>();
        const colorRow = makeEl('div', 'repo-color-row');
        const syncStyleMenuUI = (): void => {
            const cur = Array.isArray(prefs.accentPositions) ? prefs.accentPositions : [];
            posBtns.forEach((btn, pos) => {
                btn.classList.toggle('active', pos === 'none' ? cur.length === 0 : cur.includes(pos));
            });
            colorRow.querySelectorAll<HTMLElement>('.repo-swatch').forEach((sw) => {
                sw.classList.toggle('active', (prefs.accentColor || '').toLowerCase() === (sw.dataset.hex || ''));
            });
            syncLogoBgUI();
        };

        positions.forEach(([pos, label]) => {
            const btn = makeEl('button', 'repo-pos-btn', label) as HTMLButtonElement;
            btn.type = 'button';
            btn.onclick = () => {
                if (!Array.isArray(prefs.accentPositions)) prefs.accentPositions = [];
                if (pos === 'none') {
                    prefs.accentPositions = [];
                } else {
                    const idx = prefs.accentPositions.indexOf(pos);
                    if (idx >= 0) prefs.accentPositions.splice(idx, 1);
                    else prefs.accentPositions.push(pos);
                    if (!prefs.accentColor) prefs.accentColor = '#3794ff';
                }
                applyCardAccent(card, prefs, styleBtn);
                syncStyleMenuUI();
                savePrefs();
            };
            posBtns.set(pos, btn);
            posGrid.appendChild(btn);
        });
        styleMenu.appendChild(posGrid);

        styleMenu.appendChild(makeEl('div', 'repo-menu-title', 'Color'));
        const palette = ['#3794ff', '#3fb950', '#a371f7', '#d29922', '#f85149', '#db61a2', '#00add8', '#8b949e'];
        palette.forEach((hex) => {
            const sw = makeEl('button', 'repo-swatch') as HTMLButtonElement;
            sw.type = 'button';
            sw.dataset.hex = hex.toLowerCase();
            sw.style.setProperty('--sw', hex);
            sw.onclick = () => {
                prefs.accentColor = hex;
                if (!Array.isArray(prefs.accentPositions) || prefs.accentPositions.length === 0) {
                    prefs.accentPositions = ['left'];
                }
                applyCardAccent(card, prefs, styleBtn);
                syncStyleMenuUI();
                savePrefs();
            };
            colorRow.appendChild(sw);
        });
        const customColor = document.createElement('input');
        customColor.type = 'color';
        customColor.className = 'repo-color-custom';
        customColor.value = prefs.accentColor || '#3794ff';
        customColor.oninput = () => {
            prefs.accentColor = customColor.value;
            if (!Array.isArray(prefs.accentPositions) || prefs.accentPositions.length === 0) {
                prefs.accentPositions = ['left'];
            }
            applyCardAccent(card, prefs, styleBtn);
            syncStyleMenuUI();
            savePrefs();
        };
        colorRow.appendChild(customColor);
        styleMenu.appendChild(colorRow);

        const toggleStyleMenu = (e: MouseEvent): void => {
            e.stopPropagation();
            const willOpen = styleMenu.hidden;
            closeAllRepoMenus();
            if (willOpen) {
                syncStyleMenuUI();
                styleMenu.hidden = false;
                styleBtn.setAttribute('aria-expanded', 'true');
            }
        };
        logo.onclick = toggleStyleMenu;
        styleBtn.onclick = toggleStyleMenu;

        styleWrap.append(styleBtn, styleMenu);

        const deleteBtn = makeEl('button', 'repo-delete-trigger') as HTMLButtonElement;
        deleteBtn.type = 'button';
        deleteBtn.setAttribute('aria-label', `Remove ${r.name}`);
        deleteBtn.innerHTML = trashSvg;
        attachHoverTip(deleteBtn, t('removeBtn'));
        deleteBtn.onclick = (e) => {
            e.stopPropagation();
            openDeleteConfirm(r.name, () => {
                customRepos = customRepos.filter((cr) => (cr.nameWithOwner || cr.name) !== repoKey);
                if (!hiddenRepos.includes(repoKey)) hiddenRepos.push(repoKey);
                persistViewState();
                renderRepos(lastGithubRepos);
            });
        };

        top.append(styleWrap, deleteBtn);

        const effectivePath = prefs.localPath || r.localPath || (r.current ? currentWorkspacePath : '');
        const isLocal = !!effectivePath || !!r.local || !!r.current;
        const activeWs =
            isLocal && Array.isArray(r.localWorkspaces) && r.localWorkspaces.length > 0
                ? r.localWorkspaces.find((ws) => ws.path === effectivePath) || r.localWorkspaces[0]
                : null;
        const displayPath = activeWs ? activeWs.path : effectivePath;

        const pathEl = makeEl('div', `repo-path${isLocal ? '' : ' unlinked'}`, isLocal ? displayPath : 'Not linked locally');
        if (isLocal && displayPath) {
            attachHoverTip(pathEl, displayPath);
        }
        headMain.append(top, pathEl);
        header.append(logo, headMain);

        const meta = makeEl('div', 'repo-meta');
        meta.append(makeEl('span', '', `★ ${r.stars}`));
        if (r.issues) meta.appendChild(makeEl('span', '', `${r.issues} issues`));
        if (r.prs) meta.appendChild(makeEl('span', '', `${r.prs} PRs`));

        const foot = makeEl('div', 'repo-foot');
        foot.appendChild(makeEl('span', '', t('pushedWhen', { when: r.pushed })));
        if (r.current) {
            foot.appendChild(makeEl('span', 'repo-badge', t('currentWorkspaceBadge')));
        }

        const actionBar = makeEl('div', 'repo-action-bar');
        if (isLocal && displayPath) {
            const thisWinBtn = makeEl('button', 'repo-btn primary') as HTMLButtonElement;
            thisWinBtn.type = 'button';
            thisWinBtn.innerHTML = winIcon;
            thisWinBtn.appendChild(document.createTextNode('This window'));
            thisWinBtn.disabled = !!r.current;
            thisWinBtn.onclick = () => {
                vscode.postMessage({ command: 'openRepoInWindow', path: displayPath, newWindow: false });
            };

            const newWinBtn = makeEl('button', 'repo-btn') as HTMLButtonElement;
            newWinBtn.type = 'button';
            newWinBtn.innerHTML = newWinIcon;
            newWinBtn.appendChild(document.createTextNode('New window'));
            newWinBtn.onclick = () => {
                vscode.postMessage({ command: 'openRepoInWindow', path: displayPath, newWindow: true });
            };

            actionBar.append(thisWinBtn, newWinBtn);

            if (r.localWorkspaces && r.localWorkspaces.length > 1 && activeWs) {
                const wrap = makeEl('div', 'repo-branch-wrap');
                const branchBtn = makeEl('button', 'repo-branch-trigger') as HTMLButtonElement;
                branchBtn.type = 'button';
                branchBtn.setAttribute('aria-expanded', 'false');
                branchBtn.innerHTML = ICONS.branch;
                branchBtn.append(
                    makeEl('span', 'repo-branch-label', activeWs.branch),
                    makeEl('span', 'repo-path-caret', '▴')
                );

                const menu = makeEl('div', 'repo-path-menu');
                menu.hidden = true;
                menu.onclick = (e) => e.stopPropagation();
                menu.appendChild(makeEl('div', 'repo-menu-title', 'Local folders'));
                r.localWorkspaces.forEach((ws) => {
                    const isActive = ws.path === displayPath;
                    const opt = makeEl('button', `repo-path-option${isActive ? ' active' : ''}`) as HTMLButtonElement;
                    opt.type = 'button';
                    opt.append(
                        makeEl('span', 'repo-path-check', '✓'),
                        makeEl('span', 'repo-path-option-path', ws.path),
                        makeEl('span', 'repo-path-branch', ws.branch)
                    );
                    opt.onclick = (e) => {
                        e.stopPropagation();
                        prefs.localPath = ws.path;
                        savePrefs();
                        menu.hidden = true;
                        branchBtn.setAttribute('aria-expanded', 'false');
                        renderRepos(repos);
                    };
                    menu.appendChild(opt);
                });

                branchBtn.onclick = (e) => {
                    e.stopPropagation();
                    const willOpen = menu.hidden;
                    closeAllRepoMenus();
                    if (willOpen) {
                        menu.hidden = false;
                        branchBtn.setAttribute('aria-expanded', 'true');
                    }
                };
                wrap.append(branchBtn, menu);
                actionBar.appendChild(wrap);
            } else {
                const branchName = activeWs ? activeWs.branch : r.branch || (r.current && currentWorkspaceBranch) || 'main';
                const wrap = makeEl('div', 'repo-branch-wrap');
                const branchStatic = makeEl('span', 'repo-branch-static');
                branchStatic.innerHTML = ICONS.branch;
                branchStatic.appendChild(makeEl('span', 'repo-branch-label', branchName));
                wrap.appendChild(branchStatic);
                actionBar.appendChild(wrap);
            }
        } else {
            const linkBtn = makeEl('button', 'repo-btn') as HTMLButtonElement;
            linkBtn.type = 'button';
            linkBtn.innerHTML = folderIcon;
            linkBtn.appendChild(document.createTextNode('Set path…'));
            linkBtn.onclick = () => {
                vscode.postMessage({ command: 'pickRepoPath', repoKey });
            };
            actionBar.appendChild(linkBtn);
        }

        const repoLangs = Array.isArray(r.langs) && r.langs.length ? r.langs : [[r.lang || 'Other', 100, r.langColor]];
        const langLegend = makeEl('div', 'repo-lang-legend');
        const langBar = makeEl('div', 'repo-lang-bar');
        repoLangs.forEach(([name, pct, c], idx) => {
            const color = getLangColor(String(name), idx, c as string | undefined);
            const seg = document.createElement('i');
            seg.style.flex = `${pct} 0 0`;
            seg.style.setProperty('--c', color);
            langBar.appendChild(seg);

            const item = makeEl('span');
            const sw = document.createElement('i');
            sw.style.setProperty('--c', color);
            item.append(sw, `${name} ${pct}%`);
            langLegend.appendChild(item);
        });
        const langTip = repoLangs.map(([name, pct]) => `${name} ${pct}%`).join(' · ');
        attachHoverTip(langLegend, langTip);
        attachHoverTip(langBar, langTip);

        const bottom = makeEl('div', 'repo-bottom');
        bottom.append(langLegend, langBar, actionBar);

        card.append(header, meta, foot, bottom);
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
        commit.append(makeEl('div', 'ws-commit-sub', t('noCommitsYet')));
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
        recent.appendChild(makeEl('div', 'stat', t('noRecentFiles')));
        return;
    }
    ws.recent.forEach((r) => {
        const slash = r.path.lastIndexOf('/');
        const row = makeEl('div', 'recent-row');
        const name = slash >= 0 ? r.path.slice(slash + 1) : r.path;
        const dir = slash >= 0 ? r.path.slice(0, slash) : '';
        const rIcon = makeEl('span', 'recent-icon');
        setSymbolFileIcon(rIcon, name);
        row.append(
            rIcon,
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
        list.appendChild(makeEl('div', 'stat', t('noRecentWorkspaces')));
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
        persistViewState();
        renderBranches(branches);
    };

    if (branches.length === 0) {
        list.innerHTML = `<div class="stat" style="padding: 12px 14px;">${t('noBranchesOrPrs')}</div>`;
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
    const summaryEl = document.getElementById('gitSummary') as HTMLDivElement | null;
    if (summaryEl) {
        summaryEl.innerHTML = '';
        if (currentGitFiles.length > 0) {
            let totalAdd = 0;
            let totalDel = 0;
            currentGitFiles.forEach((f) => {
                totalAdd += f.additions || 0;
                totalDel += f.deletions || 0;
            });
            summaryEl.hidden = false;
            summaryEl.appendChild(makeEl('span', '', t('changedFilesSub', { count: currentGitFiles.length })));
            if (totalAdd > 0 || totalDel > 0) {
                const stats = makeEl('span', 'diff-stats');
                if (totalAdd > 0) stats.appendChild(makeEl('span', 'diff-add', `+${totalAdd}`));
                if (totalDel > 0) stats.appendChild(makeEl('span', 'diff-del', `-${totalDel}`));
                summaryEl.appendChild(stats);
            }
        } else {
            summaryEl.hidden = true;
        }
    }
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
        setSymbolFolderIcon(icon, dirNode.name || '');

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
    setSymbolFileIcon(icon, fileName);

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
    const q = todoFilterQuery.trim().toLowerCase();
    const filtered = q
        ? currentTodos.filter(
              (t) =>
                  t.tag.toLowerCase().includes(q) ||
                  t.text.toLowerCase().includes(q) ||
                  t.file.toLowerCase().includes(q)
          )
        : currentTodos;

    const todoSummaryEl = document.getElementById('todoSummary') as HTMLDivElement | null;
    const configuredOrder = configuredTodoTags.map((tag) => tag.toUpperCase());
    if (todoSummaryEl) {
        todoSummaryEl.innerHTML = '';
        if (filtered.length > 0) {
            const counts: Record<string, number> = {};
            filtered.forEach((item) => {
                const key = item.tag.toUpperCase();
                counts[key] = (counts[key] || 0) + 1;
            });
            const orderedTags = Object.keys(counts).sort((a, b) => {
                const ia = configuredOrder.indexOf(a);
                const ib = configuredOrder.indexOf(b);
                if (ia !== -1 && ib !== -1) return ia - ib;
                if (ia !== -1) return -1;
                if (ib !== -1) return 1;
                return a.localeCompare(b);
            });
            orderedTags.forEach((tag) => {
                const chip = makeEl('span', 'todo-summary-chip');
                chip.append(
                    makeEl('span', `todo-tag-text ${getTodoTagColorClass(tag)}`, tag),
                    makeEl('span', '', String(counts[tag]))
                );
                todoSummaryEl.appendChild(chip);
            });
            todoSummaryEl.hidden = false;
        } else {
            todoSummaryEl.hidden = true;
        }
    }

    const container = document.getElementById('todoTreeContainer') as HTMLDivElement;
    container.innerHTML = '';

    if (filtered.length === 0) {
        container.innerHTML = `<div style="color: var(--text-secondary); padding: 4px 8px;">${
            q ? t('noTodosMatch') : t('noTodosFound')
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

        const titleSpan = makeEl('span', getTodoTagColorClass(tag), tag);
        const countSpan = makeEl('span', 'scm-group-count', `${groupItems.length}`);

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
    setSymbolFileIcon(icon, fileName);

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

        const tagText = makeEl('span', `todo-tag-text ${getTodoTagColorClass(todo.tag)}`, todo.tag);
        const desc = makeEl('span', 'todo-desc', todo.text);

        todoRow.append(tagText, desc);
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
        setSymbolFolderIcon(icon, dirNode.name || '');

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
const cardGitToggleEl = document.getElementById('cardGit') as HTMLElement;
const gitFilesChevEl = document.getElementById('gitFilesChev') as HTMLElement;
const cardTodoToggleEl = document.getElementById('cardTodo') as HTMLElement;
const todoItemsChevEl = document.getElementById('todoItemsChev') as HTMLElement;
function syncPanelCollapseUI(): void {
    cardGitToggleEl.hidden = !gitFilesOpen;
    gitFilesChevEl.classList.toggle('open', gitFilesOpen);
    cardTodoToggleEl.hidden = !todoItemsOpen;
    todoItemsChevEl.classList.toggle('open', todoItemsOpen);
}
document.getElementById('gitFilesToggle')?.addEventListener('click', () => {
    gitFilesOpen = !gitFilesOpen;
    syncPanelCollapseUI();
    persistViewState();
});
document.getElementById('todoItemsToggle')?.addEventListener('click', () => {
    todoItemsOpen = !todoItemsOpen;
    syncPanelCollapseUI();
    persistViewState();
});
syncPanelCollapseUI();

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

let currentFontSize = 13;

function syncSettingsMenu(settings?: DashboardSettings): void {
    if (!settings) return;
    currentFontSize = settings.fontSize;
    const fontSizeVal = document.getElementById('fontSizeVal');
    if (fontSizeVal) fontSizeVal.textContent = `${settings.fontSize}px`;

    const lang = settings.language || 'auto';
    document.querySelectorAll<HTMLElement>('#langSeg [data-lang]').forEach((btn) => {
        btn.classList.toggle('active', btn.dataset.lang === lang);
    });

    const startup = settings.openOnStartup || 'noWorkspace';
    document.querySelectorAll<HTMLElement>('#startupSeg [data-startup]').forEach((btn) => {
        btn.classList.toggle('active', btn.dataset.startup === startup);
    });

    const panelMap: Record<string, boolean> = {
        githubContributions: settings.panels.githubContributions,
        githubProjects: settings.panels.githubProjects,
        branchesAndPrs: settings.panels.branchesAndPrs,
        sourceControl: settings.panels.sourceControl,
        todoTree: settings.panels.todoTree
    };
    document.querySelectorAll<HTMLElement>('#settingsMenu [data-panel-toggle]').forEach((btn) => {
        const key = btn.dataset.panelToggle || '';
        if (key in panelMap) btn.classList.toggle('active', panelMap[key]);
    });
}

(function initSettingsPopover(): void {
    const btnSettings = document.getElementById('btnSettings');
    const settingsMenu = document.getElementById('settingsMenu');
    if (!btnSettings || !settingsMenu) return;

    const closeSettings = (): void => {
        settingsMenu.hidden = true;
        btnSettings.setAttribute('aria-expanded', 'false');
    };
    btnSettings.addEventListener('click', (e) => {
        e.stopPropagation();
        const willOpen = settingsMenu.hidden;
        settingsMenu.hidden = !willOpen;
        btnSettings.setAttribute('aria-expanded', String(willOpen));
    });
    settingsMenu.addEventListener('click', (e) => e.stopPropagation());
    document.addEventListener('click', closeSettings);
    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') closeSettings();
    });

    document.querySelectorAll<HTMLElement>('#langSeg [data-lang]').forEach((btn) => {
        btn.addEventListener('click', () => {
            const lang = btn.dataset.lang || 'auto';
            document.querySelectorAll<HTMLElement>('#langSeg [data-lang]').forEach((b) => {
                b.classList.toggle('active', b === btn);
            });
            vscode.postMessage({ command: 'updateSetting', key: 'language', value: lang });
        });
    });

    const updateFontSize = (next: number): void => {
        currentFontSize = Math.min(24, Math.max(10, next));
        document.documentElement.style.setProperty('--dashboard-font-size', `${currentFontSize}px`);
        const fontSizeVal = document.getElementById('fontSizeVal');
        if (fontSizeVal) fontSizeVal.textContent = `${currentFontSize}px`;
        vscode.postMessage({ command: 'updateSetting', key: 'fontSize', value: currentFontSize });
    };
    document.getElementById('btnFontDec')?.addEventListener('click', () => updateFontSize(currentFontSize - 1));
    document.getElementById('btnFontInc')?.addEventListener('click', () => updateFontSize(currentFontSize + 1));

    document.querySelectorAll<HTMLElement>('#startupSeg [data-startup]').forEach((btn) => {
        btn.addEventListener('click', () => {
            const val = btn.dataset.startup || 'noWorkspace';
            document.querySelectorAll<HTMLElement>('#startupSeg [data-startup]').forEach((b) => {
                b.classList.toggle('active', b === btn);
            });
            vscode.postMessage({ command: 'updateSetting', key: 'openOnStartup', value: val });
        });
    });

    settingsMenu.querySelectorAll<HTMLElement>('[data-panel-toggle]').forEach((btn) => {
        btn.addEventListener('click', () => {
            const key = btn.dataset.panelToggle;
            if (!key) return;
            const next = !btn.classList.contains('active');
            btn.classList.toggle('active', next);
            vscode.postMessage({ command: 'updateSetting', key: `panels.${key}`, value: next });
        });
    });

    document.getElementById('btnOpenVscodeSettings')?.addEventListener('click', () => {
        closeSettings();
        vscode.postMessage({ command: 'openVscodeSettings' });
    });
})();

function applySettings(settings?: DashboardSettings): void {
    if (!settings) return;
    document.documentElement.style.setProperty('--dashboard-font-size', `${settings.fontSize}px`);
    syncSettingsMenu(settings);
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
        if (typeof payload.viewState.reposExpanded === 'boolean') reposExpanded = payload.viewState.reposExpanded;
        if (typeof payload.viewState.prOpen === 'boolean') prOpen = payload.viewState.prOpen;
        if (typeof payload.viewState.gitFilesOpen === 'boolean') gitFilesOpen = payload.viewState.gitFilesOpen;
        if (typeof payload.viewState.todoItemsOpen === 'boolean') todoItemsOpen = payload.viewState.todoItemsOpen;
        syncButtons();
        syncPanelCollapseUI();
    }
    if (payload.viewState?.repoPrefs) repoPrefs = { ...payload.viewState.repoPrefs };
    if (Array.isArray(payload.viewState?.customRepos)) customRepos = [...payload.viewState.customRepos];
    if (Array.isArray(payload.viewState?.hiddenRepos)) hiddenRepos = [...payload.viewState.hiddenRepos];
    currentWorkspacePath = payload.workspaceOverview?.path || '';
    currentWorkspaceBranch = payload.gitBranch?.name || '';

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
