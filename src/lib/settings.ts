import type {
  BehaviorSettings,
  ColorThemeDefinition,
  ColorThemeMap,
  EditorSettings,
  InstanceMode,
  PreviewThemeMap,
  PreviewTheme,
  PreviewSettings,
  ThemeColors,
  ThemeMode,
  ThemePalette,
  ThemeVariants,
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
import {
  findFontPreset,
  MONOSPACE_FONT_PRESETS,
  PREVIEW_FONT_PRESETS,
  type FontPreset,
} from "./fonts.ts";
import {
  cloneColorThemes,
  clonePreviewThemes,
  DEFAULT_COLOR_THEMES,
  DEFAULT_PREVIEW_THEMES,
  THEME_COLOR_KEYS,
} from "./themes.ts";

export const DEFAULT_EDITOR_SETTINGS: EditorSettings = {
  fontFamily: MONOSPACE_FONT_PRESETS[0].family,
  fontSize: 14.5,
  lineHeight: 1.65,
  tabSize: 2,
  wordWrap: false,
  lineNumbers: true,
  vimMode: false,
  vimRelativeLineNumbers: true,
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

function fontFamily(
  value: unknown,
  fallback: string,
  presets: readonly FontPreset[],
) {
  if (typeof value !== "string") {
    return fallback;
  }
  const trimmed = value.trim().slice(0, 240);
  if (!trimmed) {
    return fallback;
  }
  return findFontPreset(trimmed, presets)?.family ?? trimmed;
}

function record(value: unknown) {
  return value && typeof value === "object"
    ? (value as Record<string, unknown>)
    : {};
}

const CSS_COLOR_PATTERN =
  /^(?:#(?:[0-9a-f]{3}|[0-9a-f]{4}|[0-9a-f]{6}|[0-9a-f]{8})|(?:rgb|hsl)a?\([^;{}<>]{1,80}\)|[a-z]{3,20})$/i;

function cssColor(value: unknown, fallback: string) {
  if (typeof value !== "string") {
    return fallback;
  }
  const trimmed = value.trim().slice(0, 96);
  return CSS_COLOR_PATTERN.test(trimmed) ? trimmed : fallback;
}

function normalizeThemeColors(value: unknown, fallback: ThemeColors) {
  const source = record(value);
  const result = {} as ThemeColors;
  for (const key of THEME_COLOR_KEYS) {
    result[key] = cssColor(source[key], fallback[key]);
  }
  return result;
}

function normalizeThemeVariants(
  value: unknown,
  fallback: ThemeVariants,
): ThemeVariants {
  const source = record(value);
  return {
    dark: normalizeThemeColors(source.dark, fallback.dark),
    light: normalizeThemeColors(source.light, fallback.light),
  };
}

function normalizeThemeMap<T extends string>(
  value: unknown,
  defaults: Record<T, ThemeVariants>,
): Record<T, ThemeVariants> {
  const source = record(value);
  const result = {} as Record<T, ThemeVariants>;
  for (const key of Object.keys(defaults) as T[]) {
    result[key] = normalizeThemeVariants(source[key], defaults[key]);
  }
  return result;
}

const THEME_KEY_PATTERN = /^[\p{L}\p{N}][\p{L}\p{N}_-]{0,47}$/u;
const RESERVED_THEME_KEYS = new Set(["__proto__", "prototype", "constructor"]);

function themeName(value: unknown, fallback: string) {
  if (typeof value !== "string") {
    return fallback;
  }
  const trimmed = value.trim().slice(0, 60);
  return trimmed || fallback;
}

const LEGACY_NORD_THEME: ThemeVariants = {
  dark: {
    tabbarBg: "#3b4252",
    tabActiveBg: "#2e3440",
    tabInactiveText: "#d8dee9",
    accent: "#88c0d0",
    editorBg: "#2e3440",
    gutterBg: "#2e3440",
    gutterText: "#7b88a1",
    gutterActiveText: "#eceff4",
    activeLine: "rgba(136, 192, 208, 0.08)",
    textMain: "#eceff4",
    cursor: "#88c0d0",
    statusbarBg: "#3b4252",
    statusbarText: "#d8dee9",
    readonly: "#ebcb8b",
    dirty: "#bf616a",
    locked: "#a3be8c",
    borderColor: "#434c5e",
  },
  light: {
    tabbarBg: "#e5e9f0",
    tabActiveBg: "#eceff4",
    tabInactiveText: "#4c566a",
    accent: "#5e81ac",
    editorBg: "#eceff4",
    gutterBg: "#eceff4",
    gutterText: "#7b88a1",
    gutterActiveText: "#2e3440",
    activeLine: "rgba(94, 129, 172, 0.09)",
    textMain: "#2e3440",
    cursor: "#5e81ac",
    statusbarBg: "#e5e9f0",
    statusbarText: "#434c5e",
    readonly: "#9a6a2f",
    dirty: "#bf616a",
    locked: "#4f7b52",
    borderColor: "#d8dee9",
  },
};

function matchesThemePalette(
  source: Record<string, unknown>,
  expected: ThemeVariants,
) {
  const dark = record(source.dark);
  const light = record(source.light);
  return THEME_COLOR_KEYS.every(
    (key) =>
      dark[key] === expected.dark[key] && light[key] === expected.light[key],
  );
}

function normalizeColorThemes(value: unknown): ColorThemeMap {
  const source = record(value);
  const result: ColorThemeMap = {};

  for (const [key, fallback] of Object.entries(DEFAULT_COLOR_THEMES)) {
    const rawEntry = record(source[key]);
    const entry =
      key === "nord" &&
      (rawEntry.name === undefined || rawEntry.name === "Nord") &&
      matchesThemePalette(rawEntry, LEGACY_NORD_THEME)
        ? {}
        : rawEntry;
    result[key] = {
      name: themeName(entry.name, fallback.name),
      ...normalizeThemeVariants(entry, fallback),
    };
  }

  const customEntries = new Map<string, Record<string, unknown>>();
  for (const key of Object.keys(source)) {
    if (
      Object.prototype.hasOwnProperty.call(result, key) ||
      !THEME_KEY_PATTERN.test(key) ||
      RESERVED_THEME_KEYS.has(key)
    ) {
      continue;
    }
    customEntries.set(key, record(source[key]));
  }

  const baseKeys = new Map<string, string>();
  for (const [key, entry] of customEntries) {
    const candidate = entry.base;
    if (
      typeof candidate === "string" &&
      candidate !== key &&
      THEME_KEY_PATTERN.test(candidate) &&
      !RESERVED_THEME_KEYS.has(candidate) &&
      (Object.prototype.hasOwnProperty.call(result, candidate) ||
        customEntries.has(candidate))
    ) {
      baseKeys.set(key, candidate);
    }
  }

  const visiting = new Set<string>();
  const visited = new Set<string>();
  const cycleKeys = new Set<string>();
  const findCycles = (key: string, stack: string[]) => {
    if (visited.has(key)) {
      return;
    }
    if (visiting.has(key)) {
      const cycleStart = stack.indexOf(key);
      if (cycleStart >= 0) {
        for (const cycleKey of stack.slice(cycleStart)) {
          cycleKeys.add(cycleKey);
        }
      }
      return;
    }

    visiting.add(key);
    stack.push(key);
    const baseKey = baseKeys.get(key);
    if (baseKey && customEntries.has(baseKey)) {
      findCycles(baseKey, stack);
    }
    stack.pop();
    visiting.delete(key);
    visited.add(key);
  };
  for (const key of customEntries.keys()) {
    findCycles(key, []);
  }

  const resolveCustomTheme = (key: string): ColorThemeDefinition => {
    const existing = result[key];
    if (existing) {
      return existing;
    }

    const entry = customEntries.get(key) ?? {};
    const baseKey = cycleKeys.has(key) ? undefined : baseKeys.get(key);
    let baseTheme = result.nordic;
    if (baseKey) {
      baseTheme = customEntries.has(baseKey)
        ? resolveCustomTheme(baseKey)
        : result[baseKey];
    }
    const theme: ColorThemeDefinition = {
      name: themeName(entry.name, key),
      ...normalizeThemeVariants(entry, baseTheme),
    };
    result[key] = theme;
    return theme;
  };

  for (const key of customEntries.keys()) {
    resolveCustomTheme(key);
  }

  return result;
}

export function removeCustomColorTheme(
  settings: UserSettings,
  themePalette: ThemePalette,
): UserSettings {
  if (
    RESERVED_THEME_KEYS.has(themePalette) ||
    Object.prototype.hasOwnProperty.call(DEFAULT_COLOR_THEMES, themePalette) ||
    !Object.prototype.hasOwnProperty.call(settings.colorThemes, themePalette)
  ) {
    return settings;
  }

  const colorThemes = { ...settings.colorThemes };
  delete colorThemes[themePalette];
  return {
    ...settings,
    colorThemes,
    themePalette:
      settings.themePalette === themePalette ? "nordic" : settings.themePalette,
  };
}

function previewTheme(value: unknown): PreviewTheme {
  return value === "zed" ? "zed" : "default";
}

function themePalette(
  value: unknown,
  legacyEditorTheme: unknown,
  themes: ColorThemeMap,
): ThemePalette {
  if (
    typeof value === "string" &&
    Object.prototype.hasOwnProperty.call(themes, value)
  ) {
    return value;
  }
  if (
    typeof legacyEditorTheme === "string" &&
    Object.prototype.hasOwnProperty.call(themes, legacyEditorTheme)
  ) {
    return legacyEditorTheme;
  }
  return Object.prototype.hasOwnProperty.call(themes, "nordic")
    ? "nordic"
    : (Object.keys(themes)[0] ?? "nordic");
}

export function createDefaultUserSettings(themeMode: ThemeMode): UserSettings {
  return {
    version: 11,
    uiLanguage: "en",
    themeMode,
    themePalette: "nordic",
    colorThemes: cloneColorThemes(),
    previewThemes: clonePreviewThemes(),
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
  const colorThemes = normalizeColorThemes(root.colorThemes);
  const selectedThemePalette = themePalette(
    root.themePalette,
    editor.theme,
    colorThemes,
  );
  const uiLanguage: UiLanguage = root.uiLanguage === "zh-TW" ? "zh-TW" : "en";
  const instanceMode: InstanceMode =
    behavior.instanceMode === "single" ? "single" : "multi";

  return {
    version: 11,
    uiLanguage,
    themeMode,
    themePalette: selectedThemePalette,
    colorThemes,
    previewThemes: normalizeThemeMap<PreviewTheme>(
      root.previewThemes,
      DEFAULT_PREVIEW_THEMES,
    ) as PreviewThemeMap,
    previewMode: normalizePreviewMode(root.previewMode, root.previewVisible),
    splitPercent: clamp(finiteNumber(root.splitPercent, 0.5), 0.25, 0.75),
    zoomLevel: clamp(finiteNumber(root.zoomLevel, 1), 0.5, 2),
    editor: {
      fontFamily: fontFamily(
        editor.fontFamily,
        DEFAULT_EDITOR_SETTINGS.fontFamily,
        MONOSPACE_FONT_PRESETS,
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
      vimRelativeLineNumbers: booleanValue(
        editor.vimRelativeLineNumbers,
        DEFAULT_EDITOR_SETTINGS.vimRelativeLineNumbers,
      ),
    },
    preview: {
      theme: previewTheme(preview.theme),
      fontFamily: fontFamily(
        preview.fontFamily,
        DEFAULT_PREVIEW_SETTINGS.fontFamily,
        PREVIEW_FONT_PRESETS,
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
