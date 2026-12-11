# Better Welcome Page

[![English](https://img.shields.io/badge/Language-English-555555)](README.md) [![繁體中文](https://img.shields.io/badge/%E8%AA%9E%E8%A8%80-%E7%B9%81%E9%AB%94%E4%B8%AD%E6%96%87-0969DA)](README.zh-TW.md) [![简体中文](https://img.shields.io/badge/%E8%AF%AD%E8%A8%80-%E7%AE%80%E4%BD%93%E4%B8%AD%E6%96%87-555555)](README.zh-CN.md)

[![Visual Studio Marketplace](https://img.shields.io/visual-studio-marketplace/v/L1r1h28.better-welcome-page?label=VS%20Code%20Marketplace&logo=visual-studio-code)](https://marketplace.visualstudio.com/items?itemName=L1r1h28.better-welcome-page)

一個自訂的 VS Code 工作區儀表板歡迎頁面，整合了 GitHub Contributions 熱圖、Source Control（原始碼控制）以及 Todo Tree。

![Better Welcome Page (Dark)](images/welcome-panel-dark.png)

![Better Welcome Page (Light)](images/welcome-panel-light.png)

## 安裝方式

直接從 [VS Code Marketplace](https://marketplace.visualstudio.com/items?itemName=L1r1h28.better-welcome-page) 安裝，或在 VS Code 中開啟快速開啟（`Ctrl+P` / `Cmd+P`）並執行：

```text
ext install L1r1h28.better-welcome-page
```

## 功能特色

### 亮點總覽

- **GitHub 一目了然**：顯示連續提交天數（streak）、待審查請求、開啟中的 PR 與最近 52 週貢獻熱圖。
- **你的專案**：列出最近推送或自訂專案，顯示語言佔比、星數與快速開窗。
- **本機工作區狀態**：顯示分支領先／落後狀態、尚未推送的提交、變更檔案數與最近修改檔案。
- **分支與 PR**：將本機分支對應至開啟中的 PR，顯示同步狀態、CI 狀態與等待你審查的 PR。
- **Source Control 與 Todo Tree**：顯示已暫存與未暫存變更及差異統計，以及可即時篩選並點擊跳轉的 `TODO` / `FIXME` / `NOTE` 註解。
- **支援離線使用**：GitHub 登入為選用功能，未登入時所有本機功能仍可正常運作。
- **快速設定與多語言**：直接在標題列切換 English、繁體中文、简体中文與儀表板設定。

各面板詳細說明如下。

### 儀表板總覽與介面控制

- **GitHub 總覽與貢獻熱圖（GitHub Contributions）**：
  - 顯示 GitHub 個人資訊列（含 **Refresh**）、連續提交天數（streak）、待審查 PR 數與進行中的 Pull Requests 統計。
  - 以熱圖顯示最近 52 週的 GitHub 貢獻活動，滑鼠懸停可查看每日貢獻次數。
  - 若尚未登入，會從本機 Git 提交紀錄建立本機貢獻熱圖（`Local only`），並提供 **Connect GitHub** 按鈕直接授權登入。

- **GitHub Projects**：
  - 列出最近推送的 GitHub 儲存庫（最多 15 個），顯示多語言組成條、星數與分支狀態。
  - 支援連結本機資料夾以在 **This window** 或 **New window** 直接開啟專案，並可透過 `+` 新增本機資料夾或 GitHub 儲存庫、自訂卡片圖示／強調色或移除卡片。
  - 會自動將目前開啟的工作區儲存庫置頂，預設顯示 3 個並提供 **Show all** 展開切換。

- **Local Workspace（本機工作區）**：
  - 頂部狀態列顯示目前分支（`ahead / behind`）、跨分支未推送提交數，以及已變更／已暫存檔案數。
  - 顯示工作區名稱、路徑、最新 commit、檔案數／總行數／開啟編輯器數、GitHub Linguist 程式語言組成條（僅統計 programming 與 markup 語言），以及 **Recently modified** 最近修改檔案清單。
  - 提供 **Open Folder** 與 **New File** 快速操作；未開啟工作區時會顯示 **Recent workspaces** 方便快速切換專案。

- **Branches and Pull Requests（分支與 PR）**：
  - 以無框可收合清單顯示本機分支與對應的開啟中 PR、精簡同步指示（`↑ahead ↓behind`）、CI 狀態，以及請求你審查的 PR。

- **Source Control（原始碼控制）**：
  - 在寬螢幕下與 **Todo Tree** 左右並排顯示，標題置於卡片外並支援整張卡片的展開／收合切換。
  - 顯示 **Staged Changes** 與 **Changes** 的狀態標籤（`M`、`U`、`A`、`D`）和 `+add / -del` 變更行數統計。
  - **檢視切換（Tree / List）**：在資料夾樹狀檢視與平面清單檢視之間切換（跨工作階段自動記憶）。
  - **全部摺疊 / 展開（Collapse / Expand All）**：一次摺疊或展開所有資料夾與變更群組。
  - **點擊操作**：點擊檔案列即可開啟 Git diff 檢視，或點擊檔案圖示直接開啟該檔案。

- **Todo Tree**：
  - 在寬螢幕下與 **Source Control** 左右並排顯示，標題置於卡片外並支援整張卡片的展開／收合切換。
  - 掃描工作區檔案中的註解標籤（預設為 `TODO`、`FIXME`、`NOTE`），並顯示標籤圖示與行號。
  - **篩選輸入框**：在 `Filter TODOs...` 輸入關鍵字即可即時篩選符合的項目。
  - **依標籤分組（Group by Tag）**：切換依標籤分組或依檔案／資料夾分組（跨工作階段自動記憶）。
  - **檢視切換（Tree / List）**：在資料夾樹狀檢視與平面清單檢視之間切換（跨工作階段自動記憶）。
  - **全部摺疊 / 展開（Collapse / Expand All）**：一次摺疊或展開所有群組。
  - **點擊操作**：點擊任一項目即可直接跳轉至對應的檔案與行號。

- **多語系支援與快速設定**：
  - 支援 **English**、**繁體中文** 與 **简体中文**，預設自動跟隨 VS Code 顯示語言，亦可透過 `betterWelcome.language` 手動切換。
  - 點擊標題列齒輪圖示即可直接在儀表板中調整**顯示語言**、**字體大小**、**啟動時開啟**與**顯示面板**。

## 設定選項

可在 VS Code 設定（`Ctrl+,` / `Cmd+,`）中搜尋 **Better Welcome Page** 來自訂儀表板：

| 設定項目 | 類型 | 預設值 | 說明 |
| --- | --- | --- | --- |
| `betterWelcome.openOnStartup` | `string` | `"noWorkspace"` | 啟動時自動開啟的時機：`"noWorkspace"`（僅在未開啟資料夾時）、`"always"`（每次啟動 VS Code 時）或 `"never"`。 |
| `betterWelcome.fontSize` | `number` | `13` | 儀表板的基準字體大小（單位為 px，範圍 `10`–`24`）。 |
| `betterWelcome.language` | `string` | `"auto"` | 儀表板顯示語言：`"auto"`（跟隨 VS Code）、`"en"`、`"zh-tw"` 或 `"zh-cn"`。 |
| `betterWelcome.panels.githubContributions` | `boolean` | `true` | 顯示或隱藏 GitHub Contributions 面板。 |
| `betterWelcome.panels.githubProjects` | `boolean` | `true` | 顯示或隱藏 GitHub Projects 區塊。 |
| `betterWelcome.panels.branchesAndPrs` | `boolean` | `true` | 顯示或隱藏 Branches and pull requests 區塊。 |
| `betterWelcome.panels.sourceControl` | `boolean` | `true` | 顯示或隱藏 Source Control 面板。 |
| `betterWelcome.panels.todoTree` | `boolean` | `true` | 顯示或隱藏 Todo Tree 面板。 |
| `betterWelcome.todoTree.tags` | `string[]` | `["TODO", "FIXME", "NOTE"]` | 要搜尋並高亮顯示的標籤清單（會代入 `$TAGS`，並在依標籤分組時作為排序依據）。 |
| `betterWelcome.todoTree.regex` | `string` | `(?://\|#\|/\*\|^\s*\*\|<!--\|--\|;)\s*\b($TAGS)\b\s*:?\s*(.*?)(?:\*/\|-->)?$` | 用於掃描註解的正規表示式；使用 `$TAGS` 作為 `betterWelcome.todoTree.tags` 的佔位符。 |
| `betterWelcome.todoTree.regexCaseSensitive` | `boolean` | `true` | Todo Tree 搜尋的正規表示式是否區分大小寫（與 Better Todo Tree 預設行為一致）。 |

## 使用方式

- 預設情況下，當 VS Code 啟動且未開啟任何工作區資料夾時會自動開啟（首次執行時會停用預設的啟動編輯器）。你可將 `betterWelcome.openOnStartup` 改為 `"always"` 以在每次啟動時開啟，或設為 `"never"` 停用自動開啟。
- 隨時可透過命令面板（`Ctrl+Shift+P` / `Cmd+Shift+P`）執行 **Show Better Welcome Page**（`betterWelcome.show`）手動開啟。

## 隱私與驗證

- **使用 VS Code 內建驗證**：GitHub 登入透過 VS Code 內建的 GitHub 驗證機制（`vscode.authentication.getSession`）進行，憑證與存取權杖（Token）皆由 VS Code 管理，本擴充套件不會額外儲存。
- **權限範圍（Scopes）**：僅要求 `read:user`（個人資料與貢獻活動）與 `repo`（專案、Pull Requests 與 CI 狀態）權限。
- **直接與官方 API 通訊**：所有請求皆由本機直接傳送至 GitHub 官方 GraphQL API（`https://api.github.com/graphql`），不經過任何第三方伺服器，也不會收集遙測資料。
- **可選擇不登入**：GitHub 登入完全為選用功能；未登入時，本機工作區功能（本機 Git 貢獻熱圖、Source Control、Todo Tree 與本機分支）仍可離線正常使用。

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

此指令會編譯擴充功能並產生 `.vsix` 檔案（例如 `better-welcome-page-0.1.0.vsix`）。你可以透過 VS Code 命令面板中的 **Extensions: Install from VSIX...** 或執行以下指令進行安裝：

```bash
code --install-extension better-welcome-page-0.1.0.vsix
```
