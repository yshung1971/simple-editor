import themeDefaults from "../config/theme-defaults.json" with { type: "json" };
import type {
  ColorThemeDefinition,
  ColorThemeMap,
  PreviewThemeMap,
  ThemeColors,
  ThemeMode,
  ThemeVariants,
} from "../types";

export const THEME_COLOR_KEYS = [
  "tabbarBg",
  "tabActiveBg",
  "tabInactiveText",
  "accent",
  "editorBg",
  "gutterBg",
  "gutterText",
  "gutterActiveText",
  "activeLine",
  "textMain",
  "cursor",
  "statusbarBg",
  "statusbarText",
  "readonly",
  "dirty",
  "locked",
  "borderColor",
] as const satisfies readonly (keyof ThemeColors)[];

const defaultThemes = themeDefaults as unknown as {
  colorThemes: ColorThemeMap;
  previewThemes: PreviewThemeMap;
};

export const DEFAULT_COLOR_THEMES = defaultThemes.colorThemes;
export const DEFAULT_PREVIEW_THEMES = defaultThemes.previewThemes;

export function cloneThemeVariants(theme: ThemeVariants): ThemeVariants {
  return {
    dark: { ...theme.dark },
    light: { ...theme.light },
  };
}

export function cloneColorThemes(
  themes: ColorThemeMap = DEFAULT_COLOR_THEMES,
): ColorThemeMap {
  return Object.fromEntries(
    Object.entries(themes).map(([key, theme]) => [key, cloneColorTheme(theme)]),
  ) as ColorThemeMap;
}

export function cloneColorTheme(
  theme: ColorThemeDefinition,
): ColorThemeDefinition {
  return {
    name: theme.name,
    ...cloneThemeVariants(theme),
  };
}

export function clonePreviewThemes(
  themes: PreviewThemeMap = DEFAULT_PREVIEW_THEMES,
): PreviewThemeMap {
  return Object.fromEntries(
    Object.entries(themes).map(([key, theme]) => [
      key,
      cloneThemeVariants(theme),
    ]),
  ) as PreviewThemeMap;
}

function alpha(color: string, percent: number) {
  return `color-mix(in srgb, ${color} ${percent}%, transparent)`;
}

function mix(first: string, second: string, firstPercent: number) {
  return `color-mix(in srgb, ${first} ${firstPercent}%, ${second})`;
}

export function themeSwatches(
  theme: ThemeVariants,
  mode: ThemeMode,
): readonly string[] {
  const colors = theme[mode];
  return [colors.tabbarBg, colors.editorBg, colors.accent, colors.readonly];
}

export function themeCssVariables(
  colors: ThemeColors,
): Record<`--${string}`, string> {
  return {
    "--app-bg": colors.tabbarBg,
    "--surface": colors.tabbarBg,
    "--surface-raised": colors.tabActiveBg,
    "--surface-soft": mix(colors.tabActiveBg, colors.tabbarBg, 72),
    "--editor-bg": colors.editorBg,
    "--tabbar-bg": colors.tabbarBg,
    "--tab-active-bg": colors.tabActiveBg,
    "--tab-inactive-text": colors.tabInactiveText,
    "--statusbar-bg": colors.statusbarBg,
    "--statusbar-text": colors.statusbarText,
    "--gutter-bg": colors.gutterBg,
    "--gutter-text": colors.gutterText,
    "--gutter-active-text": colors.gutterActiveText,
    "--locked": colors.locked,
    "--preview-bg": colors.editorBg,
    "--border": colors.borderColor,
    "--border-strong": mix(colors.borderColor, colors.textMain, 82),
    "--text-primary": colors.textMain,
    "--text-secondary": colors.statusbarText,
    "--text-muted": colors.tabInactiveText,
    "--text-faint": colors.gutterText,
    "--accent": colors.accent,
    "--accent-strong": colors.accent,
    "--accent-soft": alpha(colors.accent, 18),
    "--danger": colors.dirty,
    "--amber": colors.readonly,
    "--tab-dirty": colors.dirty,
    "--active-line": colors.activeLine,
    "--selection": alpha(colors.accent, 24),
    "--search-match": alpha(colors.readonly, 18),
    "--search-match-border": alpha(colors.readonly, 50),
    "--search-match-selected": alpha(colors.readonly, 32),
    "--search-overview": colors.cursor,
    "--search-overview-active": colors.readonly,
    "--code-bg": mix(colors.editorBg, colors.tabbarBg, 60),
    "--mermaid-accent-0": colors.accent,
    "--mermaid-accent-1": colors.dirty,
    "--mermaid-accent-2": colors.locked,
    "--mermaid-accent-3": colors.readonly,
    "--mermaid-accent-4": mix(colors.accent, colors.locked, 60),
    "--mermaid-accent-5": mix(colors.readonly, colors.textMain, 80),
    "--mermaid-accent-6": mix(colors.dirty, colors.accent, 55),
    "--mermaid-accent-7": mix(colors.locked, colors.accent, 55),
    "--editor-syntax-keyword": colors.accent,
    "--editor-syntax-string": colors.locked,
    "--editor-syntax-comment": colors.gutterText,
    "--editor-syntax-number": colors.dirty,
    "--editor-syntax-type": colors.readonly,
    "--editor-syntax-function": colors.accent,
    "--editor-syntax-property": colors.statusbarText,
    "--editor-syntax-variable": colors.textMain,
    "--editor-syntax-operator": colors.statusbarText,
    "--editor-syntax-punctuation": colors.textMain,
    "--editor-syntax-title": colors.readonly,
    "--editor-syntax-invalid": colors.dirty,
    "--preview-syntax-keyword": colors.accent,
    "--preview-syntax-string": colors.locked,
    "--preview-syntax-comment": colors.gutterText,
    "--preview-syntax-number": colors.dirty,
    "--preview-syntax-title": colors.readonly,
    "--preview-syntax-attribute": colors.accent,
    "--preview-syntax-function": colors.accent,
    "--preview-syntax-type": colors.readonly,
    "--preview-syntax-property": colors.statusbarText,
    "--preview-syntax-punctuation": colors.textMain,
  };
}
