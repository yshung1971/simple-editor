import {
  copyLineDown,
  defaultKeymap,
  deleteLine,
  history,
  historyKeymap,
  indentLess,
  insertTab,
  moveLineDown,
  moveLineUp,
  redo,
  selectAll,
  toggleComment,
  undo,
} from "@codemirror/commands";
import {
  bracketMatching,
  foldAll,
  foldCode,
  foldGutter,
  foldKeymap,
  HighlightStyle,
  indentOnInput,
  syntaxHighlighting,
  unfoldAll,
  unfoldCode,
} from "@codemirror/language";
import {
  getSearchQuery,
  gotoLine,
  highlightSelectionMatches,
  openSearchPanel,
  search,
  searchKeymap,
  searchPanelOpen,
} from "@codemirror/search";
import {
  Annotation,
  Compartment,
  EditorState,
  Transaction,
} from "@codemirror/state";
import {
  EditorView,
  crosshairCursor,
  drawSelection,
  dropCursor,
  highlightActiveLine,
  highlightActiveLineGutter,
  highlightSpecialChars,
  gutter,
  GutterMarker,
  keymap,
  lineNumbers,
  rectangularSelection,
  ViewPlugin,
  type ViewUpdate,
} from "@codemirror/view";
import { tags as t } from "@lezer/highlight";
import {
  getCM,
  Vim,
  vim,
  type CodeMirror,
  type ExParams,
} from "@replit/codemirror-vim";
import {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useRef,
  type ForwardedRef,
} from "react";
import {
  detectEditorLineSeparator,
  normalizeClipboardText,
  normalizeLineSeparators,
} from "../lib/editorTabs";
import type { FoldEditorCommand } from "../lib/editorCommands";
import { languageExtension } from "../lib/languages";
import { lineNumberLabel, maxLineNumberLabel } from "../lib/lineNumbers";
import { openExternalUrl } from "../lib/platform";
import { searchMatchLines } from "../lib/search";
import { findExternalUrlAtPosition } from "../lib/url";
import type { ThemeMode } from "../types";
import { createEditorSearchPanel } from "./EditorSearchPanel";

export type EditorPaneHandle = {
  getValue: () => string;
  focus: () => void;
  runCommand: (command: EditorCommand) => boolean;
  scrollToLine: (line: number) => void;
};

export type EditorCommand =
  | "undo"
  | "redo"
  | "selectAll"
  | "find"
  | "goToLine"
  | "toggleComment"
  | "duplicateLine"
  | "moveLineUp"
  | "moveLineDown"
  | "deleteLine"
  | FoldEditorCommand;

export type EditorActions = {
  save: (force?: boolean) => Promise<boolean>;
  quit: (force: boolean) => void;
  saveAndQuit: (force: boolean) => Promise<boolean>;
  saveAll: (force: boolean) => Promise<boolean>;
  quitAll: (force: boolean) => void;
  newTab: () => void;
  nextTab: () => void;
  previousTab: () => void;
  openFile: (path?: string) => void;
  reloadFile: () => void;
};

type EditorPaneProps = {
  value: string;
  name: string;
  themeMode: ThemeMode;
  wordWrap: boolean;
  tabSize: number;
  showLineNumbers: boolean;
  vimMode: boolean;
  vimRelativeLineNumbers: boolean;
  readOnly: boolean;
  autoFocus: boolean;
  onVimModeChange: (mode: string) => void;
  actions: EditorActions;
  initialCursor: number;
  initialScrollTop: number;
  onChange: (value: string) => void;
  onCursorChange: (cursor: number, line: number, column: number) => void;
  onContentClick: (cursor: number, line: number) => void;
  onScrollChange: (scrollTop: number) => void;
};

class DisplayLineNumberMarker extends GutterMarker {
  constructor(readonly label: string) {
    super();
  }

  eq(other: GutterMarker) {
    return (
      other instanceof DisplayLineNumberMarker && other.label === this.label
    );
  }

  toDOM() {
    return document.createTextNode(this.label);
  }
}

