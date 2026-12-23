# Simple Editor Settings Reference

Simple Editor stores user settings as a UTF-8 JSON document.

```text
%APPDATA%\com.yshung.simpleeditor\settings.json
```

For the current user, this normally resolves to:

```text
C:\Users\<user>\AppData\Roaming\com.yshung.simpleeditor\settings.json
```

Open **Menu > Tools > Settings** or press `Ctrl+,` to use the GUI Settings
dialog. Choose **Open settings.json** in the dialog for direct JSON editing.
**Apply** writes the active settings file and applies most settings immediately
without closing the dialog; **Save changes** saves and closes it. Some settings,
such as `behavior.instanceMode`, are read only when a new process starts.

## Version 11 Example

Theme colors are stored in `settings.json`. Missing tokens for the nine built-in
themes are filled from
[`src/config/theme-defaults.json`](../src/config/theme-defaults.json).
Additional keys under `colorThemes` define custom themes. `name` is shown in the
General color-theme dropdown, `base` inherits any built-in or other custom
theme, and `dark`/`light` override individual tokens. The example below is a
compact input before the first save expands the color maps. After saving, a
custom theme keeps `name`, `dark`, and `light`; `base` is no longer saved.
Each custom theme has an X button in the General color-theme dropdown. Clicking
X asks for confirmation, then removes the custom theme from the current
settings draft; **Apply** or **Save changes** persists the removal. The nine
built-in themes (Nordic Slate, Warm Espresso, Solarized Paper, One, GitHub,
Nord Arctic, Catppuccin Soft, Tokyo Night, and Everforest Zen) cannot be
deleted. Removing the currently selected custom theme falls back to Nordic
Slate (`nordic`).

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

## Validation

- The file must contain one valid JSON object.
- JSON comments and trailing commas are not supported.
- Invalid boolean, number, or string field types use their default value.
- Numeric values outside the documented range are clamped to the nearest limit.
- `tabSize` and `window.width`/`window.height` are rounded to integers.
- Font-family values are trimmed and limited to 240 characters.
- Known single font names and legacy defaults expand to a complete fallback stack.
- Empty or invalid font-family values use the built-in default.
- Theme color values must be CSS colors (hex, rgb/rgba, hsl/hsla, or a named
  color). Invalid values fall back to the matching default token.
- Custom theme keys must start with a Unicode letter or number and may contain
  only Unicode letters, numbers, `_`, and `-`, up to 48 characters.
  `__proto__`, `prototype`, and `constructor` are rejected.
- A custom theme's absent or blank `name` uses its key. Names are trimmed and
  limited to 60 characters.
- A custom theme's `base` may reference any built-in or custom theme. Missing,
  unknown, self-referencing, and cyclic bases fall back to `nordic`.
- Saving expands custom color maps and drops the input-only `base` field.
- A `themePalette` that does not exist in `colorThemes` falls back to `nordic`.
- Legacy `editor.theme` is migrated into `themePalette`; it is no longer saved.
- Unknown fields are ignored when the settings are normalized and saved.
- `version` is always normalized to `11`.
- Legacy `previewVisible` is migrated when `previewMode` is absent:
  `true` becomes `"split"` and `false` becomes `"off"`.

## Root Parameters

