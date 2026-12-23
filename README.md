<p align="center">
  <img src="./src-tauri/icons/icon.png" width="144" height="144" alt="Simple Editor app icon">
</p>

<h1 align="center">Simple Editor</h1>

<p align="center">
  <strong>專注、快速、留在本機的 Windows 文字與 Markdown 編輯器。</strong>
</p>

<p align="center">
  <a href="https://github.com/yshung1971/simple-editor/releases/latest">
    <img src="https://img.shields.io/github/v/release/yshung1971/simple-editor?label=release&style=flat-square" alt="Latest release">
  </a>
  <a href="https://github.com/yshung1971/simple-editor/actions/workflows/build-windows.yml">
    <img src="https://github.com/yshung1971/simple-editor/actions/workflows/build-windows.yml/badge.svg?branch=main" alt="Windows build">
  </a>
  <a href="https://github.com/yshung1971/simple-editor/blob/main/LICENSE">
    <img src="https://img.shields.io/github/license/yshung1971/simple-editor?label=license&style=flat-square" alt="License">
  </a>
  <img src="https://img.shields.io/badge/platform-Windows%20x64-0078D4?style=flat-square" alt="Windows x64">
  <img src="https://img.shields.io/badge/Tauri-2-24C8D8?style=flat-square" alt="Tauri 2">
</p>

<p align="center">
  <a href="#繁體中文">繁體中文</a> ·
  <a href="#english">English</a> ·
  <a href="https://github.com/yshung1971/simple-editor/releases/latest">下載</a> ·
  <a href="docs/SETTINGS.md">Settings reference</a>
</p>

---

## 繁體中文

Simple Editor 是一套以 Windows 為主的本機文字與 Markdown 編輯器，使用
Tauri 2、React、TypeScript 與 CodeMirror 6 製作。它不以取代完整 IDE 為目標，
而是把開啟本機文字檔、編輯、Markdown 預覽與未儲存內容恢復做好。

它不是 Zed、VS Code 或其他編輯器的 fork，也不包含帳號、AI、Git、terminal、
協作或遠端開發功能。

### 主要功能

| 類別     | 功能                                                                                                                                                                                                          |
| -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 編輯     | UTF-8／UTF-16／UTF-32／ANSI／Big5 自動偵測與原編碼儲存、多分頁、拖曳排序、未儲存標記、Tab 游標縮排；單一 instance 支援左右 editor pane，分頁可移至另一 pane 或 Clone（同一文件雙向即時同步）                  |
| 搜尋     | 底部單列 Find／Replace、大小寫／全字／Regex、匹配數量與上下導覽、Go to Line、可搜尋的分頁清單                                                                                                                 |
| 編輯命令 | Undo、Redo、Toggle Comment、Duplicate Line、Move Line、Delete Line                                                                                                                                            |
| Vim 模式 | 可在 GUI Settings 的 Editor 分頁或 `settings.json` 開啟 `editor.vimMode`，提供 Vim 按鍵、模式狀態列、混合相對行號，以及接上 simple-editor 的儲存、關閉、重載與分頁 Ex 指令；預設關閉                          |
| 語法高亮 | JavaScript／TypeScript、JSON、HTML／XML、CSS、Python、Rust、C／C++、YAML、SQL、Shell、PowerShell、INI／Rainmeter；INI 支援 `[Section]` 摺疊                                                                   |
| Markdown | GFM 表格、task list、HTML sanitization、相對圖片、程式碼高亮、Preview 外部連結                                                                                                                                |
| 圖表     | Mermaid 圖表、自動配色與縮放                                                                                                                                                                                  |
| 預覽     | 三種 Markdown 模式（不預覽／原始檔＋預覽／僅預覽）、可調整 Editor／Preview 比例、點擊原文與預覽同步                                                                                                           |
| 桌面整合 | Open With、拖放開檔、命令列開檔、single／multi instance、Windows 11 Snap Layout、上下邊緣雙擊垂直最大化、tab bar 空白處 Ctrl+雙擊最大化／還原、tab bar 空白處原生視窗選單、視窗工具列與行號區停用原生右鍵選單                                       |
| 鍵盤操作 | `F10` 選單、`F1`／`Ctrl+Shift+P` 命令面板、`Ctrl+P` 分頁搜尋、`F6` 焦點循環、方向鍵分頁與選單導覽、對話框焦點圈限與關閉後還焦                                                                                 |
| 外觀     | 六套內建完整配色（Nordic Slate、Warm Espresso、Solarized Paper、One、GitHub、Nord；各含 Light／Dark）、可從 `settings.json` 新增 custom color theme、可獨立的 Markdown Default／Zed、行號、Word Wrap、UI zoom |
| 工作恢復 | Hot exit 恢復分頁、內容、左右 pane、Clone、游標與捲動位置；所有視窗仍共用單一全域 snapshot                                                                                                                    |
| 外部變更 | 回到視窗或切換分頁時自動檢查磁碟上的檔案變更，也可使用 `F5` 或右鍵選單重新載入                                                                                                                                |

