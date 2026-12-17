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
      editor: {
        theme: "invalid",
        fontSize: 999,
        tabSize: 0,
        wordWrap: "yes",
        lineNumbers: "yes",
        vimMode: "yes",
      },
      preview: { maxWidth: 10 },
      behavior: { instanceMode: "invalid", recentFilesLimit: 0 },
      window: { width: 1, height: 99999 },
    }),
  );

  assert.equal(settings.themeMode, "dark");
  assert.equal(settings.uiLanguage, "en");
  assert.equal(settings.splitPercent, 0.75);
  assert.equal(settings.zoomLevel, 0.5);
  assert.equal(settings.editor.theme, "default");
  assert.equal(settings.editor.fontSize, 32);
  assert.equal(settings.editor.tabSize, 1);
  assert.equal(settings.editor.wordWrap, false);
  assert.equal(settings.editor.lineNumbers, true);
  assert.equal(settings.editor.vimMode, false);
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
  assert.equal(parseUserSettings("{}").version, 9);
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

test("editor theme defaults to default, accepts presets, and survives serialization", () => {
  assert.equal(parseUserSettings("{}").editor.theme, "default");

  for (const theme of ["one", "github", "nord"]) {
    const settings = parseUserSettings(JSON.stringify({ editor: { theme } }));
    assert.equal(settings.editor.theme, theme);
    assert.equal(
      parseUserSettings(serializeUserSettings(settings)).editor.theme,
      theme,
    );
  }

  assert.equal(
    parseUserSettings(JSON.stringify({ editor: { theme: "unknown" } })).editor
      .theme,
    "default",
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
