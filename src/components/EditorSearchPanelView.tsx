import {
  closeSearchPanel,
  findNext,
  findPrevious,
  getSearchQuery,
  replaceAll,
  replaceNext,
  selectMatches,
  setSearchQuery,
} from "@codemirror/search";
import type { EditorView } from "@codemirror/view";
import {
  CaseSensitive,
  ChevronDown,
  ChevronUp,
  ListChecks,
  Regex,
  Replace,
  ReplaceAll,
  WholeWord,
  X,
} from "lucide-react";
import {
  useEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type MouseEvent,
} from "react";
import {
  searchMatchSummary,
  updateSearchQuery,
  type SearchQueryPatch,
} from "../lib/search";

type EditorSearchPanelViewProps = {
  view: EditorView;
};

export function EditorSearchPanelView({ view }: EditorSearchPanelViewProps) {
  const query = getSearchQuery(view.state);
  const matchSummary = searchMatchSummary(view.state);
  const readOnly = view.state.readOnly;
  const searchInputRef = useRef<HTMLInputElement>(null);
  const [showReplace, setShowReplace] = useState(Boolean(query.replace));

  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      searchInputRef.current?.focus();
      searchInputRef.current?.select();
    });
    return () => cancelAnimationFrame(frame);
  }, []);

  useEffect(() => {
    if (query.replace) {
      setShowReplace(true);
    }
  }, [query.replace]);

  const updateQuery = (patch: SearchQueryPatch) => {
    view.dispatch({
      effects: setSearchQuery.of(updateSearchQuery(query, patch)),
    });
  };

  const keepEditorFocus = (event: MouseEvent<HTMLButtonElement>) => {
    event.preventDefault();
  };

  const handleSearchKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Escape") {
      event.preventDefault();
      closeSearchPanel(view);
      return;
    }
    if (event.key === "Enter") {
      event.preventDefault();
      (event.shiftKey ? findPrevious : findNext)(view);
    }
  };

  const handleReplaceKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Escape") {
      event.preventDefault();
      closeSearchPanel(view);
      return;
    }
    if (event.key === "Enter") {
      event.preventDefault();
      if (readOnly) {
        return;
      }
      replaceNext(view);
    }
  };

  const optionButton = (
    label: string,
    active: boolean,
    icon: React.ReactNode,
    onClick: () => void,
    className = "",
  ) => (
    <button
      type="button"
      className={`simple-find-action ${active ? "is-active" : ""} ${className}`}
      aria-label={label}
      aria-pressed={active}
      data-tooltip={label}
      onMouseDown={keepEditorFocus}
      onClick={onClick}
    >
      {icon}
    </button>
  );

  return (
    <div
      className={`simple-find-panel ${showReplace ? "has-replace" : ""}`}
      role="search"
    >
      <input
        ref={searchInputRef}
        className="simple-find-input simple-find-search-input"
        data-find-input="true"
        name="search"
        value={query.search}
        aria-label={view.state.phrase("Find")}
        placeholder={view.state.phrase("Find")}
        autoComplete="off"
        spellCheck={false}
        onChange={(event) => updateQuery({ search: event.target.value })}
        onKeyDown={handleSearchKeyDown}
      />

      <div className="simple-find-actions">
        <div className="simple-find-group">
          {optionButton(
            "Match case",
            query.caseSensitive,
            <CaseSensitive aria-hidden="true" size={17} strokeWidth={1.8} />,
            () => updateQuery({ caseSensitive: !query.caseSensitive }),
          )}
          {optionButton(
            "Whole word",
            query.wholeWord,
            <WholeWord aria-hidden="true" size={17} strokeWidth={1.8} />,
            () => updateQuery({ wholeWord: !query.wholeWord }),
            "simple-find-whole-word",
          )}
          {optionButton(
            "Regular expression",
            query.regexp,
            <Regex aria-hidden="true" size={17} strokeWidth={1.8} />,
            () => updateQuery({ regexp: !query.regexp }),
          )}
        </div>

        <div className="simple-find-group simple-find-actions-secondary">
          {optionButton(
            "Toggle replace",
            showReplace,
            <Replace aria-hidden="true" size={17} strokeWidth={1.8} />,
            () => setShowReplace((visible) => !visible),
          )}
          {optionButton(
            "Select all matches",
            false,
            <ListChecks aria-hidden="true" size={17} strokeWidth={1.8} />,
            () => selectMatches(view),
            "simple-find-select-action",
          )}
        </div>

        <div className="simple-find-group simple-find-navigation">
          <button
            type="button"
            className="simple-find-action"
            aria-label="Previous match"
            data-tooltip="Previous match"
            onMouseDown={keepEditorFocus}
            onClick={() => findPrevious(view)}
          >
            <ChevronUp aria-hidden="true" size={18} strokeWidth={1.8} />
          </button>
          <button
            type="button"
            className="simple-find-action"
            aria-label="Next match"
            data-tooltip="Next match"
            onMouseDown={keepEditorFocus}
            onClick={() => findNext(view)}
          >
            <ChevronDown aria-hidden="true" size={18} strokeWidth={1.8} />
          </button>
          <span className="simple-find-count" aria-live="polite">
            {matchSummary.current}/{matchSummary.total}
          </span>
        </div>
      </div>

      <button
        type="button"
        className="simple-find-action simple-find-close"
        name="close"
        aria-label={view.state.phrase("close")}
        data-tooltip={view.state.phrase("close")}
        onMouseDown={keepEditorFocus}
        onClick={() => closeSearchPanel(view)}
      >
        <X aria-hidden="true" size={18} strokeWidth={1.8} />
      </button>

      {showReplace ? (
        <>
          <input
            className="simple-find-input simple-find-replace-input"
            name="replace"
            value={query.replace}
            disabled={readOnly}
            aria-label={view.state.phrase("Replace")}
            placeholder={view.state.phrase("Replace")}
            autoComplete="off"
            spellCheck={false}
            onChange={(event) => updateQuery({ replace: event.target.value })}
            onKeyDown={handleReplaceKeyDown}
          />
          <div className="simple-find-replace-actions">
            <button
              type="button"
              className="simple-find-action"
              disabled={readOnly}
              aria-label={view.state.phrase("replace")}
              data-tooltip={view.state.phrase("replace")}
              onMouseDown={keepEditorFocus}
              onClick={() => replaceNext(view)}
            >
              <Replace aria-hidden="true" size={17} strokeWidth={1.8} />
            </button>
            <button
              type="button"
              className="simple-find-action"
              disabled={readOnly}
              aria-label={view.state.phrase("replace all")}
              data-tooltip={view.state.phrase("replace all")}
              onMouseDown={keepEditorFocus}
              onClick={() => replaceAll(view)}
            >
              <ReplaceAll aria-hidden="true" size={17} strokeWidth={1.8} />
            </button>
          </div>
        </>
      ) : null}
    </div>
  );
}
