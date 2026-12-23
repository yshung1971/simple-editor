import type { UiLanguage } from "../types";

export type AppText = {
  menuButton: string;
  openApplicationMenu: string;
  applicationMenu: string;
  file: string;
  edit: string;
  view: string;
  tabs: string;
  tools: string;
  window: string;
  about: string;
  aboutTitle: string;
  aboutDescription: string;
  desktopApp: string;
  version: string;
  build: string;
  built: string;
  openFile: string;
  newFile: string;
  windowDragHelp: string;
  recentlyOpened: string;
  noRecentFiles: string;
  save: string;
  saveAs: string;
  closeFile: string;
  saveAll: string;
  commandPalette: string;
  commandPalettePlaceholder: string;
  noMatchingCommands: string;
  focusEditor: string;
  focusOtherPane: string;
  focusPreview: string;
  focusSplitDivider: string;
  focusNextRegion: string;
  focusPreviousRegion: string;
  nextTab: string;
  previousTab: string;
  moveTabLeft: string;
  moveTabRight: string;
  cyclePreviewMode: string;
  foldCurrentBlock: string;
  unfoldCurrentBlock: string;
  foldAll: string;
  unfoldAll: string;
  zoomIn: string;
  zoomOut: string;
  resetZoom: string;
  openSettingsJson: string;
  openWindowMenu: string;
  undo: string;
  redo: string;
  findReplace: string;
  goToLine: string;
  toggleLineComment: string;
  duplicateLine: string;
  moveLineUp: string;
  moveLineDown: string;
  deleteLine: string;
  showLineNumbers: string;
  hideLineNumbers: string;
  enableWordWrap: string;
  disableWordWrap: string;
  settings: string;
  exit: string;
  useLightTheme: string;
  useDarkTheme: string;
  scrollTabsLeft: string;
  scrollTabsRight: string;
  openTabsList: string;
  searchOpenTabs: string;
  noMatchingTabs: string;
  openFiles: string;
  dragToReorder: string;
  middleClickToClose: string;
  previewModeOff: string;
  previewModeSplit: string;
  previewModePreviewOnly: string;
  minimize: string;
  minimizeWindow: string;
  maximize: string;
  restore: string;
  maximizeWindow: string;
  restoreWindow: string;
  close: string;
  closeWindow: string;
  editor: string;
  preview: string;
  resizeEditorPreview: string;
  resizeEditorPreviewHelp: string;
  resizeEditorPanes: string;
  resizeEditorPanesHelp: string;
  moveToOtherView: string;
  cloneToOtherView: string;
  emptyTitle: string;
  emptyDescription: string;
  notSavedYet: string;
  line: string;
  column: string;
  tabActions: string;
  pinTab: string;
  unpinTab: string;
  setReadOnly: string;
  disableReadOnly: string;
  pinned: string;
  readOnly: string;
  unpinBeforeClose: string;
  closeTab: string;
  closeOtherTabs: string;
  closeTabsRight: string;
  closeSavedTabs: string;
  copyFullPath: string;
  openContainingFolder: string;
  reloadFromDisk: string;
  rename: string;
  reloadModifiedTitle: string;
  hasExternalChanges: string;
  reloadAndLoseChanges: string;
  keepEditorChanges: string;
  overwriteFile: string;
  closeWithoutSaving: string;
  closeWithoutSavingAction: string;
  closeTabsWithoutSaving: string;
  hasUnsavedChanges: string;
  unsavedTabCount: (count: number) => string;
  cancelClose: string;
  cancel: string;
  loading: string;
};

