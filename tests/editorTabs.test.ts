import assert from "node:assert/strict";
import test from "node:test";
import {
  comparablePath,
  createUntitledTab,
  detectEditorLineSeparator,
  fileName,
  hasExternalDiskConflict,
  isDirty,
  normalizeClipboardText,
  normalizeLineSeparators,
  samePath,
  tabFromPayload,
  tabMonogram,
} from "../src/lib/editorTabs.ts";
import { EditorState } from "@codemirror/state";
import { EditorView } from "@codemirror/view";

test("fileName supports Windows and POSIX paths", () => {
  assert.equal(fileName("C:\\notes\\today.md"), "today.md");
  assert.equal(fileName("/home/user/today.md"), "today.md");
});

test("tab monogram uses the first unicode letter or digit and falls back to a bullet", () => {
  assert.equal(tabMonogram("README.md"), "R");
  assert.equal(tabMonogram(".env"), "E");
  assert.equal(tabMonogram("__notes"), "N");
  assert.equal(tabMonogram("123.txt"), "1");
  assert.equal(tabMonogram("筆記.md"), "筆");
  assert.equal(tabMonogram("..."), "•");
  assert.equal(tabMonogram(" \t  "), "•");
  assert.equal(tabMonogram("éclair"), "É");
  assert.equal(tabMonogram("ßeta"), "S");
});

test("Windows paths compare case-insensitively and normalize extended prefixes", () => {
  assert.equal(
    comparablePath("\\\\?\\C:\\Notes\\Today.md"),
    comparablePath("C:\\notes\\today.md"),
  );
  assert.equal(
    comparablePath("\\\\?\\UNC\\server\\share\\Today.md"),
    comparablePath("\\\\server\\share\\today.md"),
  );
  assert.equal(samePath("C:\\Notes\\Today.md", "c:\\notes\\today.md"), true);
  assert.equal(samePath(null, "c:\\notes\\today.md"), false);
});

test("dirty and external conflict detection distinguish saved and editor content", () => {
  const tab = {
    content: "editor copy",
    savedContent: "saved copy",
  };
  assert.equal(isDirty(tab), true);
  assert.equal(hasExternalDiskConflict(tab, "saved copy"), false);
  assert.equal(hasExternalDiskConflict(tab, "editor copy"), false);
  assert.equal(hasExternalDiskConflict(tab, "external copy"), true);
});

test("tabs preserve the detected text encoding", () => {
  const tab = tabFromPayload({
    path: "C:\\Rainmeter\\Rainmeter.ini",
    name: "Rainmeter.ini",
    content: "[Rainmeter]",
    encoding: "UTF-16 LE",
  });

  assert.equal(tab.encoding, "UTF-16 LE");
  assert.equal(createUntitledTab().encoding, "UTF-8");
});

test("CRLF files round-trip without becoming dirty on open", () => {
  const content = "[Rainmeter]\r\nSkinPath=C:\\Rainmeter\r\nLogging=0\r\n";
  const tab = tabFromPayload({
    path: "C:\\Users\\Allen Hung\\AppData\\Roaming\\Rainmeter\\Rainmeter.ini",
    name: "Rainmeter.ini",
    content,
    encoding: "UTF-16 LE",
  });
  const lineSeparator = detectEditorLineSeparator(content);
  const state = EditorState.create({
    doc: content,
    extensions: [EditorState.lineSeparator.of(lineSeparator)],
  });

  assert.equal(lineSeparator, "\r\n");
  assert.equal(state.sliceDoc(), content);
  assert.equal(isDirty({ ...tab, content: state.sliceDoc() }), false);

  const edited = state
    .update({
      changes: { from: 0, insert: "X" },
    })
    .state.sliceDoc();
  assert.equal(isDirty({ ...tab, content: edited }), true);
});

test("mixed line endings select the dominant style without a false dirty state", () => {
  const content = "one\r\ntwo\r\nthree\nfour";
  const lineSeparator = detectEditorLineSeparator(content);
  const state = EditorState.create({
    doc: content,
    extensions: [EditorState.lineSeparator.of(lineSeparator)],
  });

  assert.equal(lineSeparator, "\r\n");
  assert.equal(
    normalizeLineSeparators(state.sliceDoc()),
    normalizeLineSeparators(content),
  );
});

test("clipboard text normalizes CR, LF, and CRLF to the editor line separator", () => {
  const mixed = "one\r\ntwo\rthree\nfour";
  assert.equal(normalizeClipboardText(mixed, "\n"), "one\ntwo\nthree\nfour");
  assert.equal(
    normalizeClipboardText(mixed, "\r\n"),
    "one\r\ntwo\r\nthree\r\nfour",
  );
  assert.equal(normalizeClipboardText(mixed, "\r"), "one\rtwo\rthree\rfour");
  assert.equal(
    normalizeClipboardText(mixed, "invalid"),
    "one\ntwo\nthree\nfour",
  );
});

test("CodeMirror clipboard filter splits bare CR and mixed line endings into lines", () => {
  const clipboard = "header\rbody\r\nnext line\nlast";
  for (const lineSeparator of ["\n", "\r\n", "\r"] as const) {
    const extensions = [
      EditorState.lineSeparator.of(lineSeparator),
      EditorView.clipboardInputFilter.of((text, state) =>
        normalizeClipboardText(text, state.lineBreak),
      ),
    ];
    const state = EditorState.create({ doc: "existing", extensions });
    const filtered = state
      .facet(EditorView.clipboardInputFilter)
      .reduce((text, filter) => filter(text, state), clipboard);
    const pasted = state.toText(filtered);
    const expected = normalizeLineSeparators(clipboard, lineSeparator);

    assert.equal(filtered, expected);
    assert.equal(pasted.lines, 4);
    assert.equal(pasted.sliceString(0, undefined, state.lineBreak), expected);
  }
});
