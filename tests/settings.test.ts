import assert from "node:assert/strict";
import test from "node:test";
import {
  parseUserSettings,
  removeCustomColorTheme,
  serializeUserSettings,
} from "../src/lib/settings.ts";
import { DEFAULT_COLOR_THEMES } from "../src/lib/themes.ts";

test("settings normalization clamps unsafe values and applies defaults", () => {
  const settings = parseUserSettings(
    JSON.stringify({
      themeMode: "invalid",
      themePalette: "invalid",
      uiLanguage: "invalid",
      splitPercent: 9,
      zoomLevel: -1,
      editor: {
        theme: "invalid",
        fontSize: 999,
        tabSize: 0,
        wordWrap: "yes",
        lineNumbers: "yes",
        vimMode: "yes",
        vimRelativeLineNumbers: "yes",
      },
      preview: { maxWidth: 10 },
      behavior: { instanceMode: "invalid", recentFilesLimit: 0 },
      window: { width: 1, height: 99999 },
    }),
  );

  assert.equal(settings.themeMode, "dark");
  assert.equal(settings.themePalette, "nordic");
  assert.equal(settings.uiLanguage, "en");
  assert.equal(settings.splitPercent, 0.75);
  assert.equal(settings.zoomLevel, 0.5);
  assert.equal(settings.editor.fontSize, 32);
  assert.equal(settings.editor.tabSize, 1);
  assert.equal(settings.editor.wordWrap, false);
  assert.equal(settings.editor.lineNumbers, true);
  assert.equal(settings.editor.vimMode, false);
  assert.equal(settings.editor.vimRelativeLineNumbers, true);
  assert.equal(settings.preview.maxWidth, 420);
  assert.equal(settings.behavior.instanceMode, "multi");
  assert.equal(settings.behavior.recentFilesLimit, 3);
  assert.equal(settings.window.width, 640);
  assert.equal(settings.window.height, 10000);
});

test("settings serialization is stable and ends with a newline", () => {
  const settings = parseUserSettings("{}");
  const serialized = serializeUserSettings(settings);
  assert.equal(serialized.endsWith("\n"), true);
  assert.deepEqual(parseUserSettings(serialized), settings);
});

test("recent files limit defaults to 5 and clamps to 10", () => {
  assert.equal(parseUserSettings("{}").behavior.recentFilesLimit, 5);
  assert.equal(
    parseUserSettings(JSON.stringify({ behavior: { recentFilesLimit: 99 } }))
      .behavior.recentFilesLimit,
    10,
  );
});

test("line numbers can be disabled without changing other editor settings", () => {
  const settings = parseUserSettings(
    JSON.stringify({
      editor: {
        lineNumbers: false,
        tabSize: 4,
        wordWrap: true,
      },
    }),
  );

  assert.equal(settings.editor.lineNumbers, false);
  assert.equal(settings.editor.tabSize, 4);
  assert.equal(settings.editor.wordWrap, true);
});

test("settings reject non-object JSON", () => {
  assert.throws(() => parseUserSettings("[]"), /JSON object/);
  assert.throws(() => parseUserSettings("null"), /JSON object/);
});

test("preview mode defaults to split and migrates legacy previewVisible", () => {
  assert.equal(parseUserSettings("{}").version, 11);
  assert.equal(parseUserSettings("{}").previewMode, "split");
  assert.equal(
    parseUserSettings(JSON.stringify({ previewMode: "previewOnly" }))
      .previewMode,
    "previewOnly",
  );
  assert.equal(
    parseUserSettings(JSON.stringify({ previewVisible: true })).previewMode,
    "split",
  );
  assert.equal(
    parseUserSettings(JSON.stringify({ previewVisible: false })).previewMode,
    "off",
  );
  assert.equal(
    parseUserSettings(JSON.stringify({ previewMode: "invalid" })).previewMode,
    "split",
  );
});

