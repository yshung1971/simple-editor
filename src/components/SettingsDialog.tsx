import {
  Check,
  ChevronDown,
  FileJson2,
  LayoutPanelTop,
  Minus,
  MonitorCog,
  Plus,
  RefreshCw,
  SlidersHorizontal,
  Type,
  X,
} from "lucide-react";
import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent as ReactKeyboardEvent,
} from "react";
import {
  normalizeUserSettings,
  removeCustomColorTheme,
} from "../lib/settings.ts";
import {
  DEFAULT_EDITOR_FONT_FAMILY,
  DEFAULT_PREVIEW_FONT_FAMILY,
  findFontPreset,
  systemFontGroups,
  type FontPreset,
  type SystemFont,
} from "../lib/fonts.ts";
import { listSystemFonts } from "../lib/platform.ts";
import { DEFAULT_COLOR_THEMES, themeSwatches } from "../lib/themes.ts";
import { useModalFocus } from "../lib/useModalFocus.ts";
import type {
  BehaviorSettings,
  ColorThemeMap,
  EditorSettings,
  PreviewSettings,
  PreviewTheme,
  ThemePalette,
  ThemeMode,
  UiLanguage,
  UserSettings,
} from "../types";

type SettingsSection = "general" | "editor" | "preview" | "behavior";

type SettingsDialogProps = {
  settings: UserSettings;
  language: UiLanguage;
  onClose: () => void;
  onApply: (settings: UserSettings) => Promise<boolean>;
  onSave: (settings: UserSettings) => Promise<boolean>;
  onOpenAdvanced: () => void;
  fallbackFocus?: () => void;
};