| Parameter       | Available values                                                      | Default                                               | Description                                                                                                                                                               |
| --------------- | --------------------------------------------------------------------- | ----------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `version`       | `11`                                                                  | `11`                                                  | Settings schema version. Older or unknown input is normalized to `11`.                                                                                                    |
| `uiLanguage`    | `"en"`, `"zh-TW"`                                                     | `"en"`                                                | UI language. Invalid values fall back to English.                                                                                                                         |
| `themeMode`     | `"light"`, `"dark"`                                                   | System theme on first run; `"dark"` for invalid input | Light or dark appearance.                                                                                                                                                 |
| `themePalette`  | Any key in `colorThemes` (nine built-ins plus custom keys)            | `"nordic"`                                            | General color theme. Combine with `themeMode` to select that theme's Light or Dark variant.                                                                               |
| `colorThemes`   | Built-in and custom keys with `name`, optional `base`, `dark`/`light` | `theme-defaults.json`                                 | Full-window colors. Custom themes can inherit a built-in or another custom theme, then override individual tokens; each token maps to live CSS variables.                 |
| `previewThemes` | `default` and `zed`, each with `dark` and `light` token sets          | `theme-defaults.json`                                 | Editable Markdown-viewer palettes, independent of `themePalette`.                                                                                                         |
| `previewMode`   | `"off"`, `"split"`, `"previewOnly"`                                   | `"split"`                                             | Markdown preview mode: editor only, editor plus preview, or preview only. The preview button in the tab bar cycles these modes. Non-Markdown files always use the editor. |
| `splitPercent`  | `0.25` to `0.75`                                                      | `0.5`                                                 | Editor share of the workspace. The layout is horizontal on wide windows and vertical in the compact layout.                                                               |
| `zoomLevel`     | `0.5` to `2.0`                                                        | `1.0`                                                 | Whole-UI zoom. `1.0` is 100% and `2.0` is 200%. Keyboard zoom changes by 0.1 per step.                                                                                    |

## Editor Parameters

| Parameter            | Available values       | Default           | Description                                                                                                                                                          |
| -------------------- | ---------------------- | ----------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `editor.fontFamily`  | CSS font-family string | `"Cascadia Code", "Cascadia Mono", Consolas, "Courier New", monospace` | Editor font or font stack. The GUI dropdown enumerates installed system fonts, groups monospace families first, and also accepts a custom stack.                     |
| `editor.fontSize`    | `10` to `32`           | `14.5`            | Editor font size in CSS pixels.                                                                                                                                      |
| `editor.lineHeight`  | `1.1` to `2.4`         | `1.65`            | Unitless line-height multiplier.                                                                                                                                     |
| `editor.tabSize`     | Integer `1` to `8`     | `2`               | Rendered tab width. Decimal input is rounded.                                                                                                                        |
| `editor.wordWrap`    | `true`, `false`        | `false`           | Enables or disables word wrapping.                                                                                                                                   |
| `editor.lineNumbers` | `true`, `false`        | `true`            | Shows or hides editor line numbers. It can also be toggled from the application menu.                                                                                |
| `editor.vimMode`     | `true`, `false`        | `false`           | Enables CodeMirror Vim keybindings, a mode status bar, and the simple-editor file/tab Ex commands below. It can also be toggled from the Editor tab in GUI Settings. |
| `editor.vimRelativeLineNumbers` | `true`, `false` | `true` | Uses hybrid relative line numbers while Vim mode is active: the current line shows its absolute number and other lines show their distance from it. Non-Vim mode stays absolute. |

Editor and Preview font dropdowns are loaded at runtime instead of using static presets. The Windows
native app enumerates installed families through GDI; the Vite browser preview uses Chromium Local
Font Access (`queryLocalFonts()`), which may ask for permission. Installed monospace families are
listed before other system fonts. Selecting a family stores a CSS font stack with the appropriate
generic `monospace` or `sans-serif` fallback, and the custom-stack option remains available.

With Vim mode active and `editor.vimRelativeLineNumbers` enabled, each editor pane follows its own
main cursor. `Go to Line` keeps its existing behavior: a plain number is an absolute line, while
`+5` or `-3` moves relative to the current line. The status bar continues to show the absolute line.

When Vim mode is enabled, these Ex commands use simple-editor's existing
file and tab workflows:

| Command                    | Behavior                                                                         |
| -------------------------- | -------------------------------------------------------------------------------- |
| `:w`, `:w!`                | Save the active tab. `:w!` overwrites an external disk conflict.                 |
| `:wa`, `:wa!`              | Save all open tabs sequentially.                                                 |
| `:q`                       | Close the active tab. Dirty tabs use the normal confirmation setting.            |
| `:q!`                      | Close the active tab without saving.                                             |
| `:qa`, `:qa!`              | Close all tabs, with or without the normal unsaved confirmation.                 |
| `:wq`, `:wq!`, `:x`, `:x!` | Save the active tab, then close it only if saving succeeds.                      |
| `:wqa`, `:wqa!`            | Save all tabs, then close them if every save succeeds.                           |
| `:e`, `:edit`              | Open the file picker. In the desktop app, a supplied path opens that file.       |
| `:e!`, `:edit!`            | Reload the active file from disk without the conflict prompt in the desktop app. |
| `:enew`                    | Create a new untitled tab.                                                       |
| `:bn`, `:bnext`            | Switch to the next open tab, wrapping at the end.                                |
| `:bp`, `:bprevious`        | Switch to the previous open tab, wrapping at the beginning.                      |

