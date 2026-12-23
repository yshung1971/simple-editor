import assert from "node:assert/strict";
import test from "node:test";
import {
  cssFontFamilyStack,
  DEFAULT_EDITOR_FONT_FAMILY,
  DEFAULT_PREVIEW_FONT_FAMILY,
  findFontPreset,
  normalizeSystemFonts,
  primaryFontFamily,
  systemFontGroups,
  systemFontPreset,
} from "../src/lib/fonts.ts";
import {
  parseUserSettings,
  serializeUserSettings,
} from "../src/lib/settings.ts";

test("system font normalization removes aliases, skips vertical faces, and puts monospace first", () => {
  assert.deepEqual(
    normalizeSystemFonts([
      { family: " Arial ", monospace: false },
      { family: "JetBrains Mono", monospace: true },
      { family: "@Arial", monospace: true },
      { family: "arial", monospace: false },
      { family: "Consolas", monospace: true },
      { family: "", monospace: false },
    ]),
    [
      { family: "Consolas", monospace: true },
      { family: "JetBrains Mono", monospace: true },
      { family: "Arial", monospace: false },
    ],
  );
});

test("system font groups prioritize installed monospace families", () => {
  const groups = systemFontGroups([
    { family: "Segoe UI", monospace: false },
    { family: "Cascadia Mono", monospace: true },
    { family: "Arial", monospace: false },
  ]);

  assert.deepEqual(
    groups.monospace.map((font) => font.label),
    ["Cascadia Mono"],
  );
  assert.deepEqual(
    groups.other.map((font) => font.label),
    ["Arial", "Segoe UI"],
  );
  assert.equal(groups.monospace[0].family, '"Cascadia Mono", monospace');
});

test("CSS stacks quote escaped family names and append the right generic fallback", () => {
  assert.equal(
    cssFontFamilyStack('Acme "Mono" \\ Pro', true),
    '"Acme \\"Mono\\" \\\\ Pro", monospace',
  );
  assert.equal(cssFontFamilyStack("Segoe UI", false), '"Segoe UI", sans-serif');
});

test("font preset matching recognizes generated and legacy single-family values", () => {
  const preset = systemFontPreset({ family: "Consolas", monospace: true });

  assert.equal(primaryFontFamily('"Consolas", monospace'), "Consolas");
  assert.equal(primaryFontFamily("Consolas, monospace"), "Consolas");
  assert.equal(findFontPreset(preset.family, [preset]), preset);
  assert.equal(findFontPreset("Consolas", [preset]), preset);
  assert.equal(findFontPreset("Custom Mono, monospace", [preset]), undefined);
});

test("settings default to the built-in stacks and preserve custom system stacks", () => {
  const settings = parseUserSettings(
    JSON.stringify({
      editor: { fontFamily: '  "JetBrains Mono", monospace  ' },
      preview: { fontFamily: "Georgia" },
    }),
  );

  assert.equal(
    parseUserSettings("{}").editor.fontFamily,
    DEFAULT_EDITOR_FONT_FAMILY,
  );
  assert.equal(
    parseUserSettings("{}").preview.fontFamily,
    DEFAULT_PREVIEW_FONT_FAMILY,
  );
  assert.equal(settings.editor.fontFamily, '"JetBrains Mono", monospace');
  assert.equal(settings.preview.fontFamily, "Georgia");
  assert.deepEqual(
    parseUserSettings(serializeUserSettings(settings)),
    settings,
  );
});