const COPY = {
  en: {
    title: "Settings",
    subtitle: "Changes are saved to settings.json",
    general: "General",
    editor: "Editor",
    preview: "Preview",
    behavior: "Behavior",
    generalTitle: "General",
    generalDescription: "Appearance, language, workspace layout, and history.",
    editorTitle: "Editor",
    editorDescription: "Typography and editing behavior for the source editor.",
    previewTitle: "Preview",
    previewDescription:
      "Color family, reading layout, and typography for Markdown preview.",
    behaviorTitle: "Behavior",
    behaviorDescription: "Startup, window, and close behavior.",
    appearance: "Appearance",
    theme: "Light / dark",
    themeDescription:
      "Select the dark or light variant of the current color theme.",
    themePalette: "Color theme",
    themePaletteDescription:
      "Choose a full-window color theme defined in settings.json. Light / dark selects its matched variant.",
    deleteThemeLabel: (name: string) => `Delete ${name}`,
    deleteThemeTitle: (name: string) => `Delete ${name}?`,
    deleteThemeDescription: (name: string) =>
      `"${name}" will be removed from settings.json when you apply or save.`,
    dark: "Dark",
    light: "Light",
    previewTheme: "Preview theme",
    previewThemeDescription:
      "Choose the Markdown preview theme independently of Color theme. Default uses the standard preview palette; Zed uses a lighter slate palette.",
    themeDefault: "Default",
    themeZed: "Zed",
    language: "Interface language",
    languageDescription: "Language used by menus, dialogs, and status text.",
    zoom: "Interface zoom",
    zoomDescription: "Scale the whole application interface.",
    split: "Editor / preview split",
    splitDescription: "Initial width allocated to the editor.",
    previewMode: "Markdown preview",
    previewModeDescription:
      "Choose how Markdown opens: editor only, split, or preview only.",
    previewOff: "Off",
    previewSplit: "Split",
    previewOnly: "Preview only",
    recentLimit: "Recently Opened entries",
    recentLimitDescription: "Show between 3 and 10 files in the File menu.",
    fontFamily: "Font family",
    fontFamilyDescription:
      "Loaded from fonts installed on this system. Monospace families are listed first.",
    monospaceFonts: "Monospace",
    otherSystemFonts: "Other system fonts",
    loadingSystemFonts: "Loading installed fonts...",
    systemFontsLoaded: (count: number) => `${count} installed fonts loaded.`,
    systemFontsUnavailable:
      "Installed fonts could not be loaded. Refresh or use a custom stack.",
    refreshSystemFonts: "Refresh installed fonts",
    defaultFont: "Default",
    customFont: "Custom font stack...",
    fontSize: "Font size",
    lineHeight: "Line height",
    tabSize: "Tab size",
    lineNumbers: "Line numbers",
    lineNumbersDescription: "Show the gutter with line numbers.",
    wordWrap: "Word wrap",
    wordWrapDescription: "Wrap long lines to the editor width.",
    vimMode: "Vim mode",
    vimModeDescription:
      "Use Vim keybindings, the mode status bar, and file/tab Ex commands.",
    vimRelativeLineNumbers: "Vim relative line numbers",
    vimRelativeLineNumbersDescription:
      "In Vim mode, show the absolute number on the current line and relative distances elsewhere.",
    previewWidth: "Content width",
    tableFontSize: "Table font size",
    codeFontSize: "Code font size",
    badgeHeight: "Badge height",
    restoreTabs: "Restore unsaved tabs",
    restoreTabsDescription:
      "Restore tabs, content, cursors, and scroll positions.",
    confirmClose: "Confirm before closing dirty tabs",
    confirmCloseDescription: "Ask before closing a modified tab.",
    instanceMode: "Instance mode",
    instanceModeDescription: "Choose whether opening files reuses this window.",
    single: "Single window",
    multi: "Multiple windows",
    restartNote: "Instance mode takes effect after a full restart.",
    advanced: "Open settings.json",
    cancel: "Cancel",
    delete: "Delete",
    apply: "Apply",
    applied: "Applied",
    save: "Save changes",
    saving: "Saving...",
    close: "Close settings",
    decrease: "Decrease",
    increase: "Increase",
  },
  "zh-TW": {
    title: "設定",
    subtitle: "變更會儲存到 settings.json",
    general: "一般",
    editor: "編輯器",
    preview: "預覽",
    behavior: "行為",
    generalTitle: "一般設定",
    generalDescription: "外觀、語言、工作區比例與最近開啟紀錄。",
    editorTitle: "編輯器",
    editorDescription: "原始碼編輯器的字型與編輯行為。",
    previewTitle: "預覽",
    previewDescription: "Markdown 預覽的配色、閱讀版面與字型。",
    behaviorTitle: "行為",
    behaviorDescription: "啟動、視窗與關閉行為。",
    appearance: "外觀",
    theme: "淺色／深色",
    themeDescription: "選擇目前配色主題的深色或淺色版本。",
    themePalette: "配色主題",
    themePaletteDescription:
      "選擇 settings.json 中定義的完整視窗配色；淺色／深色會切換對應版本。",
    deleteThemeLabel: (name: string) => `刪除 ${name}`,
    deleteThemeTitle: (name: string) => `要刪除 ${name} 嗎？`,
    deleteThemeDescription: (name: string) =>
      `套用或儲存後，${name} 會從 settings.json 移除。`,
    dark: "深色",
    light: "淺色",
    previewTheme: "預覽主題",
    previewThemeDescription:
      "可獨立於配色主題選擇 Markdown 預覽主題。Default 使用標準預覽配色；Zed 使用較淡的 slate 配色。",
    themeDefault: "預設",
    themeZed: "Zed",
    language: "介面語言",
    languageDescription: "選單、對話框與狀態列使用的語言。",
    zoom: "介面縮放",
    zoomDescription: "縮放整個應用程式介面。",
    split: "編輯器／預覽比例",
    splitDescription: "編輯器初始分配的工作區寬度。",
    previewMode: "Markdown 預覽",
    previewModeDescription: "選擇 Markdown 的開啟方式：不預覽、分割或僅預覽。",
    previewOff: "不預覽",
    previewSplit: "分割",
    previewOnly: "僅預覽",
    recentLimit: "最近開啟筆數",
    recentLimitDescription: "File 選單顯示 3 到 10 個最近檔案。",
    fontFamily: "字型家族",
    fontFamilyDescription: "讀取這台系統實際安裝的字型，並優先列出等寬字型。",
    monospaceFonts: "等寬字體",
    otherSystemFonts: "其他系統字型",
    loadingSystemFonts: "正在讀取系統已安裝字型...",
    systemFontsLoaded: (count: number) => `已載入 ${count} 個系統字型。`,
    systemFontsUnavailable:
      "無法讀取系統已安裝字型。可重新整理或使用自訂字體堆疊。",
    refreshSystemFonts: "重新讀取系統已安裝字型",
    defaultFont: "預設",
    customFont: "自訂字體堆疊...",
    fontSize: "字級",
    lineHeight: "行高",
    tabSize: "Tab 寬度",
    lineNumbers: "行號",
    lineNumbersDescription: "顯示左側行號欄。",
    wordWrap: "自動換行",
    wordWrapDescription: "將過長的行折行到編輯器寬度。",
    vimMode: "Vim 模式",
    vimModeDescription: "啟用 Vim 按鍵、模式狀態列與檔案／分頁 Ex 指令。",
    vimRelativeLineNumbers: "Vim 相對行號",
    vimRelativeLineNumbersDescription:
      "啟用 Vim 模式時，目前行顯示絕對行號，其他行顯示相對距離。",
    previewWidth: "內容寬度",
    tableFontSize: "表格字級",
    codeFontSize: "程式碼字級",
    badgeHeight: "Badge 高度",
    restoreTabs: "恢復未儲存分頁",
    restoreTabsDescription: "恢復分頁、內容、游標與捲動位置。",
    confirmClose: "關閉未儲存分頁前確認",
    confirmCloseDescription: "關閉已修改的分頁前顯示確認。",
    instanceMode: "執行個體模式",
    instanceModeDescription: "選擇開啟檔案時是否重用目前視窗。",
    single: "單一視窗",
    multi: "多視窗",
    restartNote: "執行個體模式需完全重新啟動後生效。",
    advanced: "開啟 settings.json",
    cancel: "取消",
    delete: "刪除",
    apply: "套用",
    applied: "已套用",
    save: "儲存變更",
    saving: "儲存中...",
    close: "關閉設定",
    decrease: "減少",
    increase: "增加",
  },
} as const;

const sections: SettingsSection[] = [
  "general",
  "editor",
  "preview",
  "behavior",
];

const sectionIcons = {
  general: SlidersHorizontal,
  editor: Type,
  preview: LayoutPanelTop,
  behavior: MonitorCog,
};