The filename argument form of `:w` is not implemented; use Save As for untitled
files. Vim motions, operators, registers, search, substitute, undo, and redo
are provided by `@replit/codemirror-vim`.

## Preview Parameters

| Parameter               | Available values       | Default                     | Description                                                                                                                                                      |
| ----------------------- | ---------------------- | --------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `preview.theme`         | `"default"`, `"zed"`   | `"default"`                 | Markdown preview palette. Both options apply only to the Markdown viewer and can be selected independently of `themePalette`; edit values under `previewThemes`. |
| `preview.fontFamily`    | CSS font-family string | `"Charter, Georgia, serif"` | Markdown preview font or font stack.                                                                                                                             |
| `preview.fontSize`      | `10` to `32`           | `16`                        | Markdown preview font size in CSS pixels.                                                                                                                        |
| `preview.maxWidth`      | `420` to `1600`        | `780`                       | Maximum Markdown content width in CSS pixels.                                                                                                                    |
| `preview.tableFontSize` | `10` to `32`           | `14`                        | Markdown table font size in CSS pixels.                                                                                                                          |
| `preview.codeFontSize`  | `10` to `32`           | `14.4`                      | Inline and block code font size in CSS pixels.                                                                                                                   |
| `preview.badgeHeight`   | `16` to `64`           | `22`                        | Height of shields.io badge images in CSS pixels.                                                                                                                 |

## Behavior Parameters

| Parameter                     | Available values      | Default   | Description                                                                                                                           |
| ----------------------------- | --------------------- | --------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| `behavior.restoreUnsavedTabs` | `true`, `false`       | `true`    | Restores open tabs, unsaved content, cursor positions, and scroll positions after restart.                                            |
| `behavior.confirmOnClose`     | `true`, `false`       | `true`    | Shows the unsaved-content confirmation before closing dirty tabs. App/window close always uses hot exit instead of this confirmation. |
| `behavior.instanceMode`       | `"single"`, `"multi"` | `"multi"` | `single` focuses the existing window and opens requested files as tabs. `multi` allows independent processes and windows.             |
| `behavior.recentFilesLimit`   | Integer `3` to `10`   | `5`       | Number of entries shown under File > Recently Opened.                                                                                 |

`instanceMode` is read before the Tauri application starts. Completely close all
Simple Editor processes before changing between `single` and `multi`.

`recentFilesLimit` only controls the number shown in the menu. Recent file paths
are stored in the workspace session and are not written into `settings.json`.

## Window Parameters

| Parameter       | Available values         | Default | Description                                                                                                   |
| --------------- | ------------------------ | ------- | ------------------------------------------------------------------------------------------------------------- |
| `window.width`  | Integer `640` to `10000` | `1200`  | Last normal window width in logical pixels. The operating system and monitor layout can further constrain it. |
| `window.height` | Integer `480` to `10000` | `800`   | Last normal window height in logical pixels. A maximized window retains the last normal size.                 |

## Applying Changes

- Most settings loaded from this file are applied when the app starts.
- Saving GUI Settings or an edited `settings.json` tab applies most UI settings
  immediately.
- `behavior.instanceMode` requires a complete process restart.
- Window dimensions are also persisted automatically when the window is closed.
- App/window close writes the complete workspace before exiting, so unsaved
  state is restored on the next launch.
- If the settings tab is clean, Simple Editor synchronizes it with the current
  `settings.json` content when the window regains focus or when `F5` is used.
- If `settings.json` changes outside Simple Editor while the app is running, the
  app preserves that external edit and reports a conflict before overwriting it.
