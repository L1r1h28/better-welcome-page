import * as vscode from 'vscode';
import {
    BranchPrInfo,
    CiStatus,
    ContributionDay,
    ContributionWeek,
    GitHubProfile,
    GitHubRepoItem
} from './types';

export interface GitHubPrWithMeta extends BranchPrInfo {
    headRefName: string;
    author: string;
    repoNameWithOwner: string;
    isReviewRequested: boolean;
}

export interface GitHubDashboardData {
    profile: GitHubProfile | null;
    contributions: { weeks: ContributionWeek[] } | null;
    repos: GitHubRepoItem[];
    reviewRequestedCount: number;
    currentRepoPrs: GitHubPrWithMeta[];
    authStatus: 'ok' | 'unauthenticated' | 'error';
    authMessage?: string;
}

const GITHUB_SCOPES = ['read:user', 'repo'];

export function formatRelativeTime(isoDate: string): string {
    const ms = Date.now() - new Date(isoDate).getTime();
    if (!Number.isFinite(ms) || ms < 0) {
        return 'just now';
    }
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

function mapRollupState(state?: string | null): CiStatus {
    if (!state) return 'none';
    switch (state.toUpperCase()) {
        case 'SUCCESS':
            return 'pass';
        case 'FAILURE':
        case 'ERROR':
            return 'fail';
        case 'PENDING':
        case 'EXPECTED':
            return 'pending';
        default:
            return 'none';
    }
}

function computeWeeklyBuckets(commitNodes?: Array<{ committedDate: string }>): number[] {
    const buckets = new Array<number>(12).fill(0);
    if (!commitNodes || commitNodes.length === 0) {
        return buckets;
    }
    const now = Date.now();
    const weekMs = 7 * 24 * 60 * 60 * 1000;
    for (const node of commitNodes) {
        const diff = now - new Date(node.committedDate).getTime();
        if (diff >= 0 && diff < 12 * weekMs) {
            const idx = 11 - Math.floor(diff / weekMs);
            if (idx >= 0 && idx < 12) {
                buckets[idx]++;
            }
        }
    }
    return buckets;
}

function buildPrNote(ci: CiStatus, reviewDecision?: string | null, isReviewRequested?: boolean): string | undefined {
    if (isReviewRequested) return 'Review requested';
    if (ci === 'fail') return 'Checks failing';
    if (reviewDecision === 'CHANGES_REQUESTED') return 'Changes requested';
    if (reviewDecision === 'REVIEW_REQUIRED') return 'Awaiting review';
    if (reviewDecision === 'APPROVED') return 'Approved';
    return undefined;
}

export async function signInGitHubSession(): Promise<boolean> {
    try {
        const session = await vscode.authentication.getSession('github', GITHUB_SCOPES, {
            createIfNone: true
        });
        return !!session;
    } catch (err: any) {
        vscode.window.showWarningMessage(`GitHub sign-in cancelled or failed: ${err?.message ?? err}`);
        return false;
    }
}

export async function fetchGitHubDashboardData(options: {
    fetchContributions: boolean;
    fetchProjects: boolean;
    fetchPrs: boolean;
    currentRepoSlug?: string | null;
}): Promise<GitHubDashboardData> {
    let session: vscode.AuthenticationSession | undefined;
    try {
        session = await vscode.authentication.getSession('github', GITHUB_SCOPES, { silent: true });
    } catch {
        session = undefined;
    }

    if (!session) {
        return {
            profile: null,
            contributions: null,
            repos: [],
            reviewRequestedCount: 0,
            currentRepoPrs: [],
            authStatus: 'unauthenticated'
        };
    }

    const twelveWeeksAgoIso = new Date(Date.now() - 84 * 24 * 60 * 60 * 1000).toISOString();
    const [owner, repoName] = options.currentRepoSlug ? options.currentRepoSlug.split('/') : [null, null];
    const includeCurrentRepo = !!(owner && repoName && (options.fetchProjects || options.fetchPrs));

    const contribBlock = options.fetchContributions
        ? `contributionsCollection {
            contributionCalendar {
                weeks {
                    contributionDays {
                        date
                        contributionCount
                        contributionLevel
                    }
                }
            }
        }`
        : '';

    const reposBlock = options.fetchProjects
        ? `repositories(first: 15, orderBy: { field: PUSHED_AT, direction: DESC }, ownerAffiliations: [OWNER, COLLABORATOR], isArchived: false) {
            nodes {
                name
                nameWithOwner
                description
                stargazerCount
                pushedAt
                primaryLanguage { name color }
                issues(states: OPEN) { totalCount }
                pullRequests(states: OPEN) { totalCount }
                defaultBranchRef {
                    target {
                        ... on Commit {
                            statusCheckRollup { state }
                            history(since: "${twelveWeeksAgoIso}", first: 100) {
                                nodes { committedDate }
                            }
                        }
                    }
                }
            }
        }`
        : '';

    const currentRepoBlock = includeCurrentRepo
        ? `currentRepo: repository(owner: $owner, name: $repoName) {
            name
            nameWithOwner
            description
            stargazerCount
            pushedAt
            primaryLanguage { name color }
            issues(states: OPEN) { totalCount }
            pullRequests(states: OPEN, first: 30) {
                totalCount
                nodes {
                    number
                    title
                    createdAt
                    headRefName
                    author { login }
                    comments { totalCount }
                    reviewDecision
                    commits(last: 1) {
                        nodes {
                            commit {
                                statusCheckRollup { state }
                            }
                        }
                    }
                }
            }
            defaultBranchRef {
                target {
                    ... on Commit {
                        statusCheckRollup { state }
                        history(since: "${twelveWeeksAgoIso}", first: 100) {
                            nodes { committedDate }
                        }
                    }
                }
            }
        }`
        : '';

    const query = `
        query${includeCurrentRepo ? '($owner: String!, $repoName: String!)' : ''} {
            viewer {
                login
                name
                url
                avatarUrl
                ${contribBlock}
                ${reposBlock}
            }
            reviewRequests: search(query: "is:pr is:open review-requested:@me", type: ISSUE, first: 25) {
                issueCount
                nodes {
                    ... on PullRequest {
                        number
                        title
                        createdAt
                        headRefName
                        repository { nameWithOwner }
                        author { login }
                        comments { totalCount }
                        reviewDecision
                        commits(last: 1) {
                            nodes {
                                commit {
                                    statusCheckRollup { state }
                                }
                            }
                        }
                    }
                }
            }
            ${currentRepoBlock}
        }
    `;

    const res = await fetch('https://api.github.com/graphql', {
        method: 'POST',
        headers: {
            Authorization: `Bearer ${session.accessToken}`,
            'Content-Type': 'application/json',
            'User-Agent': 'VSCode-Better-Welcome-Page'
        },
        body: JSON.stringify({
            query,
            variables: includeCurrentRepo ? { owner, repoName } : undefined
        })
    });

    if (!res.ok) {
        throw new Error(`GitHub GraphQL error: ${res.status}`);
    }

    const json: any = await res.json();
    const data = json.data;
    if (!data?.viewer) {
        const errMsg = json.errors?.[0]?.message || 'Unexpected GitHub GraphQL response';
        throw new Error(errMsg);
    }

    const profile: GitHubProfile = {
        login: data.viewer.login,
        name: data.viewer.name || undefined,
        url: data.viewer.url,
        avatarUrl: data.viewer.avatarUrl || undefined
    };

    const contributions = data.viewer.contributionsCollection?.contributionCalendar?.weeks
        ? { weeks: data.viewer.contributionsCollection.contributionCalendar.weeks as ContributionWeek[] }
        : null;

    const mapRepoNode = (node: any, isCurrent: boolean): GitHubRepoItem => {
        const target = node.defaultBranchRef?.target;
        return {
            name: node.name,
            nameWithOwner: node.nameWithOwner,
            desc: node.description || 'No description provided.',
            lang: node.primaryLanguage?.name || 'Other',
            langColor: node.primaryLanguage?.color || '#858585',
            stars: node.stargazerCount ?? 0,
            issues: node.issues?.totalCount ?? 0,
            prs: node.pullRequests?.totalCount ?? 0,
            ci: mapRollupState(target?.statusCheckRollup?.state),
            pushed: node.pushedAt ? formatRelativeTime(node.pushedAt) : 'recently',
            weekly: computeWeeklyBuckets(target?.history?.nodes),
            current: isCurrent
        };
    };

    const slugLower = options.currentRepoSlug?.toLowerCase();
    let repos: GitHubRepoItem[] = [];
    if (options.fetchProjects && Array.isArray(data.viewer.repositories?.nodes)) {
        repos = data.viewer.repositories.nodes
            .filter(Boolean)
            .map((n: any) => mapRepoNode(n, !!slugLower && n.nameWithOwner?.toLowerCase() === slugLower));
    }

    if (options.fetchProjects && data.currentRepo) {
        const currentSlug = data.currentRepo.nameWithOwner?.toLowerCase();
        const existingIdx = repos.findIndex((r) => r.nameWithOwner.toLowerCase() === currentSlug);
        if (existingIdx >= 0) {
            const [item] = repos.splice(existingIdx, 1);
            item.current = true;
            repos.unshift(item);
        } else {
            repos.unshift(mapRepoNode(data.currentRepo, true));
        }
    }

    const reviewRequestedNodes: any[] = Array.isArray(data.reviewRequests?.nodes)
        ? data.reviewRequests.nodes.filter(Boolean)
        : [];
    const reviewRequestedCount: number = data.reviewRequests?.issueCount ?? reviewRequestedNodes.length;
    const reviewRequestedSet = new Set<number>(
        reviewRequestedNodes
            .filter((pr) => slugLower && pr.repository?.nameWithOwner?.toLowerCase() === slugLower)
            .map((pr) => pr.number)
    );

    const currentRepoPrs: GitHubPrWithMeta[] = [];
    if (options.fetchPrs && Array.isArray(data.currentRepo?.pullRequests?.nodes)) {
        for (const pr of data.currentRepo.pullRequests.nodes) {
            if (!pr) continue;
            const ci = mapRollupState(pr.commits?.nodes?.[0]?.commit?.statusCheckRollup?.state);
            const isReviewRequested = reviewRequestedSet.has(pr.number);
            currentRepoPrs.push({
                number: pr.number,
                title: pr.title,
                ci,
                note: buildPrNote(ci, pr.reviewDecision, isReviewRequested),
                opened: formatRelativeTime(pr.createdAt),
                comments: pr.comments?.totalCount ?? 0,
                headRefName: pr.headRefName,
                author: pr.author?.login || 'unknown',
                repoNameWithOwner: data.currentRepo.nameWithOwner,
                isReviewRequested
            });
        }
    }

    return {
        profile,
        contributions,
        repos,
        reviewRequestedCount,
        currentRepoPrs,
        authStatus: 'ok'
    };
}

export function buildLocalContributionCalendar(dateCounts: Map<string, number>): { weeks: ContributionWeek[] } {
    const weeks: ContributionWeek[] = [];
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    // Start 51 weeks + current week back from Sunday
    const endDayOfWeek = today.getDay();
    const startDate = new Date(today);
    startDate.setDate(today.getDate() - (51 * 7 + endDayOfWeek));

    const toLevel = (count: number): ContributionDay['contributionLevel'] => {
        if (count <= 0) return 'NONE';
        if (count <= 2) return 'FIRST_QUARTILE';
        if (count <= 5) return 'SECOND_QUARTILE';
        if (count <= 9) return 'THIRD_QUARTILE';
        return 'FOURTH_QUARTILE';
    };

    const cursor = new Date(startDate);
    for (let w = 0; w < 52; w++) {
        const contributionDays: ContributionDay[] = [];
        for (let d = 0; d < 7; d++) {
            if (cursor > today) break;
            const iso = `${cursor.getFullYear()}-${String(cursor.getMonth() + 1).padStart(2, '0')}-${String(cursor.getDate()).padStart(2, '0')}`;
            const count = dateCounts.get(iso) ?? 0;
            contributionDays.push({
                date: iso,
                contributionCount: count,
                contributionLevel: toLevel(count),
                localOnly: count > 0
            });
            cursor.setDate(cursor.getDate() + 1);
        }
        if (contributionDays.length > 0) {
            weeks.push({ contributionDays });
        }
    }
    return { weeks };
}

export function mergeLocalOnlyCommits(
    weeks: ContributionWeek[],
    unpushedDates: Set<string>
): ContributionWeek[] {
    if (unpushedDates.size === 0) {
        return weeks;
    }
    return weeks.map((w) => ({
        contributionDays: w.contributionDays.map((day) => {
            if (!unpushedDates.has(day.date)) {
                return day;
            }
            const nextCount = Math.max(day.contributionCount, 1);
            const nextLevel =
                day.contributionLevel === 'NONE' ? 'FIRST_QUARTILE' : day.contributionLevel;
            return {
                ...day,
                contributionCount: nextCount,
                contributionLevel: nextLevel,
                localOnly: true
            };
        })
    }));
}
