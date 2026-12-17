import {
  Check,
  ChevronDown,
  FileJson2,
  LayoutPanelTop,
  Minus,
  MonitorCog,
  Plus,
  SlidersHorizontal,
  Type,
  X,
} from "lucide-react";
import {
  useEffect,
  useId,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent as ReactKeyboardEvent,
} from "react";
import { normalizeUserSettings } from "../lib/settings.ts";
import { useModalFocus } from "../lib/useModalFocus.ts";
import type {
  BehaviorSettings,
  EditorSettings,
  EditorTheme,
  PreviewSettings,
  PreviewTheme,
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
    editorDescription:
      "Color family, typography, and editing behavior for the source editor.",
    previewTitle: "Preview",
    previewDescription:
      "Color family, reading layout, and typography for Markdown preview.",
    behaviorTitle: "Behavior",
    behaviorDescription: "Startup, window, and close behavior.",
    appearance: "Appearance",
    theme: "Interface theme",
    themeDescription:
      "Switch the application, preview, and paired editor variants between light and dark.",
    dark: "Dark",
    light: "Light",
    editorTheme: "Editor theme",
    editorThemeDescription:
      "Choose an editor color family. The File menu light/dark theme selects its matching variant.",
    previewTheme: "Preview theme",
    previewThemeDescription:
      "Choose a Markdown preview color family. The File menu light/dark theme selects its matching variant.",
    themeDefault: "Default (follow File menu theme)",
    themeOne: "One",
    themeGithub: "GitHub",
    themeNord: "Nord",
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
    editorDescription: "原始碼編輯器的配色、字型與編輯行為。",
    previewTitle: "預覽",
    previewDescription: "Markdown 預覽的配色、閱讀版面與字型。",
    behaviorTitle: "行為",
    behaviorDescription: "啟動、視窗與關閉行為。",
    appearance: "外觀",
    theme: "介面主題",
    themeDescription:
      "在淺色與深色之間切換應用程式、preview 與配對的 editor 版本。",
    dark: "深色",
    light: "淺色",
    editorTheme: "編輯器主題",
    editorThemeDescription:
      "選擇編輯器配色家族；File 選單的淺色／深色主題會切換對應版本。",
    previewTheme: "預覽主題",
    previewThemeDescription:
      "選擇 Markdown 預覽配色家族；File 選單的淺色／深色主題會切換對應版本。",
    themeDefault: "預設（跟隨 File 選單主題）",
    themeOne: "One",
    themeGithub: "GitHub",
    themeNord: "Nord",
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
    fontSize: "字級",
    lineHeight: "行高",
    tabSize: "Tab 寬度",
    lineNumbers: "行號",
    lineNumbersDescription: "顯示左側行號欄。",
    wordWrap: "自動換行",
    wordWrapDescription: "將過長的行折行到編輯器寬度。",
    vimMode: "Vim 模式",
    vimModeDescription: "啟用 Vim 按鍵、模式狀態列與檔案／分頁 Ex 指令。",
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

function ToggleRow({
  label,
  description,
  checked,
  onChange,
}: {
  label: string;
  description: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <label className="settings-toggle-row">
      <span>
        <strong>{label}</strong>
        <small>{description}</small>
      </span>
      <input
        type="checkbox"
        checked={checked}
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
  onChange,
}: {
  label: string;
  description: string;
  value: T;
  options: Array<{ value: T; label: string }>;
  onChange: (value: T) => void;
}) {
  const selectId = useId();

  return (
    <div className="settings-field settings-field-wide">
      <label htmlFor={selectId}>{label}</label>
      <small>{description}</small>
      <span className="settings-select-control">
        <select
          id={selectId}
          value={value}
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
                  <SelectField<EditorTheme>
                    label={copy.editorTheme}
                    description={copy.editorThemeDescription}
                    value={draft.editor.theme}
                    options={[
                      { value: "default", label: copy.themeDefault },
                      { value: "one", label: copy.themeOne },
                      { value: "github", label: copy.themeGithub },
                      { value: "nord", label: copy.themeNord },
                    ]}
                    onChange={(theme) => updateEditor({ theme })}
                  />
                  <label className="settings-field settings-field-wide">
                    <span>{copy.fontFamily}</span>
                    <input
                      type="text"
                      value={draft.editor.fontFamily}
                      onChange={(event) =>
                        updateEditor({ fontFamily: event.target.value })
                      }
                    />
                  </label>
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
                  <label className="settings-field settings-field-wide">
                    <span>{copy.fontFamily}</span>
                    <input
                      type="text"
                      value={draft.preview.fontFamily}
                      onChange={(event) =>
                        updatePreview({ fontFamily: event.target.value })
                      }
                    />
                  </label>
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