### 支援的檔案格式

| 語言／格式       | 副檔名                                 |
| ---------------- | -------------------------------------- |
| Markdown         | `.md`、`.markdown`                     |
| JavaScript／JSX  | `.js`、`.jsx`                          |
| TypeScript／TSX  | `.ts`、`.tsx`                          |
| JSON             | `.json`                                |
| INI／Rainmeter   | `.ini`、`.inc`；支援 `[Section]` 摺疊  |
| HTML／XML        | `.html`、`.htm`、`.xml`                |
| CSS              | `.css`                                 |
| Python           | `.py`                                  |
| Rust             | `.rs`                                  |
| C／C header      | `.c`、`.h`                             |
| C++／C++ header  | `.cpp`、`.cxx`、`.cc`、`.hpp`          |
| YAML             | `.yaml`、`.yml`                        |
| SQL              | `.sql`                                 |
| Shell／Bash／Zsh | `.sh`、`.bash`、`.zsh`                 |
| PowerShell       | `.ps1`                                 |
| Plain Text       | `.txt`、`.log`；其他文字檔以純文字開啟 |

### 下載現成版本

一般使用者請從 [Releases](https://github.com/yshung1971/simple-editor/releases/latest)
下載：

| 檔案                            | 用途                                   |
| ------------------------------- | -------------------------------------- |
| `simple-editor.exe`             | Windows x64 portable executable        |
| `simple-editor-windows-x64.zip` | 包含 portable EXE 的 ZIP               |
| `SHA256.txt`                    | GitHub Actions 建置產生的 EXE checksum |

下載 ZIP 後：

1. 解壓縮 ZIP。
2. 執行 `simple-editor.exe`。
3. 不需要安裝器，也不需要管理員權限。

> [!NOTE]
> EXE 目前沒有程式碼簽章，因此 Windows SmartScreen 可能顯示警告。

執行需求：

- Windows 10 或 Windows 11 x64
- Microsoft Edge WebView2 Runtime

Windows 11 通常已包含 WebView2。若缺少或損壞，請安裝
[Microsoft Edge WebView2 Runtime](https://developer.microsoft.com/microsoft-edge/webview2/)。

### 從 Source 自行 Rebuild

以下流程以 Windows x64 與 PowerShell 為準。第一次建置需要下載 Rust crates，
可能需要數分鐘到十幾分鐘。

#### 1. 準備工具

| 工具                                                                                    | 需求                                            | 用途                                            |
| --------------------------------------------------------------------------------------- | ----------------------------------------------- | ----------------------------------------------- |
| [Node.js](https://nodejs.org/)                                                          | Node.js 24、npm                                 | 安裝前端依賴與執行 Vite                         |
| [Rust](https://rustup.rs/)                                                              | stable toolchain                                | 編譯 Tauri native executable                    |
| [Visual Studio Build Tools](https://visualstudio.microsoft.com/visual-cpp-build-tools/) | Desktop development with C++、MSVC、Windows SDK | 提供 Rust 所需的 `link.exe` 與 Windows headers  |
| [WebView2 Runtime](https://developer.microsoft.com/microsoft-edge/webview2/)            | Evergreen Runtime                               | 執行 Tauri application                          |
| Git                                                                                     | 可選                                            | 使用 `git clone` 取得 source；下載 ZIP 時不需要 |

安裝完工具後關閉舊的 PowerShell，重新開啟，確認：

```powershell
node --version
npm --version
rustc --version
cargo --version
```

Node 應為 `v24.x`，Rust 應顯示 stable toolchain。

Visual Studio Build Tools 安裝時，請勾選：

- **Desktop development with C++**
- **MSVC v143 C++ build tools**
- **Windows 10/11 SDK**

#### 2. 取得 Source

方法 A：Git clone

```powershell
git clone https://github.com/yshung1971/simple-editor.git
cd simple-editor
```

方法 B：從 GitHub 下載 ZIP

1. 開啟 [Simple Editor repository](https://github.com/yshung1971/simple-editor)。
2. 點擊綠色 **Code** 按鈕。
3. 選擇 **Download ZIP**。
4. 解壓縮 ZIP。
5. 在解壓後的資料夾開啟 PowerShell。

正確的 source root 必須直接看得到：

```text
package.json
package-lock.json
src\
src-tauri\
```

如果 PowerShell 內看不到 `package.json`，表示你還在上一層或錯誤的資料夾。

#### 3. 安裝依賴

在 source root 執行：

```powershell
npm ci
```

請使用 `npm ci`，不要使用 `npm install`。`npm ci` 會依照
`package-lock.json` 安裝固定版本，結果較容易重現。

#### 4. 啟動 Native 開發版

```powershell
npm run tauri dev
```

這個命令會先啟動 Vite，再開啟真正的 Tauri desktop window。不需要另外先執行
`npm run dev`。

若只想在瀏覽器檢查前端：

```powershell
npm run dev
```

瀏覽器模式不包含原生開檔、Tauri window controls 與部分桌面整合。

#### 5. 編譯 Windows Portable EXE

```powershell
npm run tauri build -- --no-bundle
```

輸出位置：

```text
src-tauri\target\release\simple-editor.exe
```

`--no-bundle` 會產生單一 portable EXE，不建立 MSI／NSIS installer。這個命令會先
執行 production frontend build，再編譯 Rust release executable。

若要自行產生 ZIP 與 checksum：

```powershell
$exe = "src-tauri\target\release\simple-editor.exe"
Get-FileHash $exe -Algorithm SHA256 |
  Format-List |
  Out-File -Encoding utf8 SHA256.txt
Compress-Archive -LiteralPath $exe -DestinationPath simple-editor-windows-x64.zip
```

可以執行 `npm run build` 只建置前端 `dist\`，但它不會產生 native EXE。

#### 6. 不裝本機 Rust 工具链：使用 GitHub Actions

Repository 已包含 Windows build workflow。適合不想在本機安裝 Rust 與 C++ Build
Tools 的情況。

自動建置：

1. 修改程式碼並 push 到 `main`。
2. 開啟 [Build Windows portable](https://github.com/yshung1971/simple-editor/actions/workflows/build-windows.yml) workflow。
3. 等待最新的 run 完成。
4. 在 run 頁面下載 `simple-editor-windows-x64` artifact。

手動建置：

1. 開啟 repository 的 **Actions** 頁面。
2. 左側選擇 **Build Windows portable**。
3. 點擊 **Run workflow**。
4. 選擇 branch 後執行。

> [!IMPORTANT]
> GitHub Actions artifact 是 CI 建置輸出；一般使用者仍應從 Releases 頁面下載正式版本。
>
> Workflow 會忽略純 Markdown 與 `docs/` 變更。如果只改 README，不會自動觸發
> Windows build，請使用 **Run workflow** 手動執行。

Workflow 執行的內容：

- Production dependency audit
- TypeScript、ESLint、Prettier、Node tests
- Rust tests
- Tauri release build
- 20 MB portable EXE 大小限制
- ZIP 與 SHA-256 上傳

#### 7. 常見建置問題

| 錯誤                      | 原因與處理方式                                                 |
| ------------------------- | -------------------------------------------------------------- |
| `npm` 無法辨識            | 安裝 Node.js 24，重新開啟 PowerShell                           |
| `cargo`／`rustc` 無法辨識 | 安裝 Rustup，重新開啟 PowerShell，執行 `rustup default stable` |
| 找不到 `link.exe`         | 安裝 Visual Studio C++ Build Tools 與 Windows SDK              |
| `MSB8020`／MSVC 找不到    | 確認已安裝 MSVC v143 build tools                               |
| WebView2 找不到           | 安裝 Evergreen WebView2 Runtime                                |
| 修改沒有反映              | 完全關閉舊程式，再執行 `npm run tauri build -- --no-bundle`    |
| SmartScreen 警告          | EXE 未簽章；確認來源與 SHA-256 後再執行                        |

需要清除 Rust build cache 時，請在 source root 執行：

```powershell
Remove-Item -Recurse -Force .\src-tauri\target
npm run tauri build -- --no-bundle
```

### settings.json 完整說明

Simple Editor 使用 UTF-8 JSON 設定檔：

```text
%APPDATA%\com.yshung.simpleeditor\settings.json
```

以目前使用者為例：

```text
C:\Users\<你的帳號>\AppData\Roaming\com.yshung.simpleeditor\settings.json
```

開啟方式：

1. 點擊左上角選單按鈕。
2. 選擇 **Tools → Settings**。
3. 或使用 `Ctrl+,`。
4. GUI Settings 左下角可選擇 **Open settings.json** 進入進階 JSON 模式。

在 GUI Settings 按下 **Apply** 後，設定會寫入 `settings.json`、立即套用並保持
dialog 開啟；按下 **Save changes** 則儲存後關閉。大多數 UI 設定會立即套用。
GUI 提供一般、編輯器、預覽與行為四個分類。

#### 設定檔示例

`colorThemes` 與 `previewThemes` 完整保存在 `settings.json`；內建 theme 未填的色值
會由 [`src/config/theme-defaults.json`](src/config/theme-defaults.json) 補齊。
`colorThemes` 也可新增自訂 key：`name` 是 General 下拉選單顯示名稱，`base` 可繼承
任一內建或另一個 custom theme，再以 `dark`／`light` 逐色覆寫。下列為儲存前的精簡
示例；第一次儲存後會展開完整色表，且 custom 的 `base` 不再保存。
General 下拉中的 custom theme 右側有 X；按下會先顯示確認，確認後才從目前的設定
draft 移除，按 **Apply** 或 **Save changes** 才會寫入 `settings.json`。九個內建
theme（Nordic Slate、Warm Espresso、Solarized Paper、One、GitHub、Nord Arctic、
Catppuccin Soft、Tokyo Night、Everforest Zen）沒有 X；若刪除目前選取的 custom
theme，會回退到 Nordic Slate（`nordic`）。

```json
{
  "version": 11,
  "uiLanguage": "zh-TW",
  "themeMode": "dark",
  "themePalette": "customnight",
  "colorThemes": {
    "nordic": {
      "dark": { "accent": "#88c0d0" },
      "light": { "accent": "#5e81ac" }
    },
    "customnight": {
      "name": "Custom Night",
      "base": "nordic",
      "dark": { "accent": "#ff00aa" },
      "light": { "accent": "#aa00ff" }
    }
  },
  "previewThemes": {
    "zed": {
      "dark": { "editorBg": "#282c33" },
      "light": { "editorBg": "#fafafa" }
    }
  },
  "previewMode": "split",
  "splitPercent": 0.5,
  "zoomLevel": 1,
  "editor": {
    "fontFamily": "\"Cascadia Code\", \"Cascadia Mono\", Consolas, \"Courier New\", monospace",
    "fontSize": 14.5,
    "lineHeight": 1.65,
    "tabSize": 2,
    "wordWrap": false,
    "lineNumbers": true,
    "vimMode": false,
    "vimRelativeLineNumbers": true
  },
  "preview": {
    "theme": "default",
    "fontFamily": "Charter, Georgia, serif",
    "fontSize": 16,
    "maxWidth": 780,
    "tableFontSize": 14,
    "codeFontSize": 14.4,
    "badgeHeight": 22
  },
  "behavior": {
    "restoreUnsavedTabs": true,
    "confirmOnClose": true,
    "instanceMode": "multi",
    "recentFilesLimit": 5
  },
  "window": {
    "width": 1200,
    "height": 800
  }
}
```

#### Root Settings

| 欄位            | Available values                                           | 預設                  | 說明                                                                        |
| --------------- | ---------------------------------------------------------- | --------------------- | --------------------------------------------------------------------------- |
| `version`       | `11`                                                       | `11`                  | Settings schema 版本；舊值會正規化為 `11`                                   |
| `uiLanguage`    | `"en"`、`"zh-TW"`                                          | `"en"`                | English／繁體中文 UI                                                        |
| `themeMode`     | `"light"`、`"dark"`                                        | 首次跟隨系統          | Light／dark theme                                                           |
| `themePalette`  | `colorThemes` 中的任一 key（九個內建＋自訂 key）           | `"nordic"`            | General 的配色主題；搭配 `themeMode` 切換該 theme 的 Light／Dark            |
| `colorThemes`   | 內建／自訂 key × `name`、選填 `base`、`dark`／`light` 色表 | `theme-defaults.json` | 完整視窗配色；custom 可繼承內建或另一 custom theme，並即時轉成 CSS 變數     |
| `previewThemes` | `default`／`zed` × `dark`／`light` 色表                    | `theme-defaults.json` | Markdown viewer 專用配色；與 `themePalette` 獨立，可分別編輯 Default 與 Zed |
| `previewMode`   | `"off"`、`"split"`、`"previewOnly"`                        | `"split"`             | Markdown 預覽模式：不預覽、原始檔＋預覽、僅預覽；工具列預覽按鈕會依序切換   |
| `splitPercent`  | `0.25`–`0.75`                                              | `0.5`                 | Editor 在 workspace 所佔比例                                                |
| `zoomLevel`     | `0.5`–`2.0`                                                | `1.0`                 | 整個 UI 縮放；`2.0` 代表 200%                                               |

#### Editor Settings

| 欄位                 | Available values     | 預設              | 說明                                                                                                          |
| -------------------- | -------------------- | ----------------- | ------------------------------------------------------------------------------------------------------------- |
| `editor.fontFamily`  | CSS font-family 字串 | `"Cascadia Code", "Cascadia Mono", Consolas, "Courier New", monospace` | Editor 字型堆疊；GUI 下拉選單讀取系統已安裝字型，先列等寬字型，也接受自訂堆疊         |
| `editor.fontSize`    | `10`–`32`            | `14.5`            | Editor 字級，單位為 CSS px                                                                                    |
| `editor.lineHeight`  | `1.1`–`2.4`          | `1.65`            | 無單位行高倍率                                                                                                |
| `editor.tabSize`     | 整數 `1`–`8`         | `2`               | Tab 顯示寬度；小數會四捨五入                                                                                  |
| `editor.wordWrap`    | `true`、`false`      | `false`           | 自動換行                                                                                                      |
| `editor.lineNumbers` | `true`、`false`      | `true`            | 顯示行號                                                                                                      |
| `editor.vimMode`     | `true`、`false`      | `false`           | 啟用 CodeMirror Vim 按鍵、模式狀態列與 simple-editor 檔案／分頁 Ex 指令；可在 GUI Settings 的 Editor 分頁開關 |
| `editor.vimRelativeLineNumbers` | `true`、`false` | `true` | Vim 模式中目前行顯示絕對行號，其他行顯示相對距離；非 Vim 模式維持絕對行號 |

Vim 模式啟用且 `editor.vimRelativeLineNumbers` 開啟時，左側行號會隨主游標更新；每個 editor pane
各自顯示自己的游標位置。`Go to Line` 的輸入方式和狀態列不變：純數字是絕對行號，`+5`／`-3`
才依目前游標相對移動，狀態列持續顯示目前絕對行號。

#### Preview Settings

| 欄位                    | Available values     | 預設                        | 說明                                                                                                             |
| ----------------------- | -------------------- | --------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| `preview.theme`         | `"default"`、`"zed"` | `"default"`                 | Markdown viewer 專用配色；兩者都只套用於 preview，且不受 General Color theme 影響；色值可從 `previewThemes` 自訂 |
| `preview.fontFamily`    | CSS font-family 字串 | `"Charter, Georgia, serif"` | Markdown preview 字型；下拉選單同樣讀取系統已安裝字型並先列等寬字型                                              |

Editor 與 Preview 的字體下拉選單不是固定 presets：Windows 原生 app 透過 GDI 列舉實際安裝的字體；
Vite browser preview 使用 Chromium Local Font Access API，可能顯示授權提示。選取後會儲存成
`"字體名稱", monospace` 或 `"字體名稱", sans-serif` 的 CSS font stack，並保留自訂堆疊選項。
| `preview.fontSize`      | `10`–`32`            | `16`                        | 一般 preview 字級                                                                                                |
| `preview.maxWidth`      | `420`–`1600`         | `780`                       | Markdown 內容最大寬度                                                                                            |
| `preview.tableFontSize` | `10`–`32`            | `14`                        | Markdown 表格字級                                                                                                |
| `preview.codeFontSize`  | `10`–`32`            | `14.4`                      | Inline code／code block 字級                                                                                     |
| `preview.badgeHeight`   | `16`–`64`            | `22`                        | shields.io badge 高度                                                                                            |

#### Behavior Settings

| 欄位                          | Available values      | 預設      | 說明                                                            |
| ----------------------------- | --------------------- | --------- | --------------------------------------------------------------- |
| `behavior.restoreUnsavedTabs` | `true`、`false`       | `true`    | 啟用 hot exit，恢復分頁、內容、左右 pane、Clone、游標與捲動位置 |
| `behavior.confirmOnClose`     | `true`、`false`       | `true`    | 關閉未儲存「分頁」時顯示確認；關閉整個視窗仍使用 hot exit       |
| `behavior.instanceMode`       | `"single"`、`"multi"` | `"multi"` | `single` 重用既有視窗；`multi` 允許獨立 process／window         |
| `behavior.recentFilesLimit`   | 整數 `3`–`10`         | `5`       | File → Recently Opened 顯示的檔案數量                           |

`instanceMode` 會在 Tauri 啟動時讀取。切換前請完全結束所有 Simple Editor
process。

`recentFilesLimit` 只控制選單顯示數量；最近開啟的檔案路徑保存在 workspace
session，不會寫入 `settings.json`。

#### Window Settings

| 欄位            | Available values   | 預設   | 說明                                |
| --------------- | ------------------ | ------ | ----------------------------------- |
| `window.width`  | 整數 `640`–`10000` | `1200` | 一般視窗寬度，單位為 logical pixels |
| `window.height` | 整數 `480`–`10000` | `800`  | 一般視窗高度，單位為 logical pixels |

視窗尺寸也會由應用程式自動寫回；maximized 狀態會保留最後的一般視窗尺寸。

#### 設定值如何驗證

- 檔案必須是一個合法 JSON object。
- 不支援 JSON comments 或 trailing commas。
- 無效的 boolean、number 或 string 會使用預設值。
- 超出範圍的數字會 clamp 到最小或最大值。
- `tabSize`、`window.width`、`window.height` 會四捨五入為整數。
- Font-family 會 trim，最長保留 240 字元。
- 已知的單一字體名稱與舊預設會展開成完整後備堆疊；其他自訂堆疊會原樣保留。
- `colorThemes` 的 custom key 必須以 Unicode 字母或數字開頭，後續只允許字母、數字、
  `_`、`-`，最長 48 字元；`__proto__`、`prototype`、`constructor` 會被忽略。
- Custom theme 的 `name` 會 trim，最長 60 字元；省略或空白時使用 key。
- Custom theme 的 `base` 可指向內建或另一個 custom theme；未知 base、self-base 與
  循環繼承會回退到 `nordic`。儲存後 `base` 不保留，色表會展開。
- `themePalette` 指向不存在的 theme 時回退到 `nordic`。
- 未知欄位會在下次儲存時被忽略。
- `version` 會一律寫回 `11`。
- 舊版 `previewVisible` 會遷移：`true` → `"split"`、`false` → `"off"`。

更完整的英文版本請見 [docs/SETTINGS.md](docs/SETTINGS.md)。

### 全鍵盤操作

Simple Editor 的選單、分頁、設定、確認對話框、Preview 與視窗按鈕都能用鍵盤
操作；常用動作可直接按快捷鍵，其他命令可從命令面板尋找。

| 功能                       | 快捷鍵                                                                                                                                                                                 |
| -------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 開啟應用程式選單           | `F10`                                                                                                                                                                                  |
| 命令面板                   | `F1` 或 `Ctrl+Shift+P`                                                                                                                                                                 |
| 搜尋並切換已開啟分頁       | `Ctrl+P`                                                                                                                                                                               |
| 下一個／上一個分頁         | `Ctrl+PageDown`／`Ctrl+PageUp`，桌面版也支援 `Ctrl+Tab`／`Ctrl+Shift+Tab`；瀏覽器 preview 可用 `Alt+PageDown`／`Alt+PageUp`                                                            |
| 直接選第 N 個分頁          | `Alt+1` 至 `Alt+8`；`Alt+9` 選最後一個                                                                                                                                                 |
| 分頁重排                   | 分頁列聚焦時 `Ctrl+←`／`Ctrl+→`；`Ctrl+P` 清單開啟時 `Ctrl+↑`／`Ctrl+↓`；全域 `Ctrl+Shift+PageUp`／`Ctrl+Shift+PageDown`，瀏覽器 preview 也可用 `Ctrl+Alt+PageUp`／`Ctrl+Alt+PageDown` |
| 循環焦點                   | `F6`／`Shift+F6`：上方工具列 → Editor → 分割線 → Preview                                                                                                                               |
| 切換 Markdown preview mode | `Ctrl+Shift+M`                                                                                                                                                                         |
| 摺疊／展開程式碼區塊       | 游標在區塊行：`Ctrl+Shift+[`／`Ctrl+Shift+]`；全部：`Ctrl+Alt+[`／`Ctrl+Alt+]`，也可從命令面板選取                                                                                   |
| 開啟外部連結               | Preview 在連結上單擊；Editor 在 URL 上按 `Ctrl+Click`，支援 `http`／`https`／`mailto`                                                                                                  |
| 分頁操作選單               | 分頁聚焦時按 `Shift+F10` 或 Context Menu 鍵                                                                                                                                            |
| 重新命名目前分頁           | `F2`                                                                                                                                                                                   |
| 從磁碟重新載入             | `F5`                                                                                                                                                                                   |
| 開檔／新檔／儲存／另存新檔 | `Ctrl+O`／`Ctrl+N`／`Ctrl+S`／`Ctrl+Shift+S`                                                                                                                                           |
| 關閉目前分頁               | `Ctrl+W`                                                                                                                                                                               |
| 開啟 Settings              | `Ctrl+,`                                                                                                                                                                               |
| 切換行號／Word Wrap        | `Ctrl+Shift+L`／`Alt+Z`                                                                                                                                                                |
| 放大／縮小／重設縮放       | `Ctrl+=`／`Ctrl+-`／`Ctrl+0`                                                                                                                                                           |
| 開啟視窗系統選單           | `Alt+Space`，或從命令面板選「開啟視窗選單」                                                                                                                                            |

- 選單與分頁操作選單支援方向鍵、`Home`／`End`、`Enter`；右方向鍵進入子選單，
  左方向鍵返回，`Esc` 關閉並回到觸發位置。
- 命令面板輸入搜尋字詞後，用上下方向鍵選取、`Enter` 執行、`Esc` 關閉；不可用的
  命令不會列出。
- 命令面板的 View 類別包含 `Fold Current Block`、`Unfold Current Block`、`Fold All`、`Unfold All`（繁中：摺疊目前區塊、展開目前區塊、全部摺疊、全部展開），唯讀分頁也可使用。
- 分頁列只有一個 Tab stop；在分頁列用左右方向鍵切換分頁，不會把焦點跳進編輯器。
- 分頁列聚焦時，`Ctrl+←`／`Ctrl+→` 會移動目前分頁、保留焦點並自動捲動保持可見；Editor 內的相同按鍵仍是按字移動游標。
- `Ctrl+P` 開啟分頁清單後，在搜尋框按 `Ctrl+↑`／`Ctrl+↓` 會移動目前分頁；焦點在清單項目時則移動該項目，兩處都會保留焦點。
- 在 `Ctrl+P` 清單中，`Space` 會切換到焦點所在的分頁但保持清單開啟；`Enter` 則切換並關閉清單。
- 滑鼠拖曳分頁靠近分頁列左右邊緣時會自動捲動，可跨過目前可見範圍繼續排序。
- Settings 的分類 tabs 可用方向鍵／`Home`／`End` 切換；所有 modal 都會圈限 Tab
  焦點，`Esc` 取消或關閉後回到原本位置。
- Preview 取得焦點後可用方向鍵、`PageUp`／`PageDown`、`Home`／`End` 捲動，
  `Esc` 回到編輯器。分割線取得焦點後用方向鍵調整，`Home` 重設為 50%。
- 輸入中文組字時不會觸發快捷鍵；Vim 模式的單鍵命令仍由 CodeMirror 處理。

### Portable 資料位置

應用程式是 portable EXE，但不是零足跡程式。設定與未儲存 workspace 恢復資料會放在：

```text
%APPDATA%\com.yshung.simpleeditor\
```

主要檔案：

- `settings.json`
- workspace recovery data

### 專案結構

```text
simple-editor/
├─ src/                         React、TypeScript、CodeMirror UI
├─ src-tauri/                   Rust／Tauri native application
│  ├─ icons/                    PNG、ICO、ICNS 與平台 icon
│  └─ tauri.conf.json           Window 與 bundle 設定
├─ tests/                       Node tests
├─ docs/                        設定與維護文件
├─ .github/workflows/           Windows CI build
├─ package.json                 Frontend scripts／dependencies
└─ README.md
```

### 驗證指令

```powershell
npm run test
npm run check
npm run lint
npm run format:check
npm run build
cargo test --manifest-path src-tauri/Cargo.toml
```

完整 native release 驗證：

```powershell
npm run tauri build -- --no-bundle
```

### 授權

MIT

---

## English

Simple Editor is a focused, local-first Windows text and Markdown editor built
with Tauri 2, React, TypeScript, and CodeMirror 6. It is an independent project,
not a fork of Zed or VS Code.

### Highlights

- Portable Windows x64 executable
- Multi-tab UTF-8/UTF-16/UTF-32/ANSI/Big5 editing with encoding detection,
  original-encoding saves, and hot-exit recovery
- Single-instance left/right editor panes with Move to Other View and Clone to
  Other View; cloned views share live document edits while keeping independent
  cursors and scroll positions
- GFM Markdown preview, sanitized HTML, clickable external links, and Mermaid
  diagrams
- Markdown preview modes for editor only, split editor + preview, and preview
  only, with click synchronization in split view
- Syntax highlighting for JavaScript/TypeScript, JSON, HTML/XML, CSS, Python,
  Rust, C/C++, YAML, SQL, Shell, PowerShell, and INI/Rainmeter, including
  foldable `[Section]` blocks
- Bottom Find/Replace panel with match case, whole word, regular expressions,
  match count, and previous/next navigation
- Searchable tabs, comments, line movement, and tab management
- Full keyboard navigation with `F10` menus, `F1`/`Ctrl+Shift+P` command
  palette, `Ctrl+P` tab search, `F6` focus cycling, arrow-key menus and tabs,
  trapped modal focus, and reliable focus restoration
- Six built-in full-window color themes with light/dark variants plus
  JSON-defined custom themes that can inherit a built-in or another custom
  theme and override tokens,
  independent Default/Zed Markdown preview palettes, configurable line numbers,
  word wrap, and UI zoom
- External-change detection when returning to the window or switching tabs,
  plus `F5` and context-menu reload
- Native open-file, drag-and-drop, Open With, command-line integration, Windows
  11 Snap Layout, double-click vertical-edge maximize, Ctrl+double-click on
  empty tab-bar space to maximize or restore, a system window menu on empty
  tab-bar space, and native context-menu suppression on window chrome and
  line-number gutters

### Supported Formats

| Language / format  | Extensions                                          |
| ------------------ | --------------------------------------------------- |
| Markdown           | `.md`, `.markdown`                                  |
| JavaScript / JSX   | `.js`, `.jsx`                                       |
| TypeScript / TSX   | `.ts`, `.tsx`                                       |
| JSON               | `.json`                                             |
| INI / Rainmeter    | `.ini`, `.inc`; foldable `[Section]` blocks         |
| HTML / XML         | `.html`, `.htm`, `.xml`                             |
| CSS                | `.css`                                              |
| Python             | `.py`                                               |
| Rust               | `.rs`                                               |
| C / C header       | `.c`, `.h`                                          |
| C++ / C++ header   | `.cpp`, `.cxx`, `.cc`, `.hpp`                       |
| YAML               | `.yaml`, `.yml`                                     |
| SQL                | `.sql`                                              |
| Shell / Bash / Zsh | `.sh`, `.bash`, `.zsh`                              |
| PowerShell         | `.ps1`                                              |
| Plain Text         | `.txt`, `.log`; other text files open as plain text |

### Download

Use the latest [Release](https://github.com/yshung1971/simple-editor/releases/latest).
The portable executable requires Windows 10/11 x64 and
[WebView2 Runtime](https://developer.microsoft.com/microsoft-edge/webview2/).

### Rebuild On Windows

Install:

- Node.js 24 and npm
- Rust stable
- Visual Studio Build Tools with Desktop development with C++ and Windows SDK
- WebView2 Runtime

From the source root:

```powershell
npm ci
npm run tauri dev
```

Build the portable executable:

```powershell
npm run tauri build -- --no-bundle
```

Output:

```text
src-tauri\target\release\simple-editor.exe
```

For a no-local-toolchain build, push to `main` or manually run the
[Build Windows portable](https://github.com/yshung1971/simple-editor/actions/workflows/build-windows.yml)
workflow and download the `simple-editor-windows-x64` artifact. Markdown-only
changes are ignored by the automatic trigger, so use **Run workflow** manually.

### Settings

Settings are stored at:

```text
%APPDATA%\com.yshung.simpleeditor\settings.json
```

Open **Menu → Tools → Settings** or press `Ctrl+,`. Use the GUI controls for
common preferences, or choose **Open settings.json** for advanced direct editing.

Supported values are identical to the Traditional Chinese settings tables above.
The complete English reference is available in [docs/SETTINGS.md](docs/SETTINGS.md).

### Keyboard Navigation

| Action                          | Shortcut                                                                                                                                                                                                                 |
| ------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Open application menu           | `F10`                                                                                                                                                                                                                    |
| Command palette                 | `F1` or `Ctrl+Shift+P`                                                                                                                                                                                                   |
| Search and switch open tabs     | `Ctrl+P`                                                                                                                                                                                                                 |
| Next / previous tab             | `Ctrl+PageDown` / `Ctrl+PageUp`; desktop also supports `Ctrl+Tab` / `Ctrl+Shift+Tab`; browser preview can use `Alt+PageDown` / `Alt+PageUp`                                                                              |
| Select tab by position          | `Alt+1` through `Alt+8`; `Alt+9` selects the last tab                                                                                                                                                                    |
| Reorder tabs                    | `Ctrl+←` / `Ctrl+→` while a tab is focused; `Ctrl+↑` / `Ctrl+↓` in the `Ctrl+P` tab list; globally `Ctrl+Shift+PageUp` / `Ctrl+Shift+PageDown`, and browser preview can also use `Ctrl+Alt+PageUp` / `Ctrl+Alt+PageDown` |
| Cycle focus                     | `F6` / `Shift+F6`: top toolbar → editor → split divider → preview                                                                                                                                                        |
| Cycle Markdown preview mode     | `Ctrl+Shift+M`                                                                                                                                                                                                           |
| Fold / unfold code block        | With the cursor on the block line: `Ctrl+Shift+[` / `Ctrl+Shift+]`; all blocks: `Ctrl+Alt+[` / `Ctrl+Alt+]`, or choose from the command palette                                                                    |
| Open external links             | Click a link in Preview; `Ctrl+Click` a URL in Editor (`http`, `https`, or `mailto`)                                                                                                                                     |
| Open tab actions                | `Shift+F10` or the Context Menu key while a tab is focused                                                                                                                                                               |
| Rename / reload active tab      | `F2` / `F5`                                                                                                                                                                                                              |
| Open / new / save / save as     | `Ctrl+O` / `Ctrl+N` / `Ctrl+S` / `Ctrl+Shift+S`                                                                                                                                                                          |
| Close active tab                | `Ctrl+W`                                                                                                                                                                                                                 |
| Open Settings                   | `Ctrl+,`                                                                                                                                                                                                                 |
| Toggle line numbers / word wrap | `Ctrl+Shift+L` / `Alt+Z`                                                                                                                                                                                                 |
| Zoom in / out / reset           | `Ctrl+=` / `Ctrl+-` / `Ctrl+0`                                                                                                                                                                                           |
| Open window menu                | `Alt+Space`, or **Open window menu** in the command palette                                                                                                                                                              |

Menus and the tab actions menu support arrow keys, `Home`/`End`, `Enter`, and
`Escape`. The command palette filters as you type, navigates with the arrow
keys, and runs the selected command with `Enter`. Disabled commands are omitted.
The command palette includes Fold Current Block, Unfold Current Block, Fold
All, and Unfold All under View; these also work on read-only tabs.
A focused preview scrolls with standard navigation keys and returns to the
editor with `Escape`. Modals trap Tab focus and restore focus when closed.
Shortcuts are suppressed during IME composition, and Vim single-key commands
continue to be handled by CodeMirror.
While a tab is focused, `Ctrl+←` / `Ctrl+→` reorders that tab, keeps focus on
it, and scrolls the tab strip to keep it visible. The same keys inside the
editor retain word-by-word cursor movement.
In the `Ctrl+P` tab list, `Ctrl+↑` / `Ctrl+↓` reorders the active tab from the
search field, or the focused row when a list item has focus.
In the same list, `Space` switches to the focused tab without closing the list,
while `Enter` switches and closes it.
Dragging a tab near either end of the tab strip scrolls it automatically so the
tab can be moved beyond the currently visible range.
The tab actions menu also provides Move to Other View and Clone to Other View.
Cloned views share one live document; closing one clone keeps the other view
open, and closing the final dirty view asks for confirmation.

### Validation

```powershell
npm run test
npm run check
npm run lint
npm run format:check
npm run build
cargo test --manifest-path src-tauri/Cargo.toml
```

### License

MIT
