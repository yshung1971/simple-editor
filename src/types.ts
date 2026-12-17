export type ThemeMode = "light" | "dark";
export type UiLanguage = "en" | "zh-TW";
export type InstanceMode = "single" | "multi";
export type PreviewMode = "off" | "split" | "previewOnly";
export type PreviewTheme = "default" | "zed";
export type EditorTheme = "default" | "one" | "github" | "nord";

export type EditorTab = {
  id: string;
  path: string | null;
  name: string;
  content: string;
  savedContent: string;
  encoding: string;
  cursor: number;
  line?: number;
  column?: number;
  scrollTop: number;
  contentDeferred?: boolean;
};

export type WorkspaceSnapshot = {
  version: 2;
  updatedAt: number;
  tabs: EditorTab[];
  recentPaths?: string[];
  activeTabId: string | null;
  themeMode: ThemeMode;
  previewMode: PreviewMode;
  splitPercent?: number;
  zoomLevel?: number;
};

export type EditorSettings = {
  theme: EditorTheme;
  fontFamily: string;
  fontSize: number;
  lineHeight: number;
  tabSize: number;
  wordWrap: boolean;
  lineNumbers: boolean;
  vimMode: boolean;
};

export type PreviewSettings = {
  theme: PreviewTheme;
  fontFamily: string;
  fontSize: number;
  maxWidth: number;
  tableFontSize: number;
  codeFontSize: number;
  badgeHeight: number;
};

export type BehaviorSettings = {
  restoreUnsavedTabs: boolean;
  confirmOnClose: boolean;
  instanceMode: InstanceMode;
  recentFilesLimit: number;
};

export type WindowSettings = {
  width: number;
  height: number;
};

export type UserSettings = {
  version: 9;
  uiLanguage: UiLanguage;
  themeMode: ThemeMode;
  previewMode: PreviewMode;
  splitPercent: number;
  zoomLevel: number;
  editor: EditorSettings;
  preview: PreviewSettings;
  behavior: BehaviorSettings;
  window: WindowSettings;
};

export type FilePayload = {
  path: string;
  name: string;
  content: string;
  encoding: string;
};
