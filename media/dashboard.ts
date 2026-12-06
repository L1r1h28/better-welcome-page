interface VsCodeApi {
    postMessage(message: unknown): void;
    getState(): unknown;
    setState(newState: unknown): void;
}

declare function acquireVsCodeApi(): VsCodeApi;

interface ContributionDay {
    date: string;
    contributionCount: number;
    contributionLevel: 'NONE' | 'FIRST_QUARTILE' | 'SECOND_QUARTILE' | 'THIRD_QUARTILE' | 'FOURTH_QUARTILE';
}

interface ContributionWeek {
    contributionDays: ContributionDay[];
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
        sourceControl: boolean;
        todoTree: boolean;
    };
    todoTags: string[];
}

interface TreeNode<T> {
    name?: string;
    children: Record<string, TreeNode<T>>;
    files: Array<T & { fileName: string }>;
}

const vscode = acquireVsCodeApi();
const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const tooltip = document.getElementById('tooltip') as HTMLDivElement;

function showTooltip(target: HTMLElement, text: string): void {
    tooltip.textContent = text;
    tooltip.style.opacity = '1';
    const rect = target.getBoundingClientRect();
    const tipWidth = tooltip.offsetWidth;
    const tipHeight = tooltip.offsetHeight;
    let left = rect.left + rect.width / 2 - tipWidth / 2;
    left = Math.max(8, Math.min(window.innerWidth - tipWidth - 8, left));
    let top = rect.top - tipHeight - 6;
    if (top < 8) {
        top = rect.bottom + 6;
    }
    tooltip.style.left = `${left}px`;
    tooltip.style.top = `${top}px`;
}

