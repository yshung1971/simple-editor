import type {
  BehaviorSettings,
  EditorSettings,
  EditorTheme,
  InstanceMode,
  PreviewTheme,
  PreviewSettings,
  ThemeMode,
  UiLanguage,
  UserSettings,
  WindowSettings,
} from "../types";
import { DEFAULT_PREVIEW_MODE, normalizePreviewMode } from "./previewMode.ts";
import {
  DEFAULT_RECENT_FILES,
  MAX_RECENT_FILES,
  MIN_RECENT_FILES,
} from "./recentFiles.ts";

export const DEFAULT_EDITOR_SETTINGS: EditorSettings = {
  theme: "default",
  fontFamily: "Cascadia Code",
  fontSize: 14.5,
  lineHeight: 1.65,
  tabSize: 2,
  wordWrap: false,
  lineNumbers: true,
  vimMode: false,
};

export const DEFAULT_PREVIEW_SETTINGS: PreviewSettings = {
  theme: "default",
  fontFamily: "Charter, Georgia, serif",
  fontSize: 16,
  maxWidth: 780,
  tableFontSize: 14,
  codeFontSize: 14.4,
  badgeHeight: 22,
};

export const DEFAULT_BEHAVIOR_SETTINGS: BehaviorSettings = {
  restoreUnsavedTabs: true,
  confirmOnClose: true,
  instanceMode: "multi",
  recentFilesLimit: DEFAULT_RECENT_FILES,
};

export const DEFAULT_WINDOW_SETTINGS: WindowSettings = {
  width: 1200,
  height: 800,
};

function clamp(value: number, minimum: number, maximum: number) {
  return Math.min(maximum, Math.max(minimum, value));
}

function finiteNumber(value: unknown, fallback: number) {
  return typeof value === "number" && Number.isFinite(value) ? value : fallback;
}

function booleanValue(value: unknown, fallback: boolean) {
  return typeof value === "boolean" ? value : fallback;
}

function fontFamily(value: unknown, fallback: string) {
  if (typeof value !== "string") {
    return fallback;
  }
  const trimmed = value.trim().slice(0, 240);
  return trimmed || fallback;
}

function record(value: unknown) {
  return value && typeof value === "object"
    ? (value as Record<string, unknown>)
    : {};
}

function editorTheme(value: unknown): EditorTheme {
  return value === "one" || value === "github" || value === "nord"
    ? value
    : "default";
}

function previewTheme(value: unknown): PreviewTheme {
  return value === "zed" ? "zed" : "default";
}

export function createDefaultUserSettings(themeMode: ThemeMode): UserSettings {
  return {
    version: 9,
    uiLanguage: "en",
    themeMode,
    previewMode: DEFAULT_PREVIEW_MODE,
    splitPercent: 0.5,
    zoomLevel: 1,
    editor: { ...DEFAULT_EDITOR_SETTINGS },
    preview: { ...DEFAULT_PREVIEW_SETTINGS },
    behavior: { ...DEFAULT_BEHAVIOR_SETTINGS },
    window: { ...DEFAULT_WINDOW_SETTINGS },
  };
}