function relativeLineNumbers() {
  return gutter({
    class: "cm-lineNumbers cm-relativeLineNumbers",
    lineMarker(view, line) {
      const { doc, selection } = view.state;
      const activeLine = doc.lineAt(selection.main.head).number;
      const lineNumber = doc.lineAt(line.from).number;
      return new DisplayLineNumberMarker(
        lineNumberLabel(lineNumber, activeLine, true),
      );
    },
    lineMarkerChange(update) {
      return update.selectionSet || update.docChanged;
    },
    initialSpacer(view) {
      return new DisplayLineNumberMarker(
        maxLineNumberLabel(view.state.doc.lines),
      );
    },
    updateSpacer(spacer, update) {
      const widest = maxLineNumberLabel(update.view.state.doc.lines);
      return spacer instanceof DisplayLineNumberMarker &&
        spacer.label === widest
        ? spacer
        : new DisplayLineNumberMarker(widest);
    },
    side: "before",
  });
}

function lineNumberExtensions(
  showLineNumbers: boolean,
  vimRelativeLineNumbers: boolean,
) {
  if (!showLineNumbers) {
    return [];
  }
  return [
    vimRelativeLineNumbers ? relativeLineNumbers() : lineNumbers(),
    highlightActiveLineGutter(),
  ];
}

const SEARCH_OVERVIEW_WIDTH = 10;
const remoteDocumentSync = Annotation.define<boolean>();
const READ_ONLY_SAFE_COMMANDS = new Set<EditorCommand>([
  "selectAll",
  "find",
  "goToLine",
  "fold",
  "unfold",
  "foldAll",
  "unfoldAll",
]);

function readOnlyExtensions(readOnly: boolean) {
  if (!readOnly) {
    return [];
  }
  return [
    EditorState.readOnly.of(true),
    EditorView.editable.of(false),
    EditorView.contentAttributes.of({ tabindex: "0" }),
    EditorState.transactionFilter.of((transaction) =>
      !transaction.docChanged ||
      transaction.annotation(remoteDocumentSync) === true
        ? transaction
        : [],
    ),
  ];
}

function externalUrlAtCursor(view: EditorView, cursor: number) {
  const line = view.state.doc.lineAt(cursor);
  return findExternalUrlAtPosition(line.text, cursor - line.from)?.url ?? null;
}

function externalUrlAtPointer(view: EditorView, event: MouseEvent) {
  if (!event.ctrlKey && !event.metaKey) {
    return null;
  }
  const cursor = view.posAtCoords({
    x: event.clientX,
    y: event.clientY,
  });
  return cursor === null ? null : externalUrlAtCursor(view, cursor);
}

function setExternalUrlPointer(view: EditorView, url: string | null) {
  view.contentDOM.style.cursor = url ? "pointer" : "";
}

function minimalTextChange(current: string, next: string) {
  let from = 0;
  const sharedLength = Math.min(current.length, next.length);
  while (from < sharedLength && current[from] === next[from]) {
    from += 1;
  }
  let currentEnd = current.length;
  let nextEnd = next.length;
  while (
    currentEnd > from &&
    nextEnd > from &&
    current[currentEnd - 1] === next[nextEnd - 1]
  ) {
    currentEnd -= 1;
    nextEnd -= 1;
  }
  return {
    from,
    to: currentEnd,
    insert: next.slice(from, nextEnd),
  };
}

let clipboardReadTextUsers = 0;
let restoreClipboardReadText: (() => void) | null = null;
const vimActionGetters = new WeakMap<EditorView, () => EditorActions>();

function vimActionsFor(cm: { cm6: unknown }) {
  return vimActionGetters.get(cm.cm6 as EditorView)?.();
}

function vimForceFlag(params: { argString?: string }) {
  return params.argString?.trimStart().startsWith("!") ?? false;
}

