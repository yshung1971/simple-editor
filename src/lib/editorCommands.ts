export type FoldEditorCommand = "fold" | "unfold" | "foldAll" | "unfoldAll";

export type FoldPaletteCommandDefinition = {
  id: string;
  editorCommand: FoldEditorCommand;
  textKey: "foldCurrentBlock" | "unfoldCurrentBlock" | "foldAll" | "unfoldAll";
  shortcut: string;
  keywords: string;
};

export const FOLD_PALETTE_COMMANDS: readonly FoldPaletteCommandDefinition[] = [
  {
    id: "view.foldCurrent",
    editorCommand: "fold",
    textKey: "foldCurrentBlock",
    shortcut: "Ctrl+Shift+[",
    keywords: "fold folding collapse code block region current",
  },
  {
    id: "view.unfoldCurrent",
    editorCommand: "unfold",
    textKey: "unfoldCurrentBlock",
    shortcut: "Ctrl+Shift+]",
    keywords: "unfold unfolding expand open code block region current",
  },
  {
    id: "view.foldAll",
    editorCommand: "foldAll",
    textKey: "foldAll",
    shortcut: "Ctrl+Alt+[",
    keywords: "fold folding collapse all code blocks",
  },
  {
    id: "view.unfoldAll",
    editorCommand: "unfoldAll",
    textKey: "unfoldAll",
    shortcut: "Ctrl+Alt+]",
    keywords: "unfold unfolding expand open all code blocks",
  },
];
