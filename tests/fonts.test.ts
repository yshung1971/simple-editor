import assert from "node:assert/strict";
import test from "node:test";
import {
  findFontPreset,
  MONOSPACE_FONT_PRESETS,
  PREVIEW_FONT_GROUPS,
  PREVIEW_FONT_PRESETS,
} from "../src/lib/fonts.ts";
import {
  parseUserSettings,
  serializeUserSettings,
} from "../src/lib/settings.ts";

test("every monospace preset ends with the monospace fallback", () => {
  assert.equal(MONOSPACE_FONT_PRESETS[0].id, "cascadia-code");
  for (const preset of MONOSPACE_FONT_PRESETS) {
    assert.match(preset.family, /monospace$/);
  }
});

test("preview font groups put monospace presets first", () => {
  assert.deepEqual(
    PREVIEW_FONT_GROUPS.map((group) => group.key),
    ["monospace", "sansSerif", "reading"],
  );
  assert.equal(
    PREVIEW_FONT_PRESETS.length,
    PREVIEW_FONT_GROUPS.reduce(
      (count, group) => count + group.options.length,
      0,
    ),
  );
});

test("known font stacks and legacy aliases resolve to canonical presets", () => {
  assert.equal(
    findFontPreset("Cascadia Code", MONOSPACE_FONT_PRESETS)?.id,
    "cascadia-code",
  );
  assert.equal(
    findFontPreset(
      '"Fira Code", "Cascadia Code", Consolas, monospace',
      MONOSPACE_FONT_PRESETS,
    )?.id,
    "fira-code",
  );
  assert.equal(
    findFontPreset("Custom Mono, monospace", MONOSPACE_FONT_PRESETS),
    undefined,
  );
});

test("settings normalization upgrades known aliases and preserves custom stacks", () => {
  const customStack = '  "Acme Mono", "Courier New", monospace  ';
  const settings = parseUserSettings(
    JSON.stringify({
      editor: { fontFamily: "Cascadia Code" },
      preview: { fontFamily: customStack },
    }),
  );

  assert.equal(settings.editor.fontFamily, MONOSPACE_FONT_PRESETS[0].family);
  assert.equal(settings.preview.fontFamily, customStack.trim());
  assert.deepEqual(
    parseUserSettings(serializeUserSettings(settings)),
    settings,
  );
});

test("built-in font defaults map to the editor and preview presets", () => {
  const settings = parseUserSettings("{}");

  assert.equal(
    findFontPreset(settings.editor.fontFamily, MONOSPACE_FONT_PRESETS)?.id,
    MONOSPACE_FONT_PRESETS[0].id,
  );
  assert.equal(
    findFontPreset(settings.preview.fontFamily, PREVIEW_FONT_PRESETS)?.id,
    "charter",
  );
});