const EN_TEXT: AppText = {
  menuButton: "Menu",
  openApplicationMenu: "Open application menu",
  applicationMenu: "Application menu",
  file: "File",
  edit: "Edit",
  view: "View",
  tabs: "Tabs",
  tools: "Tools",
  window: "Window",
  about: "About",
  aboutTitle: "About Simple Editor",
  aboutDescription:
    "A focused editor for Markdown and code, designed to keep your files local and your attention on the words.",
  desktopApp: "Desktop app",
  version: "Version",
  build: "Build",
  built: "Built",
  openFile: "Open file",
  newFile: "New file",
  windowDragHelp:
    "Double-click for New File, Ctrl+Double-click to maximize/restore, or Drag to move window",
  recentlyOpened: "Recently Opened",
  noRecentFiles: "No recent files",
  save: "Save",
  saveAs: "Save As",
  closeFile: "Close File",
  saveAll: "Save All",
  commandPalette: "Command palette",
  commandPalettePlaceholder: "Type a command...",
  noMatchingCommands: "No matching commands",
  focusEditor: "Focus editor",
  focusOtherPane: "Focus other pane",
  focusPreview: "Focus preview",
  focusSplitDivider: "Focus split divider",
  focusNextRegion: "Focus next region",
  focusPreviousRegion: "Focus previous region",
  nextTab: "Next tab",
  previousTab: "Previous tab",
  moveTabLeft: "Move tab left",
  moveTabRight: "Move tab right",
  cyclePreviewMode: "Cycle Markdown preview mode",
  foldCurrentBlock: "Fold Current Block",
  unfoldCurrentBlock: "Unfold Current Block",
  foldAll: "Fold All",
  unfoldAll: "Unfold All",
  zoomIn: "Zoom in",
  zoomOut: "Zoom out",
  resetZoom: "Reset zoom",
  openSettingsJson: "Open settings.json",
  openWindowMenu: "Open window menu (Move / Size)",
  undo: "Undo",
  redo: "Redo",
  findReplace: "Find and Replace",
  goToLine: "Go to Line",
  toggleLineComment: "Toggle Comment",
  duplicateLine: "Duplicate Line",
  moveLineUp: "Move Line Up",
  moveLineDown: "Move Line Down",
  deleteLine: "Delete Line",
  showLineNumbers: "Show Line Numbers",
  hideLineNumbers: "Hide Line Numbers",
  enableWordWrap: "Enable Word Wrap",
  disableWordWrap: "Disable Word Wrap",
  settings: "Settings",
  exit: "Exit",
  useLightTheme: "Use light theme",
  useDarkTheme: "Use dark theme",
  scrollTabsLeft: "Scroll tabs left",
  scrollTabsRight: "Scroll tabs right",
  openTabsList: "Open tabs",
  searchOpenTabs: "Search open tabs",
  noMatchingTabs: "No matching open files",
  openFiles: "Open files",
  dragToReorder: "drag to reorder",
  middleClickToClose: "middle-click to close",
  previewModeOff: "Preview: editor only (click for split preview)",
  previewModeSplit: "Preview: editor and preview (click for preview only)",
  previewModePreviewOnly: "Preview: preview only (click to hide preview)",
  minimize: "Minimize",
  minimizeWindow: "Minimize window",
  maximize: "Maximize",
  restore: "Restore",
  maximizeWindow: "Maximize window",
  restoreWindow: "Restore window",
  close: "Close",
  closeWindow: "Close window",
  editor: "Editor",
  preview: "Preview",
  resizeEditorPreview: "Resize editor and preview",
  resizeEditorPreviewHelp: "Drag to resize. Double-click to reset.",
  resizeEditorPanes: "Resize editor panes",
  resizeEditorPanesHelp: "Drag to resize. Double-click to reset.",
  moveToOtherView: "Move to Other View",
  cloneToOtherView: "Clone to Other View",
  emptyTitle: "Open a text file",
  emptyDescription: "Start with an existing document or create a blank one.",
  notSavedYet: "Not saved yet",
  line: "Ln",
  column: "Col",
  tabActions: "Tab actions",
  pinTab: "Pin Tab",
  unpinTab: "Unpin Tab",
  setReadOnly: "Set Read-Only",
  disableReadOnly: "Disable Read-Only",
  pinned: "Pinned",
  readOnly: "Read-Only",
  unpinBeforeClose: "Unpin this tab before closing it.",
  closeTab: "Close",
  closeOtherTabs: "Close Other Tabs",
  closeTabsRight: "Close Tabs to the Right",
  closeSavedTabs: "Close Saved Tabs",
  copyFullPath: "Copy Full Path",
  openContainingFolder: "Open Containing Folder",
  reloadFromDisk: "Reload from Disk",
  rename: "Rename",
  reloadModifiedTitle: "File changed on disk",
  hasExternalChanges:
    "changed outside Simple Editor and also has unsaved edits here.",
  reloadAndLoseChanges: "Reload from disk",
  keepEditorChanges: "Keep my changes",
  overwriteFile: "Overwrite File",
  closeWithoutSaving: "Close without saving?",
  closeWithoutSavingAction: "Close without saving",
  closeTabsWithoutSaving: "Close tabs without saving?",
  hasUnsavedChanges: "has unsaved changes.",
  unsavedTabCount: (count) =>
    count === 1
      ? "1 tab has unsaved changes."
      : `${count} tabs have unsaved changes.`,
  cancelClose: "Cancel close",
  cancel: "Cancel",
  loading: "Opening editor...",
};