function hideTooltip(): void {
    tooltip.style.opacity = '0';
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

function persistViewState(): void {
    const state: DashboardViewState = {
        gitViewMode,
        todoViewMode,
        todoGroupByTag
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
    file: `<svg width="14" height="14" viewBox="0 0 16 16" fill="#858585"><path d="M13.71 4.29l-3-3L10 1H4L3 2v12l1 1h9l1-1V5l-.29-.71zM13 14H4V2h5v4h4v8zm-3-9V2l3 3h-3z"/></svg>`,
    todo: `<svg width="13" height="13" viewBox="0 0 16 16" fill="#cca700"><path d="M8 1a7 7 0 1 0 0 14A7 7 0 0 0 8 1zm0 13A6 6 0 1 1 8 2a6 6 0 0 1 0 12zm3.36-8.65l.7.71-4.71 4.71-2.71-2.71.71-.7 2 2 4.01-4.01z"/></svg>`,
    fixme: `<svg width="13" height="13" viewBox="0 0 16 16" fill="#f14c4c"><path d="M8 1a7 7 0 1 0 0 14A7 7 0 0 0 8 1zm0 13A6 6 0 1 1 8 2a6 6 0 0 1 0 12zm-.5-9h1v4h-1V5zm0 5h1v1h-1v-1z"/></svg>`,
    note: `<svg width="13" height="13" viewBox="0 0 16 16" fill="#3794ff"><path d="M8 1a7 7 0 1 0 0 14A7 7 0 0 0 8 1zm0 13A6 6 0 1 1 8 2a6 6 0 0 1 0 12zm-.5-7h1v4h-1V7zm0-2h1v1h-1V5z"/></svg>`,
    tagDefault: `<svg width="13" height="13" viewBox="0 0 16 16" fill="#b180d7"><path d="M8 1a7 7 0 1 0 0 14A7 7 0 0 0 8 1zm0 13A6 6 0 1 1 8 2a6 6 0 0 1 0 12zm-1-9h2v6H7V5z"/></svg>`
};

function getTodoTagIcon(tag: string): string {
    const upper = tag.toUpperCase();
    if (upper === 'FIXME' || upper === 'BUG') {
        return ICONS.fixme;
    }
    if (upper === 'NOTE') {
        return ICONS.note;
    }
    if (upper === 'TODO') {
        return ICONS.todo;
    }
    return ICONS.tagDefault;
}

function getTodoTagColorClass(tag: string): string {
    const upper = tag.toUpperCase();
    if (upper === 'FIXME' || upper === 'BUG') {
        return 'tag-color-FIXME';
    }
    if (upper === 'NOTE') {
        return 'tag-color-NOTE';
    }
    if (upper === 'TODO') {
        return 'tag-color-TODO';
    }
    return 'tag-color-CUSTOM';
}

function renderContributions(
    data: { weeks: ContributionWeek[] } | null,
    authStatus?: 'ok' | 'unauthenticated' | 'error',
    authMessage?: string
): void {
    const gridContainer = document.getElementById('gridContainer') as HTMLDivElement;
    const monthsRow = document.getElementById('monthsRow') as HTMLDivElement;
    const summaryEl = document.getElementById('contribSummary') as HTMLSpanElement;

    gridContainer.innerHTML = '';
    monthsRow.innerHTML = '';

    if (!data || !data.weeks) {
        summaryEl.innerHTML = '';
        if (authStatus === 'error' && authMessage) {
            summaryEl.textContent = `Failed to load GitHub contributions: ${authMessage}`;
        } else {
            const msg = document.createElement('span');
            msg.textContent = 'Authorize GitHub in VS Code to view contributions ';
            const btn = document.createElement('button');
            btn.className = 'btn';
            btn.textContent = 'Connect GitHub';
            btn.style.marginLeft = '6px';
            btn.addEventListener('click', () => {
                vscode.postMessage({ command: 'signInGitHub' });
            });
            summaryEl.append(msg, btn);
        }
        return;
    }

    let totalContributions = 0;
    let lastMonth = -1;

    data.weeks.forEach((week, weekIndex) => {
        const firstDay = week.contributionDays[0];
        if (firstDay) {
            const monthIndex = new Date(`${firstDay.date}T00:00:00`).getMonth();
            if (monthIndex !== lastMonth) {
                const label = document.createElement('span');
                label.className = 'month-label';
                label.textContent = MONTH_NAMES[monthIndex];
                label.style.left = `${weekIndex * 13}px`;
                monthsRow.appendChild(label);
                lastMonth = monthIndex;
            }
        }

        week.contributionDays.forEach((day) => {
            totalContributions += day.contributionCount;
            const cell = document.createElement('div');
            cell.className = `day-cell level-${day.contributionLevel}`;

            const labelText = `${day.contributionCount} contribution${day.contributionCount === 1 ? '' : 's'} on ${day.date}`;
            cell.addEventListener('mouseenter', (e: MouseEvent) => {
                tooltip.textContent = labelText;
                tooltip.style.opacity = '1';
                const target = e.target as HTMLElement;
                const rect = target.getBoundingClientRect();
                tooltip.style.left = `${rect.left + rect.width / 2 - tooltip.offsetWidth / 2}px`;
                tooltip.style.top = `${rect.top - tooltip.offsetHeight - 6}px`;
            });
            cell.addEventListener('mouseleave', () => {
                tooltip.style.opacity = '0';
            });

            gridContainer.appendChild(cell);
        });
    });

    summaryEl.textContent = `${totalContributions} contributions in the last year`;
}

const TREE_INDENT = 8; // Matches VS Code default workbench.tree.indent (8px)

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

function renderGitBranch(branch: GitBranchInfo | null): void {
    const badge = document.getElementById('gitBranchBadge');
    if (!badge) {
        return;
    }
    if (!branch) {
        badge.style.display = 'none';
        return;
    }

    badge.style.display = 'inline-flex';
    badge.innerHTML = '';

    const icon = document.createElement('span');
    icon.style.display = 'inline-flex';
    icon.innerHTML = ICONS.branch;

    const nameSpan = document.createElement('span');
    nameSpan.textContent = branch.name;

    badge.append(icon, nameSpan);

    if (branch.ahead > 0 || branch.behind > 0) {
        const syncSpan = document.createElement('span');
        syncSpan.className = 'branch-sync';
        const parts: string[] = [];
        if (branch.ahead > 0) {
            parts.push(`↑${branch.ahead}`);
        }
        if (branch.behind > 0) {
            parts.push(`↓${branch.behind}`);
        }
        syncSpan.textContent = parts.join(' ');
        badge.appendChild(syncSpan);
    }
}

function renderGitStatus(files: GitFileItem[]): void {
    currentGitFiles = files || [];
    const container = document.getElementById('gitStatusContainer') as HTMLDivElement;
    container.innerHTML = '';

    if (currentGitFiles.length === 0) {
        container.innerHTML = '<div style="color: var(--text-secondary); padding: 4px 8px;">No changes detected</div>';
        return;
    }

    const stagedFiles = currentGitFiles.filter((f) => f.staged);
    const unstagedFiles = currentGitFiles.filter((f) => !f.staged);

    if (stagedFiles.length > 0) {
        renderScmParentGroup('Staged Changes', stagedFiles, container);
    }
    if (unstagedFiles.length > 0) {
        renderScmParentGroup('Changes', unstagedFiles, container);
    }
}

function renderScmParentGroup(groupTitle: string, groupFiles: GitFileItem[], container: HTMLElement): void {
    let expanded = gitAllExpanded;

    const groupRow = document.createElement('div');
    groupRow.className = 'scm-group-row';

    const twistie = document.createElement('span');
    twistie.className = 'twistie';
    twistie.innerHTML = expanded ? ICONS.chevronDown : ICONS.chevronRight;

    const titleSpan = document.createElement('span');
    titleSpan.textContent = groupTitle;

    const countSpan = document.createElement('span');
    countSpan.className = 'scm-group-count';
    countSpan.textContent = `${groupFiles.length}`;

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
        const dirRow = document.createElement('div');
        dirRow.className = 'tree-row';
        dirRow.style.paddingLeft = `${depth * TREE_INDENT + 4}px`;

        const twistie = document.createElement('span');
        twistie.className = 'twistie';
        twistie.innerHTML = expanded ? ICONS.chevronDown : ICONS.chevronRight;

        const icon = document.createElement('span');
        icon.className = 'node-icon';
        icon.innerHTML = ICONS.folder;

        const label = document.createElement('span');
        label.className = 'node-label';
        label.textContent = dirNode.name || '';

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
    const row = document.createElement('div');
    row.className = 'tree-row';
    row.style.paddingLeft = `${depth * TREE_INDENT + (gitViewMode === 'list' ? 6 : 16)}px`;

    const icon = document.createElement('span');
    icon.className = 'node-icon';
    icon.innerHTML = ICONS.file;

    const label = document.createElement('span');
    label.className = `node-label file-color-${file.status}`;
    label.textContent = fileName;

    row.append(icon, label);

    if (dirPath) {
        const sub = document.createElement('span');
        sub.className = 'node-subpath';
        sub.textContent = dirPath;
        row.appendChild(sub);
    }

    const rightBox = document.createElement('div');
    rightBox.className = 'row-right';

    const actionsBox = document.createElement('div');
    actionsBox.className = 'row-actions';

    const openFileBtn = document.createElement('button');
    openFileBtn.className = 'row-action-btn';
    openFileBtn.innerHTML = ICONS.openFile;
    openFileBtn.title = 'Open File';
    openFileBtn.addEventListener('click', (e: MouseEvent) => {
        e.stopPropagation();
        vscode.postMessage({ command: 'openFile', path: file.path });
    });
    actionsBox.appendChild(openFileBtn);
    rightBox.appendChild(actionsBox);

    if (file.additions > 0 || file.deletions > 0) {
        const diffEl = document.createElement('span');
        diffEl.className = 'diff-stats';
        if (file.additions > 0) {
            const addSpan = document.createElement('span');
            addSpan.className = 'diff-add';
            addSpan.textContent = `+${file.additions}`;
            diffEl.appendChild(addSpan);
        }
        if (file.deletions > 0) {
            const delSpan = document.createElement('span');
            delSpan.className = 'diff-del';
            delSpan.textContent = `-${file.deletions}`;
            diffEl.appendChild(delSpan);
        }
        rightBox.appendChild(diffEl);
    }

    const statusLetter = document.createElement('span');
    statusLetter.className = `git-letter status-${file.status}`;
    statusLetter.textContent = file.status;
    rightBox.appendChild(statusLetter);

    row.appendChild(rightBox);

    row.addEventListener('click', () => {
        vscode.postMessage({ command: 'openDiff', path: file.path, staged: file.staged });
    });

    return row;
}

interface GroupedTodoFile {
    path: string;
    todos: TodoItem[];
}

function renderTodoItemsGroup(items: TodoItem[], container: HTMLElement, baseDepth: number): void {
    const fileMap: Record<string, GroupedTodoFile> = {};
    items.forEach((t) => {
        if (!fileMap[t.file]) {
            fileMap[t.file] = { path: t.file, todos: [] };
        }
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

function renderTodoTree(todos: TodoItem[]): void {
    currentTodos = todos || [];
    const container = document.getElementById('todoTreeContainer') as HTMLDivElement;
    container.innerHTML = '';

    const q = todoFilterQuery.trim().toLowerCase();
    const filtered = q
        ? currentTodos.filter((t) =>
              t.tag.toLowerCase().includes(q) ||
              t.text.toLowerCase().includes(q) ||
              t.file.toLowerCase().includes(q)
          )
        : currentTodos;

    if (filtered.length === 0) {
        container.innerHTML = `<div style="color: var(--text-secondary); padding: 4px 8px;">${
            q ? 'No matching TODO comments' : 'No TODO comments found'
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
        if (!tagMap[key]) {
            tagMap[key] = [];
        }
        tagMap[key].push(t);
    });

    const tagOrder = configuredTodoTags.map((t) => t.toUpperCase());
    const sortedTags = Object.keys(tagMap).sort((a, b) => {
        const idxA = tagOrder.indexOf(a);
        const idxB = tagOrder.indexOf(b);
        if (idxA !== -1 && idxB !== -1) {
            return idxA - idxB;
        }
        if (idxA !== -1) {
            return -1;
        }
        if (idxB !== -1) {
            return 1;
        }
        return a.localeCompare(b);
    });

    sortedTags.forEach((tag) => {
        const groupItems = tagMap[tag];
        let expanded = todoAllExpanded;

        const groupRow = document.createElement('div');
        groupRow.className = 'scm-group-row';

        const twistie = document.createElement('span');
        twistie.className = 'twistie';
        twistie.innerHTML = expanded ? ICONS.chevronDown : ICONS.chevronRight;

        const tagIcon = document.createElement('span');
        tagIcon.className = 'node-icon';
        tagIcon.innerHTML = getTodoTagIcon(tag);

        const titleSpan = document.createElement('span');
        titleSpan.className = getTodoTagColorClass(tag);
        titleSpan.textContent = tag;

        const countSpan = document.createElement('span');
        countSpan.className = 'scm-group-count';
        countSpan.textContent = `${groupItems.length}`;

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

function renderTodoFileGroup(
    fileObj: GroupedTodoFile,
    fileName: string,
    dirPath: string,
    container: HTMLElement,
    depth: number
): void {
    let expanded = todoAllExpanded;
    const fileRow = document.createElement('div');
    fileRow.className = 'tree-row';
    fileRow.style.paddingLeft = `${depth * TREE_INDENT + 4}px`;

    const twistie = document.createElement('span');
    twistie.className = 'twistie';
    twistie.innerHTML = expanded ? ICONS.chevronDown : ICONS.chevronRight;

    const icon = document.createElement('span');
    icon.className = 'node-icon';
    icon.innerHTML = ICONS.file;

    const label = document.createElement('span');
    label.className = 'node-label';
    label.textContent = fileName;

    fileRow.append(twistie, icon, label);

    if (dirPath) {
        const sub = document.createElement('span');
        sub.className = 'node-subpath';
        sub.textContent = dirPath;
        fileRow.appendChild(sub);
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
        const todoRow = document.createElement('div');
        todoRow.className = 'tree-row';
        todoRow.style.paddingLeft = `${(depth + 1) * TREE_INDENT + 12}px`;

        const tagIcon = document.createElement('span');
        tagIcon.className = 'node-icon';
        tagIcon.innerHTML = getTodoTagIcon(todo.tag);

        const tagText = document.createElement('span');
        tagText.className = `todo-tag-text ${getTodoTagColorClass(todo.tag)}`;
        tagText.textContent = todo.tag;

        const desc = document.createElement('span');
        desc.className = 'todo-desc';
        desc.textContent = todo.text;

        todoRow.append(tagIcon, tagText, desc);

        const fullTip = `${fileObj.path}:${todo.line} — ${todo.tag}: ${todo.text}`;
        todoRow.addEventListener('mouseenter', () => showTooltip(todoRow, fullTip));
        todoRow.addEventListener('mouseleave', hideTooltip);

        todoRow.addEventListener('click', () => {
            vscode.postMessage({ command: 'openFileAtLine', path: fileObj.path, line: todo.line });
        });

        itemsContainer.appendChild(todoRow);
    });
}

function renderTodoTreeNode(node: TreeNode<GroupedTodoFile>, container: HTMLElement, depth: number): void {
    Object.values(node.children).forEach((dirNode) => {
        let expanded = todoAllExpanded;
        const dirRow = document.createElement('div');
        dirRow.className = 'tree-row';
        dirRow.style.paddingLeft = `${depth * TREE_INDENT + 4}px`;

        const twistie = document.createElement('span');
        twistie.className = 'twistie';
        twistie.innerHTML = expanded ? ICONS.chevronDown : ICONS.chevronRight;

        const icon = document.createElement('span');
        icon.className = 'node-icon';
        icon.innerHTML = ICONS.folder;

        const label = document.createElement('span');
        label.className = 'node-label';
        label.textContent = dirNode.name || '';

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

function applyDashboardSettings(settings?: DashboardSettings): void {
    if (!settings) {
        return;
    }

    document.documentElement.style.setProperty('--dashboard-font-size', `${settings.fontSize}px`);
    configuredTodoTags = settings.todoTags || ['TODO', 'FIXME', 'NOTE'];

    const cardContrib = document.getElementById('cardContrib');
    const cardGit = document.getElementById('cardGit');
    const cardTodo = document.getElementById('cardTodo');

    if (cardContrib) {
        cardContrib.style.display = settings.panels.githubContributions ? 'flex' : 'none';
    }
    if (cardGit) {
        cardGit.style.display = settings.panels.sourceControl ? 'flex' : 'none';
    }
    if (cardTodo) {
        cardTodo.style.display = settings.panels.todoTree ? 'flex' : 'none';
    }
}

function updateViewToggleButton(btn: HTMLButtonElement, mode: 'tree' | 'list'): void {
    btn.innerHTML = mode === 'tree' ? ICONS.listFlat : ICONS.listTree;
    btn.title = mode === 'tree' ? 'View as List' : 'View as Tree';
}

function updateTodoGroupButton(btn: HTMLButtonElement, groupByTag: boolean): void {
    btn.innerHTML = ICONS.tagGroup;
    btn.classList.toggle('active', groupByTag);
    btn.title = groupByTag ? 'Group by File Path' : 'Group by Tag';
}

function updateCollapseButton(btn: HTMLButtonElement, allExpanded: boolean): void {
    btn.innerHTML = allExpanded ? ICONS.collapseAll : ICONS.expandAll;
    btn.title = allExpanded ? 'Collapse All' : 'Expand All';
}

// Event Bindings
const btnGitViewToggle = document.getElementById('btnGitViewToggle') as HTMLButtonElement;
const btnGitCollapseToggle = document.getElementById('btnGitCollapseToggle') as HTMLButtonElement;
const btnTodoViewToggle = document.getElementById('btnTodoViewToggle') as HTMLButtonElement;
const btnTodoGroupToggle = document.getElementById('btnTodoGroupToggle') as HTMLButtonElement;
const btnTodoCollapseToggle = document.getElementById('btnTodoCollapseToggle') as HTMLButtonElement;
const todoFilterInput = document.getElementById('todoFilterInput') as HTMLInputElement;

function syncAllControlButtons(): void {
    updateViewToggleButton(btnGitViewToggle, gitViewMode);
    updateCollapseButton(btnGitCollapseToggle, gitAllExpanded);
    updateViewToggleButton(btnTodoViewToggle, todoViewMode);
    updateTodoGroupButton(btnTodoGroupToggle, todoGroupByTag);
    updateCollapseButton(btnTodoCollapseToggle, todoAllExpanded);
}

syncAllControlButtons();

btnGitViewToggle.addEventListener('click', () => {
    gitViewMode = gitViewMode === 'tree' ? 'list' : 'tree';
    syncAllControlButtons();
    persistViewState();
    renderGitStatus(currentGitFiles);
});

btnGitCollapseToggle.addEventListener('click', () => {
    gitAllExpanded = !gitAllExpanded;
    syncAllControlButtons();
    renderGitStatus(currentGitFiles);
});

btnTodoViewToggle.addEventListener('click', () => {
    todoViewMode = todoViewMode === 'tree' ? 'list' : 'tree';
    syncAllControlButtons();
    persistViewState();
    renderTodoTree(currentTodos);
});

btnTodoGroupToggle.addEventListener('click', () => {
    todoGroupByTag = !todoGroupByTag;
    syncAllControlButtons();
    persistViewState();
    renderTodoTree(currentTodos);
});

btnTodoCollapseToggle.addEventListener('click', () => {
    todoAllExpanded = !todoAllExpanded;
    syncAllControlButtons();
    renderTodoTree(currentTodos);
});

todoFilterInput.addEventListener('input', () => {
    todoFilterQuery = todoFilterInput.value;
    renderTodoTree(currentTodos);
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

window.addEventListener('message', (event: MessageEvent) => {
    const message = event.data;
    if (message.command === 'updateDashboard') {
        console.log('Received dashboard data from extension host');
        if (!hasHydratedHostState && message.payload.viewState) {
            hasHydratedHostState = true;
            const hostState = message.payload.viewState as DashboardViewState;
            if (hostState.gitViewMode) {
                gitViewMode = hostState.gitViewMode;
            }
            if (hostState.todoViewMode) {
                todoViewMode = hostState.todoViewMode;
            }
            if (typeof hostState.todoGroupByTag === 'boolean') {
                todoGroupByTag = hostState.todoGroupByTag;
            }
            vscode.setState({ gitViewMode, todoViewMode, todoGroupByTag });
            syncAllControlButtons();
        }
        applyDashboardSettings(message.payload.settings);
        renderContributions(
            message.payload.contributions,
            message.payload.githubAuthStatus,
            message.payload.githubAuthMessage
        );
        renderGitBranch(message.payload.gitBranch ?? null);
        renderGitStatus(message.payload.gitFiles);
        renderTodoTree(message.payload.todos);
    }
});