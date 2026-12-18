import assert from "node:assert/strict";
import test from "node:test";
import {
  filterCommands,
  matchesShortcut,
  nextEnabledIndex,
  normalizeShortcut,
  tabReorderDirection,
  tabIndexForShortcut,
  type AppCommand,
} from "../src/lib/keyboard.ts";

test("keyboard shortcuts normalize modifiers and physical letter keys", () => {
  assert.equal(
    normalizeShortcut({
      key: "p",
      code: "KeyP",
      ctrlKey: true,
      shiftKey: true,
    }),
    "Ctrl+Shift+P",
  );
  assert.equal(
    normalizeShortcut({
      key: "Process",
      code: "KeyW",
      ctrlKey: true,
    }),
    "Ctrl+W",
  );
  assert.equal(
    normalizeShortcut({
      key: " ",
      code: "Space",
      altKey: true,
    }),
    "Alt+Space",
  );
  assert.equal(
    normalizeShortcut({
      key: "|",
      code: "Backslash",
      ctrlKey: true,
      shiftKey: true,
    }),
    "Ctrl+Shift+\\",
  );
  assert.equal(
    normalizeShortcut({
      key: "\\",
      code: "Backslash",
      ctrlKey: true,
      altKey: true,
    }),
    "Ctrl+Alt+\\",
  );
  assert.equal(
    normalizeShortcut({
      key: "p",
      code: "KeyP",
      ctrlKey: true,
      isComposing: true,
    }),
    null,
  );
  assert.equal(
    normalizeShortcut({
      key: "Process",
      code: "KeyW",
      ctrlKey: true,
      keyCode: 229,
    }),
    null,
  );
});

test("matchesShortcut rejects partial and unrelated combinations", () => {
  assert.equal(
    matchesShortcut({ key: "PageDown", ctrlKey: true }, "Ctrl+PageDown"),
    true,
  );
  assert.equal(
    matchesShortcut({ key: "p", code: "KeyP", ctrlKey: true }, "Ctrl+P"),
    true,
  );
  assert.equal(
    matchesShortcut(
      { key: "p", code: "KeyP", ctrlKey: true, shiftKey: true },
      "Ctrl+P",
    ),
    false,
  );
  assert.equal(
    matchesShortcut(
      { key: "|", code: "Backslash", ctrlKey: true, shiftKey: true },
      "Ctrl+Shift+\\",
    ),
    true,
  );
  assert.equal(
    matchesShortcut(
      { key: "\\", code: "Backslash", ctrlKey: true, altKey: true },
      "Ctrl+Alt+\\",
    ),
    true,
  );
});

test("menu navigation wraps and skips disabled items", () => {
  const items = [{ disabled: false }, { disabled: true }, { disabled: false }];
  assert.equal(nextEnabledIndex(0, 1, items), 2);
  assert.equal(nextEnabledIndex(2, 1, items), 0);
  assert.equal(nextEnabledIndex(0, -1, items), 2);
  assert.equal(nextEnabledIndex(-1, 1, items), 0);
  assert.equal(nextEnabledIndex(-1, -1, items), 2);
});

test("command search filters disabled commands and ranks prefix matches", () => {
  const commands: AppCommand[] = [
    {
      id: "file.save",
      category: "file",
      label: "Save",
      shortcut: "Ctrl+S",
      run: () => undefined,
    },
    {
      id: "file.saveAs",
      category: "file",
      label: "Save As",
      keywords: "export copy",
      run: () => undefined,
    },
    {
      id: "file.disabled",
      category: "file",
      label: "Save disabled",
      enabled: false,
      run: () => undefined,
    },
    {
      id: "view.preview",
      category: "view",
      label: "Preview mode",
      run: () => undefined,
    },
  ];
  assert.deepEqual(
    filterCommands(commands, "save").map((command) => command.id),
    ["file.save", "file.saveAs"],
  );
  assert.deepEqual(
    filterCommands(commands, "export").map((command) => command.id),
    ["file.saveAs"],
  );
  assert.deepEqual(
    filterCommands(commands, "preview").map((command) => command.id),
    ["view.preview"],
  );
});

test("Alt number shortcuts select numbered tabs and 9 selects the last", () => {
  assert.equal(tabIndexForShortcut("1", 4), 0);
  assert.equal(tabIndexForShortcut("4", 4), 3);
  assert.equal(tabIndexForShortcut("5", 4), null);
  assert.equal(tabIndexForShortcut("9", 4), 3);
  assert.equal(tabIndexForShortcut("0", 4), null);
});

test("Ctrl Left and Right reorder only without extra modifiers or IME", () => {
  assert.equal(tabReorderDirection({ key: "ArrowLeft", ctrlKey: true }), -1);
  assert.equal(tabReorderDirection({ key: "ArrowRight", ctrlKey: true }), 1);
  assert.equal(tabReorderDirection({ key: "ArrowRight", metaKey: true }), 1);
  assert.equal(
    tabReorderDirection({ key: "ArrowUp", ctrlKey: true }, "vertical"),
    -1,
  );
  assert.equal(
    tabReorderDirection({ key: "ArrowDown", ctrlKey: true }, "vertical"),
    1,
  );
  assert.equal(tabReorderDirection({ key: "ArrowUp", ctrlKey: true }), null);
  assert.equal(
    tabReorderDirection({ key: "ArrowDown", ctrlKey: true }, "horizontal"),
    null,
  );
  assert.equal(
    tabReorderDirection({ key: "ArrowLeft", ctrlKey: true }, "vertical"),
    null,
  );
  assert.equal(tabReorderDirection({ key: "ArrowLeft" }), null);
  assert.equal(
    tabReorderDirection({ key: "ArrowLeft", ctrlKey: true, shiftKey: true }),
    null,
  );
  assert.equal(
    tabReorderDirection({ key: "ArrowRight", ctrlKey: true, keyCode: 229 }),
    null,
  );
});