function Segmented<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: Array<{ value: T; label: string }>;
  onChange: (value: T) => void;
}) {
  return (
    <div className="settings-segmented" role="group" aria-label={label}>
      {options.map((option) => (
        <button
          key={option.value}
          className={option.value === value ? "is-selected" : ""}
          type="button"
          aria-pressed={option.value === value}
          onClick={() => onChange(option.value)}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}

function ThemePaletteSelect({
  label,
  description,
  value,
  options,
  themes,
  mode,
  deleteThemeLabel,
  deleteThemeTitle,
  deleteThemeDescription,
  cancelLabel,
  deleteLabel,
  onChange,
  onDelete,
}: {
  label: string;
  description: string;
  value: ThemePalette;
  options: Array<{
    value: ThemePalette;
    label: string;
    deletable?: boolean;
  }>;
  themes: ColorThemeMap;
  mode: ThemeMode;
  deleteThemeLabel: (name: string) => string;
  deleteThemeTitle: (name: string) => string;
  deleteThemeDescription: (name: string) => string;
  cancelLabel: string;
  deleteLabel: string;
  onChange: (value: ThemePalette) => void;
  onDelete: (value: ThemePalette) => void;
}) {
  const [open, setOpen] = useState(false);
  const [pendingDelete, setPendingDelete] = useState<{
    value: ThemePalette;
    label: string;
  } | null>(null);
  const labelId = useId();
  const listboxId = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const cancelDeleteRef = useRef<HTMLButtonElement>(null);
  const selected =
    options.find((option) => option.value === value) ?? options[0];

  useEffect(() => {
    if (!open && !pendingDelete) {
      return;
    }
    const closeOnOutsidePointer = (event: PointerEvent) => {
      if (
        event.target instanceof Node &&
        !rootRef.current?.contains(event.target)
      ) {
        setOpen(false);
        setPendingDelete(null);
      }
    };
    document.addEventListener("pointerdown", closeOnOutsidePointer);
    return () => {
      document.removeEventListener("pointerdown", closeOnOutsidePointer);
    };
  }, [open, pendingDelete]);

  const focusOption = (index: number) => {
    window.requestAnimationFrame(() => {
      const items =
        menuRef.current?.querySelectorAll<HTMLButtonElement>('[role="option"]');
      if (!items?.length) {
        return;
      }
      items[(index + items.length) % items.length]?.focus();
    });
  };

  const select = (next: ThemePalette) => {
    onChange(next);
    setPendingDelete(null);
    setOpen(false);
    window.requestAnimationFrame(() => triggerRef.current?.focus());
  };

  const requestDelete = (option: { value: ThemePalette; label: string }) => {
    setOpen(false);
    setPendingDelete(option);
    window.requestAnimationFrame(() => cancelDeleteRef.current?.focus());
  };

  const cancelDelete = () => {
    setPendingDelete(null);
    window.requestAnimationFrame(() => triggerRef.current?.focus());
  };

  const confirmDelete = () => {
    if (!pendingDelete) {
      return;
    }
    const themePalette = pendingDelete.value;
    setPendingDelete(null);
    onDelete(themePalette);
    window.requestAnimationFrame(() => triggerRef.current?.focus());
  };

  const handleTriggerKeyDown = (
    event: ReactKeyboardEvent<HTMLButtonElement>,
  ) => {
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      setOpen(true);
      focusOption(event.key === "ArrowDown" ? 0 : options.length - 1);
    } else if (event.key === "Escape" && open) {
      event.preventDefault();
      event.stopPropagation();
      setOpen(false);
    }
  };

  const handleMenuKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      setOpen(false);
      triggerRef.current?.focus();
      return;
    }
    if (event.key === "Tab") {
      setOpen(false);
      return;
    }
    const items = Array.from(
      menuRef.current?.querySelectorAll<HTMLButtonElement>('[role="option"]') ??
        [],
    );
    const currentIndex = items.indexOf(
      document.activeElement as HTMLButtonElement,
    );
    if (event.key === "ArrowDown") {
      event.preventDefault();
      focusOption(currentIndex + 1);
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      focusOption(currentIndex - 1);
    } else if (event.key === "Home") {
      event.preventDefault();
      focusOption(0);
    } else if (event.key === "End") {
      event.preventDefault();
      focusOption(items.length - 1);
    }
  };

  return (
    <div className="settings-theme-select" ref={rootRef}>
      <div className="settings-theme-select-field">
        <span id={labelId}>
          <strong>{label}</strong>
        </span>
        <small>{description}</small>
        <button
          ref={triggerRef}
          className="settings-theme-select-trigger"
          type="button"
          aria-labelledby={`${labelId} ${listboxId}-value`}
          aria-haspopup="listbox"
          aria-expanded={open}
          aria-controls={listboxId}
          onClick={() => {
            setPendingDelete(null);
            setOpen((current) => !current);
          }}
          onKeyDown={handleTriggerKeyDown}
        >
          <span className="settings-theme-swatches" aria-hidden="true">
            {themeSwatches(themes[selected.value], mode).map((color, index) => (
              <span key={index} style={{ backgroundColor: color }} />
            ))}
          </span>
          <span
            className="settings-theme-select-value"
            id={`${listboxId}-value`}
          >
            {selected.label}
          </span>
          <ChevronDown
            className={open ? "is-open" : ""}
            size={15}
            aria-hidden="true"
          />
        </button>
      </div>
      {open ? (
        <div
          className="settings-theme-select-menu"
          ref={menuRef}
          id={listboxId}
          role="listbox"
          aria-labelledby={labelId}
          tabIndex={-1}
          onKeyDown={handleMenuKeyDown}
        >
          {options.map((option) => {
            const isSelected = option.value === value;
            return (
              <div
                key={option.value}
                className={`settings-theme-option-row ${
                  isSelected ? "is-selected" : ""
                }`}
                role="presentation"
              >
                <button
                  type="button"
                  role="option"
                  aria-selected={isSelected}
                  className="settings-theme-option"
                  onClick={() => select(option.value)}
                >
                  <span className="settings-theme-swatches" aria-hidden="true">
                    {themeSwatches(themes[option.value], mode).map(
                      (color, index) => (
                        <span key={index} style={{ backgroundColor: color }} />
                      ),
                    )}
                  </span>
                  <span className="settings-theme-select-value">
                    {option.label}
                  </span>
                  {isSelected ? <Check size={13} aria-hidden="true" /> : null}
                </button>
                {option.deletable ? (
                  <button
                    className="settings-theme-delete-button"
                    type="button"
                    aria-label={deleteThemeLabel(option.label)}
                    data-tooltip={deleteThemeLabel(option.label)}
                    onClick={() => requestDelete(option)}
                  >
                    <X size={13} aria-hidden="true" />
                  </button>
                ) : null}
              </div>
            );
          })}
        </div>
      ) : null}
      {pendingDelete ? (
        <div className="settings-theme-delete-confirm" role="alert">
          <div className="settings-theme-delete-copy">
            <strong>{deleteThemeTitle(pendingDelete.label)}</strong>
            <span>{deleteThemeDescription(pendingDelete.label)}</span>
          </div>
          <div className="settings-theme-delete-actions">
            <button
              ref={cancelDeleteRef}
              className="secondary-button"
              type="button"
              onClick={cancelDelete}
            >
              {cancelLabel}
            </button>
            <button
              className="danger-button"
              type="button"
              onClick={confirmDelete}
            >
              {deleteLabel}
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}

function ToggleRow({
  label,
  description,
  checked,
  disabled = false,
  onChange,
}: {
  label: string;
  description: string;
  checked: boolean;
  disabled?: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <label className={`settings-toggle-row${disabled ? " is-disabled" : ""}`}>
      <span>
        <strong>{label}</strong>
        <small>{description}</small>
      </span>
      <input
        type="checkbox"
        checked={checked}
        disabled={disabled}
        onChange={(event) => onChange(event.target.checked)}
      />
    </label>
  );
}

function NumberField({
  label,
  description,
  value,
  minimum,
  maximum,
  step,
  decreaseLabel,
  increaseLabel,
  onChange,
}: {
  label: string;
  description?: string;
  value: number;
  minimum: number;
  maximum: number;
  step: number;
  decreaseLabel: string;
  increaseLabel: string;
  onChange: (value: number) => void;
}) {
  const labelId = useId();
  const precision = Math.max(0, String(step).split(".")[1]?.length ?? 0);
  const changeBy = (delta: number) => {
    const next = Math.min(maximum, Math.max(minimum, value + delta));
    onChange(Number(next.toFixed(precision)));
  };

  return (
    <div className="settings-field">
      <span id={labelId}>{label}</span>
      {description ? <small>{description}</small> : null}
      <div className="settings-number-control">
        <input
          type="number"
          inputMode="decimal"
          min={minimum}
          max={maximum}
          step="any"
          value={value}
          aria-labelledby={labelId}
          onChange={(event) => {
            const next = Number(event.target.value);
            if (Number.isFinite(next)) {
              onChange(next);
            }
          }}
        />
        <span className="settings-stepper">
          <button
            type="button"
            aria-label={`${decreaseLabel} ${label}`}
            data-tooltip={`${decreaseLabel} ${label}`}
            disabled={value <= minimum}
            onClick={() => changeBy(-step)}
          >
            <Minus size={13} />
          </button>
          <button
            type="button"
            aria-label={`${increaseLabel} ${label}`}
            data-tooltip={`${increaseLabel} ${label}`}
            disabled={value >= maximum}
            onClick={() => changeBy(step)}
          >
            <Plus size={13} />
          </button>
        </span>
      </div>
    </div>
  );
}

function SelectField<T extends string>({
  label,
  description,
  value,
  options,
  disabled = false,
  onChange,
}: {
  label: string;
  description: string;
  value: T;
  options: Array<{ value: T; label: string }>;
  disabled?: boolean;
  onChange: (value: T) => void;
}) {
  const selectId = useId();

  return (
    <div
      className={`settings-field settings-field-wide ${
        disabled ? "is-disabled" : ""
      }`}
    >
      <label htmlFor={selectId}>{label}</label>
      <small>{description}</small>
      <span className="settings-select-control">
        <select
          id={selectId}
          value={value}
          disabled={disabled}
          onChange={(event) => onChange(event.target.value as T)}
        >
          {options.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
        <ChevronDown size={15} aria-hidden="true" />
      </span>
    </div>
  );
}

const DEFAULT_FONT_VALUE = "__default__";
const CUSTOM_FONT_VALUE = "__custom__";

function FontFamilyField({
  label,
  description,
  value,
  groups,
  defaultFamily,
  defaultLabel,
  customLabel,
  statusMessage,
  refreshLabel,
  loading,
  onRefresh,
  onChange,
}: {
  label: string;
  description: string;
  value: string;
  groups: readonly {
    label: string;
    options: readonly FontPreset[];
  }[];
  defaultFamily: string;
  defaultLabel: string;
  customLabel: string;
  statusMessage: string;
  refreshLabel: string;
  loading: boolean;
  onRefresh: () => void;
  onChange: (value: string) => void;
}) {
  const selectId = useId();
  const descriptionId = useId();
  const customInputRef = useRef<HTMLInputElement>(null);
  const presets = groups.flatMap((group) => group.options);
  const normalizedValue = value.trim();
  const isDefaultValue = normalizedValue === defaultFamily.trim();
  const matchedPreset = isDefaultValue
    ? undefined
    : findFontPreset(normalizedValue, presets);
  const [customSelected, setCustomSelected] = useState(false);
  const [customValue, setCustomValue] = useState("");
  const showingCustom = customSelected || (!isDefaultValue && !matchedPreset);

  return (
    <div className="settings-field settings-field-wide">
      <div className="settings-field-heading">
        <label htmlFor={selectId}>{label}</label>
        <button
          className="settings-font-refresh"
          type="button"
          aria-label={refreshLabel}
          data-tooltip={refreshLabel}
          disabled={loading}
          onClick={onRefresh}
        >
          <RefreshCw size={13} aria-hidden="true" />
        </button>
      </div>
      <small id={descriptionId}>
        {description}
        <span className="settings-font-status" role="status">
          {statusMessage}
        </span>
      </small>
      <span className="settings-select-control">
        <select
          id={selectId}
          value={
            showingCustom
              ? CUSTOM_FONT_VALUE
              : isDefaultValue
                ? DEFAULT_FONT_VALUE
                : (matchedPreset?.id ?? CUSTOM_FONT_VALUE)
          }
          aria-describedby={descriptionId}
          onChange={(event) => {
            const next = event.target.value;
            if (next === DEFAULT_FONT_VALUE) {
              setCustomSelected(false);
              setCustomValue("");
              onChange(defaultFamily);
              return;
            }
            if (next === CUSTOM_FONT_VALUE) {
              setCustomSelected(true);
              setCustomValue(matchedPreset ? "" : value);
              window.requestAnimationFrame(() => {
                customInputRef.current?.focus();
              });
              return;
            }
            const preset = presets.find((option) => option.id === next);
            if (!preset) {
              return;
            }
            setCustomSelected(false);
            setCustomValue("");
            onChange(preset.family);
          }}
        >
          <option value={DEFAULT_FONT_VALUE}>{defaultLabel}</option>
          {groups.map((group) => (
            <optgroup key={group.label} label={group.label}>
              {group.options.map((option) => (
                <option key={option.id} value={option.id}>
                  {option.label}
                </option>
              ))}
            </optgroup>
          ))}
          <option value={CUSTOM_FONT_VALUE}>{customLabel}</option>
        </select>
        <ChevronDown size={15} aria-hidden="true" />
      </span>
      {showingCustom ? (
        <input
          ref={customInputRef}
          type="text"
          aria-label={customLabel}
          autoComplete="off"
          maxLength={240}
          spellCheck={false}
          value={customSelected ? customValue : value}
          onChange={(event) => {
            const next = event.target.value;
            setCustomValue(next);
            onChange(next);
          }}
        />
      ) : null}
    </div>
  );
}

function SectionHeading({
  title,
  description,
}: {
  title: string;
  description: string;
}) {
  return (
    <header className="settings-section-heading">
      <h3>{title}</h3>
      <p>{description}</p>
    </header>
  );
}

export function SettingsDialog({
  settings,
  language,
  onClose,
  onApply,
  onSave,
  onOpenAdvanced,
  fallbackFocus,
}: SettingsDialogProps) {
  const copy = COPY[language];
  const [draft, setDraft] = useState(() => normalizeUserSettings(settings));
  const [systemFonts, setSystemFonts] = useState<SystemFont[]>([]);
  const [systemFontState, setSystemFontState] = useState<
    "loading" | "ready" | "error"
  >("loading");
  const [activeSection, setActiveSection] =
    useState<SettingsSection>("general");
  const [pendingAction, setPendingAction] = useState<"apply" | "save" | null>(
    null,
  );
  const [applied, setApplied] = useState(false);
  const dialogRef = useRef<HTMLFormElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);

  useModalFocus({
    containerRef: dialogRef,
    initialFocusRef: closeButtonRef,
    onEscape: onClose,
    fallbackFocus,
  });

  useEffect(() => {
    setApplied(false);
  }, [draft]);

  const loadSystemFonts = useCallback(async () => {
    setSystemFontState("loading");
    try {
      setSystemFonts(await listSystemFonts());
      setSystemFontState("ready");
    } catch {
      setSystemFontState("error");
    }
  }, []);

  useEffect(() => {
    void loadSystemFonts();
  }, [loadSystemFonts]);

  const installedFontGroups = useMemo(() => {
    const grouped = systemFontGroups(systemFonts);
    const groups: Array<{ label: string; options: readonly FontPreset[] }> = [];
    if (grouped.monospace.length > 0) {
      groups.push({
        label: copy.monospaceFonts,
        options: grouped.monospace,
      });
    }
    if (grouped.other.length > 0) {
      groups.push({
        label: copy.otherSystemFonts,
        options: grouped.other,
      });
    }
    return groups;
  }, [copy.monospaceFonts, copy.otherSystemFonts, systemFonts]);

  const systemFontStatusMessage =
    systemFontState === "loading"
      ? copy.loadingSystemFonts
      : systemFontState === "error"
        ? copy.systemFontsUnavailable
        : copy.systemFontsLoaded(systemFonts.length);

  const updateEditor = (patch: Partial<EditorSettings>) => {
    setDraft((current) => ({
      ...current,
      editor: { ...current.editor, ...patch },
    }));
  };
  const updatePreview = (patch: Partial<PreviewSettings>) => {
    setDraft((current) => ({
      ...current,
      preview: { ...current.preview, ...patch },
    }));
  };
  const updateBehavior = (patch: Partial<BehaviorSettings>) => {
    setDraft((current) => ({
      ...current,
      behavior: { ...current.behavior, ...patch },
    }));
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (pendingAction) {
      return;
    }
    setPendingAction("save");
    const saved = await onSave(normalizeUserSettings(draft));
    if (!saved) {
      setPendingAction(null);
    }
  };

  const applyChanges = async () => {
    if (pendingAction) {
      return;
    }
    setApplied(false);
    setPendingAction("apply");
    const saved = await onApply(normalizeUserSettings(draft));
    setPendingAction(null);
    if (saved) {
      setApplied(true);
    }
  };

  const onSectionKeyDown = (
    event: ReactKeyboardEvent<HTMLButtonElement>,
    section: SettingsSection,
  ) => {
    if (event.nativeEvent.isComposing || event.nativeEvent.keyCode === 229) {
      return;
    }
    const index = sections.indexOf(section);
    let nextIndex: number | null = null;
    if (event.key === "ArrowRight" || event.key === "ArrowDown") {
      nextIndex = (index + 1) % sections.length;
    } else if (event.key === "ArrowLeft" || event.key === "ArrowUp") {
      nextIndex = (index - 1 + sections.length) % sections.length;
    } else if (event.key === "Home") {
      nextIndex = 0;
    } else if (event.key === "End") {
      nextIndex = sections.length - 1;
    }
    if (nextIndex === null) {
      return;
    }
    event.preventDefault();
    const next = sections[nextIndex];
    setActiveSection(next);
    window.requestAnimationFrame(() => {
      document.getElementById(`settings-tab-${next}`)?.focus();
    });
  };

  return (
    <div className="modal-backdrop settings-backdrop">
      <form
        className="settings-dialog"
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="settings-dialog-title"
        tabIndex={-1}
        onSubmit={(event) => void submit(event)}
      >
        <header className="settings-dialog-header">
          <div className="settings-dialog-title">
            <span className="settings-dialog-icon">
              <SlidersHorizontal size={19} />
            </span>
            <span>
              <h2 id="settings-dialog-title">{copy.title}</h2>
              <p>{copy.subtitle}</p>
            </span>
          </div>
          <button
            className="dialog-close-button"
            ref={closeButtonRef}
            type="button"
            aria-label={copy.close}
            data-tooltip={copy.close}
            onClick={onClose}
          >
            <X size={17} />
          </button>
        </header>

        <div className="settings-dialog-layout">
          <nav className="settings-nav" role="tablist" aria-label={copy.title}>
            {sections.map((section) => {
              const Icon = sectionIcons[section];
              return (
                <button
                  key={section}
                  id={`settings-tab-${section}`}
                  className={section === activeSection ? "is-active" : ""}
                  type="button"
                  role="tab"
                  aria-selected={section === activeSection}
                  aria-controls={`settings-panel-${section}`}
                  tabIndex={section === activeSection ? 0 : -1}
                  onClick={() => setActiveSection(section)}
                  onKeyDown={(event) => onSectionKeyDown(event, section)}
                >
                  <Icon size={16} />
                  <span>{copy[section]}</span>
                </button>
              );
            })}
          </nav>

          <div
            className="settings-content"
            id={`settings-panel-${activeSection}`}
            role="tabpanel"
            aria-labelledby={`settings-tab-${activeSection}`}
            tabIndex={0}
          >
            {activeSection === "general" ? (
              <div className="settings-section">
                <SectionHeading
                  title={copy.generalTitle}
                  description={copy.generalDescription}
                />
                <ThemePaletteSelect
                  label={copy.themePalette}
                  description={copy.themePaletteDescription}
                  value={draft.themePalette}
                  options={Object.entries(draft.colorThemes).map(
                    ([value, theme]) => ({
                      value,
                      label: theme.name,
                      deletable: !Object.prototype.hasOwnProperty.call(
                        DEFAULT_COLOR_THEMES,
                        value,
                      ),
                    }),
                  )}
                  themes={draft.colorThemes}
                  mode={draft.themeMode}
                  deleteThemeLabel={copy.deleteThemeLabel}
                  deleteThemeTitle={copy.deleteThemeTitle}
                  deleteThemeDescription={copy.deleteThemeDescription}
                  cancelLabel={copy.cancel}
                  deleteLabel={copy.delete}
                  onChange={(themePalette) =>
                    setDraft((current) => ({ ...current, themePalette }))
                  }
                  onDelete={(themePalette) =>
                    setDraft((current) =>
                      removeCustomColorTheme(current, themePalette),
                    )
                  }
                />
                <div className="settings-group">
                  <div className="settings-row">
                    <span>
                      <strong>{copy.theme}</strong>
                      <small>{copy.themeDescription}</small>
                    </span>
                    <Segmented
                      label={copy.theme}
                      value={draft.themeMode}
                      options={[
                        { value: "dark", label: copy.dark },
                        { value: "light", label: copy.light },
                      ]}
                      onChange={(themeMode) =>
                        setDraft((current) => ({ ...current, themeMode }))
                      }
                    />
                  </div>
                  <div className="settings-row">
                    <span>
                      <strong>{copy.language}</strong>
                      <small>{copy.languageDescription}</small>
                    </span>
                    <Segmented
                      label={copy.language}
                      value={draft.uiLanguage}
                      options={[
                        { value: "en", label: "English" },
                        { value: "zh-TW", label: "繁體中文" },
                      ]}
                      onChange={(uiLanguage) =>
                        setDraft((current) => ({ ...current, uiLanguage }))
                      }
                    />
                  </div>
                  <label className="settings-row">
                    <span>
                      <strong>{copy.zoom}</strong>
                      <small>{copy.zoomDescription}</small>
                    </span>
                    <span className="settings-range">
                      <input
                        type="range"
                        min="0.5"
                        max="2"
                        step="0.1"
                        value={draft.zoomLevel}
                        onChange={(event) =>
                          setDraft((current) => ({
                            ...current,
                            zoomLevel: Number(event.target.value),
                          }))
                        }
                      />
                      <output>{Math.round(draft.zoomLevel * 100)}%</output>
                    </span>
                  </label>
                  <label className="settings-row">
                    <span>
                      <strong>{copy.split}</strong>
                      <small>{copy.splitDescription}</small>
                    </span>
                    <span className="settings-range">
                      <input
                        type="range"
                        min="0.25"
                        max="0.75"
                        step="0.05"
                        value={draft.splitPercent}
                        onChange={(event) =>
                          setDraft((current) => ({
                            ...current,
                            splitPercent: Number(event.target.value),
                          }))
                        }
                      />
                      <output>{Math.round(draft.splitPercent * 100)}%</output>
                    </span>
                  </label>
                  <div className="settings-row">
                    <span>
                      <strong>{copy.previewMode}</strong>
                      <small>{copy.previewModeDescription}</small>
                    </span>
                    <Segmented
                      label={copy.previewMode}
                      value={draft.previewMode}
                      options={[
                        { value: "off", label: copy.previewOff },
                        { value: "split", label: copy.previewSplit },
                        { value: "previewOnly", label: copy.previewOnly },
                      ]}
                      onChange={(previewMode) =>
                        setDraft((current) => ({ ...current, previewMode }))
                      }
                    />
                  </div>
                </div>
                <NumberField
                  label={copy.recentLimit}
                  description={copy.recentLimitDescription}
                  value={draft.behavior.recentFilesLimit}
                  minimum={3}
                  maximum={10}
                  step={1}
                  decreaseLabel={copy.decrease}
                  increaseLabel={copy.increase}
                  onChange={(recentFilesLimit) =>
                    updateBehavior({ recentFilesLimit })
                  }
                />
              </div>
            ) : null}

            {activeSection === "editor" ? (
              <div className="settings-section">
                <SectionHeading
                  title={copy.editorTitle}
                  description={copy.editorDescription}
                />
                <div className="settings-control-grid">
                  <FontFamilyField
                    label={copy.fontFamily}
                    description={copy.fontFamilyDescription}
                    value={draft.editor.fontFamily}
                    groups={installedFontGroups}
                    defaultFamily={DEFAULT_EDITOR_FONT_FAMILY}
                    defaultLabel={copy.defaultFont}
                    customLabel={copy.customFont}
                    statusMessage={systemFontStatusMessage}
                    refreshLabel={copy.refreshSystemFonts}
                    loading={systemFontState === "loading"}
                    onRefresh={() => void loadSystemFonts()}
                    onChange={(fontFamily) => updateEditor({ fontFamily })}
                  />
                  <NumberField
                    label={copy.fontSize}
                    value={draft.editor.fontSize}
                    minimum={10}
                    maximum={32}
                    step={0.5}
                    decreaseLabel={copy.decrease}
                    increaseLabel={copy.increase}
                    onChange={(fontSize) => updateEditor({ fontSize })}
                  />
                  <NumberField
                    label={copy.lineHeight}
                    value={draft.editor.lineHeight}
                    minimum={1.1}
                    maximum={2.4}
                    step={0.05}
                    decreaseLabel={copy.decrease}
                    increaseLabel={copy.increase}
                    onChange={(lineHeight) => updateEditor({ lineHeight })}
                  />
                  <NumberField
                    label={copy.tabSize}
                    value={draft.editor.tabSize}
                    minimum={1}
                    maximum={8}
                    step={1}
                    decreaseLabel={copy.decrease}
                    increaseLabel={copy.increase}
                    onChange={(tabSize) => updateEditor({ tabSize })}
                  />
                </div>
                <div className="settings-toggle-stack">
                  <ToggleRow
                    label={copy.vimMode}
                    description={copy.vimModeDescription}
                    checked={draft.editor.vimMode}
                    onChange={(vimMode) => updateEditor({ vimMode })}
                  />
                  <ToggleRow
                    label={copy.vimRelativeLineNumbers}
                    description={copy.vimRelativeLineNumbersDescription}
                    checked={draft.editor.vimRelativeLineNumbers}
                    disabled={!draft.editor.vimMode}
                    onChange={(vimRelativeLineNumbers) =>
                      updateEditor({ vimRelativeLineNumbers })
                    }
                  />
                  <ToggleRow
                    label={copy.lineNumbers}
                    description={copy.lineNumbersDescription}
                    checked={draft.editor.lineNumbers}
                    onChange={(lineNumbers) => updateEditor({ lineNumbers })}
                  />
                  <ToggleRow
                    label={copy.wordWrap}
                    description={copy.wordWrapDescription}
                    checked={draft.editor.wordWrap}
                    onChange={(wordWrap) => updateEditor({ wordWrap })}
                  />
                </div>
              </div>
            ) : null}

            {activeSection === "preview" ? (
              <div className="settings-section">
                <SectionHeading
                  title={copy.previewTitle}
                  description={copy.previewDescription}
                />
                <div className="settings-control-grid">
                  <SelectField<PreviewTheme>
                    label={copy.previewTheme}
                    description={copy.previewThemeDescription}
                    value={draft.preview.theme}
                    options={[
                      { value: "default", label: copy.themeDefault },
                      { value: "zed", label: copy.themeZed },
                    ]}
                    onChange={(theme) => updatePreview({ theme })}
                  />
                  <FontFamilyField
                    label={copy.fontFamily}
                    description={copy.fontFamilyDescription}
                    value={draft.preview.fontFamily}
                    groups={installedFontGroups}
                    defaultFamily={DEFAULT_PREVIEW_FONT_FAMILY}
                    defaultLabel={copy.defaultFont}
                    customLabel={copy.customFont}
                    statusMessage={systemFontStatusMessage}
                    refreshLabel={copy.refreshSystemFonts}
                    loading={systemFontState === "loading"}
                    onRefresh={() => void loadSystemFonts()}
                    onChange={(fontFamily) => updatePreview({ fontFamily })}
                  />
                  <NumberField
                    label={copy.fontSize}
                    value={draft.preview.fontSize}
                    minimum={10}
                    maximum={32}
                    step={0.5}
                    decreaseLabel={copy.decrease}
                    increaseLabel={copy.increase}
                    onChange={(fontSize) => updatePreview({ fontSize })}
                  />
                  <NumberField
                    label={copy.previewWidth}
                    value={draft.preview.maxWidth}
                    minimum={420}
                    maximum={1600}
                    step={10}
                    decreaseLabel={copy.decrease}
                    increaseLabel={copy.increase}
                    onChange={(maxWidth) => updatePreview({ maxWidth })}
                  />
                  <NumberField
                    label={copy.tableFontSize}
                    value={draft.preview.tableFontSize}
                    minimum={10}
                    maximum={32}
                    step={0.5}
                    decreaseLabel={copy.decrease}
                    increaseLabel={copy.increase}
                    onChange={(tableFontSize) =>
                      updatePreview({ tableFontSize })
                    }
                  />
                  <NumberField
                    label={copy.codeFontSize}
                    value={draft.preview.codeFontSize}
                    minimum={10}
                    maximum={32}
                    step={0.5}
                    decreaseLabel={copy.decrease}
                    increaseLabel={copy.increase}
                    onChange={(codeFontSize) => updatePreview({ codeFontSize })}
                  />
                  <NumberField
                    label={copy.badgeHeight}
                    value={draft.preview.badgeHeight}
                    minimum={16}
                    maximum={64}
                    step={1}
                    decreaseLabel={copy.decrease}
                    increaseLabel={copy.increase}
                    onChange={(badgeHeight) => updatePreview({ badgeHeight })}
                  />
                </div>
              </div>
            ) : null}

            {activeSection === "behavior" ? (
              <div className="settings-section">
                <SectionHeading
                  title={copy.behaviorTitle}
                  description={copy.behaviorDescription}
                />
                <div className="settings-toggle-stack">
                  <ToggleRow
                    label={copy.restoreTabs}
                    description={copy.restoreTabsDescription}
                    checked={draft.behavior.restoreUnsavedTabs}
                    onChange={(restoreUnsavedTabs) =>
                      updateBehavior({ restoreUnsavedTabs })
                    }
                  />
                  <ToggleRow
                    label={copy.confirmClose}
                    description={copy.confirmCloseDescription}
                    checked={draft.behavior.confirmOnClose}
                    onChange={(confirmOnClose) =>
                      updateBehavior({ confirmOnClose })
                    }
                  />
                </div>
                <div className="settings-row">
                  <span>
                    <strong>{copy.instanceMode}</strong>
                    <small>{copy.instanceModeDescription}</small>
                  </span>
                  <Segmented
                    label={copy.instanceMode}
                    value={draft.behavior.instanceMode}
                    options={[
                      { value: "single", label: copy.single },
                      { value: "multi", label: copy.multi },
                    ]}
                    onChange={(instanceMode) =>
                      updateBehavior({ instanceMode })
                    }
                  />
                </div>
                <p className="settings-note">{copy.restartNote}</p>
              </div>
            ) : null}
          </div>
        </div>

        <footer className="settings-dialog-footer">
          <button
            className="settings-advanced-button"
            type="button"
            onClick={onOpenAdvanced}
          >
            <FileJson2 size={15} />
            {copy.advanced}
          </button>
          <div className="settings-dialog-actions">
            <button
              className="secondary-button"
              type="button"
              onClick={onClose}
            >
              {copy.cancel}
            </button>
            <button
              className={`secondary-button settings-apply-button ${
                applied ? "is-applied" : ""
              }`}
              type="button"
              disabled={pendingAction !== null}
              onClick={() => void applyChanges()}
            >
              {applied ? <Check size={15} /> : null}
              {pendingAction === "apply"
                ? copy.saving
                : applied
                  ? copy.applied
                  : copy.apply}
            </button>
            <button
              className="primary-button"
              type="submit"
              disabled={pendingAction !== null}
            >
              <Check size={15} />
              {pendingAction === "save" ? copy.saving : copy.save}
            </button>
          </div>
        </footer>
      </form>
    </div>
  );
}