function defineVimFileCommands() {
  Vim.defineEx("write", "w", (cm, params) => {
    void vimActionsFor(cm)?.save(vimForceFlag(params));
  });
  Vim.defineEx("wall", "wa", (cm, params) => {
    void vimActionsFor(cm)?.saveAll(vimForceFlag(params));
  });
  Vim.defineEx("quit", "q", (cm, params) => {
    vimActionsFor(cm)?.quit(vimForceFlag(params));
  });
  Vim.defineEx("qall", "qa", (cm, params) => {
    vimActionsFor(cm)?.quitAll(vimForceFlag(params));
  });
  const saveAndQuit = (cm: CodeMirror, params: ExParams) => {
    const force = vimForceFlag(params);
    void vimActionsFor(cm)?.saveAndQuit(force);
  };
  Vim.defineEx("wq", "wq", saveAndQuit);
  Vim.defineEx("xit", "x", saveAndQuit);
  Vim.defineEx("wqall", "wqa", (cm, params) => {
    const actions = vimActionsFor(cm);
    if (!actions) {
      return;
    }
    void actions.saveAll(vimForceFlag(params)).then((saved) => {
      if (saved) {
        actions.quitAll(true);
      }
    });
  });
  Vim.defineEx("bnext", "bn", (cm) => {
    vimActionsFor(cm)?.nextTab();
  });
  Vim.defineEx("bprevious", "bp", (cm) => {
    vimActionsFor(cm)?.previousTab();
  });
  Vim.defineEx("enew", "enew", (cm) => {
    vimActionsFor(cm)?.newTab();
  });
  Vim.defineEx("edit", "e", (cm, params) => {
    const actions = vimActionsFor(cm);
    if (!actions) {
      return;
    }
    const argument = params.argString?.trim() ?? "";
    if (argument === "!") {
      actions.reloadFile();
      return;
    }
    const path = argument.replace(/^["']|["']$/g, "") || undefined;
    actions.openFile(path);
  });
}

defineVimFileCommands();

// Windows returns CRLF from the system clipboard, which the Vim adapter would insert literally.
function installClipboardTextNormalization() {
  const clipboard =
    typeof navigator === "undefined" ? undefined : navigator.clipboard;
  if (!clipboard || typeof clipboard.readText !== "function") {
    return () => undefined;
  }

  if (clipboardReadTextUsers === 0) {
    const originalDescriptor = Object.getOwnPropertyDescriptor(
      clipboard,
      "readText",
    );
    const originalReadText = clipboard.readText;
    try {
      Object.defineProperty(clipboard, "readText", {
        configurable: true,
        writable: true,
        value: async () => {
          const activeEditor = document.activeElement?.closest(".cm-editor");
          const view =
            activeEditor instanceof HTMLElement
              ? EditorView.findFromDOM(activeEditor)
              : null;
          return normalizeClipboardText(
            await originalReadText.call(clipboard),
            view?.state.lineBreak ?? "\n",
          );
        },
      });
    } catch {
      return () => undefined;
    }
    restoreClipboardReadText = () => {
      if (originalDescriptor) {
        Object.defineProperty(clipboard, "readText", originalDescriptor);
      } else {
        Reflect.deleteProperty(clipboard, "readText");
      }
    };
  }

  clipboardReadTextUsers += 1;
  let active = true;
  return () => {
    if (!active) {
      return;
    }
    active = false;
    clipboardReadTextUsers = Math.max(0, clipboardReadTextUsers - 1);
    if (clipboardReadTextUsers === 0 && restoreClipboardReadText) {
      restoreClipboardReadText();
      restoreClipboardReadText = null;
    }
  };
}

function vimModeLabel(view: EditorView) {
  const vimState = getCM(view)?.state.vim;
  if (!vimState) {
    return null;
  }
  const mode =
    vimState.mode ||
    (vimState.visualMode
      ? "visual"
      : vimState.insertMode
        ? "insert"
        : "normal");
  return `${mode.toUpperCase()}${vimState.insertModeReturn ? " (C-O)" : ""}`;
}

const searchOverviewPlugin = ViewPlugin.fromClass(
  class {
    canvas: HTMLCanvasElement;
    context: CanvasRenderingContext2D | null;
    resizeObserver: ResizeObserver;
    view: EditorView;

    constructor(view: EditorView) {
      this.view = view;
      this.canvas = document.createElement("canvas");
      this.canvas.className = "cm-search-overview";
      this.canvas.setAttribute("aria-hidden", "true");
      this.context = this.canvas.getContext("2d");
      view.dom.appendChild(this.canvas);
      this.resizeObserver = new ResizeObserver(() => this.draw(view));
      this.resizeObserver.observe(view.scrollDOM);
      this.draw(view);
    }

    update(update: ViewUpdate) {
      if (
        update.docChanged ||
        update.selectionSet ||
        update.transactions.length > 0
      ) {
        this.draw(update.view);
      }
    }

    destroy() {
      this.resizeObserver.disconnect();
      this.canvas.remove();
    }

    draw(view: EditorView) {
      const scrollerRect = view.scrollDOM.getBoundingClientRect();
      const editorRect = view.dom.getBoundingClientRect();
      const cssHeight = Math.max(1, scrollerRect.height);
      const pixelRatio = window.devicePixelRatio || 1;

      this.canvas.style.top = `${scrollerRect.top - editorRect.top}px`;
      this.canvas.style.width = `${SEARCH_OVERVIEW_WIDTH}px`;
      this.canvas.style.height = `${cssHeight}px`;
      this.canvas.width = Math.max(
        1,
        Math.round(SEARCH_OVERVIEW_WIDTH * pixelRatio),
      );
      this.canvas.height = Math.max(1, Math.round(cssHeight * pixelRatio));

      const context = this.context;
      if (!context) {
        return;
      }
      context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
      context.clearRect(0, 0, SEARCH_OVERVIEW_WIDTH, cssHeight);

      if (
        !searchPanelOpen(view.state) ||
        !getSearchQuery(view.state).valid ||
        view.scrollDOM.scrollHeight <= view.scrollDOM.clientHeight
      ) {
        return;
      }

      const { activeLine, lines } = searchMatchLines(view.state);
      if (!lines.length) {
        return;
      }

      const styles = getComputedStyle(this.canvas);
      const markerColor =
        styles.getPropertyValue("--search-overview").trim() || "#5ed7ff";
      const activeMarkerColor =
        styles.getPropertyValue("--search-overview-active").trim() ||
        markerColor;
      const totalLines = view.state.doc.lines;
      const markerRange = Math.max(1, cssHeight - 4);
      const drawMarker = (
        lineNumber: number,
        color: string,
        height: number,
        x: number,
        width: number,
      ) => {
        const ratio = totalLines <= 1 ? 0 : (lineNumber - 1) / (totalLines - 1);
        const y = Math.min(
          cssHeight - height,
          Math.max(0, ratio * markerRange),
        );
        context.fillStyle = color;
        context.fillRect(x, y, width, height);
      };

      for (const lineNumber of lines) {
        if (lineNumber !== activeLine) {
          drawMarker(lineNumber, markerColor, 2, 2, 6);
        }
      }
      if (activeLine !== null) {
        drawMarker(activeLine, activeMarkerColor, 4, 1, 8);
      }
    }
  },
);

function toggleFallbackLineComment(view: EditorView) {
  const { state } = view;
  const lineNumbers = new Set<number>();

  for (const range of state.selection.ranges) {
    const fromLine = state.doc.lineAt(range.from);
    const endPosition =
      range.to > range.from && range.to === state.doc.lineAt(range.to).from
        ? range.to - 1
        : range.to;
    const toLine = state.doc.lineAt(endPosition);
    for (let number = fromLine.number; number <= toLine.number; number += 1) {
      lineNumbers.add(number);
    }
  }

  const lines = Array.from(lineNumbers)
    .sort((left, right) => left - right)
    .map((number) => state.doc.line(number));
  const linePrefix = (text: string) =>
    text.slice(/^\s*/.exec(text)?.[0].length);
  const allCommented = lines.every((line) =>
    linePrefix(line.text).startsWith("//"),
  );
  const changes = lines.map((line) => {
    const indent = /^\s*/.exec(line.text)?.[0].length ?? 0;
    if (allCommented) {
      const removalLength =
        line.text.slice(indent, indent + 3) === "// " ? 3 : 2;
      return {
        from: line.from + indent,
        to: line.from + indent + removalLength,
        insert: "",
      };
    }
    return {
      from: line.from + indent,
      insert: "// ",
    };
  });

  view.dispatch({
    changes,
    scrollIntoView: true,
  });
  return true;
}

function executeEditorCommand(view: EditorView, command: EditorCommand) {
  switch (command) {
    case "undo":
      return undo(view);
    case "redo":
      return redo(view);
    case "selectAll":
      return selectAll(view);
    case "find":
      return openSearchPanel(view);
    case "goToLine":
      return gotoLine(view);
    case "toggleComment":
      return toggleComment(view) || toggleFallbackLineComment(view);
    case "duplicateLine":
      return copyLineDown(view);
    case "moveLineUp":
      return moveLineUp(view);
    case "moveLineDown":
      return moveLineDown(view);
    case "deleteLine":
      return deleteLine(view);
    case "fold":
      return foldCode(view);
    case "unfold":
      return unfoldCode(view);
    case "foldAll":
      return foldAll(view);
    case "unfoldAll":
      return unfoldAll(view);
  }
}

const presetHighlightStyle = HighlightStyle.define([
  { tag: t.keyword, color: "var(--editor-syntax-keyword)" },
  {
    tag: [t.string, t.special(t.string), t.escape, t.regexp, t.inserted],
    color: "var(--editor-syntax-string)",
  },
  {
    tag: t.comment,
    color: "var(--editor-syntax-comment)",
    fontStyle: "italic",
  },
  {
    tag: [t.meta, t.processingInstruction],
    color: "var(--editor-syntax-comment)",
  },
  {
    tag: [t.number, t.bool, t.atom, t.changed],
    color: "var(--editor-syntax-number)",
  },
  {
    tag: [t.typeName, t.className, t.namespace],
    color: "var(--editor-syntax-type)",
  },
  {
    tag: [t.function(t.variableName), t.labelName],
    color: "var(--editor-syntax-function)",
  },
  {
    tag: [
      t.propertyName,
      t.attributeName,
      t.macroName,
      t.definition(t.name),
      t.constant(t.name),
      t.standard(t.name),
      t.constant(t.variableName),
    ],
    color: "var(--editor-syntax-property)",
  },
  {
    tag: [t.variableName, t.name, t.character],
    color: "var(--editor-syntax-variable)",
  },
  { tag: t.operator, color: "var(--editor-syntax-operator)" },
  {
    tag: [t.punctuation, t.bracket],
    color: "var(--editor-syntax-punctuation)",
  },
  {
    tag: [t.link, t.url],
    color: "var(--editor-syntax-function)",
    textDecoration: "underline",
  },
  {
    tag: [
      t.heading1,
      t.heading2,
      t.heading3,
      t.heading4,
      t.heading5,
      t.heading6,
    ],
    color: "var(--editor-syntax-title)",
    fontWeight: "bold",
  },
  { tag: t.strong, fontWeight: "bold" },
  { tag: t.emphasis, fontStyle: "italic" },
  { tag: t.strikethrough, textDecoration: "line-through" },
  { tag: t.invalid, color: "var(--editor-syntax-invalid)" },
]);

function editorSurfaceTheme(isDark: boolean) {
  return EditorView.theme(
    {
      "&": {
        height: "100%",
        position: "relative",
        color: "var(--text-primary)",
        backgroundColor: "var(--editor-bg)",
      },
      ".cm-search-overview": {
        position: "absolute",
        right: "1px",
        zIndex: 10,
        pointerEvents: "none",
      },
      ".cm-scroller": {
        overflow: "auto",
        fontFamily: "var(--editor-font-family, var(--font-mono))",
        lineHeight: "var(--editor-line-height, 1.65)",
      },
      ".cm-content": {
        padding: "18px 0 80px",
        caretColor: "var(--accent)",
      },
      ".cm-line": {
        padding: "0 24px 0 14px",
      },
      ".cm-gutters": {
        backgroundColor: "var(--gutter-bg, var(--editor-bg))",
        color: "var(--gutter-text, var(--text-faint))",
        border: "none",
        paddingLeft: "10px",
      },
      ".cm-activeLine": {
        backgroundColor: "var(--active-line)",
      },
      ".cm-activeLineGutter": {
        backgroundColor: "var(--active-line)",
        color: "var(--gutter-active-text, var(--text-secondary))",
      },
      ".cm-selectionBackground, &.cm-focused .cm-selectionBackground": {
        backgroundColor: "var(--selection)",
      },
      ".cm-cursor, .cm-dropCursor": {
        borderLeftColor: "var(--accent)",
      },
      ".cm-foldPlaceholder": {
        color: "var(--text-muted)",
        backgroundColor: "var(--surface-soft)",
        border: "none",
      },
      ".cm-panels": {
        backgroundColor: "var(--surface)",
        color: "var(--text-primary)",
        borderColor: "var(--border)",
      },
      ".cm-searchMatch": {
        backgroundColor: "var(--search-match)",
        outline: "1px solid var(--search-match-border)",
      },
      ".cm-searchMatch.cm-searchMatch-selected": {
        backgroundColor: "var(--search-match-selected)",
      },
    },
    { dark: isDark },
  );
}

function themeExtensions(themeMode: ThemeMode) {
  const isDark = themeMode === "dark";
  return [
    syntaxHighlighting(presetHighlightStyle, { fallback: true }),
    editorSurfaceTheme(isDark),
  ];
}

function EditorPaneComponent(
  {
    value,
    name,
    themeMode,
    wordWrap,
    tabSize,
    showLineNumbers,
    vimMode,
    vimRelativeLineNumbers,
    readOnly,
    autoFocus,
    onVimModeChange,
    actions,
    initialCursor,
    initialScrollTop,
    onChange,
    onCursorChange,
    onContentClick,
    onScrollChange,
  }: EditorPaneProps,
  ref: ForwardedRef<EditorPaneHandle>,
) {
  const hostRef = useRef<HTMLDivElement>(null);
  const viewRef = useRef<EditorView | null>(null);
  const themeCompartment = useRef(new Compartment());
  const languageCompartment = useRef(new Compartment());
  const formattingCompartment = useRef(new Compartment());
  const lineNumbersCompartment = useRef(new Compartment());
  const lineSeparatorCompartment = useRef(new Compartment());
  const readOnlyCompartment = useRef(new Compartment());
  const keymapCompartment = useRef(new Compartment());
  const lastVimModeRef = useRef<string | null>(null);
  const pendingDocRef = useRef<string | null>(null);
  const changeFrameRef = useRef<number | null>(null);
  const callbacksRef = useRef({
    onChange,
    onCursorChange,
    onContentClick,
    onScrollChange,
    onVimModeChange,
    actions,
  });

  callbacksRef.current = {
    onChange,
    onCursorChange,
    onContentClick,
    onScrollChange,
    onVimModeChange,
    actions,
  };
  const lineSeparator = detectEditorLineSeparator(value);
  const editorKeymaps = (enabled: boolean) => [
    ...(enabled ? [vim()] : []),
    keymap.of([
      {
        key: "Mod-s",
        run: () => {
          void callbacksRef.current.actions.save(false);
          return true;
        },
      },
      { key: "Mod-/", run: toggleComment },
      { key: "Mod-g", run: gotoLine },
      { key: "Shift-Alt-ArrowDown", run: copyLineDown },
      { key: "Alt-ArrowUp", run: moveLineUp },
      { key: "Alt-ArrowDown", run: moveLineDown },
      { key: "Mod-Shift-k", run: deleteLine },
      { key: "Tab", run: insertTab },
      { key: "Shift-Tab", run: indentLess },
      ...closeSearchKeys(),
      ...defaultKeymap,
      ...historyKeymap,
      ...foldKeymap,
      ...searchKeymap,
    ]),
  ];
  const syncVimMode = (view: EditorView) => {
    const mode = vimModeLabel(view);
    if (!mode || lastVimModeRef.current === mode) {
      return;
    }
    lastVimModeRef.current = mode;
    callbacksRef.current.onVimModeChange(mode);
  };

  useImperativeHandle(
    ref,
    () => ({
      getValue() {
        return viewRef.current?.state.sliceDoc() ?? "";
      },
      focus() {
        viewRef.current?.focus();
      },
      runCommand(command) {
        const view = viewRef.current;
        if (!view) {
          return false;
        }
        if (view.state.readOnly && !READ_ONLY_SAFE_COMMANDS.has(command)) {
          return false;
        }
        const handled = executeEditorCommand(view, command);
        view.focus();
        return handled;
      },
      scrollToLine(line) {
        const view = viewRef.current;
        if (!view) {
          return;
        }
        const targetLine = Math.min(
          view.state.doc.lines,
          Math.max(1, Math.trunc(line)),
        );
        view.dispatch({
          effects: EditorView.scrollIntoView(
            view.state.doc.line(targetLine).from,
            { y: "center" },
          ),
        });
      },
    }),
    [],
  );

  useEffect(() => {
    if (!hostRef.current) {
      return;
    }

    const state = EditorState.create({
      doc: value,
      selection: { anchor: Math.min(initialCursor, value.length) },
      extensions: [
        lineNumbersCompartment.current.of(
          lineNumberExtensions(
            showLineNumbers,
            vimMode && !readOnly && vimRelativeLineNumbers,
          ),
        ),
        lineSeparatorCompartment.current.of(
          EditorState.lineSeparator.of(lineSeparator),
        ),
        readOnlyCompartment.current.of(readOnlyExtensions(readOnly)),
        highlightSpecialChars(),
        history(),
        foldGutter({ openText: "⌄", closedText: "›" }),
        drawSelection(),
        dropCursor(),
        EditorState.allowMultipleSelections.of(true),
        indentOnInput(),
        bracketMatching(),
        rectangularSelection(),
        crosshairCursor(),
        highlightActiveLine(),
        highlightSelectionMatches(),
        search({ top: false, createPanel: createEditorSearchPanel }),
        searchOverviewPlugin,
        EditorView.clipboardInputFilter.of((text, state) =>
          normalizeClipboardText(text, state.lineBreak),
        ),
        keymapCompartment.current.of(editorKeymaps(vimMode && !readOnly)),
        formattingCompartment.current.of([
          EditorState.tabSize.of(tabSize),
          wordWrap ? EditorView.lineWrapping : [],
        ]),
        languageCompartment.current.of(languageExtension(name)),
        themeCompartment.current.of(themeExtensions(themeMode)),
        EditorView.domEventHandlers({
          mousemove(event, view) {
            setExternalUrlPointer(view, externalUrlAtPointer(view, event));
            return false;
          },
          mouseleave(_event, view) {
            setExternalUrlPointer(view, null);
            return false;
          },
          mousedown(event, view) {
            if (event.button !== 0) {
              return false;
            }
            const cursor = view.posAtCoords({
              x: event.clientX,
              y: event.clientY,
            });
            if (cursor !== null && (event.ctrlKey || event.metaKey)) {
              const url = externalUrlAtCursor(view, cursor);
              if (url) {
                event.preventDefault();
                setExternalUrlPointer(view, null);
                void openExternalUrl(url);
                return true;
              }
            }
            if (cursor !== null) {
              callbacksRef.current.onContentClick(
                cursor,
                view.state.doc.lineAt(cursor).number,
              );
            }
            return false;
          },
        }),
        EditorView.updateListener.of((update) => {
          syncVimMode(update.view);
          const syncedFromAnotherView = update.transactions.some(
            (transaction) =>
              transaction.annotation(remoteDocumentSync) === true,
          );
          if (update.docChanged && !syncedFromAnotherView) {
            pendingDocRef.current = update.state.sliceDoc();
            if (changeFrameRef.current === null) {
              changeFrameRef.current = requestAnimationFrame(() => {
                changeFrameRef.current = null;
                const pending = pendingDocRef.current;
                pendingDocRef.current = null;
                if (pending) {
                  callbacksRef.current.onChange(pending);
                }
              });
            }
          }
          if (update.selectionSet) {
            const cursor = update.state.selection.main.head;
            const line = update.state.doc.lineAt(cursor);
            callbacksRef.current.onCursorChange(
              cursor,
              line.number,
              cursor - line.from + 1,
            );
          }
        }),
      ],
    });

    const view = new EditorView({
      state,
      parent: hostRef.current,
    });
    viewRef.current = view;
    vimActionGetters.set(view, () => callbacksRef.current.actions);

    requestAnimationFrame(() => {
      view.scrollDOM.scrollTop = initialScrollTop;
      if (
        autoFocus &&
        !document.activeElement?.closest(".tab-rename-input, .tab-list-menu")
      ) {
        view.focus();
      }
      const cursor = view.state.selection.main.head;
      const line = view.state.doc.lineAt(cursor);
      callbacksRef.current.onCursorChange(
        cursor,
        line.number,
        cursor - line.from + 1,
      );
    });

    const handleScroll = () => {
      callbacksRef.current.onScrollChange(view.scrollDOM.scrollTop);
    };
    view.scrollDOM.addEventListener("scroll", handleScroll, { passive: true });

    return () => {
      if (changeFrameRef.current !== null) {
        cancelAnimationFrame(changeFrameRef.current);
        changeFrameRef.current = null;
        const pending = pendingDocRef.current;
        pendingDocRef.current = null;
        if (pending) {
          callbacksRef.current.onChange(pending);
        }
      }
      view.scrollDOM.removeEventListener("scroll", handleScroll);
      view.destroy();
      vimActionGetters.delete(view);
      viewRef.current = null;
    };
    // The editor instance owns live state after mount; props update through compartments.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const view = viewRef.current;
    if (!view) {
      return;
    }
    view.dispatch({
      effects: lineNumbersCompartment.current.reconfigure(
        lineNumberExtensions(
          showLineNumbers,
          vimMode && !readOnly && vimRelativeLineNumbers,
        ),
      ),
    });
  }, [readOnly, showLineNumbers, vimMode, vimRelativeLineNumbers]);

  useEffect(() => {
    const view = viewRef.current;
    if (!view) {
      return;
    }
    if (view.state.lineBreak !== lineSeparator) {
      view.dispatch({
        effects: lineSeparatorCompartment.current.reconfigure(
          EditorState.lineSeparator.of(lineSeparator),
        ),
      });
    }
  }, [lineSeparator]);

  useEffect(() => {
    const view = viewRef.current;
    if (!view) {
      return;
    }
    if (
      normalizeLineSeparators(view.state.sliceDoc()) !==
      normalizeLineSeparators(value)
    ) {
      const change = minimalTextChange(view.state.sliceDoc(), value);
      view.dispatch({
        changes: {
          from: change.from,
          to: change.to,
          insert: view.state.toText(change.insert),
        },
        annotations: [
          remoteDocumentSync.of(true),
          Transaction.addToHistory.of(false),
        ],
      });
    }
  }, [value]);

  useEffect(() => {
    const view = viewRef.current;
    if (!view) {
      return;
    }
    view.dispatch({
      effects: languageCompartment.current.reconfigure(languageExtension(name)),
    });
  }, [name]);

  useEffect(() => {
    const view = viewRef.current;
    if (!view) {
      return;
    }
    view.dispatch({
      effects: themeCompartment.current.reconfigure(themeExtensions(themeMode)),
    });
  }, [themeMode]);

  useEffect(() => {
    const view = viewRef.current;
    if (!view) {
      return;
    }
    const vimEnabled = vimMode && !readOnly;
    view.dispatch({
      effects: keymapCompartment.current.reconfigure(editorKeymaps(vimEnabled)),
    });
    if (!vimEnabled) {
      lastVimModeRef.current = null;
      return;
    }
    const cm = getCM(view);
    if (!cm) {
      syncVimMode(view);
      return;
    }
    const handleModeChange = () => syncVimMode(view);
    cm.on("vim-mode-change", handleModeChange);
    cm.on("vim-command-done", handleModeChange);
    handleModeChange();
    return () => {
      cm.off("vim-mode-change", handleModeChange);
      cm.off("vim-command-done", handleModeChange);
    };
  }, [readOnly, vimMode]);

  useEffect(() => {
    if (!vimMode) {
      return;
    }
    return installClipboardTextNormalization();
  }, [vimMode]);

  useEffect(() => {
    const view = viewRef.current;
    if (!view) {
      return;
    }
    view.dispatch({
      effects: formattingCompartment.current.reconfigure([
        EditorState.tabSize.of(tabSize),
        wordWrap ? EditorView.lineWrapping : [],
      ]),
    });
  }, [tabSize, wordWrap]);

  useEffect(() => {
    const view = viewRef.current;
    if (!view) {
      return;
    }
    view.dispatch({
      effects: readOnlyCompartment.current.reconfigure(
        readOnlyExtensions(readOnly),
      ),
    });
  }, [readOnly]);

  return <div className="editor-host" ref={hostRef} />;
}

export const EditorPane = forwardRef<EditorPaneHandle, EditorPaneProps>(
  EditorPaneComponent,
);

function closeSearchKeys() {
  return [
    {
      key: "Escape",
      run: (view: EditorView) => {
        const searchPanel = view.dom.querySelector(".simple-find-panel");
        if (!searchPanel) {
          return false;
        }
        const closeButton = searchPanel.querySelector(
          "button[name=close]",
        ) as HTMLButtonElement | null;
        closeButton?.click();
        return true;
      },
    },
  ];
}
