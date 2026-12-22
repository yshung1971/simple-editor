export type ThemeMode = "light" | "dark";
export type ThemePalette = string;
export type UiLanguage = "en" | "zh-TW";
export type InstanceMode = "single" | "multi";
export type PreviewMode = "off" | "split" | "previewOnly";
export type PreviewTheme = "default" | "zed";

export type ThemeColors = {
  tabbarBg: string;
  tabActiveBg: string;
  tabInactiveText: string;
  accent: string;
  editorBg: string;
  gutterBg: string;
  gutterText: string;
  gutterActiveText: string;
  activeLine: string;
  textMain: string;
  cursor: string;
  statusbarBg: string;
  statusbarText: string;
  readonly: string;
  dirty: string;
  locked: string;
  borderColor: string;
};

export type ThemeVariants = {
  light: ThemeColors;
  dark: ThemeColors;
};

export type ColorThemeDefinition = ThemeVariants & {
  name: string;
};

export type ColorThemeMap = Record<ThemePalette, ColorThemeDefinition>;
export type PreviewThemeMap = Record<PreviewTheme, ThemeVariants>;

export type EditorTab = {
  id: string;
  path: string | null;
  name: string;
  content: string;
  savedContent: string;
  encoding: string;
  contentDeferred?: boolean;
};

export type EditorViewState = {
  cursor: number;
  line?: number;
  column?: number;
  scrollTop: number;
};

export type EditorPaneState = {
  id: "left" | "right";
  tabIds: string[];
  pinnedTabIds: string[];
  readOnlyTabIds: string[];
  activeTabId: string | null;
  viewStates: Record<string, EditorViewState>;
};

export type WorkspaceSnapshot = {
  version: 4;
  updatedAt: number;
  tabs: EditorTab[];
  panes: EditorPaneState[];
  activePaneId: "left" | "right";
  paneSplitPercent: number;
  recentPaths?: string[];
  activeTabId: string | null;
  themeMode: ThemeMode;
  previewMode: PreviewMode;
  splitPercent?: number;
  zoomLevel?: number;
};

export type EditorSettings = {
  fontFamily: string;
  fontSize: number;
  lineHeight: number;
  tabSize: number;
  wordWrap: boolean;
  lineNumbers: boolean;
  vimMode: boolean;
  vimRelativeLineNumbers: boolean;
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
  version: 11;
  uiLanguage: UiLanguage;
  themeMode: ThemeMode;
  themePalette: ThemePalette;
  colorThemes: ColorThemeMap;
  previewThemes: PreviewThemeMap;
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