export function normalizeUserSettings(value: unknown): UserSettings {
  const root = record(value);
  const editor = record(root.editor);
  const preview = record(root.preview);
  const behavior = record(root.behavior);
  const windowSettings = record(root.window);
  const themeMode: ThemeMode =
    root.themeMode === "light" || root.themeMode === "dark"
      ? root.themeMode
      : "dark";
  const uiLanguage: UiLanguage = root.uiLanguage === "zh-TW" ? "zh-TW" : "en";
  const instanceMode: InstanceMode =
    behavior.instanceMode === "single" ? "single" : "multi";

  return {
    version: 9,
    uiLanguage,
    themeMode,
    previewMode: normalizePreviewMode(root.previewMode, root.previewVisible),
    splitPercent: clamp(finiteNumber(root.splitPercent, 0.5), 0.25, 0.75),
    zoomLevel: clamp(finiteNumber(root.zoomLevel, 1), 0.5, 2),
    editor: {
      theme: editorTheme(editor.theme),
      fontFamily: fontFamily(
        editor.fontFamily,
        DEFAULT_EDITOR_SETTINGS.fontFamily,
      ),
      fontSize: clamp(
        finiteNumber(editor.fontSize, DEFAULT_EDITOR_SETTINGS.fontSize),
        10,
        32,
      ),
      lineHeight: clamp(
        finiteNumber(editor.lineHeight, DEFAULT_EDITOR_SETTINGS.lineHeight),
        1.1,
        2.4,
      ),
      tabSize: Math.round(
        clamp(
          finiteNumber(editor.tabSize, DEFAULT_EDITOR_SETTINGS.tabSize),
          1,
          8,
        ),
      ),
      wordWrap: booleanValue(editor.wordWrap, DEFAULT_EDITOR_SETTINGS.wordWrap),
      lineNumbers: booleanValue(
        editor.lineNumbers,
        DEFAULT_EDITOR_SETTINGS.lineNumbers,
      ),
      vimMode: booleanValue(editor.vimMode, DEFAULT_EDITOR_SETTINGS.vimMode),
    },
    preview: {
      theme: previewTheme(preview.theme),
      fontFamily: fontFamily(
        preview.fontFamily,
        DEFAULT_PREVIEW_SETTINGS.fontFamily,
      ),
      fontSize: clamp(
        finiteNumber(preview.fontSize, DEFAULT_PREVIEW_SETTINGS.fontSize),
        10,
        32,
      ),
      maxWidth: clamp(
        finiteNumber(preview.maxWidth, DEFAULT_PREVIEW_SETTINGS.maxWidth),
        420,
        1600,
      ),
      tableFontSize: clamp(
        finiteNumber(
          preview.tableFontSize,
          DEFAULT_PREVIEW_SETTINGS.tableFontSize,
        ),
        10,
        32,
      ),
      codeFontSize: clamp(
        finiteNumber(
          preview.codeFontSize,
          DEFAULT_PREVIEW_SETTINGS.codeFontSize,
        ),
        10,
        32,
      ),
      badgeHeight: clamp(
        finiteNumber(preview.badgeHeight, DEFAULT_PREVIEW_SETTINGS.badgeHeight),
        16,
        64,
      ),
    },
    behavior: {
      restoreUnsavedTabs: booleanValue(
        behavior.restoreUnsavedTabs,
        DEFAULT_BEHAVIOR_SETTINGS.restoreUnsavedTabs,
      ),
      confirmOnClose: booleanValue(
        behavior.confirmOnClose,
        DEFAULT_BEHAVIOR_SETTINGS.confirmOnClose,
      ),
      instanceMode,
      recentFilesLimit: Math.round(
        clamp(
          finiteNumber(
            behavior.recentFilesLimit,
            DEFAULT_BEHAVIOR_SETTINGS.recentFilesLimit,
          ),
          MIN_RECENT_FILES,
          MAX_RECENT_FILES,
        ),
      ),
    },
    window: {
      width: Math.round(
        clamp(
          finiteNumber(windowSettings.width, DEFAULT_WINDOW_SETTINGS.width),
          640,
          10000,
        ),
      ),
      height: Math.round(
        clamp(
          finiteNumber(windowSettings.height, DEFAULT_WINDOW_SETTINGS.height),
          480,
          10000,
        ),
      ),
    },
  };
}

export function parseUserSettings(content: string): UserSettings {
  const parsed: unknown = JSON.parse(content);
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new Error("settings.json must contain a JSON object");
  }
  return normalizeUserSettings(parsed);
}

export function serializeUserSettings(settings: UserSettings) {
  const normalized = normalizeUserSettings(settings);
  return `${JSON.stringify(normalized, null, 2)}\n`;
}
