import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import {
  cloneColorThemes,
  cloneThemeVariants,
  DEFAULT_COLOR_THEMES,
  DEFAULT_PREVIEW_THEMES,
  THEME_COLOR_KEYS,
  themeCssVariables,
  themeSwatches,
} from "../src/lib/themes.ts";

test("theme defaults define six color themes and two preview themes in both modes", () => {
  assert.deepEqual(Object.keys(DEFAULT_COLOR_THEMES), [
    "nordic",
    "warm",
    "solarized",
    "one",
    "github",
    "nord",
  ]);
  assert.deepEqual(Object.keys(DEFAULT_PREVIEW_THEMES), ["default", "zed"]);

  for (const themes of [
    ...Object.values(DEFAULT_COLOR_THEMES),
    ...Object.values(DEFAULT_PREVIEW_THEMES),
  ]) {
    for (const mode of ["dark", "light"] as const) {
      for (const key of THEME_COLOR_KEYS) {
        assert.equal(
          typeof themes[mode][key],
          "string",
          `${mode}.${key} must be a color string`,
        );
        assert.notEqual(themes[mode][key].trim(), "");
      }
    }
  }
});

test("dropdown swatches are derived from the selected theme settings", () => {
  const theme = cloneThemeVariants(DEFAULT_COLOR_THEMES.nordic);
  assert.deepEqual(themeSwatches(theme, "dark"), [
    "#242933",
    "#2e3440",
    "#88c0d0",
    "#ebcb8b",
  ]);

  theme.dark.accent = "#123456";
  theme.dark.readonly = "#abcdef";
  assert.deepEqual(themeSwatches(theme, "dark"), [
    "#242933",
    "#2e3440",
    "#123456",
    "#abcdef",
  ]);
});

test("cloned color themes preserve names and isolate their color maps", () => {
  const themes = cloneColorThemes();

  assert.equal(themes.nordic.name, "Nordic Slate");
  themes.nordic.name = "Changed";
  themes.nordic.dark.accent = "#123456";

  assert.equal(DEFAULT_COLOR_THEMES.nordic.name, "Nordic Slate");
  assert.notEqual(DEFAULT_COLOR_THEMES.nordic.dark.accent, "#123456");
});

test("configured theme colors become live CSS variables", () => {
  const colors = cloneThemeVariants(DEFAULT_COLOR_THEMES.github).dark;
  colors.tabbarBg = "#101010";
  colors.editorBg = "#202020";
  colors.accent = "#304ffe";
  colors.borderColor = "#303030";
  const variables = themeCssVariables(colors);

  assert.equal(variables["--tabbar-bg"], "#101010");
  assert.equal(variables["--editor-bg"], "#202020");
  assert.equal(variables["--accent"], "#304ffe");
  assert.equal(variables["--border"], "#303030");
  assert.equal(variables["--preview-bg"], "#202020");
  assert.match(variables["--accent-soft"], /#304ffe/);
});

test("preview themes are independent and keep Default darker than Zed in dark mode", () => {
  const defaultDark = DEFAULT_PREVIEW_THEMES.default.dark;
  const zedDark = DEFAULT_PREVIEW_THEMES.zed.dark;
  assert.equal(defaultDark.editorBg, "#151b20");
  assert.equal(zedDark.editorBg, "#282c33");
  assert.notEqual(defaultDark.accent, zedDark.accent);
});

test("theme palette values are not duplicated as hardcoded CSS theme blocks", () => {
  const css = readFileSync(new URL("../src/App.css", import.meta.url), "utf8");
  assert.equal(css.includes("data-theme-palette="), false);
  assert.equal(css.includes("data-editor-theme="), false);
  assert.equal(css.includes("Zed preview palette"), false);
});
