import { Search } from "lucide-react";
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
} from "react";
import { appText } from "../lib/i18n";
import {
  filterCommands,
  nextEnabledIndex,
  type AppCommand,
  type CommandCategory,
} from "../lib/keyboard";
import { useModalFocus } from "../lib/useModalFocus";
import type { UiLanguage } from "../types";

type CommandPaletteProps = {
  commands: AppCommand[];
  language: UiLanguage;
  onClose: () => void;
  fallbackFocus?: () => void;
};

export function CommandPalette({
  commands,
  language,
  onClose,
  fallbackFocus,
}: CommandPaletteProps) {
  const copy = appText(language);
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const optionRefs = useRef<Array<HTMLDivElement | null>>([]);
  let restoreFocus: () => void = () => undefined;
  const filtered = useMemo(
    () => filterCommands(commands, query),
    [commands, query],
  );
  restoreFocus = useModalFocus({
    containerRef,
    initialFocusRef: inputRef,
    onEscape: () => {
      onClose();
      window.requestAnimationFrame(() => restoreFocus());
    },
    fallbackFocus,
    restoreOnUnmount: false,
  });
  const categoryLabels: Record<CommandCategory, string> = {
    file: copy.file,
    edit: copy.edit,
    view: copy.view,
    tabs: copy.tabs,
    tools: copy.tools,
    window: copy.window,
    help: copy.about,
  };

  useEffect(() => {
    setActiveIndex((current) =>
      filtered.length === 0
        ? -1
        : Math.min(Math.max(current, 0), filtered.length - 1),
    );
  }, [filtered]);

  useEffect(() => {
    if (activeIndex < 0) {
      return;
    }
    optionRefs.current[activeIndex]?.scrollIntoView({ block: "nearest" });
  }, [activeIndex]);

  const closeAndRestore = () => {
    onClose();
    window.requestAnimationFrame(restoreFocus);
  };

  const runCommand = (command: AppCommand | undefined) => {
    if (!command || command.enabled === false) {
      return;
    }
    onClose();
    void command.run();
    window.requestAnimationFrame(() => {
      const active = document.activeElement;
      if (
        (!active || active === document.body) &&
        !document.querySelector('[role="dialog"]')
      ) {
        restoreFocus();
      }
    });
  };

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.nativeEvent.isComposing || event.keyCode === 229) {
      return;
    }
    if (event.key === "Escape") {
      event.preventDefault();
      closeAndRestore();
    } else if (event.key === "ArrowDown") {
      event.preventDefault();
      setActiveIndex((current) =>
        filtered.length ? nextEnabledIndex(current, 1, filtered) : -1,
      );
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setActiveIndex((current) =>
        filtered.length ? nextEnabledIndex(current, -1, filtered) : -1,
      );
    } else if (event.key === "Home" && filtered.length) {
      event.preventDefault();
      setActiveIndex(nextEnabledIndex(-1, 1, filtered));
    } else if (event.key === "End" && filtered.length) {
      event.preventDefault();
      setActiveIndex(nextEnabledIndex(-1, -1, filtered));
    } else if (event.key === "Enter") {
      event.preventDefault();
      runCommand(filtered[activeIndex]);
    }
  };

  return (
    <div className="modal-backdrop command-palette-backdrop">
      <div
        className="command-palette"
        ref={containerRef}
        role="dialog"
        aria-modal="true"
        aria-label={copy.commandPalette}
      >
        <div className="command-palette-search">
          <Search size={17} strokeWidth={1.8} aria-hidden="true" />
          <input
            ref={inputRef}
            type="text"
            role="combobox"
            aria-expanded="true"
            aria-autocomplete="list"
            aria-controls="command-palette-results"
            aria-activedescendant={
              activeIndex >= 0
                ? `command-palette-option-${activeIndex}`
                : undefined
            }
            aria-label={copy.commandPalette}
            placeholder={copy.commandPalettePlaceholder}
            value={query}
            autoComplete="off"
            spellCheck={false}
            onChange={(event) => {
              setQuery(event.target.value);
              setActiveIndex(0);
            }}
            onKeyDown={onKeyDown}
          />
        </div>
        <div
          className="command-palette-results"
          id="command-palette-results"
          role="listbox"
          aria-label={copy.commandPalette}
        >
          {filtered.length > 0 ? (
            filtered.map((command, index) => {
              const showCategory =
                index === 0 ||
                filtered[index - 1]?.category !== command.category;
              return (
                <div key={command.id}>
                  {showCategory ? (
                    <div
                      className="command-palette-category"
                      role="presentation"
                    >
                      {categoryLabels[command.category]}
                    </div>
                  ) : null}
                  <div
                    id={`command-palette-option-${index}`}
                    ref={(element) => {
                      optionRefs.current[index] = element;
                    }}
                    className={`command-palette-item ${
                      index === activeIndex ? "is-active" : ""
                    }`}
                    role="option"
                    aria-selected={index === activeIndex}
                    onMouseDown={(event) => event.preventDefault()}
                    onMouseEnter={() => setActiveIndex(index)}
                    onClick={() => runCommand(command)}
                  >
                    <span className="command-palette-label">
                      {command.label}
                    </span>
                    {command.shortcut ? <kbd>{command.shortcut}</kbd> : null}
                  </div>
                </div>
              );
            })
          ) : (
            <div className="command-palette-empty">
              {copy.noMatchingCommands}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
