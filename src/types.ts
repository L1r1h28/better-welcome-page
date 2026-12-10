export interface ContributionDay {
    date: string;
    contributionCount: number;
    contributionLevel: 'NONE' | 'FIRST_QUARTILE' | 'SECOND_QUARTILE' | 'THIRD_QUARTILE' | 'FOURTH_QUARTILE';
    localOnly?: boolean;
}

export interface ContributionWeek {
    contributionDays: ContributionDay[];
}

export interface GitHubProfile {
    login: string;
    name?: string;
    url: string;
    avatarUrl?: string;
}

export type CiStatus = 'pass' | 'fail' | 'pending' | 'none';

export interface GitHubRepoItem {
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

export interface BranchPrInfo {
    number: number;
    title: string;
    ci: CiStatus;
    note?: string;
    opened: string;
    comments: number;
}

export interface BranchItem {
    name: string;
    current?: boolean;
    ahead: number;
    behind: number;
    review?: boolean;
    author?: string;
    pr: BranchPrInfo | null;
}

export interface WorkspaceOverview {
    name: string;
    path: string;
    commit: {
        hash: string;
        message: string;
        when: string;
    } | null;
    files: number;
    lines: number;
    editors: number;
    langs: Array<[string, number, string?]>;
    recent: Array<{
        path: string;
        when: string;
    }>;
}

export interface RecentWorkspaceItem {
    name: string;
    path: string;
    uri: string;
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

export interface GitBranchInfo {
    name: string;
    ahead: number;
    behind: number;
}

export interface DashboardSettings {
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

export interface DashboardViewState {
    gitViewMode?: 'tree' | 'list';
    todoViewMode?: 'tree' | 'list';
    todoGroupByTag?: boolean;
}

export interface DashboardPayload {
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
