# Better Welcome Page

[![English](https://img.shields.io/badge/Language-English-555555)](README.md) [![繁體中文](https://img.shields.io/badge/%E8%AA%9E%E8%A8%80-%E7%B9%81%E9%AB%94%E4%B8%AD%E6%96%87-0969DA)](README.zh-TW.md) [![简体中文](https://img.shields.io/badge/%E8%AF%AD%E8%A8%80-%E7%AE%80%E4%BD%93%E4%B8%AD%E6%96%87-555555)](README.zh-CN.md)

[![Visual Studio Marketplace](https://img.shields.io/visual-studio-marketplace/v/L1r1h28.better-welcome-page?label=VS%20Code%20Marketplace&logo=visual-studio-code)](https://marketplace.visualstudio.com/items?itemName=L1r1h28.better-welcome-page)

一個自訂的 VS Code 工作區儀表板歡迎頁面，整合了 GitHub Contributions 熱圖、Source Control（原始碼控制）以及 Todo Tree。

![Better Welcome Page](images/welcome-panel.png)

## 安裝方式

直接從 [VS Code Marketplace](https://marketplace.visualstudio.com/items?itemName=L1r1h28.better-welcome-page) 安裝，或在 VS Code 中開啟快速開啟（`Ctrl+P` / `Cmd+P`）並執行：

```text
ext install L1r1h28.better-welcome-page
```

## 功能特色

### 儀表板總覽與介面控制

- **頂部快速操作列（Quick Actions Header）**：
  - **Refresh**：手動重新載入 GitHub 貢獻紀錄、Git 狀態與 Todo 項目（儀表板也會在存檔、Git 狀態變更與設定更新時自動重新整理）。
  - **New File**：在 VS Code 中建立新的未命名檔案。
  - **Open Folder**：開啟資料夾選擇器以切換或開啟工作區。

- **GitHub Contributions**：
  - 以熱圖顯示最近 52 週的 GitHub 貢獻活動，滑鼠懸停可查看每日貢獻次數。
  - 若尚未登入，會顯示 **Connect GitHub** 按鈕，可直接授權你的 VS Code GitHub 工作階段。

- **Source Control（原始碼控制）**：
  - 顯示目前的 Git 分支徽章（含 ahead/behind 同步指示），以及 **Staged Changes** 與 **Changes** 的狀態標籤（`M`、`U`、`A`、`D`）和 `+add / -del` 變更行數統計。
  - **檢視切換（Tree / List）**：在資料夾樹狀檢視與平面清單檢視之間切換（跨工作階段自動記憶）。
  - **全部摺疊 / 展開（Collapse / Expand All）**：一次摺疊或展開所有資料夾與變更群組。
  - **點擊操作**：點擊檔案列即可開啟 Git diff 檢視，或點擊檔案圖示直接開啟該檔案。

- **Todo Tree**：
  - 掃描工作區檔案中的註解標籤（預設為 `TODO`、`FIXME`、`NOTE`），並顯示標籤圖示與行號。
  - **篩選輸入框**：在 `Filter TODOs...` 輸入關鍵字即可即時篩選符合的項目。
  - **依標籤分組（Group by Tag）**：切換依標籤分組或依檔案／資料夾分組（跨工作階段自動記憶）。
  - **檢視切換（Tree / List）**：在資料夾樹狀檢視與平面清單檢視之間切換（跨工作階段自動記憶）。
  - **全部摺疊 / 展開（Collapse / Expand All）**：一次摺疊或展開所有群組。
  - **點擊操作**：點擊任一項目即可直接跳轉至對應的檔案與行號。

## 設定選項

可在 VS Code 設定（`Ctrl+,` / `Cmd+,`）中搜尋 **Better Welcome Page** 來自訂儀表板：

| 設定項目 | 類型 | 預設值 | 說明 |
| --- | --- | --- | --- |
| `betterWelcome.openOnStartup` | `string` | `"noWorkspace"` | 啟動時自動開啟的時機：`"noWorkspace"`（僅在未開啟資料夾時）、`"always"`（每次啟動 VS Code 時）或 `"never"`。 |
| `betterWelcome.fontSize` | `number` | `13` | 儀表板的基準字體大小（單位為 px，範圍 `10`–`24`）。 |
| `betterWelcome.panels.githubContributions` | `boolean` | `true` | 顯示或隱藏 GitHub Contributions 面板。 |
| `betterWelcome.panels.sourceControl` | `boolean` | `true` | 顯示或隱藏 Source Control 面板。 |
| `betterWelcome.panels.todoTree` | `boolean` | `true` | 顯示或隱藏 Todo Tree 面板。 |
| `betterWelcome.todoTree.tags` | `string[]` | `["TODO", "FIXME", "NOTE"]` | 要搜尋並高亮顯示的標籤清單（會代入 `$TAGS`，並在依標籤分組時作為排序依據）。 |
| `betterWelcome.todoTree.regex` | `string` | `(?://\|#\|/\*\|^\s*\*\|<!--\|--\|;)\s*\b($TAGS)\b\s*:?\s*(.*?)(?:\*/\|-->)?$` | 用於掃描註解的正規表示式；使用 `$TAGS` 作為 `betterWelcome.todoTree.tags` 的佔位符。 |
| `betterWelcome.todoTree.regexCaseSensitive` | `boolean` | `true` | Todo Tree 搜尋的正規表示式是否區分大小寫（與 Better Todo Tree 預設行為一致）。 |

## 使用方式

- 預設情況下，當 VS Code 啟動且未開啟任何工作區資料夾時會自動開啟（首次執行時會停用預設的啟動編輯器）。你可將 `betterWelcome.openOnStartup` 改為 `"always"` 以在每次啟動時開啟，或設為 `"never"` 停用自動開啟。
- 隨時可透過命令面板（`Ctrl+Shift+P` / `Cmd+Shift+P`）執行 **Show Better Welcome Page**（`betterWelcome.show`）手動開啟。

## 開發指南

```bash
npm install
npm run compile
```

在 VS Code 中按下 **F5** 即可啟動 Extension Development Host 視窗進行測試。

### 打包為 VSIX

```bash
npm run package
```

此指令會編譯擴充功能並產生 `.vsix` 檔案（例如 `better-welcome-page-0.0.1.vsix`）。你可以透過 VS Code 命令面板中的 **Extensions: Install from VSIX...** 或執行以下指令進行安裝：

```bash
code --install-extension better-welcome-page-0.0.1.vsix
```