test("color theme accepts nine full-window palettes for both modes", () => {
  assert.equal(parseUserSettings("{}").themePalette, "nordic");

  for (const themePalette of [
    "nordic",
    "warm",
    "solarized",
    "one",
    "github",
    "nord",
    "catppuccin",
    "tokyo",
    "everforest",
  ]) {
    for (const themeMode of ["light", "dark"]) {
      const settings = parseUserSettings(
        JSON.stringify({ themeMode, themePalette }),
      );
      assert.equal(settings.themePalette, themePalette);
      assert.equal(settings.themeMode, themeMode);
      assert.equal(
        parseUserSettings(serializeUserSettings(settings)).themePalette,
        themePalette,
      );
    }
  }

  assert.equal(
    parseUserSettings(JSON.stringify({ themePalette: "invalid" })).themePalette,
    "nordic",
  );
});

test("the untouched legacy Nord palette upgrades while customized Nord is preserved", () => {
  const legacyNord = {
    name: "Nord",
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

  const upgraded = parseUserSettings(
    JSON.stringify({ colorThemes: { nord: legacyNord } }),
  );
  assert.equal(upgraded.colorThemes.nord.name, "Nord Arctic");
  assert.equal(upgraded.colorThemes.nord.dark.tabbarBg, "#242933");
  assert.equal(upgraded.colorThemes.nord.light.borderColor, "#cfd6e0");

  const customized = parseUserSettings(
    JSON.stringify({
      colorThemes: {
        nord: {
          ...legacyNord,
          dark: { ...legacyNord.dark, accent: "#123456" },
        },
      },
    }),
  );
  assert.equal(customized.colorThemes.nord.name, "Nord");
  assert.equal(customized.colorThemes.nord.dark.accent, "#123456");
  assert.equal(customized.colorThemes.nord.dark.editorBg, "#2e3440");
});

test("custom color themes inherit a built-in base, override tokens, and roundtrip", () => {
  const customAccent = "#ff00aa";
  const customEditor = "#101820";
  const settings = parseUserSettings(
    JSON.stringify({
      themeMode: "dark",
      themePalette: "customnight",
      colorThemes: {
        customnight: {
          name: " Custom Night ",
          base: "solarized",
          dark: {
            accent: customAccent,
            editorBg: customEditor,
            cursor: "red; evil",
          },
          light: { accent: "#aa00ff" },
        },
      },
    }),
  );

  assert.equal(settings.themePalette, "customnight");
  assert.equal(settings.colorThemes.customnight.name, "Custom Night");
  assert.equal(settings.colorThemes.customnight.dark.accent, customAccent);
  assert.equal(settings.colorThemes.customnight.dark.editorBg, customEditor);
  assert.equal(
    settings.colorThemes.customnight.dark.tabbarBg,
    DEFAULT_COLOR_THEMES.solarized.dark.tabbarBg,
  );
  assert.equal(
    settings.colorThemes.customnight.dark.cursor,
    DEFAULT_COLOR_THEMES.solarized.dark.cursor,
  );
  assert.equal(settings.colorThemes.customnight.light.accent, "#aa00ff");
  assert.equal(
    settings.colorThemes.customnight.light.editorBg,
    DEFAULT_COLOR_THEMES.solarized.light.editorBg,
  );
  assert.deepEqual(Object.keys(settings.colorThemes), [
    "nordic",
    "warm",
    "solarized",
    "one",
    "github",
    "nord",
    "catppuccin",
    "tokyo",
    "everforest",
    "customnight",
  ]);

  const restored = parseUserSettings(serializeUserSettings(settings));
  assert.deepEqual(restored, settings);
  assert.equal("base" in restored.colorThemes.customnight, false);
});

test("custom themes can chain bases and omit names", () => {
  const settings = parseUserSettings(
    JSON.stringify({
      colorThemes: {
        "9base": {
          base: "github",
          dark: { accent: "#112233", textMain: "#223344" },
          light: { accent: "#334455" },
        },
        夜間_2: {
          name: "",
          base: "9base",
          dark: { cursor: "#445566" },
        },
      },
    }),
  );

  assert.equal(settings.colorThemes["9base"].name, "9base");
  assert.equal(settings.colorThemes["9base"].dark.accent, "#112233");
  assert.equal(
    settings.colorThemes["9base"].dark.editorBg,
    DEFAULT_COLOR_THEMES.github.dark.editorBg,
  );

  const derived = settings.colorThemes["夜間_2"];
  assert.equal(derived.name, "夜間_2");
  assert.equal(derived.dark.cursor, "#445566");
  assert.equal(derived.dark.accent, "#112233");
  assert.equal(derived.dark.textMain, "#223344");
  assert.equal(
    derived.dark.editorBg,
    DEFAULT_COLOR_THEMES.github.dark.editorBg,
  );
  assert.equal(derived.light.accent, "#334455");
});

test("unknown bases and inheritance cycles fall back to Nordic", () => {
  const settings = parseUserSettings(
    JSON.stringify({
      colorThemes: {
        broken: {
          base: "missing",
          dark: { accent: "#101010" },
        },
        self: {
          base: "self",
          light: { accent: "#202020" },
        },
        a: {
          base: "b",
          dark: { accent: "#303030", editorBg: "#404040" },
        },
        b: {
          base: "a",
          dark: { accent: "#505050", textMain: "#606060" },
        },
        child: {
          base: "a",
          dark: { accent: "#707070" },
        },
      },
    }),
  );

  assert.equal(
    settings.colorThemes.broken.dark.editorBg,
    DEFAULT_COLOR_THEMES.nordic.dark.editorBg,
  );
  assert.equal(
    settings.colorThemes.self.light.tabbarBg,
    DEFAULT_COLOR_THEMES.nordic.light.tabbarBg,
  );
  assert.equal(settings.colorThemes.a.dark.editorBg, "#404040");
  assert.equal(
    settings.colorThemes.a.dark.textMain,
    DEFAULT_COLOR_THEMES.nordic.dark.textMain,
  );
  assert.equal(settings.colorThemes.b.dark.textMain, "#606060");
  assert.equal(
    settings.colorThemes.b.dark.editorBg,
    DEFAULT_COLOR_THEMES.nordic.dark.editorBg,
  );
  assert.equal(settings.colorThemes.child.dark.editorBg, "#404040");
  assert.equal(
    settings.colorThemes.child.dark.textMain,
    DEFAULT_COLOR_THEMES.nordic.dark.textMain,
  );
});

test("custom theme keys reject reserved and invalid names and trim labels", () => {
  const colorThemes: Record<string, unknown> = {};
  Object.defineProperty(colorThemes, "__proto__", {
    value: { dark: { accent: "#111111" } },
    enumerable: true,
  });
  colorThemes.constructor = { dark: { accent: "#222222" } };
  colorThemes.prototype = { dark: { accent: "#333333" } };
  colorThemes["with space"] = { dark: { accent: "#444444" } };
  colorThemes["-leading"] = { dark: { accent: "#555555" } };
  colorThemes["x".repeat(49)] = { dark: { accent: "#666666" } };
  colorThemes.allowed_2 = {
    name: ` ${"x".repeat(70)} `,
    base: "__proto__",
    dark: { accent: "#abcdef" },
  };

  const settings = parseUserSettings(
    JSON.stringify({ themePalette: "__proto__", colorThemes }),
  );

  assert.deepEqual(Object.keys(settings.colorThemes), [
    "nordic",
    "warm",
    "solarized",
    "one",
    "github",
    "nord",
    "catppuccin",
    "tokyo",
    "everforest",
    "allowed_2",
  ]);
  for (const key of [
    "__proto__",
    "constructor",
    "prototype",
    "with space",
    "-leading",
    "x".repeat(49),
  ]) {
    assert.equal(
      Object.prototype.hasOwnProperty.call(settings.colorThemes, key),
      false,
    );
  }
  assert.equal(settings.themePalette, "nordic");
  assert.equal(settings.colorThemes.allowed_2.name, "x".repeat(60));
  assert.equal(settings.colorThemes.allowed_2.dark.accent, "#abcdef");
  assert.equal(
    settings.colorThemes.allowed_2.dark.editorBg,
    DEFAULT_COLOR_THEMES.nordic.dark.editorBg,
  );
});

test("removing custom themes protects built-ins and falls back to Nordic for the selected theme", () => {
  const settings = parseUserSettings(
    JSON.stringify({
      themePalette: "customnight",
      colorThemes: {
        customnight: {
          name: "Custom Night",
          base: "nordic",
          dark: { accent: "#ff00aa" },
        },
        secondary: {
          name: "Secondary",
          base: "github",
        },
      },
    }),
  );

  const removedOther = removeCustomColorTheme(settings, "secondary");
  assert.equal(removedOther.themePalette, "customnight");
  assert.equal(
    Object.prototype.hasOwnProperty.call(removedOther.colorThemes, "secondary"),
    false,
  );
  assert.equal(
    Object.prototype.hasOwnProperty.call(
      removedOther.colorThemes,
      "customnight",
    ),
    true,
  );

  const removedSelected = removeCustomColorTheme(settings, "customnight");
  assert.equal(removedSelected.themePalette, "nordic");
  assert.equal(
    Object.prototype.hasOwnProperty.call(
      removedSelected.colorThemes,
      "customnight",
    ),
    false,
  );
  assert.equal(
    parseUserSettings(serializeUserSettings(removedSelected)).themePalette,
    "nordic",
  );

  assert.equal(removeCustomColorTheme(settings, "nordic"), settings);
  assert.equal(removeCustomColorTheme(settings, "missing"), settings);
  assert.equal(removeCustomColorTheme(settings, "__proto__"), settings);
});

test("preview theme defaults to default, accepts zed, and survives serialization", () => {
  assert.equal(parseUserSettings("{}").preview.theme, "default");
  assert.equal(
    parseUserSettings(JSON.stringify({ preview: { theme: "zed" } })).preview
      .theme,
    "zed",
  );
  assert.equal(
    parseUserSettings(JSON.stringify({ preview: { theme: "invalid" } })).preview
      .theme,
    "default",
  );

  const settings = parseUserSettings(
    JSON.stringify({ preview: { theme: "zed" } }),
  );
  assert.equal(
    parseUserSettings(serializeUserSettings(settings)).preview.theme,
    "zed",
  );
});

test("legacy editor theme migrates into color theme without keeping editor.theme", () => {
  assert.equal(parseUserSettings("{}").themePalette, "nordic");
  assert.equal("theme" in parseUserSettings("{}").editor, false);

  for (const theme of ["one", "github", "nord"]) {
    const settings = parseUserSettings(JSON.stringify({ editor: { theme } }));
    assert.equal(settings.themePalette, theme);
    assert.equal("theme" in settings.editor, false);
  }

  assert.equal(
    parseUserSettings(
      JSON.stringify({
        themePalette: "solarized",
        editor: { theme: "github" },
      }),
    ).themePalette,
    "solarized",
  );
  assert.equal(
    parseUserSettings(JSON.stringify({ editor: { theme: "default" } }))
      .themePalette,
    "nordic",
  );
});

test("color palette values are loaded from settings and invalid colors fall back", () => {
  const customAccent = "#123456";
  const customized = parseUserSettings(
    JSON.stringify({
      colorThemes: {
        nordic: {
          dark: { accent: customAccent },
        },
      },
      previewThemes: {
        zed: {
          light: { editorBg: "#f1f2f3" },
        },
      },
    }),
  );

  assert.equal(customized.colorThemes.nordic.dark.accent, customAccent);
  assert.equal(customized.previewThemes.zed.light.editorBg, "#f1f2f3");
  assert.equal(
    customized.colorThemes.nordic.dark.editorBg,
    DEFAULT_COLOR_THEMES.nordic.dark.editorBg,
  );
  assert.equal(
    parseUserSettings(
      JSON.stringify({
        colorThemes: { nordic: { dark: { accent: "red; evil" } } },
      }),
    ).colorThemes.nordic.dark.accent,
    DEFAULT_COLOR_THEMES.nordic.dark.accent,
  );
});

test("vim mode defaults to false, accepts true, and survives serialization", () => {
  assert.equal(parseUserSettings("{}").editor.vimMode, false);

  const settings = parseUserSettings(
    JSON.stringify({ editor: { vimMode: true } }),
  );
  assert.equal(settings.editor.vimMode, true);
  assert.equal(
    parseUserSettings(serializeUserSettings(settings)).editor.vimMode,
    true,
  );
});

test("Vim relative line numbers default to true, accept false, and round-trip", () => {
  assert.equal(parseUserSettings("{}").editor.vimRelativeLineNumbers, true);

  const settings = parseUserSettings(
    JSON.stringify({ editor: { vimRelativeLineNumbers: false } }),
  );
  assert.equal(settings.editor.vimRelativeLineNumbers, false);
  assert.equal(
    parseUserSettings(serializeUserSettings(settings)).editor
      .vimRelativeLineNumbers,
    false,
  );
});
