# Better Welcome Page

[![English](https://img.shields.io/badge/Language-English-555555)](README.md) [![繁體中文](https://img.shields.io/badge/%E8%AA%9E%E8%A8%80-%E7%B9%81%E9%AB%94%E4%B8%AD%E6%96%87-555555)](README.zh-TW.md) [![简体中文](https://img.shields.io/badge/%E8%AF%AD%E8%A8%80-%E7%AE%80%E4%BD%93%E4%B8%AD%E6%96%87-0969DA)](README.zh-CN.md)

[![Visual Studio Marketplace](https://img.shields.io/visual-studio-marketplace/v/L1r1h28.better-welcome-page?label=VS%20Code%20Marketplace&logo=visual-studio-code)](https://marketplace.visualstudio.com/items?itemName=L1r1h28.better-welcome-page)

一个自定义的 VS Code 工作区仪表板欢迎页面，集成了 GitHub Contributions 热图、Source Control（源代码管理）以及 Todo Tree。

![Better Welcome Page](images/welcome-panel.png)

## 安装方式

直接从 [VS Code Marketplace](https://marketplace.visualstudio.com/items?itemName=L1r1h28.better-welcome-page) 安装，或在 VS Code 中打开快速打开（`Ctrl+P` / `Cmd+P`）并运行：

```text
ext install L1r1h28.better-welcome-page
```

## 功能特性

### 仪表板概览与界面控制

- **顶部快速操作栏（Quick Actions Header）**：
  - **Refresh**：手动重新加载 GitHub 贡献记录、Git 状态与 Todo 项目（仪表板也会在保存文件、Git 状态变更与设置更新时自动刷新）。
  - **New File**：在 VS Code 中新建未命名文件。
  - **Open Folder**：打开文件夹选择器以切换或打开工作区。

- **GitHub Contributions**：
  - 以热图形式展示最近 52 周的 GitHub 贡献活动，鼠标悬停可查看每日贡献次数。
  - 若尚未登录，会显示 **Connect GitHub** 按钮，可直接授权你的 VS Code GitHub 会话。

- **Source Control（源代码管理）**：
  - 显示当前的 Git 分支徽章（含 ahead/behind 同步指示），以及 **Staged Changes** 与 **Changes** 的状态标签（`M`、`U`、`A`、`D`）和 `+add / -del` 变更行数统计。
  - **视图切换（Tree / List）**：在文件夹树状视图与扁平列表视图之间切换（跨会话自动记忆）。
  - **全部折叠 / 展开（Collapse / Expand All）**：一键折叠或展开所有文件夹与变更分组。
  - **点击操作**：点击文件行即可打开 Git diff 视图，或点击文件图标直接打开该文件。

- **Todo Tree**：
  - 扫描工作区文件中的注释标签（默认为 `TODO`、`FIXME`、`NOTE`），并显示标签图标与行号。
  - **筛选输入框**：在 `Filter TODOs...` 输入关键字即可实时筛选匹配项目。
  - **按标签分组（Group by Tag）**：切换按标签分组或按文件／文件夹分组（跨会话自动记忆）。
  - **视图切换（Tree / List）**：在文件夹树状视图与扁平列表视图之间切换（跨会话自动记忆）。
  - **全部折叠 / 展开（Collapse / Expand All）**：一键折叠或展开所有分组。
  - **点击操作**：点击任意项目即可直接跳转至对应的文件与行号。

## 配置选项

可在 VS Code 设置（`Ctrl+,` / `Cmd+,`）中搜索 **Better Welcome Page** 来自定义仪表板：

| 配置项 | 类型 | 默认值 | 说明 |
| --- | --- | --- | --- |
| `betterWelcome.openOnStartup` | `string` | `"noWorkspace"` | 启动时自动打开的时机：`"noWorkspace"`（仅在未打开文件夹时）、`"always"`（每次启动 VS Code 时）或 `"never"`。 |
| `betterWelcome.fontSize` | `number` | `13` | 仪表板的基准字体大小（单位为 px，范围 `10`–`24`）。 |
| `betterWelcome.panels.githubContributions` | `boolean` | `true` | 显示或隐藏 GitHub Contributions 面板。 |
| `betterWelcome.panels.sourceControl` | `boolean` | `true` | 显示或隐藏 Source Control 面板。 |
| `betterWelcome.panels.todoTree` | `boolean` | `true` | 显示或隐藏 Todo Tree 面板。 |
| `betterWelcome.todoTree.tags` | `string[]` | `["TODO", "FIXME", "NOTE"]` | 要搜索并高亮显示的标签列表（会代入 `$TAGS`，并在按标签分组时作为排序依据）。 |
| `betterWelcome.todoTree.regex` | `string` | `(?://\|#\|/\*\|^\s*\*\|<!--\|--\|;)\s*\b($TAGS)\b\s*:?\s*(.*?)(?:\*/\|-->)?$` | 用于扫描注释的正则表达式；使用 `$TAGS` 作为 `betterWelcome.todoTree.tags` 的占位符。 |
| `betterWelcome.todoTree.regexCaseSensitive` | `boolean` | `true` | Todo Tree 搜索的正则表达式是否区分大小写（与 Better Todo Tree 默认行为一致）。 |

## 使用方法

- 默认情况下，当 VS Code 启动且未打开任何工作区文件夹时会自动打开（首次运行时会禁用默认的启动编辑器）。你可以将 `betterWelcome.openOnStartup` 改为 `"always"` 以在每次启动时打开，或设为 `"never"` 禁用自动打开。
- 随时可通过命令面板（`Ctrl+Shift+P` / `Cmd+Shift+P`）运行 **Show Better Welcome Page**（`betterWelcome.show`）手动打开。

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

此命令会编译扩展并生成 `.vsix` 文件（例如 `better-welcome-page-0.0.1.vsix`）。你可以通过 VS Code 命令面板中的 **Extensions: Install from VSIX...** 或运行以下命令进行安装：

```bash
code --install-extension better-welcome-page-0.0.1.vsix
```
