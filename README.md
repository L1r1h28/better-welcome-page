# Better Welcome Page

[![English](https://img.shields.io/badge/Language-English-0969DA)](README.md) [![繁體中文](https://img.shields.io/badge/%E8%AA%9E%E8%A8%80-%E7%B9%81%E9%AB%94%E4%B8%AD%E6%96%87-555555)](README.zh-TW.md) [![简体中文](https://img.shields.io/badge/%E8%AF%AD%E8%A8%80-%E7%AE%80%E4%BD%93%E4%B8%AD%E6%96%87-555555)](README.zh-CN.md)

[![Visual Studio Marketplace](https://img.shields.io/visual-studio-marketplace/v/L1r1h28.better-welcome-page?label=VS%20Code%20Marketplace&logo=visual-studio-code)](https://marketplace.visualstudio.com/items?itemName=L1r1h28.better-welcome-page)

A custom VS Code workspace dashboard welcome page featuring GitHub Contributions, Source Control, and Todo Tree.

![Better Welcome Page (Dark)](images/welcome-panel-dark.png)

![Better Welcome Page (Light)](images/welcome-panel-light.png)

## Installation

Install directly from the [VS Code Marketplace](https://marketplace.visualstudio.com/items?itemName=L1r1h28.better-welcome-page), or open VS Code Quick Open (`Ctrl+P` / `Cmd+P`) and run:

```text
ext install L1r1h28.better-welcome-page
```

## Features

### Highlights

- **GitHub at a glance**: streak, review requests, open PRs and a 52-week contribution heatmap.
- **Your projects**: recently pushed or custom repos with language breakdown, stars, and quick window launch.
- **Local workspace status**: branch ahead/behind, unpushed commits, changed files and recently modified files.
- **Branches and PRs**: local branches matched with open PRs, sync state, CI status and PRs awaiting your review.
- **Source Control and Todo Tree**: staged and unstaged changes with diff stats, plus `TODO` / `FIXME` / `NOTE` comments you can filter and jump to.
- **Works offline**: GitHub sign-in is optional, and local features keep working without it.
- **Quick settings & languages**: switch English, 繁體中文, 简体中文 and dashboard settings from the header.

Details of each panel are below.

### Dashboard Overview & UI Controls

- **GitHub Overview & Contributions**:
  - Displays your GitHub profile header (with **Refresh**), streak, review-requested count, and open pull requests across projects.
  - Shows your last 52 weeks of GitHub contribution activity as a heatmap with hover tooltips for daily counts.
  - When not signed in, builds a local contribution heatmap from your local Git commit history (`Local only`) and offers a **Connect GitHub** button.

- **GitHub Projects**:
  - Lists your recently pushed repositories (up to 15) with multi-language breakdown bars, star count, and branch status.
  - Link local folders to open projects directly in **This window** or **New window**, add custom local folders or GitHub repositories (`+`), and customize card logos, accent colors, or remove cards.
  - Automatically pins the current workspace repository first, showing 3 by default with a **Show all** toggle.

- **Local Workspace**:
  - Displays a top status strip for the current branch (`ahead / behind`), unpushed commits across branches, and changed/staged file counts.
  - Displays workspace name, path, latest commit, file/line/open-editor counts, a GitHub Linguist language breakdown bar (programming & markup languages), and **Recently modified** files.
  - Includes **Open Folder** and **New File** quick actions; when no workspace is open, shows **Recent workspaces** for quick switching.

- **Branches and Pull Requests**:
  - Displays a collapsible, borderless list of local branches matched with open PRs, concise sync indicators (`↑ahead ↓behind`), CI status, and PRs awaiting your review.

- **Source Control**:
  - Paired side-by-side with **Todo Tree** on wide screens, with an outside header and card collapse/expand toggle.
  - Displays **Staged Changes** and **Changes** with status labels (`M`, `U`, `A`, `D`) and `+add / -del` diff stats.
  - **View Toggle (Tree / List)**: Switch between folder tree and flat list view (saved across sessions).
  - **Collapse / Expand All**: Collapse or expand all folder and change groups at once.
  - **Click Actions**: Click a file row to open its Git diff, or click the file icon action to open the file directly.

- **Todo Tree**:
  - Paired side-by-side with **Source Control** on wide screens, with an outside header and card collapse/expand toggle.
  - Scans workspace files for comment tags (defaults to `TODO`, `FIXME`, `NOTE`) and displays them with tag icons and line numbers.
  - **Filter Input**: Type keywords in `Filter TODOs...` to filter matching items in real time.
  - **Group by Tag**: Toggle between grouping items by tag or by file/folder (saved across sessions).
  - **View Toggle (Tree / List)**: Switch between folder tree and flat list view (saved across sessions).
  - **Collapse / Expand All**: Collapse or expand all groups at once.
  - **Click Action**: Click any item to jump directly to the corresponding file and line.

- **Multi-Language Support & Quick Settings**:
  - Supports **English**, **Traditional Chinese (`繁體中文`)**, and **Simplified Chinese (`简体中文`)**, automatically following VS Code's display language or a manual override via `betterWelcome.language`.
  - Click the gear icon in the header to adjust **Language**, **Font size**, **Open on startup**, and **Panels** visibility directly from the dashboard.

## Configuration

You can customize the dashboard in VS Code Settings (`Ctrl+,` / `Cmd+,`) under **Better Welcome Page**:

| Setting | Type | Default | Description |
| --- | --- | --- | --- |
| `betterWelcome.openOnStartup` | `string` | `"noWorkspace"` | When to open automatically on startup: `"noWorkspace"` (only when no folder is open), `"always"` (whenever VS Code starts), or `"never"`. |
| `betterWelcome.fontSize` | `number` | `13` | Base font size in pixels (`10`–`24`) for the dashboard. |
| `betterWelcome.language` | `string` | `"auto"` | Display language for the dashboard: `"auto"` (follow VS Code), `"en"`, `"zh-tw"`, or `"zh-cn"`. |
| `betterWelcome.panels.githubContributions` | `boolean` | `true` | Show or hide the GitHub Contributions panel. |
| `betterWelcome.panels.githubProjects` | `boolean` | `true` | Show or hide the GitHub Projects section. |
| `betterWelcome.panels.branchesAndPrs` | `boolean` | `true` | Show or hide the Branches and pull requests section. |
| `betterWelcome.panels.sourceControl` | `boolean` | `true` | Show or hide the Source Control panel. |
| `betterWelcome.panels.todoTree` | `boolean` | `true` | Show or hide the Todo Tree panel. |
| `betterWelcome.todoTree.tags` | `string[]` | `["TODO", "FIXME", "NOTE"]` | Tags to search for and highlight (substituted into `$TAGS` and used as sort order when grouping by tag). |
| `betterWelcome.todoTree.regex` | `string` | `(?://\|#\|/\*\|^\s*\*\|<!--\|--\|;)\s*\b($TAGS)\b\s*:?\s*(.*?)(?:\*/\|-->)?$` | Regular expression used to scan comments; use `$TAGS` as the placeholder for `betterWelcome.todoTree.tags`. |
| `betterWelcome.todoTree.regexCaseSensitive` | `boolean` | `true` | Whether the Todo Tree search regex is case-sensitive (matches Better Todo Tree default). |

## Usage

- By default, opens automatically when VS Code starts with no workspace folder open (disables the default startup editor on first run). You can change `betterWelcome.openOnStartup` to `"always"` to open on every startup, or `"never"` to disable auto-open.
- Open manually anytime via the Command Palette (`Ctrl+Shift+P` / `Cmd+Shift+P`): **Show Better Welcome Page** (`betterWelcome.show`).

## Privacy & Authentication

- **VS Code Built-in Auth**: GitHub sign-in uses VS Code's built-in GitHub authentication provider (`vscode.authentication.getSession`). Your credentials and access token are managed by VS Code and are never stored by this extension.
- **Requested Scopes**: Only `read:user` (profile and contribution activity) and `repo` (repositories, pull requests, and CI status) are requested.
- **Direct API Communication**: Requests are sent directly from your machine to GitHub's official GraphQL API (`https://api.github.com/graphql`). No third-party servers or telemetry are used.
- **Optional Sign-in**: Signing in is completely optional. Without signing in, local workspace features (local Git contribution heatmap, Source Control, Todo Tree, and local branches) continue to work offline.

## Development

```bash
npm install
npm run compile
```

Press **F5** in VS Code to launch an Extension Development Host window.

### Package as VSIX

```bash
npm run package
```

This compiles the extension and generates a `.vsix` file (e.g., `better-welcome-page-0.1.0.vsix`). You can install it in VS Code via **Extensions: Install from VSIX...** in the Command Palette or by running:

```bash
code --install-extension better-welcome-page-0.1.0.vsix
```