const ZH_TW_TEXT: AppText = {
  menuButton: "選單",
  openApplicationMenu: "開啟應用程式選單",
  applicationMenu: "應用程式選單",
  file: "檔案",
  edit: "編輯",
  view: "檢視",
  tabs: "分頁",
  tools: "工具",
  window: "視窗",
  about: "關於",
  aboutTitle: "關於 Simple Editor",
  aboutDescription:
    "專注於 Markdown 與程式碼的桌面編輯器，讓檔案留在本機，也讓注意力回到文字本身。",
  desktopApp: "桌面應用程式",
  version: "版本",
  build: "組建",
  built: "建置時間",
  openFile: "開啟檔案",
  newFile: "新增檔案",
  windowDragHelp: "按兩下新增檔案，Ctrl+按兩下最大化／還原，或拖曳移動視窗",
  recentlyOpened: "最近開啟",
  noRecentFiles: "沒有最近開啟的檔案",
  save: "儲存",
  saveAs: "另存新檔",
  closeFile: "關閉檔案",
  saveAll: "全部儲存",
  commandPalette: "命令面板",
  commandPalettePlaceholder: "輸入命令...",
  noMatchingCommands: "沒有符合的命令",
  focusEditor: "聚焦編輯器",
  focusOtherPane: "切換到另一編輯窗格",
  focusPreview: "聚焦預覽",
  focusSplitDivider: "聚焦分割線",
  focusNextRegion: "聚焦下一個區域",
  focusPreviousRegion: "聚焦上一個區域",
  nextTab: "下一個分頁",
  previousTab: "上一個分頁",
  moveTabLeft: "分頁向左移動",
  moveTabRight: "分頁向右移動",
  cyclePreviewMode: "切換 Markdown 預覽模式",
  foldCurrentBlock: "摺疊目前區塊",
  unfoldCurrentBlock: "展開目前區塊",
  foldAll: "全部摺疊",
  unfoldAll: "全部展開",
  zoomIn: "放大介面",
  zoomOut: "縮小介面",
  resetZoom: "重設縮放",
  openSettingsJson: "開啟 settings.json",
  openWindowMenu: "開啟視窗選單（移動／調整大小）",
  undo: "復原",
  redo: "重做",
  findReplace: "尋找與取代",
  goToLine: "前往行",
  toggleLineComment: "切換註解",
  duplicateLine: "複製目前行",
  moveLineUp: "向上移動行",
  moveLineDown: "向下移動行",
  deleteLine: "刪除目前行",
  showLineNumbers: "顯示行號",
  hideLineNumbers: "隱藏行號",
  enableWordWrap: "啟用自動換行",
  disableWordWrap: "停用自動換行",
  settings: "設定",
  exit: "結束",
  useLightTheme: "使用淺色主題",
  useDarkTheme: "使用深色主題",
  scrollTabsLeft: "向左捲動分頁",
  scrollTabsRight: "向右捲動分頁",
  openTabsList: "開啟的分頁",
  searchOpenTabs: "搜尋已開啟的分頁",
  noMatchingTabs: "沒有符合的已開啟檔案",
  openFiles: "已開啟檔案",
  dragToReorder: "拖曳可重新排序",
  middleClickToClose: "滑鼠中鍵可關閉",
  previewModeOff: "預覽：不預覽（點擊切換為原始檔＋預覽）",
  previewModeSplit: "預覽：原始檔＋Markdown 預覽（點擊切換為僅預覽）",
  previewModePreviewOnly: "預覽：僅預覽（點擊切換為不預覽）",
  minimize: "最小化",
  minimizeWindow: "最小化視窗",
  maximize: "最大化",
  restore: "還原",
  maximizeWindow: "最大化視窗",
  restoreWindow: "還原視窗",
  close: "關閉",
  closeWindow: "關閉視窗",
  editor: "編輯器",
  preview: "預覽",
  resizeEditorPreview: "調整編輯器與預覽大小",
  resizeEditorPreviewHelp: "拖曳調整大小，按兩下重設。",
  resizeEditorPanes: "調整編輯窗格大小",
  resizeEditorPanesHelp: "拖曳調整大小，按兩下重設。",
  moveToOtherView: "移至另一檢視",
  cloneToOtherView: "複製到另一檢視",
  emptyTitle: "開啟文字檔",
  emptyDescription: "開啟既有文件，或建立空白檔案。",
  notSavedYet: "尚未儲存",
  line: "行",
  column: "欄",
  tabActions: "分頁操作",
  pinTab: "固定分頁",
  unpinTab: "取消固定分頁",
  setReadOnly: "設為唯讀",
  disableReadOnly: "取消唯讀",
  pinned: "已固定",
  readOnly: "唯讀",
  unpinBeforeClose: "請先取消固定此分頁再關閉。",
  closeTab: "關閉",
  closeOtherTabs: "關閉其它索引標籤",
  closeTabsRight: "關閉右邊的項目",
  closeSavedTabs: "關閉已儲存的項目",
  copyFullPath: "複製完整路徑",
  openContainingFolder: "開啟檔案所在之資料夾",
  reloadFromDisk: "從磁碟重新載入",
  rename: "重新命名",
  reloadModifiedTitle: "磁碟上的檔案已變更",
  hasExternalChanges: "已在外部被修改，且目前分頁也有未儲存的變更。",
  reloadAndLoseChanges: "從磁碟重新載入",
  keepEditorChanges: "保留編輯器內容",
  overwriteFile: "覆寫檔案",
  closeWithoutSaving: "要在未儲存的情況下關閉嗎？",
  closeWithoutSavingAction: "不儲存並關閉",
  closeTabsWithoutSaving: "要在未儲存的情況下關閉分頁嗎？",
  hasUnsavedChanges: "有未儲存的變更。",
  unsavedTabCount: (count) => `${count} 個分頁有未儲存的變更。`,
  cancelClose: "取消關閉",
  cancel: "取消",
  loading: "正在開啟編輯器...",
};

export function appText(uiLanguage: UiLanguage): AppText {
  return uiLanguage === "zh-TW" ? ZH_TW_TEXT : EN_TEXT;
}
