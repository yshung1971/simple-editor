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
  defaultHighlightStyle,
  foldGutter,
  foldKeymap,
  HighlightStyle,
  indentOnInput,
  syntaxHighlighting,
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
import { Compartment, EditorState } from "@codemirror/state";
import { oneDark } from "@codemirror/theme-one-dark";
import {
  EditorView,
  crosshairCursor,
  drawSelection,
  dropCursor,
  highlightActiveLine,
  highlightActiveLineGutter,
  highlightSpecialChars,
  keymap,
  lineNumbers,
  rectangularSelection,
  ViewPlugin,
  type ViewUpdate,
} from "@codemirror/view";
import { tags as t } from "@lezer/highlight";
import {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useRef,
  type ForwardedRef,
} from "react";
import {
  detectEditorLineSeparator,
  normalizeLineSeparators,
} from "../lib/editorTabs";
import { languageExtension } from "../lib/languages";
import { searchMatchLines } from "../lib/search";
import type { EditorTheme, ThemeMode } from "../types";
import { createEditorSearchPanel } from "./EditorSearchPanel";

export type EditorPaneHandle = {
  getValue: () => string;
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
  | "deleteLine";

type EditorPaneProps = {
  value: string;
  name: string;
  themeMode: ThemeMode;
  editorTheme: EditorTheme;
  wordWrap: boolean;
  tabSize: number;
  showLineNumbers: boolean;
  initialCursor: number;
  initialScrollTop: number;
  onChange: (value: string) => void;
  onCursorChange: (cursor: number, line: number, column: number) => void;
  onContentClick: (cursor: number, line: number) => void;
  onScrollChange: (scrollTop: number) => void;
  onSave: () => void;
};

function lineNumberExtensions(showLineNumbers: boolean) {
  return showLineNumbers ? [lineNumbers(), highlightActiveLineGutter()] : [];
}

const SEARCH_OVERVIEW_WIDTH = 10;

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
        backgroundColor: "var(--editor-bg)",
        color: "var(--text-faint)",
        border: "none",
        paddingLeft: "10px",
      },
      ".cm-activeLine": {
        backgroundColor: "var(--active-line)",
      },
      ".cm-activeLineGutter": {
        backgroundColor: "var(--active-line)",
        color: "var(--text-secondary)",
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

function themeExtensions(themeMode: ThemeMode, editorTheme: EditorTheme) {
  const isDark = themeMode === "dark";
  if (editorTheme === "default") {
    return isDark
      ? [oneDark, editorSurfaceTheme(true)]
      : [
          syntaxHighlighting(defaultHighlightStyle, { fallback: true }),
          editorSurfaceTheme(false),
        ];
  }
  if (editorTheme === "one" && isDark) {
    return [oneDark, editorSurfaceTheme(true)];
  }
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
    editorTheme,
    wordWrap,
    tabSize,
    showLineNumbers,
    initialCursor,
    initialScrollTop,
    onChange,
    onCursorChange,
    onContentClick,
    onScrollChange,
    onSave,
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
  const pendingDocRef = useRef<string | null>(null);
  const changeFrameRef = useRef<number | null>(null);
  const callbacksRef = useRef({
    onChange,
    onCursorChange,
    onContentClick,
    onScrollChange,
    onSave,
  });

  callbacksRef.current = {
    onChange,
    onCursorChange,
    onContentClick,
    onScrollChange,
    onSave,
  };
  const lineSeparator = detectEditorLineSeparator(value);

  useImperativeHandle(
    ref,
    () => ({
      getValue() {
        return viewRef.current?.state.sliceDoc() ?? "";
      },
      runCommand(command) {
        const view = viewRef.current;
        if (!view) {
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
          lineNumberExtensions(showLineNumbers),
        ),
        lineSeparatorCompartment.current.of(
          EditorState.lineSeparator.of(lineSeparator),
        ),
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
        keymap.of([
          {
            key: "Mod-s",
            run: () => {
              callbacksRef.current.onSave();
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
        formattingCompartment.current.of([
          EditorState.tabSize.of(tabSize),
          wordWrap ? EditorView.lineWrapping : [],
        ]),
        languageCompartment.current.of(languageExtension(name)),
        themeCompartment.current.of(themeExtensions(themeMode, editorTheme)),
        EditorView.domEventHandlers({
          mousedown(event, view) {
            if (event.button !== 0) {
              return false;
            }
            const cursor = view.posAtCoords({
              x: event.clientX,
              y: event.clientY,
            });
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
          if (update.docChanged) {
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

    requestAnimationFrame(() => {
      view.scrollDOM.scrollTop = initialScrollTop;
      view.focus();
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
        lineNumberExtensions(showLineNumbers),
      ),
    });
  }, [showLineNumbers]);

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
      view.dispatch({
        changes: {
          from: 0,
          to: view.state.doc.length,
          insert: view.state.toText(value),
        },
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
      effects: themeCompartment.current.reconfigure(
        themeExtensions(themeMode, editorTheme),
      ),
    });
  }, [editorTheme, themeMode]);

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
