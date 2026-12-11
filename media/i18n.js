(function (root, factory) {
    if (typeof module === 'object' && module.exports) {
        module.exports = factory();
    } else {
        root.BWP_I18N = factory();
    }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
    const MESSAGES = {
        en: {
            pageTitleFallback: 'Workspace Home',
            connectGithub: 'Connect GitHub',
            refresh: 'Refresh',
            githubSection: 'GitHub',
            githubContributions: 'GitHub contributions',
            localContributions: 'Local git contributions',
            last52Weeks: 'Last 52 weeks',
            less: 'Less',
            more: 'More',
            localOnly: 'Local only',
            projects: 'Projects',
            showFewer: 'Show fewer',
            showAllProjects: 'Show all {count} projects',
            signInProjectsEmpty: 'Sign in to GitHub to view your recent repositories.',
            signInToViewActivity: 'Sign in to GitHub or open a Git repository to view activity',
            localWorkspace: 'Local workspace',
            openFolder: 'Open Folder',
            newFile: 'New File',
            recentWorkspaces: 'Recent workspaces',
            noRecentWorkspaces: 'No recent workspaces found. Click Open Folder to get started.',
            recentlyModified: 'Recently modified',
            noRecentFiles: 'No recent files found',
            noCommitsYet: 'No git commits yet',
            filesUnit: 'files',
            linesUnit: 'lines',
            editorsOpenUnit: 'editors open',
            branchesAndPrs: 'Branches and pull requests',
            noBranchesOrPrs: 'No local branches or open pull requests found.',
            currentChip: 'current',
            noPrChip: 'No pull request',
            sourceControl: 'Source Control',
            todoTree: 'Todo Tree',
            filterTodosPlaceholder: 'Filter TODOs...',
            workingTreeClean: 'Working tree clean. No changes to commit.',
            stagedChanges: 'Staged Changes',
            changes: 'Changes',
            noTodosMatch: 'No TODO comments match this filter.',
            noTodosFound: 'No TODO comments found.',
            streakDays: '{count}-day streak',
            noCommitToday: 'No commit yet today',
            committedToday: 'Committed today',
            reviewRequested: '{count} review requested',
            waitingOnYou: 'Waiting on you',
            openPullRequests: '{count} open pull requests',
            acrossProjects: 'Across {count} projects',
            uncommittedFiles: '{count} uncommitted files',
            stagedCount: '{count} staged',
            commitsNotPushed: '{count} commits not pushed',
            acrossBranches: 'Across {count} branches',
            allBranchesPushed: 'All branches pushed',
            changedFilesSub: '{count} changed files',
            stagedUnstagedSub: '{staged} staged · {unstaged} unstaged',
            aheadBehind: '↑{ahead} ahead · ↓{behind} behind',
            aheadBehindMain: '{ahead} ahead, {behind} behind main',
            upToDate: 'Up to date',
            checksPassing: 'Checks passing',
            checksFailing: 'Checks failing',
            checksRunning: 'Checks running',
            noCi: 'No CI configured',
            currentWorkspaceBadge: 'Current workspace',
            pushedWhen: 'Pushed {when}',
            contributionsInYear: '{count} contributions in the last year',
            viewAsList: 'View as List',
            viewAsTree: 'View as Tree',
            collapseAll: 'Collapse All',
            expandAll: 'Expand All',
            openFile: 'Open file',
            dayMon: 'Mon',
            dayWed: 'Wed',
            dayFri: 'Fri',
            settingsLanguage: 'Language',
            settingsAuto: 'Auto',
            settingsFontSize: 'Font size',
            settingsOpenOnStartup: 'Open on startup',
            settingsNoFolder: 'No folder',
            settingsAlways: 'Always',
            settingsNever: 'Never',
            settingsPanels: 'Panels',
            settingsMore: 'More settings in VS Code…',
            addLocalFolder: 'Add local folder…',
            addGithubRepo: 'Add GitHub repository…',
            addBtn: 'Add',
            cancelBtn: 'Cancel',
            removeProjectTitle: 'Remove project?',
            removeProjectDesc: 'Remove "{name}" from this dashboard? (This won\'t delete any files on disk.)',
            removeBtn: 'Remove'
        },
        'zh-tw': {
            pageTitleFallback: '工作區首頁',
            connectGithub: '連結 GitHub',
            refresh: '重新整理',
            githubSection: 'GitHub',
            githubContributions: 'GitHub 貢獻圖',
            localContributions: '本地 Git 貢獻圖',
            last52Weeks: '過去 52 週',
            less: '少',
            more: '多',
            localOnly: '僅本地',
            projects: '專案列表',
            showFewer: '顯示較少',
            showAllProjects: '顯示全部 {count} 個專案',
            signInProjectsEmpty: '登入 GitHub 以檢視近期儲存庫。',
            signInToViewActivity: '登入 GitHub 或開啟 Git 儲存庫以檢視活動紀錄。',
            localWorkspace: '本地工作區',
            openFolder: '開啟資料夾',
            newFile: '新增檔案',
            recentWorkspaces: '最近開啟的工作區',
            noRecentWorkspaces: '找不到最近的工作區，點擊「開啟資料夾」開始。',
            recentlyModified: '最近修改',
            noRecentFiles: '找不到最近修改的檔案',
            noCommitsYet: '尚無 Git 提交紀錄',
            filesUnit: '個檔案',
            linesUnit: '行程式',
            editorsOpenUnit: '個已開啟分頁',
            branchesAndPrs: '分支與 Pull Requests',
            noBranchesOrPrs: '找不到本地分支或開啟中的 PR。',
            currentChip: '目前分支',
            noPrChip: '無 PR',
            sourceControl: '原始碼控制',
            todoTree: '待辦事項',
            filterTodosPlaceholder: '篩選 TODO...',
            workingTreeClean: '工作目錄乾淨，沒有未提交的變更。',
            stagedChanges: '已暫存的變更',
            changes: '變更',
            noTodosMatch: '沒有符合篩選條件的 TODO 註解。',
            noTodosFound: '找不到 TODO 註解。',
            streakDays: '連續 {count} 天',
            noCommitToday: '今天尚未提交',
            committedToday: '今天已有提交',
            reviewRequested: '{count} 個待審查 PR',
            waitingOnYou: '等待你的審查',
            openPullRequests: '{count} 個開啟中的 PR',
            acrossProjects: '分布於 {count} 個專案',
            uncommittedFiles: '{count} 個未提交檔案',
            stagedCount: '{count} 個已暫存',
            commitsNotPushed: '{count} 筆尚未推送的提交',
            acrossBranches: '分布於 {count} 個分支',
            allBranchesPushed: '所有分支皆已推送',
            changedFilesSub: '{count} 個變更檔案',
            stagedUnstagedSub: '{staged} 已暫存 · {unstaged} 未暫存',
            aheadBehind: '領先 {ahead} · 落後 {behind}',
            aheadBehindMain: '領先 main {ahead} · 落後 {behind}',
            upToDate: '與遠端同步',
            checksPassing: '檢查通過',
            checksFailing: '檢查失敗',
            checksRunning: '檢查執行中',
            noCi: '未設定 CI',
            currentWorkspaceBadge: '目前工作區',
            pushedWhen: '推送於 {when}',
            contributionsInYear: '過去一年共 {count} 次貢獻',
            viewAsList: '切換為清單檢視',
            viewAsTree: '切換為樹狀檢視',
            collapseAll: '全部收合',
            expandAll: '全部展開',
            openFile: '開啟檔案',
            dayMon: '一',
            dayWed: '三',
            dayFri: '五',
            settingsLanguage: '顯示語言',
            settingsAuto: '自動',
            settingsFontSize: '字體大小',
            settingsOpenOnStartup: '啟動時開啟',
            settingsNoFolder: '無資料夾時',
            settingsAlways: '總是',
            settingsNever: '永不',
            settingsPanels: '顯示面板',
            settingsMore: '在 VS Code 中開啟更多設定…',
            addLocalFolder: '新增本地資料夾…',
            addGithubRepo: '新增 GitHub 儲存庫…',
            addBtn: '新增',
            cancelBtn: '取消',
            removeProjectTitle: '移除專案卡片？',
            removeProjectDesc: '確定要從首頁移除「{name}」嗎？（不會刪除硬碟上的檔案）',
            removeBtn: '移除'
        },
        'zh-cn': {
            pageTitleFallback: '工作区主页',
            connectGithub: '连接 GitHub',
            refresh: '刷新',
            githubSection: 'GitHub',
            githubContributions: 'GitHub 贡献图',
            localContributions: '本地 Git 贡献图',
            last52Weeks: '过去 52 周',
            less: '少',
            more: '多',
            localOnly: '仅本地',
            projects: '项目列表',
            showFewer: '收起',
            showAllProjects: '显示全部 {count} 个项目',
            signInProjectsEmpty: '登录 GitHub 以查看最近仓库。',
            signInToViewActivity: '登录 GitHub 或打开 Git 仓库以查看活动记录。',
            localWorkspace: '本地工作区',
            openFolder: '打开文件夹',
            newFile: '新建文件',
            recentWorkspaces: '最近打开的工作区',
            noRecentWorkspaces: '未找到最近的工作区，点击“打开文件夹”开始。',
            recentlyModified: '最近修改',
            noRecentFiles: '未找到最近修改的文件',
            noCommitsYet: '尚无 Git 提交记录',
            filesUnit: '个文件',
            linesUnit: '行代码',
            editorsOpenUnit: '个已打开标签页',
            branchesAndPrs: '分支与 Pull Requests',
            noBranchesOrPrs: '未找到本地分支或开启中的 PR。',
            currentChip: '当前分支',
            noPrChip: '无 PR',
            sourceControl: '源代码管理',
            todoTree: '待办事项',
            filterTodosPlaceholder: '筛选 TODO...',
            workingTreeClean: '工作区干净，没有未提交的更改。',
            stagedChanges: '已暂存的更改',
            changes: '更改',
            noTodosMatch: '没有符合筛选条件的 TODO 注释。',
            noTodosFound: '未找到 TODO 注释。',
            streakDays: '连续 {count} 天',
            noCommitToday: '今天尚未提交',
            committedToday: '今天已有提交',
            reviewRequested: '{count} 个待审查 PR',
            waitingOnYou: '等待你的审查',
            openPullRequests: '{count} 个开启中的 PR',
            acrossProjects: '分布于 {count} 个项目',
            uncommittedFiles: '{count} 个未提交文件',
            stagedCount: '{count} 个已暂存',
            commitsNotPushed: '{count} 笔未推送的提交',
            acrossBranches: '分布于 {count} 个分支',
            allBranchesPushed: '所有分支均已推送',
            changedFilesSub: '{count} 个更改文件',
            stagedUnstagedSub: '{staged} 已暂存 · {unstaged} 未暂存',
            aheadBehind: '领先 {ahead} · 落后 {behind}',
            aheadBehindMain: '领先 main {ahead} · 落后 {behind}',
            upToDate: '与远程同步',
            checksPassing: '检查通过',
            checksFailing: '检查失败',
            checksRunning: '检查运行中',
            noCi: '未配置 CI',
            currentWorkspaceBadge: '当前工作区',
            pushedWhen: '推送于 {when}',
            contributionsInYear: '过去一年共 {count} 次贡献',
            viewAsList: '切换为列表视图',
            viewAsTree: '切换为树形视图',
            collapseAll: '全部折叠',
            expandAll: '全部展开',
            openFile: '打开文件',
            dayMon: '一',
            dayWed: '三',
            dayFri: '五',
            settingsLanguage: '显示语言',
            settingsAuto: '自动',
            settingsFontSize: '字体大小',
            settingsOpenOnStartup: '启动时打开',
            settingsNoFolder: '无文件夹时',
            settingsAlways: '总是',
            settingsNever: '永不',
            settingsPanels: '显示面板',
            settingsMore: '在 VS Code 中打开更多设置…',
            addLocalFolder: '添加本地文件夹…',
            addGithubRepo: '添加 GitHub 仓库…',
            addBtn: '添加',
            cancelBtn: '取消',
            removeProjectTitle: '移除项目卡片？',
            removeProjectDesc: '确定要从主页移除“{name}”吗？（不会删除硬盘上的文件）',
            removeBtn: '移除'
        }
    };

    function resolveLocale(lang) {
        if (!lang || lang === 'auto') {
            return 'en';
        }
        const norm = String(lang).toLowerCase().replace('_', '-');
        if (norm === 'zh-tw' || norm === 'zh-hk' || norm === 'zh-hant' || norm.startsWith('zh-hant')) {
            return 'zh-tw';
        }
        if (norm === 'zh-cn' || norm === 'zh-sg' || norm === 'zh-hans' || norm === 'zh' || norm.startsWith('zh-hans')) {
            return 'zh-cn';
        }
        return MESSAGES[norm] ? norm : 'en';
    }

    function createTranslator(locale) {
        const loc = resolveLocale(locale);
        const dict = MESSAGES[loc] || MESSAGES.en;
        return function t(key, vars) {
            let str = dict[key] !== undefined ? dict[key] : (MESSAGES.en[key] !== undefined ? MESSAGES.en[key] : key);
            if (vars) {
                Object.keys(vars).forEach((k) => {
                    str = str.replace(new RegExp('\\{' + k + '\\}', 'g'), String(vars[k]));
                });
            }
            return str;
        };
    }

    function applyI18nToDom(rootEl, t) {
        const doc = rootEl || (typeof document !== 'undefined' ? document : null);
        if (!doc) return;
        doc.querySelectorAll('[data-i18n]').forEach((el) => {
            const key = el.getAttribute('data-i18n');
            if (key) el.textContent = t(key);
        });
        doc.querySelectorAll('[data-i18n-placeholder]').forEach((el) => {
            const key = el.getAttribute('data-i18n-placeholder');
            if (key) el.setAttribute('placeholder', t(key));
        });
        doc.querySelectorAll('[data-i18n-aria]').forEach((el) => {
            const key = el.getAttribute('data-i18n-aria');
            if (key) el.setAttribute('aria-label', t(key));
        });
    }

    return { MESSAGES, resolveLocale, createTranslator, applyI18nToDom };
});
