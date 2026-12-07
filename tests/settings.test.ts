import assert from "node:assert/strict";
import test from "node:test";
import {
  parseUserSettings,
  serializeUserSettings,
} from "../src/lib/settings.ts";

test("settings normalization clamps unsafe values and applies defaults", () => {
  const settings = parseUserSettings(
    JSON.stringify({
      themeMode: "invalid",
      uiLanguage: "invalid",
      splitPercent: 9,
      zoomLevel: -1,
      editor: { fontSize: 999, tabSize: 0, wordWrap: "yes" },
      preview: { maxWidth: 10 },
      behavior: { instanceMode: "invalid" },
      window: { width: 1, height: 99999 },
    }),
  );

  assert.equal(settings.themeMode, "dark");
  assert.equal(settings.uiLanguage, "en");
  assert.equal(settings.splitPercent, 0.75);
  assert.equal(settings.zoomLevel, 0.5);
  assert.equal(settings.editor.fontSize, 32);
  assert.equal(settings.editor.tabSize, 1);
  assert.equal(settings.editor.wordWrap, false);
  assert.equal(settings.preview.maxWidth, 420);
  assert.equal(settings.behavior.instanceMode, "multi");
  assert.equal(settings.window.width, 640);
  assert.equal(settings.window.height, 10000);
});

test("settings serialization is stable and ends with a newline", () => {
  const settings = parseUserSettings("{}");
  const serialized = serializeUserSettings(settings);
  assert.equal(serialized.endsWith("\n"), true);
  assert.deepEqual(parseUserSettings(serialized), settings);
});

test("settings reject non-object JSON", () => {
  assert.throws(() => parseUserSettings("[]"), /JSON object/);
  assert.throws(() => parseUserSettings("null"), /JSON object/);
});
