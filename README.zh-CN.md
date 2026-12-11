# Better Welcome Page

[![English](https://img.shields.io/badge/Language-English-555555)](README.md) [![繁體中文](https://img.shields.io/badge/%E8%AA%9E%E8%A8%80-%E7%B9%81%E9%AB%94%E4%B8%AD%E6%96%87-555555)](README.zh-TW.md) [![简体中文](https://img.shields.io/badge/%E8%AF%AD%E8%A8%80-%E7%AE%80%E4%BD%93%E4%B8%AD%E6%96%87-0969DA)](README.zh-CN.md)

[![Visual Studio Marketplace](https://img.shields.io/visual-studio-marketplace/v/L1r1h28.better-welcome-page?label=VS%20Code%20Marketplace&logo=visual-studio-code)](https://marketplace.visualstudio.com/items?itemName=L1r1h28.better-welcome-page)

一个自定义的 VS Code 工作区仪表板欢迎页面，集成了 GitHub Contributions 热图、Source Control（源代码管理）以及 Todo Tree。

![Better Welcome Page (Dark)](images/welcome-panel-dark.png)

![Better Welcome Page (Light)](images/welcome-panel-light.png)

## 安装方式

直接从 [VS Code Marketplace](https://marketplace.visualstudio.com/items?itemName=L1r1h28.better-welcome-page) 安装，或在 VS Code 中打开快速打开（`Ctrl+P` / `Cmd+P`）并运行：

```text
ext install L1r1h28.better-welcome-page
```

## 功能特性

### 亮点概览

- **GitHub 一目了然**：显示连续提交天数（streak）、待审查请求、开启中的 PR 与最近 52 周贡献热图。
- **你的项目**：列出最近推送或自定义项目，显示语言占比、星标数与快速开窗。
- **本地工作区状态**：显示分支领先／落后状态、尚未推送的提交、变更文件数与最近修改文件。
- **分支与 PR**：将本地分支对应至开启中的 PR，显示同步状态、CI 状态与等待你审查的 PR。
- **Source Control 与 Todo Tree**：显示已暂存与未暂存变更及差异统计，以及可实时筛选并点击跳转的 `TODO` / `FIXME` / `NOTE` 注释。
- **支持离线使用**：GitHub 登录为可选功能，未登录时所有本地功能仍可正常运作。
- **快速设置与多语言**：直接在标题栏切换 English、繁體中文、简体中文与仪表板设置。

各面板详细说明如下。

### 仪表板概览与界面控制

- **GitHub 概览与贡献热图（GitHub Contributions）**：
  - 显示 GitHub 个人信息栏（含 **Refresh**）、连续提交天数（streak）、待审查 PR 数与进行中的 Pull Requests 统计。
  - 以热图形式展示最近 52 周的 GitHub 贡献活动，鼠标悬停可查看每日贡献次数。
  - 若尚未登录，会从本地 Git 提交记录生成本地贡献热图（`Local only`），并提供 **Connect GitHub** 按钮直接授权登录。

- **GitHub Projects**：
  - 列出最近推送的 GitHub 仓库（最多 15 个），显示多语言占比条、星标数与分支状态。
  - 支持关联本地文件夹以在 **This window** 或 **New window** 直接打开项目，并可通过 `+` 添加本地文件夹或 GitHub 仓库、自定义卡片图标／强调色或移除卡片。
  - 会自动将当前打开的工作区仓库置顶，默认显示 3 个并提供 **Show all** 展开切换。

- **Local Workspace（本地工作区）**：
  - 顶部状态栏显示当前分支（`ahead / behind`）、跨分支未推送提交数，以及已更改／已暂存文件数。
  - 显示工作区名称、路径、最新 commit、文件数／总行数／打开编辑器数、GitHub Linguist 编程语言占比条（仅统计 programming 与 markup 语言），以及 **Recently modified** 最近修改文件列表。
  - 提供 **Open Folder** 与 **New File** 快速操作；未打开工作区时会显示 **Recent workspaces** 方便快速切换项目。

- **Branches and Pull Requests（分支与 PR）**：
  - 以无框可折叠列表显示本地分支与对应的打开中 PR、精简同步指示（`↑ahead ↓behind`）、CI 状态，以及请求你审查的 PR。

- **Source Control（源代码管理）**：
  - 在宽屏下与 **Todo Tree** 左右并排显示，标题置于卡片外并支持整张卡片的展开／折叠切换。
  - 显示 **Staged Changes** 与 **Changes** 的状态标签（`M`、`U`、`A`、`D`）和 `+add / -del` 变更行数统计。
  - **视图切换（Tree / List）**：在文件夹树状视图与扁平列表视图之间切换（跨会话自动记忆）。
  - **全部折叠 / 展开（Collapse / Expand All）**：一键折叠或展开所有文件夹与变更分组。
  - **点击操作**：点击文件行即可打开 Git diff 视图，或点击文件图标直接打开该文件。

- **Todo Tree**：
  - 在宽屏下与 **Source Control** 左右并排显示，标题置于卡片外并支持整张卡片的展开／折叠切换。
  - 扫描工作区文件中的注释标签（默认为 `TODO`、`FIXME`、`NOTE`），并显示标签图标与行号。
  - **筛选输入框**：在 `Filter TODOs...` 输入关键字即可实时筛选匹配项目。
  - **按标签分组（Group by Tag）**：切换按标签分组或按文件／文件夹分组（跨会话自动记忆）。
  - **视图切换（Tree / List）**：在文件夹树状视图与扁平列表视图之间切换（跨会话自动记忆）。
  - **全部折叠 / 展开（Collapse / Expand All）**：一键折叠或展开所有分组。
  - **点击操作**：点击任意项目即可直接跳转至对应的文件与行号。

- **多语言支持与快速设置**：
  - 支持 **English**、**繁體中文** 与 **简体中文**，默认自动跟随 VS Code 显示语言，也可通过 `betterWelcome.language` 手动切换。
  - 点击标题栏齿轮图标即可直接在仪表板中调整**显示语言**、**字体大小**、**启动时打开**与**显示面板**。

## 配置选项

可在 VS Code 设置（`Ctrl+,` / `Cmd+,`）中搜索 **Better Welcome Page** 来自定义仪表板：

| 配置项 | 类型 | 默认值 | 说明 |
| --- | --- | --- | --- |
| `betterWelcome.openOnStartup` | `string` | `"noWorkspace"` | 启动时自动打开的时机：`"noWorkspace"`（仅在未打开文件夹时）、`"always"`（每次启动 VS Code 时）或 `"never"`。 |
| `betterWelcome.fontSize` | `number` | `13` | 仪表板的基准字体大小（单位为 px，范围 `10`–`24`）。 |
| `betterWelcome.language` | `string` | `"auto"` | 仪表板显示语言：`"auto"`（跟随 VS Code）、`"en"`、`"zh-tw"` 或 `"zh-cn"`。 |
| `betterWelcome.panels.githubContributions` | `boolean` | `true` | 显示或隐藏 GitHub Contributions 面板。 |
| `betterWelcome.panels.githubProjects` | `boolean` | `true` | 显示或隐藏 GitHub Projects 区块。 |
| `betterWelcome.panels.branchesAndPrs` | `boolean` | `true` | 显示或隐藏 Branches and pull requests 区块。 |
| `betterWelcome.panels.sourceControl` | `boolean` | `true` | 显示或隐藏 Source Control 面板。 |
| `betterWelcome.panels.todoTree` | `boolean` | `true` | 显示或隐藏 Todo Tree 面板。 |
| `betterWelcome.todoTree.tags` | `string[]` | `["TODO", "FIXME", "NOTE"]` | 要搜索并高亮显示的标签列表（会代入 `$TAGS`，并在按标签分组时作为排序依据）。 |
| `betterWelcome.todoTree.regex` | `string` | `(?://\|#\|/\*\|^\s*\*\|<!--\|--\|;)\s*\b($TAGS)\b\s*:?\s*(.*?)(?:\*/\|-->)?$` | 用于扫描注释的正则表达式；使用 `$TAGS` 作为 `betterWelcome.todoTree.tags` 的占位符。 |
| `betterWelcome.todoTree.regexCaseSensitive` | `boolean` | `true` | Todo Tree 搜索的正则表达式是否区分大小写（与 Better Todo Tree 默认行为一致）。 |

## 使用方法

- 默认情况下，当 VS Code 启动且未打开任何工作区文件夹时会自动打开（首次运行时会禁用默认的启动编辑器）。你可以将 `betterWelcome.openOnStartup` 改为 `"always"` 以在每次启动时打开，或设为 `"never"` 禁用自动打开。
- 随时可通过命令面板（`Ctrl+Shift+P` / `Cmd+Shift+P`）运行 **Show Better Welcome Page**（`betterWelcome.show`）手动打开。

## 隐私与验证

- **使用 VS Code 内置验证**：GitHub 登录通过 VS Code 内置的 GitHub 验证机制（`vscode.authentication.getSession`）进行，凭据与访问令牌（Token）均由 VS Code 管理，本扩展不会额外存储。
- **权限范围（Scopes）**：仅请求 `read:user`（个人资料与贡献活动）与 `repo`（仓库、Pull Requests 与 CI 状态）权限。
- **直接与官方 API 通信**：所有请求均由本地直接发送至 GitHub 官方 GraphQL API（`https://api.github.com/graphql`），不经过任何第三方服务器，也不会收集遥测数据。
- **可选择不登录**：GitHub 登录完全为可选功能；未登录时，本地工作区功能（本地 Git 贡献热图、Source Control、Todo Tree 与本地分支）仍可离线正常使用。

## 开发指南

```bash
npm install
npm run compile
```

在 VS Code 中按 **F5** 即可启动 Extension Development Host 窗口进行调试。

### 打包为 VSIX

```bash
npm run package
```

此命令会编译扩展并生成 `.vsix` 文件（例如 `better-welcome-page-0.1.0.vsix`）。你可以通过 VS Code 命令面板中的 **Extensions: Install from VSIX...** 或运行以下命令进行安装：

```bash
code --install-extension better-welcome-page-0.1.0.vsix
```
