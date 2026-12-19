import assert from "node:assert/strict";
import test from "node:test";
import { FOLD_PALETTE_COMMANDS } from "../src/lib/editorCommands.ts";
import { appText } from "../src/lib/i18n.ts";
import { filterCommands, type AppCommand } from "../src/lib/keyboard.ts";

test("fold palette commands define unique ids, shortcuts, and bilingual labels", () => {
  assert.deepEqual(
    FOLD_PALETTE_COMMANDS.map(({ id, editorCommand, shortcut, textKey }) => ({
      id,
      editorCommand,
      shortcut,
      textKey,
    })),
    [
      {
        id: "view.foldCurrent",
        editorCommand: "fold",
        shortcut: "Ctrl+Shift+[",
        textKey: "foldCurrentBlock",
      },
      {
        id: "view.unfoldCurrent",
        editorCommand: "unfold",
        shortcut: "Ctrl+Shift+]",
        textKey: "unfoldCurrentBlock",
      },
      {
        id: "view.foldAll",
        editorCommand: "foldAll",
        shortcut: "Ctrl+Alt+[",
        textKey: "foldAll",
      },
      {
        id: "view.unfoldAll",
        editorCommand: "unfoldAll",
        shortcut: "Ctrl+Alt+]",
        textKey: "unfoldAll",
      },
    ],
  );

  const en = appText("en");
  const zh = appText("zh-TW");
  assert.deepEqual(
    FOLD_PALETTE_COMMANDS.map(({ textKey }) => en[textKey]),
    ["Fold Current Block", "Unfold Current Block", "Fold All", "Unfold All"],
  );
  assert.deepEqual(
    FOLD_PALETTE_COMMANDS.map(({ textKey }) => zh[textKey]),
    ["摺疊目前區塊", "展開目前區塊", "全部摺疊", "全部展開"],
  );
});

test("fold palette commands are searchable in English and Traditional Chinese", () => {
  const commandsFor = (language: "en" | "zh-TW"): AppCommand[] => {
    const text = appText(language);
    return FOLD_PALETTE_COMMANDS.map(({ id, textKey, shortcut, keywords }) => ({
      id,
      category: "view",
      label: text[textKey],
      shortcut,
      keywords,
      run: () => undefined,
    }));
  };
  const english = commandsFor("en");
  assert.deepEqual(
    filterCommands(english, "fold").map(({ id }) => id),
    [
      "view.foldCurrent",
      "view.foldAll",
      "view.unfoldCurrent",
      "view.unfoldAll",
    ],
  );
  assert.deepEqual(
    filterCommands(english, "collapse").map(({ id }) => id),
    ["view.foldCurrent", "view.foldAll"],
  );
  assert.deepEqual(
    filterCommands(english, "expand").map(({ id }) => id),
    ["view.unfoldCurrent", "view.unfoldAll"],
  );

  const chinese = commandsFor("zh-TW");
  assert.deepEqual(
    filterCommands(chinese, "目前區塊").map(({ id }) => id),
    ["view.foldCurrent", "view.unfoldCurrent"],
  );
  assert.deepEqual(
    filterCommands(chinese, "全部").map(({ id }) => id),
    ["view.foldAll", "view.unfoldAll"],
  );
});
