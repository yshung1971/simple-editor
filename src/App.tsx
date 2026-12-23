import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Columns2,
  Copy as RestoreIcon,
  EyeOff,
  FilePlus2,
  FileText,
  FolderOpen,
  Lock,
  Menu,
  Minus,
  Pin,
  Search,
  Square,
  TriangleAlert,
  X,
} from "lucide-react";
import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
} from "react";
import "./App.css";
import appIcon from "../src-tauri/icons/icon.png";
import { CommandPalette } from "./components/CommandPalette";
import {
  EditorPane,
  type EditorCommand,
  type EditorPaneHandle,
} from "./components/EditorPane";
import type { MarkdownPreviewHandle } from "./components/MarkdownPreview";
import { ModalFocusLayer } from "./components/ModalFocusLayer";
import { SettingsDialog } from "./components/SettingsDialog";
import { TooltipLayer } from "./components/TooltipLayer";
import { FOLD_PALETTE_COMMANDS } from "./lib/editorCommands";
import { isMarkdownFile, languageLabel } from "./lib/languages";
import { appText } from "./lib/i18n";
import {
  matchesShortcut,
  nextEnabledIndex,
  tabIndexForShortcut,
  tabReorderDirection,
  type AppCommand,
} from "./lib/keyboard";
import { addRecentPath, normalizeRecentPaths } from "./lib/recentFiles";
import { DEFAULT_PREVIEW_MODE, nextPreviewMode } from "./lib/previewMode";
import { windowDragDoubleClickAction } from "./lib/windowGestures";
import {
  createUntitledTab,
  fileName,
  hasExternalDiskConflict,
  isDirty,
  samePath,
  tabFromPayload,
  tabMonogram,
} from "./lib/editorTabs";
import {
  addDocumentToOtherPane,
  appendDocumentToPane,
  createEmptyPane,
  createInitialPanes,
  findPaneWithTab,
  getPane,
  getReferencedTabIds,
  isTabInPane,
  isTabPinned,
  isTabReadOnly,
  LEFT_PANE_ID,
  movePaneTabByOffset,
  moveTabToOtherPane,
  otherPaneId,
  prunePanesToTabIds,
  removeTabsFromPane,
  reorderPaneTab,
  setPaneActiveTab,
  togglePaneTabPin,
  togglePaneTabReadOnly,
  updatePaneViewState,
  type PaneId,
} from "./lib/editorPanes";
import {
  chooseSavePath,
  chooseTextFile,
  closeAppWindow,
  copyText,
  displayPath,
  isTauriRuntime,
  listenForFileDrops,
  listenForSingleInstanceOpenFiles,
  listenForWindowCloseRequest,
  listenForWindowMetrics,
  listenForWindowSnapEvents,
  loadStartupFiles,
  minimizeWindow,
  persistWorkspace,
  persistSettings,
  prepareSettingsFile,
  readFile,
  renameFile,
  revealFile,
  restoreWorkspace,
  restoreSettings,
  setWindowTitle,
  setWindowSize,
  setWebviewZoom,
  showAppWindow,
  showWindowSystemMenu,
  startWindowDragging,
  syncWindowSnapOverlayBounds,
  toggleMaximizeWindow,
  writeFile,
} from "./lib/platform";
import {
  createDefaultUserSettings,
  DEFAULT_BEHAVIOR_SETTINGS,
  DEFAULT_EDITOR_SETTINGS,
  DEFAULT_PREVIEW_SETTINGS,
  DEFAULT_WINDOW_SETTINGS,
  normalizeUserSettings,
  parseUserSettings,
  serializeUserSettings,
} from "./lib/settings";
import { createWorkspaceSnapshot } from "./lib/workspace";
import {
  cloneColorThemes,
  clonePreviewThemes,
  themeCssVariables,
} from "./lib/themes";
import type {
  BehaviorSettings,
  EditorPaneState,
  EditorSettings,
  EditorTab,
  PreviewMode,
  PreviewSettings,
  ThemePalette,
  ThemeMode,
  UiLanguage,
  UserSettings,
  WindowSettings,
} from "./types";

const MarkdownPreview = lazy(() =>
  import("./components/MarkdownPreview").then((module) => ({
    default: module.MarkdownPreview,
  })),
);

const MIN_ZOOM = 0.5;
const MAX_ZOOM = 2;
const ZOOM_STEP = 0.1;
const TOGGLE_LINE_NUMBERS_SHORTCUT = "Ctrl+Shift+L";
const TOGGLE_WORD_WRAP_SHORTCUT = "Alt+Z";
const FOCUS_OTHER_PANE_SHORTCUT = "Ctrl+\\";
const MOVE_TO_OTHER_PANE_SHORTCUT = "Ctrl+Shift+\\";
const CLONE_TO_OTHER_PANE_SHORTCUT = "Ctrl+Alt+\\";
type AppSubmenu = "file" | "edit" | "view" | "tools";
const MIN_SPLIT = 0.25;
const MAX_SPLIT = 0.75;
const DIVIDER_SIZE = 7;
const EMPTY_TAB_IDS: string[] = [];
const READ_ONLY_BLOCKED_EDITOR_COMMANDS = new Set<EditorCommand>([
  "undo",
  "redo",
  "toggleComment",
  "duplicateLine",
  "moveLineUp",
  "moveLineDown",
  "deleteLine",
]);

function clamp(value: number, minimum: number, maximum: number) {
  return Math.min(maximum, Math.max(minimum, value));
}

function suppressNativeContextMenu(event: React.MouseEvent) {
  event.preventDefault();
  event.stopPropagation();
}

function normalizeZoom(value: number | undefined) {
  return clamp(value ?? 1, MIN_ZOOM, MAX_ZOOM);
}

function normalizeSplit(value: number | undefined) {
  return clamp(value ?? 0.5, MIN_SPLIT, MAX_SPLIT);
}

function initialTheme(): ThemeMode {
  return window.matchMedia("(prefers-color-scheme: dark)").matches
    ? "dark"
    : "light";
}

function App() {
  const [tabs, setTabs] = useState<EditorTab[]>([]);
  const [panes, setPanes] = useState<EditorPaneState[]>(() => [
    createEmptyPane(LEFT_PANE_ID),
  ]);
  const [activePaneId, setActivePaneIdState] = useState<PaneId>(LEFT_PANE_ID);
  const [paneSplitPercent, setPaneSplitPercent] = useState(0.5);
  const [recentPaths, setRecentPaths] = useState<string[]>([]);
  const [vimModeLabel, setVimModeLabel] = useState("NORMAL");
  const [themeMode, setThemeMode] = useState<ThemeMode>(initialTheme);
  const [themePalette, setThemePalette] = useState<ThemePalette>("nordic");
  const [colorThemes, setColorThemes] = useState(() => cloneColorThemes());
  const [previewThemes, setPreviewThemes] = useState(() =>
    clonePreviewThemes(),
  );
  const [uiLanguage, setUiLanguage] = useState<UiLanguage>("en");
  const [previewMode, setPreviewMode] =
    useState<PreviewMode>(DEFAULT_PREVIEW_MODE);
  const [splitPercent, setSplitPercent] = useState(0.5);
  const [zoomLevel, setZoomLevel] = useState(1);
  const [isResizing, setIsResizing] = useState(false);
  const [isPaneResizing, setIsPaneResizing] = useState(false);
  const [editorSettings, setEditorSettings] = useState<EditorSettings>(
    DEFAULT_EDITOR_SETTINGS,
  );
  const [previewSettings, setPreviewSettings] = useState<PreviewSettings>(
    DEFAULT_PREVIEW_SETTINGS,
  );
  const [behaviorSettings, setBehaviorSettings] = useState<BehaviorSettings>(
    DEFAULT_BEHAVIOR_SETTINGS,
  );
  const [windowSettings, setWindowSettings] = useState<WindowSettings>(
    DEFAULT_WINDOW_SETTINGS,
  );
  const [settingsFilePath, setSettingsFilePath] = useState<string | null>(null);
  const [pendingCloseTabIds, setPendingCloseTabIds] = useState<string[]>([]);
  const [pendingClosePaneId, setPendingClosePaneId] =
    useState<PaneId>(LEFT_PANE_ID);
  const [pendingExternalReload, setPendingExternalReload] = useState<{
    tabId: string;
    path: string;
    name: string;
    content: string;
    encoding: string;
    kind: "reload" | "save";
  } | null>(null);
  const [renamingTabId, setRenamingTabId] = useState<string | null>(null);
  const [renamingPaneId, setRenamingPaneId] = useState<PaneId>(LEFT_PANE_ID);
  const [renameDraft, setRenameDraft] = useState("");
  const [draggedTabId, setDraggedTabId] = useState<string | null>(null);
  const [draggedPaneId, setDraggedPaneId] = useState<PaneId | null>(null);
  const [tabDropTarget, setTabDropTarget] = useState<{
    paneId: PaneId;
    tabId: string;
    edge: "before" | "after";
  } | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [appSubmenu, setAppSubmenu] = useState<AppSubmenu | null>(null);
  const [recentMenuOpen, setRecentMenuOpen] = useState(false);
  const [commandPaletteOpen, setCommandPaletteOpen] = useState(false);
  const [aboutOpen, setAboutOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [tabScrollStates, setTabScrollStates] = useState<
    Record<
      PaneId,
      { hasOverflow: boolean; canScrollLeft: boolean; canScrollRight: boolean }
    >
  >({
    left: { hasOverflow: false, canScrollLeft: false, canScrollRight: false },
    right: { hasOverflow: false, canScrollLeft: false, canScrollRight: false },
  });
  const [contextMenu, setContextMenu] = useState<{
    x: number;
    y: number;
    tabId: string;
    paneId: PaneId;
  } | null>(null);
  const [tabListOpen, setTabListOpen] = useState(false);
  const [tabListPaneId, setTabListPaneId] = useState<PaneId>(LEFT_PANE_ID);
  const [tabListQuery, setTabListQuery] = useState("");
  const [tabListPosition, setTabListPosition] = useState({ x: 8, y: 40 });
  const [windowMaximized, setWindowMaximized] = useState(false);
  const [snapOverlayHovered, setSnapOverlayHovered] = useState(false);
  const [compactLayout, setCompactLayout] = useState(
    () => window.matchMedia("(max-width: 860px)").matches,
  );
  const [ready, setReady] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const activePaneIdRef = useRef<PaneId>(activePaneId);
  const activeTabIdRef = useRef<string | null>(null);
  const tabsRef = useRef(tabs);
  const panesRef = useRef(panes);
  const lastSettingsContentRef = useRef<string | null>(null);
  const workspaceRef = useRef<HTMLElement>(null);
  const paneBodyRef = useRef<HTMLDivElement>(null);
  const editorPaneRefs = useRef<
    Partial<Record<PaneId, EditorPaneHandle | null>>
  >({});
  const editorPaneRef = useMemo(
    () => ({
      get current() {
        return editorPaneRefs.current[activePaneIdRef.current] ?? null;
      },
    }),
    [],
  );
  const previewRef = useRef<MarkdownPreviewHandle>(null);
  const tabStripRefs = useRef<Partial<Record<PaneId, HTMLElement | null>>>({});
  const tabStripRef = useMemo(
    () => ({
      get current() {
        return tabStripRefs.current[activePaneIdRef.current] ?? null;
      },
    }),
    [],
  );
  const preserveTabFocusOnEditorMountRef = useRef(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const contextMenuRef = useRef<HTMLDivElement>(null);
  const tabListRef = useRef<HTMLDivElement>(null);
  const tabListItemsRef = useRef<HTMLDivElement>(null);
  const tabListInputRef = useRef<HTMLInputElement>(null);
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const firstMenuItemRef = useRef<HTMLButtonElement>(null);
  const aboutCloseButtonRef = useRef<HTMLButtonElement>(null);
  const firstTabContextMenuItemRef = useRef<HTMLButtonElement>(null);
  const cancelCloseButtonRef = useRef<HTMLButtonElement>(null);
  const keepExternalChangesButtonRef = useRef<HTMLButtonElement>(null);
  const maximizeButtonRef = useRef<HTMLButtonElement>(null);
  const tabListReturnFocusRef = useRef<HTMLElement | null>(null);
  const focusPrimaryRef = useRef<() => void>(() => undefined);
  const dismissedExternalContentRef = useRef<Map<string, string>>(new Map());
  const diskSyncInFlightRef = useRef<Set<string>>(new Set());
  const pendingExternalReloadRef = useRef(pendingExternalReload);
  const tabPointerDragRef = useRef<{
    pointerId: number;
    sourceId: string;
    paneId: PaneId;
    startX: number;
    startY: number;
    dragging: boolean;
  } | null>(null);
  const tabDropTargetRef = useRef<{
    paneId: PaneId;
    tabId: string;
    edge: "before" | "after";
  } | null>(null);
  const windowDragRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    started: boolean;
  } | null>(null);
  const suppressTabClickRef = useRef(false);

  activePaneIdRef.current = activePaneId;
  panesRef.current = panes;
  tabsRef.current = tabs;
  pendingExternalReloadRef.current = pendingExternalReload;

  const activePane = useMemo(
    () => getPane(panes, activePaneId) ?? panes[0] ?? null,
    [panes, activePaneId],
  );
  const activeTabId = activePane?.activeTabId ?? null;
  activeTabIdRef.current = activeTabId;
  const activeTab = useMemo(
    () => tabs.find((tab) => tab.id === activeTabId) ?? null,
    [tabs, activeTabId],
  );
  const activeTabPinned = Boolean(
    activePane && activeTabId && isTabPinned(activePane, activeTabId),
  );
  const activeTabReadOnly = Boolean(
    activePane && activeTabId && isTabReadOnly(activePane, activeTabId),
  );
  const activePaneTabIds = activePane?.tabIds ?? EMPTY_TAB_IDS;
  const activePaneTabs = useMemo(() => {
    const byId = new Map(tabs.map((tab) => [tab.id, tab]));
    return activePaneTabIds
      .map((tabId) => byId.get(tabId))
      .filter((tab): tab is EditorTab => Boolean(tab));
  }, [activePaneTabIds, tabs]);
  const setActivePaneId = useCallback(
    (
      paneId: PaneId,
      availablePanes: readonly EditorPaneState[] = panesRef.current,
    ) => {
      if (!availablePanes.some((pane) => pane.id === paneId)) {
        return;
      }
      activePaneIdRef.current = paneId;
      setActivePaneIdState(paneId);
    },
    [],
  );
  const setActiveTabId = useCallback(
    (tabId: string | null, paneId: PaneId = activePaneIdRef.current) => {
      setPanes((current) => setPaneActiveTab(current, paneId, tabId));
    },
    [],
  );
  const toggleActivePane = useCallback(() => {
    const nextPaneId = otherPaneId(activePaneIdRef.current);
    if (!panesRef.current.some((pane) => pane.id === nextPaneId)) {
      return;
    }
    preserveTabFocusOnEditorMountRef.current = false;
    setActivePaneId(nextPaneId, panesRef.current);
    window.requestAnimationFrame(() => {
      editorPaneRefs.current[nextPaneId]?.focus();
    });
  }, [setActivePaneId]);
  const toggleLineNumbers = useCallback(() => {
    setEditorSettings((current) => ({
      ...current,
      lineNumbers: !current.lineNumbers,
    }));
  }, []);
  const toggleWordWrap = useCallback(() => {
    setEditorSettings((current) => ({
      ...current,
      wordWrap: !current.wordWrap,
    }));
  }, []);
  const toggleThemeMode = useCallback(() => {
    setThemeMode((current) => (current === "dark" ? "light" : "dark"));
  }, []);
  const filteredTabList = useMemo(() => {
    const listPane = getPane(panes, tabListPaneId);
    const byId = new Map(tabs.map((tab) => [tab.id, tab]));
    const paneTabs = (listPane?.tabIds ?? [])
      .map((tabId) => byId.get(tabId))
      .filter((tab): tab is EditorTab => Boolean(tab));
    const query = tabListQuery.trim().toLocaleLowerCase();
    if (!query) {
      return paneTabs;
    }
    return paneTabs.filter((tab) =>
      `${tab.name}\n${displayPath(tab.path)}`
        .toLocaleLowerCase()
        .includes(query),
    );
  }, [panes, tabListPaneId, tabs, tabListQuery]);
  const pendingCloseTab = useMemo(
    () =>
      pendingCloseTabIds.length === 1
        ? (tabs.find((tab) => tab.id === pendingCloseTabIds[0]) ?? null)
        : null,
    [pendingCloseTabIds, tabs],
  );
  const pendingCloseTabs = useMemo(
    () =>
      pendingCloseTabIds
        .map((id) => tabs.find((tab) => tab.id === id))
        .filter((tab): tab is EditorTab => Boolean(tab)),
    [pendingCloseTabIds, tabs],
  );
  const pendingDirtyTabs = useMemo(
    () => pendingCloseTabs.filter(isDirty),
    [pendingCloseTabs],
  );
  const text = appText(uiLanguage);
  const currentSettings = useMemo<UserSettings>(
    () => ({
      version: 11,
      uiLanguage,
      themeMode,
      themePalette,
      colorThemes,
      previewThemes,
      previewMode,
      splitPercent,
      zoomLevel,
      editor: editorSettings,
      preview: previewSettings,
      behavior: behaviorSettings,
      window: windowSettings,
    }),
    [
      behaviorSettings,
      colorThemes,
      editorSettings,
      previewMode,
      previewSettings,
      previewThemes,
      splitPercent,
      themeMode,
      themePalette,
      uiLanguage,
      windowSettings,
      zoomLevel,
    ],
  );
  const currentSettingsRef = useRef(currentSettings);
  currentSettingsRef.current = currentSettings;
  const colorThemeStyle = useMemo(
    () => themeCssVariables(colorThemes[themePalette][themeMode]),
    [colorThemes, themeMode, themePalette],
  );
  const previewThemeStyle = useMemo(
    () => themeCssVariables(previewThemes[previewSettings.theme][themeMode]),
    [previewSettings.theme, previewThemes, themeMode],
  );

  const showError = useCallback((message: string) => {
    setErrorMessage(message);
    window.setTimeout(() => {
      setErrorMessage((current) => (current === message ? null : current));
    }, 4500);
  }, []);

  const getLiveDocuments = useCallback(() => {
    return tabsRef.current.map((tab) => {
      for (const pane of panesRef.current) {
        if (pane.activeTabId !== tab.id) {
          continue;
        }
        const content = editorPaneRefs.current[pane.id]?.getValue();
        if (content !== undefined) {
          return content === tab.content ? tab : { ...tab, content };
        }
      }
      return tab;
    });
  }, []);

  const syncSnapOverlayBounds = useCallback(() => {
    const button = maximizeButtonRef.current;
    if (!button) {
      return;
    }
    void syncWindowSnapOverlayBounds(button).catch((error) => {
      showError(`Could not align the Snap Layout overlay: ${String(error)}`);
    });
  }, [showError]);

  const persistCurrentSettings = useCallback(
    async (settings: UserSettings) => {
      const saved = await persistSettings(
        settings,
        lastSettingsContentRef.current,
      );
      if (!saved) {
        showError(
          "settings.json changed outside Simple Editor, so the app did not overwrite it. Restart Simple Editor to reload the file.",
        );
        return false;
      }
      lastSettingsContentRef.current = serializeUserSettings(settings);
      return true;
    },
    [showError],
  );

  const closeTabList = useCallback((restoreFocus = false) => {
    setTabListOpen(false);
    setTabListQuery("");
    if (restoreFocus) {
      const target = tabListReturnFocusRef.current;
      window.requestAnimationFrame(() => {
        if (target?.isConnected) {
          target.focus();
        } else {
          menuButtonRef.current?.focus();
        }
      });
    }
    tabListReturnFocusRef.current = null;
  }, []);

  const openTabListAt = useCallback(
    (clientX: number, clientY: number, trigger: HTMLElement | null = null) => {
      const menuWidth = 360;
      tabListReturnFocusRef.current = trigger;
      setTabListPaneId(activePaneIdRef.current);
      setMenuOpen(false);
      setContextMenu(null);
      setTabListQuery("");
      setTabListPosition({
        x: Math.max(8, Math.min(clientX, window.innerWidth - menuWidth - 8)),
        y: Math.max(40, Math.min(clientY, window.innerHeight - 160)),
      });
      setTabListOpen(true);
    },
    [],
  );

  const updateTabScrollState = useCallback((paneId: PaneId) => {
    const strip = tabStripRefs.current[paneId];
    if (!strip) {
      return;
    }

    const maxScrollLeft = Math.max(0, strip.scrollWidth - strip.clientWidth);
    const hasOverflow = maxScrollLeft > 1;
    const next = {
      hasOverflow,
      canScrollLeft: hasOverflow && strip.scrollLeft > 1,
      canScrollRight: hasOverflow && strip.scrollLeft < maxScrollLeft - 1,
    };
    setTabScrollStates((current) =>
      current[paneId].hasOverflow === next.hasOverflow &&
      current[paneId].canScrollLeft === next.canScrollLeft &&
      current[paneId].canScrollRight === next.canScrollRight
        ? current
        : { ...current, [paneId]: next },
    );
  }, []);

  const scrollTabStrip = useCallback(
    (direction: -1 | 1, paneId: PaneId = activePaneIdRef.current) => {
      const strip = tabStripRefs.current[paneId];
      if (!strip) {
        return;
      }
      strip.scrollBy({
        left: direction * Math.max(96, strip.clientWidth * 0.72),
        behavior: "smooth",
      });
    },
    [],
  );

  const revealTab = useCallback(
    (tabId: string | null, paneId: PaneId = activePaneIdRef.current) => {
      const strip = tabStripRefs.current[paneId];
      if (!strip) {
        return;
      }
      if (tabId) {
        const target = Array.from(
          strip.querySelectorAll<HTMLElement>("[data-tab-id]"),
        ).find((element) => element.dataset.tabId === tabId);
        target?.scrollIntoView({
          block: "nearest",
          inline: "nearest",
        });
      }
      updateTabScrollState(paneId);
    },
    [updateTabScrollState],
  );

  const revealActiveTab = useCallback(() => {
    revealTab(activeTabId, activePaneId);
  }, [activePaneId, activeTabId, revealTab]);

  const selectTabFromList = useCallback(
    (tabId: string) => {
      const pane = getPane(panesRef.current, tabListPaneId);
      const tab = tabsRef.current.find((candidate) => candidate.id === tabId);
      if (!pane?.tabIds.includes(tabId) || !tab) {
        return;
      }
      setActivePaneId(tabListPaneId);
      closeTabList();
      setActiveTabId(tab.id, tabListPaneId);
      window.requestAnimationFrame(() => {
        const strip = tabStripRefs.current[tabListPaneId];
        const target = strip
          ? Array.from(
              strip.querySelectorAll<HTMLElement>("[data-tab-id]"),
            ).find((element) => element.dataset.tabId === tab.id)
          : null;
        target?.scrollIntoView({ block: "nearest", inline: "nearest" });
        updateTabScrollState(tabListPaneId);
        const active = document.activeElement;
        if (!active || active === document.body) {
          focusPrimaryRef.current();
        }
      });
    },
    [
      closeTabList,
      setActivePaneId,
      setActiveTabId,
      tabListPaneId,
      updateTabScrollState,
    ],
  );

  const focusPath = useCallback(
    (path: string) => {
      const existing = tabsRef.current.find((tab) => samePath(tab.path, path));
      if (existing) {
        const pane = findPaneWithTab(panesRef.current, existing.id);
        if (pane) {
          setActivePaneId(pane.id);
          setActiveTabId(existing.id, pane.id);
        }
        return true;
      }
      return false;
    },
    [setActivePaneId, setActiveTabId],
  );

  const rememberRecentPath = useCallback((path: string) => {
    setRecentPaths((current) => addRecentPath(current, path));
  }, []);

  const openPaths = useCallback(
    async (paths: string[]) => {
      for (const path of paths) {
        if (focusPath(path)) {
          rememberRecentPath(path);
          continue;
        }
        try {
          const payload = await readFile(path);
          const tab = tabFromPayload(payload);
          const targetPaneId = activePaneIdRef.current;
          setTabs((current) => [...current, tab]);
          setPanes((current) =>
            appendDocumentToPane(current, targetPaneId, tab.id),
          );
          setActivePaneId(targetPaneId);
          rememberRecentPath(payload.path);
        } catch (error) {
          setRecentPaths((current) =>
            current.filter((candidate) => !samePath(candidate, path)),
          );
          showError(`Could not open ${fileName(path)}: ${String(error)}`);
        }
      }
    },
    [focusPath, rememberRecentPath, setActivePaneId, showError],
  );

  useEffect(() => {
    let cancelled = false;

    async function hydrate() {
      const [restored, settings] = await Promise.all([
        restoreWorkspace(),
        restoreSettings(),
      ]);
      const startupPaths = await loadStartupFiles().catch((error) => {
        if (!cancelled) {
          showError(`Could not inspect startup files: ${String(error)}`);
        }
        return [];
      });
      const fallbackTheme = restored?.themeMode ?? initialTheme();
      const restoredSettings = settings ?? {
        ...createDefaultUserSettings(fallbackTheme),
        previewMode: restored?.previewMode ?? DEFAULT_PREVIEW_MODE,
        splitPercent: normalizeSplit(restored?.splitPercent),
        zoomLevel: normalizeZoom(restored?.zoomLevel),
      };
      const settingsFile = await prepareSettingsFile(
        serializeUserSettings(restoredSettings),
      ).catch((error) => {
        if (!cancelled) {
          showError(`Could not prepare settings file: ${String(error)}`);
        }
        return null;
      });
      let diskSettings: UserSettings | null = null;
      if (settingsFile) {
        try {
          diskSettings = parseUserSettings(settingsFile.content);
        } catch {
          // Keep the last valid settings source when the file is invalid.
        }
      }
      const effectiveSettings = diskSettings ?? restoredSettings;

      if (cancelled) {
        return;
      }

      lastSettingsContentRef.current = settingsFile?.content ?? null;
      if (restored) {
        let restoredTabs = effectiveSettings.behavior.restoreUnsavedTabs
          ? restored.tabs
          : restored.tabs.filter((tab) => !isDirty(tab));
        if (diskSettings && settingsFile) {
          restoredTabs = restoredTabs.map((tab) => {
            if (
              !samePath(tab.path, settingsFile.path) ||
              tab.content !== tab.savedContent ||
              tab.content === settingsFile.content
            ) {
              return tab;
            }
            return {
              ...tab,
              content: settingsFile.content,
              savedContent: settingsFile.content,
            };
          });
        }
        if (restoredTabs.length > 0) {
          const validIds = new Set(restoredTabs.map((tab) => tab.id));
          const normalized = prunePanesToTabIds(
            restored.panes,
            validIds,
            restored.activePaneId,
          );
          setTabs(restoredTabs);
          setPanes(normalized.panes);
          setPaneSplitPercent(normalizeSplit(restored.paneSplitPercent));
          setActivePaneId(normalized.activePaneId, normalized.panes);
        } else {
          const tab = createUntitledTab();
          setTabs([tab]);
          setPanes(createInitialPanes([tab.id], tab.id));
          setActivePaneId(LEFT_PANE_ID);
          setPaneSplitPercent(0.5);
        }
      } else {
        const tab = createUntitledTab();
        setTabs([tab]);
        setPanes(createInitialPanes([tab.id], tab.id));
        setActivePaneId(LEFT_PANE_ID);
        setPaneSplitPercent(0.5);
      }

      setRecentPaths(
        normalizeRecentPaths([
          ...(restored?.recentPaths ?? []),
          ...(restored?.tabs.flatMap((tab) => (tab.path ? [tab.path] : [])) ??
            []),
        ]),
      );
      setThemeMode(effectiveSettings.themeMode);
      setThemePalette(effectiveSettings.themePalette);
      setColorThemes(effectiveSettings.colorThemes);
      setPreviewThemes(effectiveSettings.previewThemes);
      setUiLanguage(effectiveSettings.uiLanguage);
      setPreviewMode(effectiveSettings.previewMode);
      setSplitPercent(normalizeSplit(effectiveSettings.splitPercent));
      setZoomLevel(normalizeZoom(effectiveSettings.zoomLevel));
      setEditorSettings(effectiveSettings.editor);
      setPreviewSettings(effectiveSettings.preview);
      setBehaviorSettings(effectiveSettings.behavior);
      setWindowSettings(effectiveSettings.window);
      setSettingsFilePath(settingsFile?.path ?? null);
      await setWindowSize(effectiveSettings.window).catch((error) => {
        if (!cancelled) {
          showError(`Could not restore window size: ${String(error)}`);
        }
      });
      if (cancelled) {
        return;
      }
      setReady(true);
      await new Promise<void>((resolve) => {
        requestAnimationFrame(() => {
          requestAnimationFrame(() => resolve());
        });
      });
      if (!cancelled) {
        await showAppWindow().catch((error) => {
          showError(`Could not show window: ${String(error)}`);
        });
      }

      if (startupPaths.length > 0) {
        window.setTimeout(() => {
          void openPaths(startupPaths);
        }, 0);
      }
    }

    void hydrate().catch(async (error) => {
      if (cancelled) {
        return;
      }
      showError(`Could not start Simple Editor: ${String(error)}`);
      setReady(true);
      await showAppWindow().catch((showError) => {
        if (!cancelled) {
          setErrorMessage(`Could not show window: ${String(showError)}`);
        }
      });
    });
    return () => {
      cancelled = true;
    };
  }, [openPaths, setActivePaneId, showError]);

  useEffect(() => {
    document.documentElement.dataset.theme = themeMode;
    document.documentElement.dataset.themePalette = themePalette;
  }, [themeMode, themePalette]);

  useEffect(() => {
    const suppressWindowChromeContextMenu = (event: MouseEvent) => {
      const target = event.target;
      if (
        target instanceof Element &&
        target.closest(
          ".menu-anchor, .tab-bar-actions, .window-controls, .status-bar, .cm-gutters",
        )
      ) {
        event.preventDefault();
        event.stopImmediatePropagation();
      }
    };

    document.addEventListener("contextmenu", suppressWindowChromeContextMenu, {
      capture: true,
    });
    return () => {
      document.removeEventListener(
        "contextmenu",
        suppressWindowChromeContextMenu,
        { capture: true },
      );
    };
  }, []);

  useEffect(() => {
    document.documentElement.lang = uiLanguage;
  }, [uiLanguage]);

  useEffect(() => {
    void setWebviewZoom(zoomLevel)
      .then(
        () =>
          new Promise<void>((resolve) => {
            requestAnimationFrame(() => resolve());
          }),
      )
      .then(syncSnapOverlayBounds)
      .catch((error) => {
        showError(`Could not change zoom: ${String(error)}`);
      });
  }, [showError, syncSnapOverlayBounds, zoomLevel]);

  useEffect(() => {
    if (!isTauriRuntime) {
      return;
    }

    const resizeObserver = new ResizeObserver(syncSnapOverlayBounds);
    resizeObserver.observe(document.documentElement);
    if (maximizeButtonRef.current) {
      resizeObserver.observe(maximizeButtonRef.current);
    }
    window.addEventListener("resize", syncSnapOverlayBounds);
    const frame = requestAnimationFrame(syncSnapOverlayBounds);

    return () => {
      cancelAnimationFrame(frame);
      resizeObserver.disconnect();
      window.removeEventListener("resize", syncSnapOverlayBounds);
    };
  }, [syncSnapOverlayBounds]);

  useEffect(() => {
    const media = window.matchMedia("(max-width: 860px)");
    const updateLayout = () => setCompactLayout(media.matches);
    updateLayout();
    media.addEventListener("change", updateLayout);
    return () => media.removeEventListener("change", updateLayout);
  }, []);

  useEffect(() => {
    const strips = panes
      .map((pane) => tabStripRefs.current[pane.id])
      .filter((strip): strip is HTMLElement => Boolean(strip));
    if (strips.length === 0) {
      return;
    }

    const syncScrollState = () => {
      for (const pane of panes) {
        updateTabScrollState(pane.id);
      }
      revealActiveTab();
    };

    syncScrollState();
    const observer = new ResizeObserver(syncScrollState);
    for (const strip of strips) {
      observer.observe(strip);
    }
    window.addEventListener("resize", syncScrollState);

    return () => {
      observer.disconnect();
      window.removeEventListener("resize", syncScrollState);
    };
  }, [activePaneId, panes, revealActiveTab, updateTabScrollState]);

  useEffect(() => {
    if (!menuOpen) {
      return;
    }

    const frame = requestAnimationFrame(() => {
      firstMenuItemRef.current?.focus();
    });
    return () => cancelAnimationFrame(frame);
  }, [menuOpen]);

  useEffect(() => {
    if (!menuOpen) {
      return;
    }

    const closeOnPointerDown = (event: PointerEvent) => {
      if (
        event.target instanceof Node &&
        !menuRef.current?.contains(event.target)
      ) {
        setAppSubmenu(null);
        setMenuOpen(false);
      }
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key !== "Escape") {
        return;
      }
      event.preventDefault();
      event.stopPropagation();
      const activeSubmenu =
        document.activeElement instanceof Element
          ? document.activeElement.closest<HTMLElement>(".app-submenu")
          : null;
      const parentTrigger =
        activeSubmenu?.parentElement?.querySelector<HTMLButtonElement>(
          ":scope > .menu-parent-trigger",
        ) ?? null;
      if (recentMenuOpen) {
        setRecentMenuOpen(false);
        window.requestAnimationFrame(() => parentTrigger?.focus());
      } else if (appSubmenu) {
        setAppSubmenu(null);
        window.requestAnimationFrame(() => parentTrigger?.focus());
      } else {
        setMenuOpen(false);
        window.requestAnimationFrame(() => menuButtonRef.current?.focus());
      }
    };

    document.addEventListener("pointerdown", closeOnPointerDown);
    window.addEventListener("keydown", closeOnEscape, true);

    return () => {
      document.removeEventListener("pointerdown", closeOnPointerDown);
      window.removeEventListener("keydown", closeOnEscape, true);
    };
  }, [appSubmenu, menuOpen, recentMenuOpen]);

  useEffect(() => {
    if (appSubmenu !== "file") {
      setRecentMenuOpen(false);
    }
  }, [appSubmenu]);

  useEffect(() => {
    if (!tabListOpen) {
      return;
    }

    const frame = requestAnimationFrame(() => {
      tabListInputRef.current?.focus();
    });
    const tabList = tabListRef.current;
    const tabListItems = tabListItemsRef.current;
    const scrollTabList = (event: WheelEvent) => {
      if (!tabListItems) {
        return;
      }
      const maxScrollTop =
        tabListItems.scrollHeight - tabListItems.clientHeight;
      if (maxScrollTop <= 0) {
        return;
      }
      const scrollUnit =
        event.deltaMode === WheelEvent.DOM_DELTA_LINE
          ? 16
          : event.deltaMode === WheelEvent.DOM_DELTA_PAGE
            ? tabListItems.clientHeight
            : 1;
      const nextScrollTop = clamp(
        tabListItems.scrollTop + event.deltaY * scrollUnit,
        0,
        maxScrollTop,
      );
      if (nextScrollTop === tabListItems.scrollTop) {
        return;
      }
      event.preventDefault();
      tabListItems.scrollTop = nextScrollTop;
    };
    tabList?.addEventListener("wheel", scrollTabList, { passive: false });
    const closeOnPointerDown = (event: PointerEvent) => {
      if (!(event.target instanceof Node)) {
        return;
      }
      if (tabListRef.current?.contains(event.target)) {
        return;
      }
      if (
        event.target instanceof Element &&
        event.target.closest("[data-tab-list-trigger]")
      ) {
        return;
      }
      closeTabList();
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (contextMenuRef.current) {
        return;
      }
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        closeTabList(true);
      }
    };
    const closeList = () => closeTabList();

    document.addEventListener("pointerdown", closeOnPointerDown);
    window.addEventListener("keydown", closeOnEscape, true);
    window.addEventListener("blur", closeList);
    window.addEventListener("resize", closeList);

    return () => {
      cancelAnimationFrame(frame);
      tabList?.removeEventListener("wheel", scrollTabList);
      document.removeEventListener("pointerdown", closeOnPointerDown);
      window.removeEventListener("keydown", closeOnEscape, true);
      window.removeEventListener("blur", closeList);
      window.removeEventListener("resize", closeList);
    };
  }, [closeTabList, tabListOpen]);

  useEffect(() => {
    if (!ready) {
      return;
    }

    let dispose: (() => void) | undefined;
    let cancelled = false;

    void listenForWindowMetrics(({ maximized, size }) => {
      if (!cancelled) {
        setWindowMaximized(maximized);
        if (!maximized && size) {
          const nextSize = {
            width: Math.round(size.width),
            height: Math.round(size.height),
          };
          setWindowSettings((current) =>
            current.width === nextSize.width &&
            current.height === nextSize.height
              ? current
              : nextSize,
          );
        }
      }
    })
      .then((unlisten) => {
        if (cancelled) {
          unlisten();
        } else {
          dispose = unlisten;
        }
      })
      .catch(() => undefined);

    return () => {
      cancelled = true;
      dispose?.();
    };
  }, [ready]);

  useEffect(() => {
    if (!ready) {
      return;
    }

    let dispose: (() => void) | undefined;
    let cancelled = false;

    void listenForWindowCloseRequest(async (size) => {
      const settings = size
        ? { ...currentSettingsRef.current, window: size }
        : currentSettingsRef.current;
      const snapshot = createWorkspaceSnapshot({
        tabs: getLiveDocuments(),
        panes: panesRef.current,
        activePaneId: activePaneIdRef.current,
        paneSplitPercent,
        recentPaths,
        themeMode: settings.themeMode,
        previewMode: settings.previewMode,
        splitPercent: settings.splitPercent,
        zoomLevel: settings.zoomLevel,
      });
      try {
        await persistWorkspace(snapshot);
        await persistCurrentSettings(settings).catch((error) => {
          showError(`Could not save window settings: ${String(error)}`);
        });
        return true;
      } catch (error) {
        showError(`Could not save the hot exit workspace: ${String(error)}`);
        return false;
      }
    })
      .then((unlisten) => {
        if (cancelled) {
          unlisten();
        } else {
          dispose = unlisten;
        }
      })
      .catch(() => undefined);

    return () => {
      cancelled = true;
      dispose?.();
    };
  }, [
    getLiveDocuments,
    paneSplitPercent,
    persistCurrentSettings,
    ready,
    recentPaths,
    showError,
  ]);

  useEffect(() => {
    if (!contextMenu) {
      return;
    }

    const frame = requestAnimationFrame(() => {
      const firstEnabled =
        contextMenuRef.current?.querySelector<HTMLButtonElement>(
          "[role='menuitem']:not(:disabled)",
        );
      if (
        firstTabContextMenuItemRef.current &&
        !firstTabContextMenuItemRef.current.disabled
      ) {
        firstTabContextMenuItemRef.current.focus();
        return;
      }
      firstEnabled?.focus();
    });
    const closeContextMenu = () => setContextMenu(null);
    const closeOnPointerDown = (event: PointerEvent) => {
      if (
        event.target instanceof Node &&
        !contextMenuRef.current?.contains(event.target)
      ) {
        closeContextMenu();
      }
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        const tabId = contextMenu.tabId;
        const paneStrip = tabStripRefs.current[contextMenu.paneId];
        setContextMenu(null);
        window.requestAnimationFrame(() => {
          const tab = paneStrip
            ? Array.from(
                paneStrip.querySelectorAll<HTMLElement>("[data-tab-id]"),
              ).find((element) => element.dataset.tabId === tabId)
            : null;
          if (tab?.isConnected) {
            tab.focus();
          } else {
            focusPrimaryRef.current();
          }
        });
      }
    };

    document.addEventListener("pointerdown", closeOnPointerDown);
    window.addEventListener("blur", closeContextMenu);
    window.addEventListener("resize", closeContextMenu);
    window.addEventListener("keydown", closeOnEscape);

    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener("pointerdown", closeOnPointerDown);
      window.removeEventListener("blur", closeContextMenu);
      window.removeEventListener("resize", closeContextMenu);
      window.removeEventListener("keydown", closeOnEscape);
    };
  }, [contextMenu]);

  useLayoutEffect(() => {
    revealActiveTab();
  }, [revealActiveTab, tabs.length]);

  useLayoutEffect(() => {
    preserveTabFocusOnEditorMountRef.current = false;
  }, [activeTabId]);

  useEffect(() => {
    if (!ready) {
      return;
    }

    const snapshot = createWorkspaceSnapshot({
      tabs,
      panes,
      activePaneId,
      paneSplitPercent,
      recentPaths,
      themeMode,
      previewMode,
      splitPercent,
      zoomLevel,
    });
    const timer = window.setTimeout(() => {
      void persistWorkspace(snapshot).catch((error) => {
        showError(`Could not save workspace: ${String(error)}`);
      });
    }, 350);

    return () => {
      window.clearTimeout(timer);
    };
  }, [
    activeTabId,
    activePaneId,
    paneSplitPercent,
    panes,
    previewMode,
    ready,
    recentPaths,
    showError,
    splitPercent,
    tabs,
    themeMode,
    zoomLevel,
  ]);

  const settingsTab = useMemo(
    () =>
      settingsFilePath
        ? (tabs.find((tab) => samePath(tab.path, settingsFilePath)) ?? null)
        : null,
    [settingsFilePath, tabs],
  );
  const settingsTabDirty = settingsTab ? isDirty(settingsTab) : false;

  useEffect(() => {
    if (!ready || settingsTabDirty) {
      return;
    }

    const timer = window.setTimeout(() => {
      void persistCurrentSettings(currentSettings).catch((error) => {
        showError(`Could not save settings: ${String(error)}`);
      });
    }, 250);

    return () => {
      window.clearTimeout(timer);
    };
  }, [
    currentSettings,
    persistCurrentSettings,
    ready,
    settingsTabDirty,
    showError,
  ]);

  const activeTabDirty = activeTab ? isDirty(activeTab) : false;
  const activeTabName = activeTab?.name ?? null;

  useEffect(() => {
    const title = activeTabName
      ? `${activeTabDirty ? "• " : ""}${activeTabName} — Simple Editor`
      : "Simple Editor";
    void setWindowTitle(title);
  }, [activeTabDirty, activeTabName]);

  useEffect(() => {
    let dispose: (() => void) | undefined;
    void listenForFileDrops((paths) => {
      void openPaths(paths);
    }).then((unlisten) => {
      dispose = unlisten;
    });
    return () => {
      dispose?.();
    };
  }, [openPaths]);

  useEffect(() => {
    let dispose: (() => void) | undefined;
    void listenForSingleInstanceOpenFiles((paths) => {
      void openPaths(paths);
    }).then((unlisten) => {
      dispose = unlisten;
    });
    return () => {
      dispose?.();
    };
  }, [openPaths]);

  const updateTabById = useCallback(
    (tabId: string, updater: (tab: EditorTab) => EditorTab) => {
      setTabs((current) =>
        current.map((tab) => (tab.id === tabId ? updater(tab) : tab)),
      );
    },
    [],
  );

  const syncPreviewToEditorClick = useCallback((sourceLine: number) => {
    previewRef.current?.scrollToSourceLine(sourceLine);
  }, []);

  const syncEditorToPreviewClick = useCallback(
    (sourceLine: number) => {
      editorPaneRef.current?.scrollToLine(sourceLine);
    },
    [editorPaneRef],
  );

  const moveTab = useCallback(
    (
      paneId: PaneId,
      sourceId: string,
      targetId: string,
      edge: "before" | "after",
    ) => {
      if (sourceId === targetId) {
        return;
      }
      setPanes((current) =>
        reorderPaneTab(current, paneId, sourceId, targetId, edge),
      );
    },
    [],
  );

  const updateTabDropTarget = useCallback(
    (
      target: {
        paneId: PaneId;
        tabId: string;
        edge: "before" | "after";
      } | null,
    ) => {
      tabDropTargetRef.current = target;
      setTabDropTarget(target);
    },
    [],
  );

  const clearTabDrag = useCallback(() => {
    tabPointerDragRef.current = null;
    updateTabDropTarget(null);
    setDraggedTabId(null);
    setDraggedPaneId(null);
  }, [updateTabDropTarget]);

  useEffect(() => {
    let autoScrollFrame: number | null = null;
    let pointerX = 0;
    let pointerY = 0;

    const stopAutoScroll = () => {
      if (autoScrollFrame !== null) {
        window.cancelAnimationFrame(autoScrollFrame);
        autoScrollFrame = null;
      }
    };

    const updateDropTargetAt = (clientX: number, clientY: number) => {
      const drag = tabPointerDragRef.current;
      if (!drag) {
        return;
      }
      const target = document
        .elementFromPoint(clientX, clientY)
        ?.closest<HTMLElement>(".tab[data-tab-id]");
      const targetId = target?.dataset.tabId;
      const targetPaneId = target?.dataset.paneId as PaneId | undefined;
      if (
        !target ||
        !targetId ||
        targetPaneId !== drag.paneId ||
        targetId === drag.sourceId
      ) {
        updateTabDropTarget(null);
        return;
      }

      const bounds = target.getBoundingClientRect();
      const edge =
        clientX < bounds.left + bounds.width / 2 ? "before" : "after";
      const current = tabDropTargetRef.current;
      if (
        current?.paneId !== drag.paneId ||
        current.tabId !== targetId ||
        current.edge !== edge
      ) {
        updateTabDropTarget({ paneId: drag.paneId, tabId: targetId, edge });
      }
    };

    // Keep scrolling while a dragged tab stays near either end of the strip.
    const scrollStep = () => {
      autoScrollFrame = null;
      const drag = tabPointerDragRef.current;
      const strip = drag ? tabStripRefs.current[drag.paneId] : null;
      if (!drag?.dragging || !strip) {
        return;
      }

      const bounds = strip.getBoundingClientRect();
      const edgeSize = Math.min(56, Math.max(32, bounds.width * 0.22));
      const maxScrollLeft = Math.max(0, strip.scrollWidth - strip.clientWidth);
      if (
        maxScrollLeft <= 0 ||
        pointerY < bounds.top - 24 ||
        pointerY > bounds.bottom + 24
      ) {
        return;
      }

      let direction: -1 | 0 | 1 = 0;
      let proximity = 0;
      if (pointerX <= bounds.left + edgeSize) {
        direction = -1;
        proximity = (bounds.left + edgeSize - pointerX) / edgeSize;
      } else if (pointerX >= bounds.right - edgeSize) {
        direction = 1;
        proximity = (pointerX - (bounds.right - edgeSize)) / edgeSize;
      }
      if (direction === 0) {
        return;
      }

      const canScroll =
        direction < 0
          ? strip.scrollLeft > 0
          : strip.scrollLeft < maxScrollLeft - 0.5;
      if (!canScroll) {
        return;
      }

      const speed = 4 + Math.ceil(clamp(proximity, 0.2, 1) * 18);
      const nextScrollLeft = clamp(
        strip.scrollLeft + direction * speed,
        0,
        maxScrollLeft,
      );
      if (Math.abs(nextScrollLeft - strip.scrollLeft) < 0.1) {
        return;
      }

      strip.scrollLeft = nextScrollLeft;
      updateDropTargetAt(pointerX, pointerY);
      const canContinue =
        direction < 0
          ? strip.scrollLeft > 0.5
          : strip.scrollLeft < maxScrollLeft - 0.5;
      if (canContinue) {
        autoScrollFrame = window.requestAnimationFrame(scrollStep);
      }
    };

    const onPointerMove = (event: PointerEvent) => {
      const drag = tabPointerDragRef.current;
      if (!drag || drag.pointerId !== event.pointerId) {
        return;
      }

      if (
        !drag.dragging &&
        Math.hypot(event.clientX - drag.startX, event.clientY - drag.startY) < 5
      ) {
        return;
      }

      if (!drag.dragging) {
        drag.dragging = true;
        setDraggedTabId(drag.sourceId);
        setDraggedPaneId(drag.paneId);
      }

      event.preventDefault();
      pointerX = event.clientX;
      pointerY = event.clientY;
      updateDropTargetAt(pointerX, pointerY);

      const strip = tabStripRefs.current[drag.paneId];
      if (!strip) {
        stopAutoScroll();
        return;
      }
      const bounds = strip.getBoundingClientRect();
      const edgeSize = Math.min(56, Math.max(32, bounds.width * 0.22));
      const nearScrollEdge =
        pointerY >= bounds.top - 24 &&
        pointerY <= bounds.bottom + 24 &&
        (pointerX <= bounds.left + edgeSize ||
          pointerX >= bounds.right - edgeSize);
      if (nearScrollEdge) {
        if (autoScrollFrame === null) {
          autoScrollFrame = window.requestAnimationFrame(scrollStep);
        }
      } else {
        stopAutoScroll();
      }
    };

    const finishPointerDrag = (event: PointerEvent, cancelled = false) => {
      const drag = tabPointerDragRef.current;
      if (!drag || drag.pointerId !== event.pointerId) {
        return;
      }

      if (drag.dragging) {
        suppressTabClickRef.current = true;
        window.setTimeout(() => {
          suppressTabClickRef.current = false;
        }, 0);
        const target = tabDropTargetRef.current;
        if (!cancelled && target?.paneId === drag.paneId) {
          moveTab(drag.paneId, drag.sourceId, target.tabId, target.edge);
        }
      }
      stopAutoScroll();
      clearTabDrag();
    };

    const onPointerUp = (event: PointerEvent) => {
      finishPointerDrag(event);
    };
    const onPointerCancel = (event: PointerEvent) => {
      finishPointerDrag(event, true);
    };
    const onWindowBlur = () => {
      stopAutoScroll();
      clearTabDrag();
    };

    window.addEventListener("pointermove", onPointerMove, {
      passive: false,
    });
    window.addEventListener("pointerup", onPointerUp);
    window.addEventListener("pointercancel", onPointerCancel);
    window.addEventListener("blur", onWindowBlur);

    return () => {
      stopAutoScroll();
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", onPointerUp);
      window.removeEventListener("pointercancel", onPointerCancel);
      window.removeEventListener("blur", onWindowBlur);
    };
  }, [clearTabDrag, moveTab, updateTabDropTarget]);

  const addTabToActivePane = useCallback(
    (tab: EditorTab, paneId: PaneId = activePaneIdRef.current) => {
      setTabs((current) => [...current, tab]);
      setPanes((current) => appendDocumentToPane(current, paneId, tab.id));
      setActivePaneId(paneId);
    },
    [setActivePaneId],
  );

  const createNewTab = useCallback(() => {
    const tab = createUntitledTab();
    addTabToActivePane(tab);
  }, [addTabToActivePane]);

  const openFilePicker = useCallback(async () => {
    try {
      const payload = await chooseTextFile();
      if (!payload) {
        return;
      }
      if (focusPath(payload.path)) {
        rememberRecentPath(payload.path);
        return;
      }
      const tab = tabFromPayload(payload);
      addTabToActivePane(tab);
      rememberRecentPath(payload.path);
    } catch (error) {
      showError(`Could not open file: ${String(error)}`);
    }
  }, [addTabToActivePane, focusPath, rememberRecentPath, showError]);

  const applyUserSettings = useCallback(
    (settings: UserSettings) => {
      setUiLanguage(settings.uiLanguage);
      setThemeMode(settings.themeMode);
      setThemePalette(settings.themePalette);
      setColorThemes(settings.colorThemes);
      setPreviewThemes(settings.previewThemes);
      setPreviewMode(settings.previewMode);
      setSplitPercent(normalizeSplit(settings.splitPercent));
      setZoomLevel(normalizeZoom(settings.zoomLevel));
      setEditorSettings(settings.editor);
      setPreviewSettings(settings.preview);
      setBehaviorSettings(settings.behavior);
      setWindowSettings(settings.window);
      void setWindowSize(settings.window).catch((error) => {
        showError(`Could not apply window size: ${String(error)}`);
      });
    },
    [showError],
  );

  const openSettingsFile = useCallback(async () => {
    try {
      const payload = await prepareSettingsFile(
        serializeUserSettings(currentSettings),
      );
      setSettingsFilePath(payload.path);
      const existing = tabsRef.current.find((tab) =>
        samePath(tab.path, payload.path),
      );
      if (existing) {
        const pane = findPaneWithTab(panesRef.current, existing.id);
        if (pane) {
          setActivePaneId(pane.id);
          setActiveTabId(existing.id, pane.id);
        }
        return;
      }
      const tab = tabFromPayload(payload);
      addTabToActivePane(tab);
    } catch (error) {
      showError(`Could not open settings file: ${String(error)}`);
    }
  }, [
    addTabToActivePane,
    currentSettings,
    setActivePaneId,
    setActiveTabId,
    showError,
  ]);

  const openAdvancedSettings = useCallback(() => {
    setSettingsOpen(false);
    void openSettingsFile();
  }, [openSettingsFile]);

  const saveGuiSettings = useCallback(
    async (settings: UserSettings, closeAfterSave = true) => {
      if (settingsTabDirty) {
        showError(
          "Save or close the edited settings.json tab before applying GUI settings.",
        );
        return false;
      }

      const normalized = normalizeUserSettings(settings);
      const saved = await persistCurrentSettings(normalized);
      if (!saved) {
        return false;
      }

      applyUserSettings(normalized);
      if (settingsFilePath) {
        const content = serializeUserSettings(normalized);
        setTabs((current) =>
          current.map((tab) =>
            samePath(tab.path, settingsFilePath)
              ? { ...tab, content, savedContent: content }
              : tab,
          ),
        );
      }
      if (closeAfterSave) {
        setSettingsOpen(false);
      }
      return true;
    },
    [
      applyUserSettings,
      persistCurrentSettings,
      settingsFilePath,
      settingsTabDirty,
      showError,
    ],
  );
  const saveGuiSettingsAndClose = useCallback(
    (settings: UserSettings) => saveGuiSettings(settings, true),
    [saveGuiSettings],
  );
  const applyGuiSettings = useCallback(
    (settings: UserSettings) => saveGuiSettings(settings, false),
    [saveGuiSettings],
  );

  const saveTab = useCallback(
    async (
      tabId: string,
      saveAs = false,
      options?: {
        overwriteExternal?: boolean;
        expectedExternalContent?: string;
      },
    ) => {
      const sourceTab = tabsRef.current.find(
        (candidate) => candidate.id === tabId,
      );
      if (!sourceTab) {
        return false;
      }
      const liveTab =
        getLiveDocuments().find((candidate) => candidate.id === tabId) ??
        sourceTab;
      const tab = liveTab;
      if (liveTab.content !== sourceTab.content) {
        setTabs((current) =>
          current.map((candidate) =>
            candidate.id === tabId
              ? { ...candidate, content: liveTab.content }
              : candidate,
          ),
        );
      }
      if (!saveAs && tab.path && !isDirty(tab)) {
        return true;
      }

      let path = saveAs ? null : tab.path;
      if (!path) {
        path = await chooseSavePath(tab.name);
      }
      if (!path) {
        return false;
      }

      try {
        if (!saveAs && tab.path) {
          try {
            const disk = await readFile(tab.path);
            const expectedContent = options?.expectedExternalContent;
            const changedSincePrompt =
              expectedContent !== undefined && disk.content !== expectedContent;
            const hasExternalConflict =
              changedSincePrompt ||
              (!options?.overwriteExternal &&
                hasExternalDiskConflict(tab, disk.content));
            if (hasExternalConflict) {
              setPendingExternalReload({
                tabId,
                path: disk.path,
                name: disk.name,
                content: disk.content,
                encoding: disk.encoding,
                kind: "save",
              });
              return false;
            }
          } catch {
            // A missing or temporarily locked file will be reported by writeFile.
          }
        }

        const isSettingsFile =
          settingsFilePath !== null && samePath(path, settingsFilePath);
        const parsedSettings = isSettingsFile
          ? parseUserSettings(tab.content)
          : null;
        const content =
          parsedSettings !== null
            ? serializeUserSettings(parsedSettings)
            : tab.content;
        const savedEncoding = isSettingsFile ? "UTF-8" : tab.encoding;
        await writeFile(path, content, savedEncoding);
        rememberRecentPath(path);
        dismissedExternalContentRef.current.delete(tabId);
        if (pendingExternalReloadRef.current?.tabId === tabId) {
          setPendingExternalReload(null);
        }
        if (isSettingsFile) {
          lastSettingsContentRef.current = content;
        }
        const normalizedName = fileName(path);
        setTabs((current) =>
          current.map((candidate) =>
            candidate.id === tabId
              ? {
                  ...candidate,
                  path,
                  name: normalizedName,
                  content: isSettingsFile ? content : candidate.content,
                  savedContent: content,
                  encoding: savedEncoding,
                }
              : candidate,
          ),
        );
        if (parsedSettings) {
          setSettingsFilePath(path);
          applyUserSettings(parsedSettings);
        }
        return true;
      } catch (error) {
        showError(`Could not save ${tab.name}: ${String(error)}`);
        return false;
      }
    },
    [
      applyUserSettings,
      getLiveDocuments,
      rememberRecentPath,
      settingsFilePath,
      showError,
    ],
  );

  const applyDiskPayloadToTab = useCallback(
    (
      tabId: string,
      payload: {
        path: string;
        name: string;
        content: string;
        encoding: string;
      },
    ) => {
      dismissedExternalContentRef.current.delete(tabId);
      setPendingExternalReload((current) =>
        current?.tabId === tabId ? null : current,
      );
      const isSettingsFile =
        settingsFilePath !== null && samePath(payload.path, settingsFilePath);
      if (isSettingsFile) {
        lastSettingsContentRef.current = payload.content;
        try {
          const parsedSettings = parseUserSettings(payload.content);
          applyUserSettings(parsedSettings);
        } catch {
          // Keep current settings if externally edited JSON is invalid.
        }
      }
      setTabs((current) =>
        current.map((candidate) => {
          if (candidate.id !== tabId) {
            return candidate;
          }
          return {
            ...candidate,
            path: payload.path,
            name: payload.name,
            content: payload.content,
            savedContent: payload.content,
            encoding: payload.encoding,
          };
        }),
      );
      setPanes((current) =>
        current.map((pane) => {
          if (!pane.tabIds.includes(tabId)) {
            return pane;
          }
          const currentState = pane.viewStates[tabId];
          if (!currentState) {
            return pane;
          }
          return {
            ...pane,
            viewStates: {
              ...pane.viewStates,
              [tabId]: {
                ...currentState,
                cursor: Math.min(currentState.cursor, payload.content.length),
                line: 1,
                column: 1,
              },
            },
          };
        }),
      );
    },
    [applyUserSettings, settingsFilePath],
  );

  const syncTabWithDisk = useCallback(
    async (tabId: string, options?: { manual?: boolean }) => {
      if (!isTauriRuntime) {
        return;
      }
      const tab = tabsRef.current.find((candidate) => candidate.id === tabId);
      if (!tab?.path) {
        return;
      }
      if (diskSyncInFlightRef.current.has(tabId)) {
        return;
      }
      const manual = Boolean(options?.manual);
      diskSyncInFlightRef.current.add(tabId);

      try {
        const payload = await readFile(tab.path);
        const latest = tabsRef.current.find(
          (candidate) => candidate.id === tabId,
        );
        if (!latest || !samePath(latest.path, tab.path)) {
          return;
        }

        if (
          !manual &&
          payload.content === latest.savedContent &&
          payload.content === latest.content
        ) {
          dismissedExternalContentRef.current.delete(tabId);
          return;
        }

        if (!isDirty(latest)) {
          if (
            payload.content !== latest.content ||
            payload.encoding !== latest.encoding
          ) {
            applyDiskPayloadToTab(tabId, payload);
          } else {
            dismissedExternalContentRef.current.delete(tabId);
          }
          return;
        }

        if (!manual && payload.content === latest.savedContent) {
          return;
        }
        if (
          !manual &&
          dismissedExternalContentRef.current.get(tabId) === payload.content
        ) {
          return;
        }
        if (
          !manual &&
          pendingExternalReloadRef.current?.tabId === tabId &&
          pendingExternalReloadRef.current.content === payload.content
        ) {
          return;
        }

        setPendingExternalReload({
          tabId,
          path: payload.path,
          name: payload.name,
          content: payload.content,
          encoding: payload.encoding,
          kind: "reload",
        });
      } catch (error) {
        if (manual) {
          showError(`Could not reload ${tab.name}: ${String(error)}`);
        }
      } finally {
        diskSyncInFlightRef.current.delete(tabId);
      }
    },
    [applyDiskPayloadToTab, showError],
  );

  const cancelExternalReload = useCallback(() => {
    const pending = pendingExternalReloadRef.current;
    if (pending?.kind === "reload") {
      dismissedExternalContentRef.current.set(pending.tabId, pending.content);
    }
    setPendingExternalReload(null);
  }, []);

  const confirmExternalReload = useCallback(() => {
    const pending = pendingExternalReloadRef.current;
    if (!pending) {
      return;
    }
    applyDiskPayloadToTab(pending.tabId, pending);
  }, [applyDiskPayloadToTab]);

  const overwritePendingExternalSave = useCallback(() => {
    const pending = pendingExternalReloadRef.current;
    if (!pending || pending.kind !== "save") {
      return;
    }
    setPendingExternalReload(null);
    void saveTab(pending.tabId, false, {
      overwriteExternal: true,
      expectedExternalContent: pending.content,
    });
  }, [saveTab]);

  useEffect(() => {
    if (!ready || !isTauriRuntime) {
      return;
    }
    if (activeTabId) {
      void syncTabWithDisk(activeTabId);
    }
  }, [activeTabId, ready, syncTabWithDisk]);

  useEffect(() => {
    if (!ready || !isTauriRuntime) {
      return;
    }

    let scheduledSync: number | null = null;
    let scheduledWithIdleCallback = false;

    const syncActiveTab = () => {
      scheduledSync = null;
      const visibleTabIds = new Set(
        panesRef.current
          .map((pane) => pane.activeTabId)
          .filter((tabId): tabId is string => Boolean(tabId)),
      );
      for (const tabId of visibleTabIds) {
        void syncTabWithDisk(tabId);
      }
    };

    const scheduleActiveTabSync = () => {
      if (scheduledSync !== null) {
        return;
      }
      // Defer background file checks so returning focus never delays the first native input.
      if (typeof window.requestIdleCallback === "function") {
        scheduledWithIdleCallback = true;
        scheduledSync = window.requestIdleCallback(syncActiveTab, {
          timeout: 1000,
        });
      } else {
        scheduledWithIdleCallback = false;
        scheduledSync = window.setTimeout(syncActiveTab, 250);
      }
    };

    const onVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        scheduleActiveTabSync();
      }
    };

    window.addEventListener("focus", scheduleActiveTabSync);
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => {
      if (scheduledSync !== null) {
        if (scheduledWithIdleCallback) {
          window.cancelIdleCallback(scheduledSync);
        } else {
          window.clearTimeout(scheduledSync);
        }
      }
      window.removeEventListener("focus", scheduleActiveTabSync);
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, [ready, syncTabWithDisk]);

  const removeTabs = useCallback(
    (paneId: PaneId, tabIds: string[]) => {
      const pane = getPane(panesRef.current, paneId);
      const requestedIds = [
        ...new Set(tabIds.filter((tabId) => pane?.tabIds.includes(tabId))),
      ];
      const skippedPinned = Boolean(
        pane && requestedIds.some((tabId) => isTabPinned(pane, tabId)),
      );
      if (skippedPinned) {
        showError(text.unpinBeforeClose);
      }
      const ids = new Set(
        requestedIds.filter((tabId) => !pane || !isTabPinned(pane, tabId)),
      );
      if (ids.size === 0) {
        return;
      }
      const result = removeTabsFromPane(
        panesRef.current,
        paneId,
        [...ids],
        activePaneIdRef.current,
      );
      const referenced = getReferencedTabIds(result.panes);
      setPanes(result.panes);
      setActivePaneId(result.activePaneId, result.panes);
      setTabs((current) =>
        current.filter(
          (candidate) => !ids.has(candidate.id) || referenced.has(candidate.id),
        ),
      );
      for (const id of ids) {
        if (referenced.has(id)) {
          continue;
        }
        dismissedExternalContentRef.current.delete(id);
        if (pendingExternalReloadRef.current?.tabId === id) {
          setPendingExternalReload(null);
        }
      }
    },
    [setActivePaneId, showError, text.unpinBeforeClose],
  );

  const requestCloseTabs = useCallback(
    (paneId: PaneId, tabIds: string[]) => {
      const pane = getPane(panesRef.current, paneId);
      const requestedIds = [
        ...new Set(tabIds.filter((tabId) => pane?.tabIds.includes(tabId))),
      ];
      const skippedPinned = Boolean(
        pane && requestedIds.some((tabId) => isTabPinned(pane, tabId)),
      );
      if (skippedPinned) {
        showError(text.unpinBeforeClose);
      }
      const uniqueIds = requestedIds.filter(
        (tabId) => !pane || !isTabPinned(pane, tabId),
      );
      if (uniqueIds.length === 0) {
        return;
      }
      const remaining = removeTabsFromPane(
        panesRef.current,
        paneId,
        uniqueIds,
        activePaneIdRef.current,
      );
      const remainingReferences = getReferencedTabIds(remaining.panes);
      const dirtyLastViews = tabsRef.current.filter(
        (tab) =>
          uniqueIds.includes(tab.id) &&
          !remainingReferences.has(tab.id) &&
          isDirty(tab),
      );
      if (behaviorSettings.confirmOnClose && dirtyLastViews.length > 0) {
        setPendingClosePaneId(paneId);
        setPendingCloseTabIds(uniqueIds);
        return;
      }
      removeTabs(paneId, uniqueIds);
    },
    [
      behaviorSettings.confirmOnClose,
      removeTabs,
      showError,
      text.unpinBeforeClose,
    ],
  );

  const closeTab = useCallback(
    (paneId: PaneId, tabId: string) => {
      const pane = getPane(panesRef.current, paneId);
      if (pane && isTabPinned(pane, tabId)) {
        showError(text.unpinBeforeClose);
        return;
      }
      requestCloseTabs(paneId, [tabId]);
    },
    [requestCloseTabs, showError, text.unpinBeforeClose],
  );

  const saveActiveTab = useCallback(
    (force = false) => {
      const tabId = activeTabIdRef.current;
      return tabId
        ? saveTab(tabId, false, { overwriteExternal: force })
        : Promise.resolve(false);
    },
    [saveTab],
  );

  const saveAllTabs = useCallback(
    async (force = false) => {
      for (const tab of [...tabsRef.current]) {
        const saved = await saveTab(tab.id, false, {
          overwriteExternal: force,
        });
        if (!saved) {
          return false;
        }
      }
      return true;
    },
    [saveTab],
  );

  const quitActiveTab = useCallback(
    (force: boolean) => {
      const paneId = activePaneIdRef.current;
      const tabId = activeTabIdRef.current;
      if (!tabId) {
        return;
      }
      if (force) {
        removeTabs(paneId, [tabId]);
      } else {
        closeTab(paneId, tabId);
      }
    },
    [closeTab, removeTabs],
  );

  const saveAndQuitActiveTab = useCallback(
    async (force: boolean) => {
      const tabId = activeTabIdRef.current;
      if (!tabId) {
        return false;
      }
      const paneId = activePaneIdRef.current;
      const saved = await saveTab(tabId, false, {
        overwriteExternal: force,
      });
      if (saved && tabsRef.current.some((tab) => tab.id === tabId)) {
        removeTabs(paneId, [tabId]);
      }
      return saved;
    },
    [removeTabs, saveTab],
  );

  const quitAllTabs = useCallback(
    (force: boolean) => {
      const paneId = activePaneIdRef.current;
      const tabIds = getPane(panesRef.current, paneId)?.tabIds ?? [];
      if (tabIds.length === 0) {
        return;
      }
      if (force) {
        removeTabs(paneId, tabIds);
      } else {
        requestCloseTabs(paneId, tabIds);
      }
    },
    [removeTabs, requestCloseTabs],
  );

  const stepActiveTab = useCallback(
    (direction: 1 | -1) => {
      const paneId = activePaneIdRef.current;
      const currentTabIds = getPane(panesRef.current, paneId)?.tabIds ?? [];
      if (currentTabIds.length === 0) {
        return;
      }
      const fromTabStrip = Boolean(
        tabStripRef.current?.contains(document.activeElement),
      );
      const currentIndex = currentTabIds.findIndex(
        (tabId) => tabId === activeTabIdRef.current,
      );
      const nextIndex =
        currentIndex < 0
          ? 0
          : (currentIndex + direction + currentTabIds.length) %
            currentTabIds.length;
      const nextId = currentTabIds[nextIndex];
      preserveTabFocusOnEditorMountRef.current =
        fromTabStrip && nextId !== activeTabIdRef.current;
      setActiveTabId(nextId, paneId);
      if (fromTabStrip) {
        window.requestAnimationFrame(() => {
          const tab = tabStripRef.current
            ? Array.from(
                tabStripRef.current.querySelectorAll<HTMLElement>(
                  "[data-tab-id]",
                ),
              ).find((element) => element.dataset.tabId === nextId)
            : null;
          tab?.focus();
        });
      }
    },
    [setActiveTabId, tabStripRef],
  );

  const selectTabByIndex = useCallback(
    (index: number, keepTabStripFocus = false) => {
      const paneId = activePaneIdRef.current;
      const tabId = getPane(panesRef.current, paneId)?.tabIds[index];
      if (!tabId) {
        return;
      }
      preserveTabFocusOnEditorMountRef.current =
        keepTabStripFocus && tabId !== activeTabIdRef.current;
      setActiveTabId(tabId, paneId);
      if (keepTabStripFocus) {
        window.requestAnimationFrame(() => {
          const target = tabStripRef.current
            ? Array.from(
                tabStripRef.current.querySelectorAll<HTMLElement>(
                  "[data-tab-id]",
                ),
              ).find((element) => element.dataset.tabId === tabId)
            : null;
          target?.focus();
        });
      }
    },
    [setActiveTabId, tabStripRef],
  );

  const moveTabByDirection = useCallback(
    (
      tabId: string,
      direction: -1 | 1,
      paneId: PaneId = activePaneIdRef.current,
    ) => {
      setPanes((current) =>
        movePaneTabByOffset(current, paneId, tabId, direction),
      );
      window.requestAnimationFrame(() => revealTab(tabId, paneId));
    },
    [revealTab],
  );

  const moveActiveTab = useCallback(
    (direction: -1 | 1) => {
      const tabId = activeTabIdRef.current;
      if (tabId) {
        moveTabByDirection(tabId, direction);
      }
    },
    [moveTabByDirection],
  );

  const openVimFile = useCallback(
    (path?: string) => {
      if (path && isTauriRuntime) {
        void openPaths([path]);
        return;
      }
      void openFilePicker();
    },
    [openFilePicker, openPaths],
  );

  const reloadActiveVimFile = useCallback(() => {
    if (!isTauriRuntime) {
      return;
    }
    const tabId = activeTabIdRef.current;
    const tab = tabsRef.current.find((candidate) => candidate.id === tabId);
    if (!tab?.path) {
      return;
    }
    void readFile(tab.path)
      .then((payload) => applyDiskPayloadToTab(tab.id, payload))
      .catch((error) => {
        showError(`Could not reload ${tab.name}: ${String(error)}`);
      });
  }, [applyDiskPayloadToTab, showError]);

  const cancelPendingClose = useCallback(() => {
    setPendingCloseTabIds([]);
  }, []);

  const confirmPendingClose = useCallback(() => {
    if (pendingCloseTabIds.length === 0) {
      return;
    }
    const tabIds = pendingCloseTabIds;
    const paneId = pendingClosePaneId;
    setPendingCloseTabIds([]);
    removeTabs(paneId, tabIds);
  }, [pendingClosePaneId, pendingCloseTabIds, removeTabs]);

  const beginTabRename = useCallback((tabId: string, paneId: PaneId) => {
    const tab = tabsRef.current.find((candidate) => candidate.id === tabId);
    const pane = getPane(panesRef.current, paneId);
    if (
      !tab ||
      !pane ||
      isTabPinned(pane, tabId) ||
      isTabReadOnly(pane, tabId)
    ) {
      return;
    }
    setContextMenu(null);
    setRenamingTabId(tabId);
    setRenamingPaneId(paneId);
    setRenameDraft(tab.name);
  }, []);

  const cancelTabRename = useCallback(() => {
    setRenamingTabId(null);
    setRenamingPaneId(LEFT_PANE_ID);
    setRenameDraft("");
  }, []);

  const restoreTabFocus = useCallback((tabId: string, paneId: PaneId) => {
    window.requestAnimationFrame(() => {
      const strip = tabStripRefs.current[paneId];
      const target = strip
        ? Array.from(strip.querySelectorAll<HTMLElement>("[data-tab-id]")).find(
            (element) => element.dataset.tabId === tabId,
          )
        : null;
      target?.focus();
      target?.scrollIntoView({ block: "nearest", inline: "nearest" });
    });
  }, []);

  const commitTabRename = useCallback(
    async (tabId: string, restoreFocus = false) => {
      const tab = tabsRef.current.find((candidate) => candidate.id === tabId);
      const nextName = renameDraft.trim();
      if (!tab || !nextName || nextName === tab.name) {
        cancelTabRename();
        if (restoreFocus) {
          restoreTabFocus(tabId, renamingPaneId);
        }
        return;
      }
      if (nextName === "." || nextName === ".." || /[\\/]/.test(nextName)) {
        showError("File names cannot contain path separators.");
        return;
      }

      try {
        const nextPath = tab.path ? await renameFile(tab.path, nextName) : null;
        setTabs((current) =>
          current.map((candidate) =>
            candidate.id === tabId
              ? {
                  ...candidate,
                  path: nextPath ?? candidate.path,
                  name: fileName(nextPath ?? nextName),
                }
              : candidate,
          ),
        );
        if (
          tab.path &&
          settingsFilePath &&
          samePath(tab.path, settingsFilePath)
        ) {
          setSettingsFilePath(nextPath);
        }
        cancelTabRename();
        if (restoreFocus) {
          restoreTabFocus(tabId, renamingPaneId);
        }
      } catch (error) {
        showError(`Could not rename ${tab.name}: ${String(error)}`);
      }
    },
    [
      cancelTabRename,
      renameDraft,
      renamingPaneId,
      restoreTabFocus,
      settingsFilePath,
      showError,
    ],
  );

  const changeZoom = useCallback((delta: number) => {
    setZoomLevel(
      (current) =>
        Math.round(clamp(current + delta, MIN_ZOOM, MAX_ZOOM) * 10) / 10,
    );
  }, []);

  const updateSplitFromPointer = useCallback(
    (clientX: number, clientY: number) => {
      const body = paneBodyRef.current ?? workspaceRef.current;
      if (!body) {
        return;
      }

      const bounds = body.getBoundingClientRect();
      const total = compactLayout
        ? Math.max(1, bounds.height - DIVIDER_SIZE)
        : Math.max(1, bounds.width - DIVIDER_SIZE);
      const mainSize = compactLayout
        ? clientY - bounds.top
        : clientX - bounds.left;
      const mainMinimum = compactLayout ? 140 : 240;
      const previewMinimum = compactLayout ? 140 : 300;
      const minimum = Math.min(0.45, mainMinimum / total);
      const maximum = Math.max(0.55, 1 - previewMinimum / total);

      setSplitPercent(clamp(mainSize / total, minimum, maximum));
    },
    [compactLayout],
  );

  const startDividerResize = (event: React.PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) {
      return;
    }
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    setIsResizing(true);
  };

  const moveDivider = (event: React.PointerEvent<HTMLDivElement>) => {
    if (!isResizing) {
      return;
    }
    updateSplitFromPointer(event.clientX, event.clientY);
  };

  const stopDividerResize = (event: React.PointerEvent<HTMLDivElement>) => {
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
    setIsResizing(false);
  };

  const updatePaneSplitFromPointer = useCallback((clientX: number) => {
    const workspace = workspaceRef.current;
    if (!workspace) {
      return;
    }
    const bounds = workspace.getBoundingClientRect();
    const total = Math.max(1, bounds.width - DIVIDER_SIZE);
    const mainSize = clientX - bounds.left;
    setPaneSplitPercent(clamp(mainSize / total, MIN_SPLIT, MAX_SPLIT));
  }, []);

  const startPaneDividerResize = (
    event: React.PointerEvent<HTMLDivElement>,
  ) => {
    if (event.button !== 0) {
      return;
    }
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    setIsPaneResizing(true);
  };

  const movePaneDivider = (event: React.PointerEvent<HTMLDivElement>) => {
    if (isPaneResizing) {
      updatePaneSplitFromPointer(event.clientX);
    }
  };

  const stopPaneDividerResize = (event: React.PointerEvent<HTMLDivElement>) => {
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
    setIsPaneResizing(false);
  };

  const onBrowserDrop = async (event: React.DragEvent) => {
    if (!event.dataTransfer.files.length) {
      return;
    }
    event.preventDefault();
    const dropped: EditorTab[] = [];
    for (const file of Array.from(event.dataTransfer.files)) {
      const content = await file.text();
      dropped.push(
        tabFromPayload({
          path: file.name,
          name: file.name,
          content,
          encoding: "UTF-8",
        }),
      );
    }
    if (dropped.length) {
      for (const tab of dropped) {
        addTabToActivePane(tab);
      }
    }
  };

  const activeViewState =
    activePane && activeTabId ? activePane.viewStates[activeTabId] : undefined;
  const activeLine = activeViewState?.line ?? 1;
  const activeColumn = activeViewState?.column ?? 1;
  const lineColumn = useMemo(
    () => ({ line: activeLine, column: activeColumn }),
    [activeColumn, activeLine],
  );

  const showTabContextMenu = useCallback(
    (paneId: PaneId, tabId: string, clientX: number, clientY: number) => {
      const menuWidth = 214;
      const menuHeight = 500;
      setMenuOpen(false);
      setCommandPaletteOpen(false);
      setActivePaneId(paneId);
      setActiveTabId(tabId, paneId);
      setContextMenu({
        x: Math.max(8, Math.min(clientX, innerWidth - menuWidth - 8)),
        y: Math.max(8, Math.min(clientY, innerHeight - menuHeight - 8)),
        tabId,
        paneId,
      });
    },
    [setActivePaneId, setActiveTabId],
  );

  const openTabContextMenuForElement = useCallback(
    (paneId: PaneId, tabId: string, element: HTMLElement) => {
      const rect = element.getBoundingClientRect();
      showTabContextMenu(paneId, tabId, rect.left + 12, rect.bottom + 4);
    },
    [showTabContextMenu],
  );

  const openContextMenu = (event: React.MouseEvent) => {
    const target = event.target;
    if (!(target instanceof Element)) {
      return;
    }
    const tabElement = target.closest<HTMLElement>(
      ".tab[data-tab-id], .tab-list-item[data-tab-id]",
    );
    if (!tabElement) {
      return;
    }

    event.preventDefault();
    event.stopPropagation();
    if (!tabElement.matches(".tab-list-item")) {
      closeTabList();
    }
    const tabId = tabElement.dataset.tabId;
    const paneId = tabElement.dataset.paneId as PaneId | undefined;
    if (!tabId || !paneId) {
      return;
    }

    showTabContextMenu(paneId, tabId, event.clientX, event.clientY);
  };

  const moveSelectedTabToOtherView = useCallback(
    (paneId: PaneId, tabId: string) => {
      const result = moveTabToOtherPane(panesRef.current, paneId, tabId);
      if (!result.changed) {
        return;
      }
      if (panesRef.current.length === 1 && result.panes.length > 1) {
        setPaneSplitPercent(0.5);
      }
      preserveTabFocusOnEditorMountRef.current = false;
      setPanes(result.panes);
      setActivePaneId(result.activePaneId, result.panes);
      window.requestAnimationFrame(() => {
        editorPaneRefs.current[result.activePaneId]?.focus();
      });
    },
    [setActivePaneId],
  );

  const cloneSelectedTabToOtherView = useCallback(
    (paneId: PaneId, tabId: string) => {
      const result = addDocumentToOtherPane(panesRef.current, paneId, tabId);
      if (!result.changed) {
        return;
      }
      if (panesRef.current.length === 1 && result.panes.length > 1) {
        setPaneSplitPercent(0.5);
      }
      preserveTabFocusOnEditorMountRef.current = false;
      setPanes(result.panes);
      setActivePaneId(result.activePaneId, result.panes);
      window.requestAnimationFrame(() => {
        editorPaneRefs.current[result.activePaneId]?.focus();
      });
    },
    [setActivePaneId],
  );

  const onTabContextAction = useCallback(
    (action: string, paneId: PaneId, tabId: string) => {
      const pane = getPane(panesRef.current, paneId);
      const currentTabs = tabsRef.current;
      const tab =
        currentTabs.find((candidate) => candidate.id === tabId) ?? null;
      const paneTabIds = pane?.tabIds ?? [];
      const index = paneTabIds.indexOf(tabId);
      setContextMenu(null);
      if (!tab) {
        return;
      }

      if (action === "close") {
        closeTab(paneId, tabId);
      } else if (action === "close-others") {
        requestCloseTabs(
          paneId,
          paneTabIds.filter(
            (candidateId) =>
              candidateId !== tabId &&
              (!pane || !isTabPinned(pane, candidateId)),
          ),
        );
      } else if (action === "close-right") {
        requestCloseTabs(
          paneId,
          paneTabIds
            .slice(index + 1)
            .filter((candidateId) => !pane || !isTabPinned(pane, candidateId)),
        );
      } else if (action === "close-saved") {
        requestCloseTabs(
          paneId,
          paneTabIds.filter((candidateId) => {
            if (pane && isTabPinned(pane, candidateId)) {
              return false;
            }
            const candidate = currentTabs.find(
              (item) => item.id === candidateId,
            );
            return candidate && !isDirty(candidate);
          }),
        );
      } else if (action === "toggle-pin") {
        setPanes((current) => togglePaneTabPin(current, paneId, tabId));
      } else if (action === "toggle-read-only") {
        setPanes((current) => togglePaneTabReadOnly(current, paneId, tabId));
      } else if (action === "move-to-other") {
        moveSelectedTabToOtherView(paneId, tabId);
      } else if (action === "clone-to-other") {
        cloneSelectedTabToOtherView(paneId, tabId);
      } else if (action === "copy-path") {
        if (!tab.path) {
          return;
        }
        void copyText(displayPath(tab.path)).catch((error) => {
          showError(`Could not copy the file path: ${String(error)}`);
        });
      } else if (action === "open-folder") {
        if (!tab.path) {
          return;
        }
        void revealFile(tab.path).catch((error) => {
          showError(`Could not open the containing folder: ${String(error)}`);
        });
      } else if (action === "reload-disk") {
        if (!tab.path) {
          return;
        }
        void syncTabWithDisk(tabId, { manual: true });
      } else if (action === "rename") {
        beginTabRename(tabId, paneId);
        return;
      }
      window.requestAnimationFrame(() => {
        const strip = tabStripRefs.current[paneId];
        const target = strip
          ? Array.from(
              strip.querySelectorAll<HTMLElement>("[data-tab-id]"),
            ).find((element) => element.dataset.tabId === tabId)
          : null;
        if (target?.isConnected) {
          target.focus();
        } else {
          focusPrimaryRef.current();
        }
      });
    },
    [
      beginTabRename,
      cloneSelectedTabToOtherView,
      closeTab,
      moveSelectedTabToOtherView,
      requestCloseTabs,
      showError,
      syncTabWithDisk,
    ],
  );

  const openWindowSystemMenu = useCallback(
    (event: React.MouseEvent) => {
      const target = event.target;
      if (
        target instanceof Element &&
        target.closest(".tab[data-tab-id], .tab-list-item[data-tab-id]")
      ) {
        return;
      }

      event.preventDefault();
      event.stopPropagation();
      closeTabList();
      setContextMenu(null);
      setMenuOpen(false);
      void showWindowSystemMenu(false).catch((error) => {
        showError(`Could not open the window menu: ${String(error)}`);
      });
    },
    [closeTabList, showError],
  );

  const minimizeAppWindow = useCallback(() => {
    void minimizeWindow().catch((error) => {
      showError(`Could not minimize window: ${String(error)}`);
    });
  }, [showError]);

  const toggleAppWindowMaximized = useCallback(() => {
    void toggleMaximizeWindow()
      .then(setWindowMaximized)
      .catch((error) => {
        showError(`Could not resize window: ${String(error)}`);
      });
  }, [showError]);

  useEffect(() => {
    let disposed = false;
    let unlisten: () => void = () => undefined;

    void listenForWindowSnapEvents({
      onHoverChange: (hovered) => {
        if (!disposed) {
          setSnapOverlayHovered(hovered);
        }
      },
      onClick: () => {
        if (!disposed) {
          toggleAppWindowMaximized();
        }
      },
    })
      .then((stopListening) => {
        if (disposed) {
          stopListening();
        } else {
          unlisten = stopListening;
        }
      })
      .catch((error) => {
        if (!disposed) {
          showError(`Could not enable window snap controls: ${String(error)}`);
        }
      });

    return () => {
      disposed = true;
      unlisten();
    };
  }, [showError, toggleAppWindowMaximized]);

  const closeApp = useCallback(() => {
    void closeAppWindow().catch((error) => {
      showError(`Could not close window: ${String(error)}`);
    });
  }, [showError]);

  const previewable = activeTab ? isMarkdownFile(activeTab.name) : false;
  const hasTwoPanes = panes.length > 1;
  const effectivePreviewMode: PreviewMode =
    !hasTwoPanes && previewable ? previewMode : "off";
  const showPreview = effectivePreviewMode !== "off";
  const previewModeTooltip =
    effectivePreviewMode === "off"
      ? text.previewModeOff
      : effectivePreviewMode === "split"
        ? text.previewModeSplit
        : text.previewModePreviewOnly;
  const visibleRecentPaths = recentPaths.slice(
    0,
    behaviorSettings.recentFilesLimit,
  );
  const contextMenuTab = contextMenu
    ? (tabs.find((tab) => tab.id === contextMenu.tabId) ?? null)
    : null;
  const contextMenuPane = contextMenu
    ? getPane(panes, contextMenu.paneId)
    : null;
  const contextMenuCanMove = contextMenu
    ? panes.length > 1 || (contextMenuPane?.tabIds.length ?? 0) > 1
    : false;
  const contextMenuCanClone = contextMenu
    ? !isTabInPane(panes, otherPaneId(contextMenu.paneId), contextMenu.tabId)
    : false;
  const contextMenuTabPinned = Boolean(
    contextMenuPane &&
    contextMenu &&
    isTabPinned(contextMenuPane, contextMenu.tabId),
  );
  const contextMenuTabReadOnly = Boolean(
    contextMenuPane &&
    contextMenu &&
    isTabReadOnly(contextMenuPane, contextMenu.tabId),
  );
  const contextMenuTabIndex =
    contextMenu && contextMenuPane
      ? contextMenuPane.tabIds.indexOf(contextMenu.tabId)
      : -1;
  const contextMenuOtherClosableIds =
    contextMenu && contextMenuPane
      ? contextMenuPane.tabIds.filter(
          (tabId) =>
            tabId !== contextMenu.tabId && !isTabPinned(contextMenuPane, tabId),
        )
      : EMPTY_TAB_IDS;
  const contextMenuRightClosableIds =
    contextMenu && contextMenuPane && contextMenuTabIndex >= 0
      ? contextMenuPane.tabIds
          .slice(contextMenuTabIndex + 1)
          .filter((tabId) => !isTabPinned(contextMenuPane, tabId))
      : EMPTY_TAB_IDS;
  const contextMenuSavedClosableIds =
    contextMenu && contextMenuPane
      ? contextMenuPane.tabIds.filter(
          (tabId) =>
            !isTabPinned(contextMenuPane, tabId) &&
            tabs.some((tab) => tab.id === tabId && !isDirty(tab)),
        )
      : EMPTY_TAB_IDS;
  const canMoveActiveTabToOtherPane =
    Boolean(activeTab) && (panes.length > 1 || activePaneTabIds.length > 1);
  const canCloneActiveTabToOtherPane =
    Boolean(activeTab) &&
    !isTabInPane(panes, otherPaneId(activePaneId), activeTabId ?? "");
  const editorMenuItems = useMemo<
    Array<{
      command: EditorCommand;
      label: string;
      shortcut: string;
    }>
  >(
    () => [
      { command: "undo", label: text.undo, shortcut: "Ctrl+Z" },
      { command: "redo", label: text.redo, shortcut: "Ctrl+Y" },
      { command: "find", label: text.findReplace, shortcut: "Ctrl+F" },
      { command: "goToLine", label: text.goToLine, shortcut: "Ctrl+G" },
      {
        command: "toggleComment",
        label: text.toggleLineComment,
        shortcut: "Ctrl+/",
      },
      {
        command: "duplicateLine",
        label: text.duplicateLine,
        shortcut: "Shift+Alt+Down",
      },
      {
        command: "moveLineUp",
        label: text.moveLineUp,
        shortcut: "Alt+Up",
      },
      {
        command: "moveLineDown",
        label: text.moveLineDown,
        shortcut: "Alt+Down",
      },
      {
        command: "deleteLine",
        label: text.deleteLine,
        shortcut: "Ctrl+Shift+K",
      },
    ],
    [text],
  );
  const buildTimeLabel = useMemo(() => {
    const date = new Date(__BUILD_TIME__);
    if (Number.isNaN(date.getTime())) {
      return __BUILD_TIME__;
    }
    return date.toLocaleString(uiLanguage === "zh-TW" ? "zh-TW" : "en-US", {
      dateStyle: "medium",
      timeStyle: "short",
    });
  }, [uiLanguage]);
  const closeApplicationMenu = useCallback(() => {
    setRecentMenuOpen(false);
    setAppSubmenu(null);
    setMenuOpen(false);
    window.requestAnimationFrame(() => {
      if (document.querySelector('[role="dialog"][aria-modal="true"]')) {
        return;
      }
      const active = document.activeElement;
      if (
        !active ||
        active === document.body ||
        (active instanceof Element && active.closest(".app-menu"))
      ) {
        focusPrimaryRef.current();
      }
    });
  }, []);
  const runEditorCommand = (command: EditorCommand) => {
    if (activeTabReadOnly && READ_ONLY_BLOCKED_EDITOR_COMMANDS.has(command)) {
      return;
    }
    closeApplicationMenu();
    editorPaneRef.current?.runCommand(command);
  };
  const focusPrimary = useCallback(() => {
    if (editorPaneRef.current) {
      editorPaneRef.current.focus();
      return;
    }
    if (previewRef.current) {
      previewRef.current.focus();
      return;
    }
    const preview = document.querySelector<HTMLElement>(".markdown-preview");
    if (preview) {
      preview.focus();
      return;
    }
    menuButtonRef.current?.focus();
  }, [editorPaneRef]);
  focusPrimaryRef.current = focusPrimary;

  const cycleFocus = useCallback(
    (direction: 1 | -1) => {
      const regions: Array<{
        contains: (element: Element | null) => boolean;
        focus: () => void;
      }> = [];
      const header = document.querySelector<HTMLElement>(".top-bar");
      if (header) {
        regions.push({
          contains: (element) => Boolean(element && header.contains(element)),
          focus: () => {
            const activeTab =
              header.querySelector<HTMLElement>(".tab.is-active");
            (activeTab ?? menuButtonRef.current)?.focus();
          },
        });
      }
      for (const pane of panes) {
        const editor = document.querySelector<HTMLElement>(
          `.editor-pane[data-pane-id="${pane.id}"]`,
        );
        if (editor && editorPaneRefs.current[pane.id]) {
          regions.push({
            contains: (element) => Boolean(element && editor.contains(element)),
            focus: () => {
              setActivePaneId(pane.id);
              editorPaneRefs.current[pane.id]?.focus();
            },
          });
        }
      }
      const divider =
        document.querySelector<HTMLElement>(".editor-pane-divider") ??
        document.querySelector<HTMLElement>(".preview-pane-divider");
      if (divider) {
        regions.push({
          contains: (element) => element === divider,
          focus: () => divider.focus(),
        });
      }
      const preview = document.querySelector<HTMLElement>(".preview-pane");
      if (preview) {
        regions.push({
          contains: (element) => Boolean(element && preview.contains(element)),
          focus: () => {
            if (previewRef.current) {
              previewRef.current.focus();
            } else {
              document.querySelector<HTMLElement>(".markdown-preview")?.focus();
            }
          },
        });
      }
      if (regions.length === 0) {
        return;
      }
      const active = document.activeElement;
      const current = regions.findIndex((region) => region.contains(active));
      const next =
        current < 0
          ? direction > 0
            ? 0
            : regions.length - 1
          : (current + direction + regions.length) % regions.length;
      regions[next]?.focus();
    },
    [panes, setActivePaneId],
  );

  const openTabListFromKeyboard = useCallback(() => {
    const activeTabElement =
      tabStripRef.current?.querySelector<HTMLElement>(".tab.is-active");
    const anchor =
      activeTabElement ??
      document.querySelector<HTMLElement>(".tab-list-button") ??
      menuButtonRef.current;
    const rect = anchor?.getBoundingClientRect();
    const x = rect ? rect.right - 360 : 8;
    const y = rect ? rect.bottom + 4 : 40;
    const returnFocus =
      document.activeElement instanceof HTMLElement &&
      document.activeElement !== document.body
        ? document.activeElement
        : anchor;
    openTabListAt(x, y, returnFocus);
  }, [openTabListAt, tabStripRef]);

  const openWindowMenuFromKeyboard = useCallback(() => {
    if (!isTauriRuntime) {
      return;
    }
    void showWindowSystemMenu(true).catch((error) => {
      showError(`Could not open the window menu: ${String(error)}`);
    });
  }, [showError]);

  const activeTabIndex = activeTabId
    ? activePaneTabIds.indexOf(activeTabId)
    : -1;
  const activePanePinnedCount = activePane?.pinnedTabIds.length ?? 0;
  const activePaneClosableOtherTabIds = activeTabId
    ? activePaneTabIds.filter(
        (tabId) => tabId !== activeTabId && !isTabPinned(activePane, tabId),
      )
    : EMPTY_TAB_IDS;
  const activePaneClosableRightTabIds =
    activeTabIndex >= 0
      ? activePaneTabIds
          .slice(activeTabIndex + 1)
          .filter((tabId) => !isTabPinned(activePane, tabId))
      : EMPTY_TAB_IDS;
  const activePaneClosableSavedTabIds = activePaneTabs
    .filter((tab) => !isDirty(tab) && !isTabPinned(activePane, tab.id))
    .map((tab) => tab.id);
  const canMoveActiveTabLeft =
    activeTabIndex > (activeTabPinned ? 0 : activePanePinnedCount);
  const canMoveActiveTabRight = activeTabPinned
    ? activeTabIndex >= 0 && activeTabIndex < activePanePinnedCount - 1
    : activeTabIndex >= 0 && activeTabIndex < activePaneTabIds.length - 1;
  const appCommands = useMemo<AppCommand[]>(() => {
    const commands: AppCommand[] = [
      {
        id: "app.menu",
        category: "view",
        label: text.openApplicationMenu,
        shortcut: "F10",
        keywords: "menu file edit tools",
        run: () => {
          closeTabList();
          setContextMenu(null);
          setCommandPaletteOpen(false);
          setAppSubmenu(null);
          setMenuOpen(true);
        },
      },
      {
        id: "view.commandPalette",
        category: "tools",
        label: text.commandPalette,
        shortcut: "Ctrl+Shift+P",
        aliases: ["F1"],
        keywords: "command palette search actions",
        run: () => {
          closeApplicationMenu();
          closeTabList();
          setContextMenu(null);
          setCommandPaletteOpen(true);
        },
      },
      {
        id: "file.open",
        category: "file",
        label: text.openFile,
        shortcut: "Ctrl+O",
        keywords: "browse folder",
        run: () => void openFilePicker(),
      },
      {
        id: "file.new",
        category: "file",
        label: text.newFile,
        shortcut: "Ctrl+N",
        keywords: "new tab untitled create",
        run: createNewTab,
      },
      {
        id: "file.save",
        category: "file",
        label: text.save,
        shortcut: "Ctrl+S",
        enabled: Boolean(activeTab),
        run: () => {
          if (activeTabIdRef.current) {
            void saveTab(activeTabIdRef.current);
          }
        },
      },
      {
        id: "file.saveAs",
        category: "file",
        label: text.saveAs,
        shortcut: "Ctrl+Shift+S",
        enabled: Boolean(activeTab),
        run: () => {
          if (activeTabIdRef.current) {
            void saveTab(activeTabIdRef.current, true);
          }
        },
      },
      {
        id: "file.saveAll",
        category: "file",
        label: text.saveAll,
        enabled: tabs.length > 0,
        run: () => void saveAllTabs(),
      },
      {
        id: "file.reload",
        category: "file",
        label: text.reloadFromDisk,
        shortcut: "F5",
        enabled: Boolean(activeTab?.path),
        run: () => {
          if (activeTabIdRef.current) {
            void syncTabWithDisk(activeTabIdRef.current, { manual: true });
          }
        },
      },
      {
        id: "file.close",
        category: "file",
        label: text.closeTab,
        shortcut: "Ctrl+W",
        enabled: Boolean(activeTab) && !activeTabPinned,
        run: () => {
          const tabId = activeTabIdRef.current;
          if (tabId) {
            closeTab(activePaneIdRef.current, tabId);
          }
        },
      },
      {
        id: "tabs.moveToOtherView",
        category: "tabs",
        label: text.moveToOtherView,
        shortcut: MOVE_TO_OTHER_PANE_SHORTCUT,
        enabled: canMoveActiveTabToOtherPane,
        keywords: "pane split move view",
        run: () => {
          const tabId = activeTabIdRef.current;
          if (tabId) {
            moveSelectedTabToOtherView(activePaneIdRef.current, tabId);
          }
        },
      },
      {
        id: "tabs.cloneToOtherView",
        category: "tabs",
        label: text.cloneToOtherView,
        shortcut: CLONE_TO_OTHER_PANE_SHORTCUT,
        enabled: canCloneActiveTabToOtherPane,
        keywords: "pane split clone duplicate view",
        run: () => {
          const tabId = activeTabIdRef.current;
          if (tabId) {
            cloneSelectedTabToOtherView(activePaneIdRef.current, tabId);
          }
        },
      },
      {
        id: "tabs.openList",
        category: "tabs",
        label: text.openTabsList,
        shortcut: "Ctrl+P",
        enabled: activePaneTabs.length > 0,
        keywords: "quick open switch search tabs",
        run: openTabListFromKeyboard,
      },
      {
        id: "tabs.next",
        category: "tabs",
        label: text.nextTab,
        shortcut: "Ctrl+PageDown",
        aliases: ["Ctrl+Tab", "Alt+PageDown"],
        enabled: activePaneTabs.length > 1,
        run: () => stepActiveTab(1),
      },
      {
        id: "tabs.previous",
        category: "tabs",
        label: text.previousTab,
        shortcut: "Ctrl+PageUp",
        aliases: ["Ctrl+Shift+Tab", "Alt+PageUp"],
        enabled: activePaneTabs.length > 1,
        run: () => stepActiveTab(-1),
      },
      {
        id: "tabs.moveLeft",
        category: "tabs",
        label: text.moveTabLeft,
        shortcut: "Ctrl+Shift+PageUp",
        aliases: ["Ctrl+Alt+PageUp"],
        enabled: canMoveActiveTabLeft,
        run: () => moveActiveTab(-1),
      },
      {
        id: "tabs.moveRight",
        category: "tabs",
        label: text.moveTabRight,
        shortcut: "Ctrl+Shift+PageDown",
        aliases: ["Ctrl+Alt+PageDown"],
        enabled: canMoveActiveTabRight,
        run: () => moveActiveTab(1),
      },
      {
        id: "tabs.rename",
        category: "tabs",
        label: text.rename,
        shortcut: "F2",
        enabled: Boolean(activeTab) && !activeTabPinned && !activeTabReadOnly,
        run: () => {
          const tabId = activeTabIdRef.current;
          if (tabId) {
            beginTabRename(tabId, activePaneIdRef.current);
          }
        },
      },
      {
        id: "tabs.togglePin",
        category: "tabs",
        label: activeTabPinned ? text.unpinTab : text.pinTab,
        enabled: Boolean(activeTab),
        keywords: "pin unpin fixed protect tab",
        run: () => {
          const tabId = activeTabIdRef.current;
          if (tabId) {
            setPanes((current) =>
              togglePaneTabPin(current, activePaneIdRef.current, tabId),
            );
          }
        },
      },
      {
        id: "tabs.toggleReadOnly",
        category: "tabs",
        label: activeTabReadOnly ? text.disableReadOnly : text.setReadOnly,
        enabled: Boolean(activeTab),
        keywords: "readonly read-only lock protect tab",
        run: () => {
          const tabId = activeTabIdRef.current;
          if (tabId) {
            setPanes((current) =>
              togglePaneTabReadOnly(current, activePaneIdRef.current, tabId),
            );
          }
        },
      },
      {
        id: "tabs.closeOthers",
        category: "tabs",
        label: text.closeOtherTabs,
        enabled: activePaneClosableOtherTabIds.length > 0,
        run: () => {
          requestCloseTabs(
            activePaneIdRef.current,
            activePaneClosableOtherTabIds,
          );
        },
      },
      {
        id: "tabs.closeRight",
        category: "tabs",
        label: text.closeTabsRight,
        enabled: activePaneClosableRightTabIds.length > 0,
        run: () => {
          requestCloseTabs(
            activePaneIdRef.current,
            activePaneClosableRightTabIds,
          );
        },
      },
      {
        id: "tabs.closeSaved",
        category: "tabs",
        label: text.closeSavedTabs,
        enabled: activePaneClosableSavedTabIds.length > 0,
        run: () => {
          requestCloseTabs(
            activePaneIdRef.current,
            activePaneClosableSavedTabIds,
          );
        },
      },
      {
        id: "tabs.copyPath",
        category: "tabs",
        label: text.copyFullPath,
        enabled: Boolean(activeTab?.path),
        run: () => {
          if (activeTab?.path) {
            void copyText(displayPath(activeTab.path)).catch((error) => {
              showError(`Could not copy the file path: ${String(error)}`);
            });
          }
        },
      },
      {
        id: "tabs.openFolder",
        category: "tabs",
        label: text.openContainingFolder,
        enabled: Boolean(activeTab?.path),
        run: () => {
          if (activeTab?.path) {
            void revealFile(activeTab.path).catch((error) => {
              showError(
                `Could not open the containing folder: ${String(error)}`,
              );
            });
          }
        },
      },
      {
        id: "view.toggleLineNumbers",
        category: "view",
        label: editorSettings.lineNumbers
          ? text.hideLineNumbers
          : text.showLineNumbers,
        shortcut: TOGGLE_LINE_NUMBERS_SHORTCUT,
        keywords: "gutter line numbers",
        run: toggleLineNumbers,
      },
      {
        id: "view.toggleWordWrap",
        category: "view",
        label: editorSettings.wordWrap
          ? text.disableWordWrap
          : text.enableWordWrap,
        shortcut: TOGGLE_WORD_WRAP_SHORTCUT,
        run: toggleWordWrap,
      },
      {
        id: "view.toggleTheme",
        category: "view",
        label: themeMode === "dark" ? text.useLightTheme : text.useDarkTheme,
        keywords: "theme dark light appearance",
        run: toggleThemeMode,
      },
      {
        id: "view.cyclePreview",
        category: "view",
        label: text.cyclePreviewMode,
        shortcut: "Ctrl+Shift+M",
        enabled: previewable,
        keywords: "markdown split preview off",
        run: () => setPreviewMode((current) => nextPreviewMode(current)),
      },
      {
        id: "view.focusEditor",
        category: "view",
        label: text.focusEditor,
        enabled: Boolean(activeTab) && effectivePreviewMode !== "previewOnly",
        run: () => editorPaneRef.current?.focus(),
      },
      {
        id: "view.focusOtherPane",
        category: "view",
        label: text.focusOtherPane,
        shortcut: FOCUS_OTHER_PANE_SHORTCUT,
        enabled: panes.length > 1,
        keywords: "pane switch focus left right editor split",
        run: toggleActivePane,
      },
      {
        id: "view.focusPreview",
        category: "view",
        label: text.focusPreview,
        enabled: showPreview,
        run: () => {
          if (previewRef.current) {
            previewRef.current.focus();
          } else {
            document.querySelector<HTMLElement>(".markdown-preview")?.focus();
          }
        },
      },
      ...FOLD_PALETTE_COMMANDS.map(
        ({ id, editorCommand, textKey, shortcut, keywords }) => ({
          id,
          category: "view" as const,
          label: text[textKey],
          shortcut,
          keywords,
          enabled: Boolean(activeTab) && effectivePreviewMode !== "previewOnly",
          run: () => {
            editorPaneRef.current?.runCommand(editorCommand);
          },
        }),
      ),
      {
        id: "view.focusDivider",
        category: "view",
        label: text.focusSplitDivider,
        enabled: effectivePreviewMode === "split",
        run: () => {
          document.querySelector<HTMLElement>(".pane-divider")?.focus();
        },
      },
      {
        id: "view.focusNext",
        category: "view",
        label: text.focusNextRegion,
        shortcut: "F6",
        keywords: "cycle next region panel",
        run: () => cycleFocus(1),
      },
      {
        id: "view.focusPrevious",
        category: "view",
        label: text.focusPreviousRegion,
        shortcut: "Shift+F6",
        keywords: "cycle previous region panel",
        run: () => cycleFocus(-1),
      },
      {
        id: "view.zoomIn",
        category: "view",
        label: text.zoomIn,
        shortcut: "Ctrl+=",
        aliases: ["Ctrl++", "Ctrl+Shift++", "Ctrl+Shift+="],
        run: () => changeZoom(ZOOM_STEP),
      },
      {
        id: "view.zoomOut",
        category: "view",
        label: text.zoomOut,
        shortcut: "Ctrl+-",
        aliases: ["Ctrl+Shift+_"],
        run: () => changeZoom(-ZOOM_STEP),
      },
      {
        id: "view.resetZoom",
        category: "view",
        label: text.resetZoom,
        shortcut: "Ctrl+0",
        run: () => setZoomLevel(1),
      },
      {
        id: "tools.settings",
        category: "tools",
        label: text.settings,
        shortcut: "Ctrl+,",
        run: () => {
          closeApplicationMenu();
          closeTabList();
          setSettingsOpen(true);
        },
      },
      {
        id: "tools.openSettingsJson",
        category: "tools",
        label: text.openSettingsJson,
        run: () => void openSettingsFile(),
      },
      {
        id: "window.systemMenu",
        category: "window",
        label: text.openWindowMenu,
        shortcut: "Alt+Space",
        enabled: isTauriRuntime,
        keywords: "move resize system menu",
        run: openWindowMenuFromKeyboard,
      },
      {
        id: "window.minimize",
        category: "window",
        label: text.minimizeWindow,
        enabled: isTauriRuntime,
        run: minimizeAppWindow,
      },
      {
        id: "window.maximize",
        category: "window",
        label: windowMaximized ? text.restoreWindow : text.maximizeWindow,
        enabled: isTauriRuntime,
        run: toggleAppWindowMaximized,
      },
      {
        id: "window.close",
        category: "window",
        label: text.closeWindow,
        enabled: isTauriRuntime,
        run: closeApp,
      },
      {
        id: "help.about",
        category: "help",
        label: text.about,
        run: () => {
          closeApplicationMenu();
          setAboutOpen(true);
        },
      },
    ];
    return commands;
  }, [
    activeTab,
    activeTabPinned,
    activeTabReadOnly,
    activePaneTabs,
    activePaneClosableOtherTabIds,
    activePaneClosableRightTabIds,
    activePaneClosableSavedTabIds,
    beginTabRename,
    canMoveActiveTabLeft,
    canMoveActiveTabRight,
    canCloneActiveTabToOtherPane,
    canMoveActiveTabToOtherPane,
    changeZoom,
    cloneSelectedTabToOtherView,
    closeApp,
    closeApplicationMenu,
    closeTabList,
    closeTab,
    createNewTab,
    cycleFocus,
    editorSettings.lineNumbers,
    editorSettings.wordWrap,
    editorPaneRef,
    effectivePreviewMode,
    minimizeAppWindow,
    moveActiveTab,
    moveSelectedTabToOtherView,
    openFilePicker,
    openSettingsFile,
    openTabListFromKeyboard,
    openWindowMenuFromKeyboard,
    previewable,
    panes,
    requestCloseTabs,
    saveAllTabs,
    saveTab,
    showError,
    showPreview,
    stepActiveTab,
    syncTabWithDisk,
    tabs,
    text,
    themeMode,
    toggleAppWindowMaximized,
    toggleActivePane,
    toggleLineNumbers,
    toggleThemeMode,
    toggleWordWrap,
    windowMaximized,
  ]);
  const paletteCommands: AppCommand[] = [
    ...appCommands,
    ...editorMenuItems.map(({ command, label, shortcut }) => ({
      id: `edit.${command}`,
      category: "edit" as const,
      label,
      shortcut,
      enabled:
        Boolean(activeTab) &&
        effectivePreviewMode !== "previewOnly" &&
        !(activeTabReadOnly && READ_ONLY_BLOCKED_EDITOR_COMMANDS.has(command)),
      run: () => {
        editorPaneRef.current?.runCommand(command);
      },
    })),
  ];
  const blockingOverlayOpen =
    menuOpen ||
    contextMenu !== null ||
    tabListOpen ||
    settingsOpen ||
    aboutOpen ||
    commandPaletteOpen ||
    pendingCloseTabIds.length > 0 ||
    pendingExternalReload !== null ||
    renamingTabId !== null;

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (blockingOverlayOpen || event.isComposing || event.keyCode === 229) {
        return;
      }
      const target = event.target;
      const editorFocused =
        target instanceof Element && Boolean(target.closest(".cm-content"));
      const editableFocused =
        target instanceof HTMLElement &&
        !editorFocused &&
        Boolean(
          target.closest("input, textarea, select, [contenteditable='true']"),
        );
      if (
        !editorFocused &&
        !event.altKey &&
        !event.shiftKey &&
        (event.ctrlKey || event.metaKey) &&
        (event.key.toLowerCase() === "f" || event.key.toLowerCase() === "g")
      ) {
        event.preventDefault();
        event.stopPropagation();
        return;
      }
      if (
        editableFocused &&
        !event.ctrlKey &&
        !event.metaKey &&
        !event.altKey
      ) {
        return;
      }

      if (
        event.altKey &&
        !event.ctrlKey &&
        !event.metaKey &&
        !event.shiftKey &&
        /^Digit[1-9]$/.test(event.code)
      ) {
        const digit = event.code.slice(5);
        const pane =
          getPane(panesRef.current, activePaneIdRef.current) ??
          panesRef.current[0];
        const index = tabIndexForShortcut(digit, pane?.tabIds.length ?? 0);
        if (index !== null) {
          event.preventDefault();
          event.stopPropagation();
          selectTabByIndex(index);
          return;
        }
      }

      if (
        !event.altKey &&
        !event.shiftKey &&
        (event.ctrlKey || event.metaKey) &&
        event.key.toLowerCase() === "w"
      ) {
        const pane = getPane(panesRef.current, activePaneIdRef.current);
        const tabId = activeTabIdRef.current;
        if (pane && tabId && isTabPinned(pane, tabId)) {
          event.preventDefault();
          event.stopPropagation();
          closeTab(pane.id, tabId);
          return;
        }
      }

      const matched = appCommands.find(
        (command) =>
          command.enabled !== false &&
          command.shortcut !== undefined &&
          [command.shortcut, ...(command.aliases ?? [])].some((shortcut) =>
            matchesShortcut(event, shortcut),
          ),
      );
      if (!matched) {
        return;
      }
      event.preventDefault();
      event.stopPropagation();
      void matched.run();
    };
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [appCommands, blockingOverlayOpen, closeTab, selectTabByIndex]);

  const handleMenuKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (event.nativeEvent.isComposing || event.nativeEvent.keyCode === 229) {
      return;
    }
    const active =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
    if (!active) {
      return;
    }
    if (event.key === "F10" && event.currentTarget.id === "application-menu") {
      event.preventDefault();
      event.stopPropagation();
      closeApplicationMenu();
      window.requestAnimationFrame(() => menuButtonRef.current?.focus());
      return;
    }
    const scope = active.closest<HTMLElement>("[role='menu']");
    if (!scope || !event.currentTarget.contains(scope)) {
      return;
    }
    const items = Array.from(
      scope.querySelectorAll<HTMLButtonElement>("[role='menuitem']"),
    ).filter(
      (item) =>
        item.closest("[role='menu']") === scope &&
        !item.disabled &&
        item.getClientRects().length > 0,
    );
    const current = items.indexOf(active as HTMLButtonElement);

    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      event.stopPropagation();
      const next = nextEnabledIndex(
        current,
        event.key === "ArrowDown" ? 1 : -1,
        items.map((item) => ({ disabled: item.disabled })),
      );
      if (next >= 0) {
        items[next].focus();
      }
    } else if (event.key === "Home" || event.key === "End") {
      event.preventDefault();
      event.stopPropagation();
      const next = nextEnabledIndex(
        -1,
        event.key === "Home" ? 1 : -1,
        items.map((item) => ({ disabled: item.disabled })),
      );
      if (next >= 0) {
        items[next].focus();
      }
    } else if (
      event.key === "ArrowRight" &&
      active.getAttribute("aria-haspopup") === "menu"
    ) {
      event.preventDefault();
      event.stopPropagation();
      if (active.getAttribute("aria-expanded") !== "true") {
        active.click();
      }
      window.requestAnimationFrame(() => {
        const submenu = active.parentElement?.querySelector<HTMLElement>(
          ":scope > .app-submenu, :scope > .recent-files-menu",
        );
        const first = submenu
          ? Array.from(
              submenu.querySelectorAll<HTMLButtonElement>(
                "[role='menuitem']:not([disabled])",
              ),
            ).find(
              (item) =>
                item.closest("[role='menu']") === submenu &&
                item.getClientRects().length > 0,
            )
          : null;
        first?.focus();
      });
    } else if (event.key === "ArrowLeft" && active.closest(".app-submenu")) {
      event.preventDefault();
      event.stopPropagation();
      const submenu = active.closest<HTMLElement>(".app-submenu");
      const trigger = submenu?.parentElement?.querySelector<HTMLButtonElement>(
        ":scope > .menu-parent-trigger",
      );
      trigger?.click();
      window.requestAnimationFrame(() => trigger?.focus());
    }
  };

  const handleTabKeyDown = (
    event: React.KeyboardEvent<HTMLDivElement>,
    tabIndex: number,
    paneId: PaneId,
  ) => {
    if (
      event.nativeEvent.isComposing ||
      event.nativeEvent.keyCode === 229 ||
      (event.target instanceof Element &&
        event.target.closest(".tab-rename-input"))
    ) {
      return;
    }
    const reorderDirection = tabReorderDirection({
      key: event.key,
      code: event.code,
      ctrlKey: event.ctrlKey,
      metaKey: event.metaKey,
      altKey: event.altKey,
      shiftKey: event.shiftKey,
      isComposing: event.nativeEvent.isComposing,
      keyCode: event.nativeEvent.keyCode,
    });
    if (reorderDirection !== null) {
      event.preventDefault();
      event.stopPropagation();
      const paneTabIds = getPane(panesRef.current, paneId)?.tabIds ?? [];
      const count = paneTabIds.length;
      const targetIndex = tabIndex + reorderDirection;
      if (targetIndex < 0 || targetIndex >= count) {
        return;
      }
      const tabId = paneTabIds[tabIndex];
      if (tabId) {
        setActivePaneId(paneId);
        setPanes((current) =>
          movePaneTabByOffset(current, paneId, tabId, reorderDirection),
        );
        restoreTabFocus(tabId, paneId);
      }
      return;
    }
    if (event.key === "F2") {
      event.preventDefault();
      event.stopPropagation();
      const pane = getPane(panesRef.current, paneId);
      const tabId = pane?.tabIds[tabIndex];
      if (
        tabId &&
        pane &&
        !isTabPinned(pane, tabId) &&
        !isTabReadOnly(pane, tabId)
      ) {
        beginTabRename(tabId, paneId);
      }
      return;
    }
    if (
      event.key === "ContextMenu" ||
      (event.shiftKey && event.key === "F10")
    ) {
      event.preventDefault();
      event.stopPropagation();
      const tabId = getPane(panesRef.current, paneId)?.tabIds[tabIndex];
      if (tabId) {
        openTabContextMenuForElement(paneId, tabId, event.currentTarget);
      }
      return;
    }
    const count = getPane(panesRef.current, paneId)?.tabIds.length ?? 0;
    let nextIndex: number | null = null;
    if (event.key === "ArrowRight") {
      nextIndex = (tabIndex + 1) % count;
    } else if (event.key === "ArrowLeft") {
      nextIndex = (tabIndex - 1 + count) % count;
    } else if (event.key === "Home") {
      nextIndex = 0;
    } else if (event.key === "End") {
      nextIndex = count - 1;
    } else if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      event.stopPropagation();
      setActivePaneId(paneId);
      selectTabByIndex(tabIndex, true);
      return;
    }
    if (nextIndex !== null) {
      event.preventDefault();
      event.stopPropagation();
      setActivePaneId(paneId);
      selectTabByIndex(nextIndex, true);
    }
  };

  const moveTabListFocus = (direction: 1 | -1, edge?: "first" | "last") => {
    const items = Array.from(
      tabListItemsRef.current?.querySelectorAll<HTMLButtonElement>(
        ".tab-list-item",
      ) ?? [],
    );
    if (items.length === 0) {
      return;
    }
    const current = items.indexOf(document.activeElement as HTMLButtonElement);
    const next =
      edge === "first"
        ? 0
        : edge === "last"
          ? items.length - 1
          : current < 0
            ? direction > 0
              ? 0
              : items.length - 1
            : (current + direction + items.length) % items.length;
    items[next]?.focus();
  };

  const handleTabListReorder = (event: React.KeyboardEvent) => {
    const direction = tabReorderDirection(
      {
        key: event.key,
        code: event.code,
        ctrlKey: event.ctrlKey,
        metaKey: event.metaKey,
        altKey: event.altKey,
        shiftKey: event.shiftKey,
        isComposing: event.nativeEvent.isComposing,
        keyCode: event.nativeEvent.keyCode,
      },
      "vertical",
    );
    if (direction === null) {
      return false;
    }

    event.preventDefault();
    event.stopPropagation();
    const focusedItem =
      event.target instanceof Element
        ? event.target.closest<HTMLElement>(".tab-list-item[data-tab-id]")
        : null;
    const focusedTabId = focusedItem?.dataset.tabId;
    const tabId = focusedTabId ?? activeTabIdRef.current;
    if (!tabId) {
      return true;
    }
    const current = getPane(panesRef.current, tabListPaneId)?.tabIds ?? [];
    const index = current.indexOf(tabId);
    const targetIndex = index + direction;
    if (index < 0 || targetIndex < 0 || targetIndex >= current.length) {
      return true;
    }

    moveTabByDirection(tabId, direction, tabListPaneId);
    window.requestAnimationFrame(() => {
      if (focusedTabId) {
        const target = Array.from(
          tabListItemsRef.current?.querySelectorAll<HTMLElement>(
            ".tab-list-item[data-tab-id]",
          ) ?? [],
        ).find((element) => element.dataset.tabId === focusedTabId);
        target?.focus();
      } else {
        tabListInputRef.current?.focus();
      }
    });
    return true;
  };

  const renderPaneTabBar = (pane: EditorPaneState) => {
    const paneScroll = tabScrollStates[pane.id];
    const paneTabs = pane.tabIds
      .map((tabId) => tabs.find((tab) => tab.id === tabId))
      .filter((tab): tab is EditorTab => Boolean(tab));

    return (
      <>
        <button
          className="tab-scroll-button tab-scroll-left"
          type="button"
          data-tab-list-trigger
          hidden={!paneScroll.hasOverflow}
          aria-disabled={!paneScroll.canScrollLeft}
          onClick={() => {
            closeTabList();
            if (paneScroll.canScrollLeft) {
              scrollTabStrip(-1, pane.id);
            }
          }}
          onContextMenu={(event) => {
            event.preventDefault();
            event.stopPropagation();
            openTabListAt(
              event.clientX,
              event.clientY + 4,
              event.currentTarget,
            );
          }}
          data-tooltip={text.scrollTabsLeft}
          aria-label={text.scrollTabsLeft}
        >
          <ChevronLeft size={16} strokeWidth={1.8} />
        </button>

        <nav
          className="tab-strip"
          role="tablist"
          aria-orientation="horizontal"
          aria-label={text.openFiles}
          ref={(element) => {
            tabStripRefs.current[pane.id] = element;
          }}
          onScroll={() => updateTabScrollState(pane.id)}
          onContextMenu={openWindowSystemMenu}
        >
          {paneTabs.map((tab, tabIndex) => {
            const isActiveTab = tab.id === pane.activeTabId;
            const isPinned = isTabPinned(pane, tab.id);
            const isReadOnly = isTabReadOnly(pane, tab.id);
            const isRenaming =
              !isPinned &&
              !isReadOnly &&
              renamingTabId === tab.id &&
              renamingPaneId === pane.id;
            const isDragging =
              draggedTabId === tab.id && draggedPaneId === pane.id;
            const dropEdge =
              tabDropTarget?.paneId === pane.id &&
              tabDropTarget.tabId === tab.id &&
              !isDragging
                ? tabDropTarget.edge
                : null;
            const tabName = displayPath(tab.path) || tab.name;
            const stateLabels = [
              isPinned ? text.pinned : null,
              isReadOnly ? text.readOnly : null,
            ].filter((label): label is string => Boolean(label));
            const tabAriaLabel =
              stateLabels.length > 0
                ? `${tabName} (${stateLabels.join(", ")})`
                : tabName;
            const tabTooltip = isPinned
              ? `${tabName} | ${text.pinned}${
                  isReadOnly ? ` | ${text.readOnly}` : ""
                } (${text.dragToReorder})`
              : `${tabName}${
                  isReadOnly ? ` | ${text.readOnly}` : ""
                } (${text.dragToReorder}; ${text.middleClickToClose})`;
            return (
              <div
                key={`${pane.id}:${tab.id}`}
                data-tab-id={tab.id}
                data-pane-id={pane.id}
                role="tab"
                aria-selected={isActiveTab}
                aria-label={tabAriaLabel}
                aria-keyshortcuts={
                  isPinned || isReadOnly
                    ? "Shift+F10 Control+ArrowLeft Control+ArrowRight"
                    : "F2 Shift+F10 Control+ArrowLeft Control+ArrowRight"
                }
                tabIndex={isRenaming ? -1 : isActiveTab ? 0 : -1}
                className={`tab ${isActiveTab ? "is-active" : ""} ${
                  isPinned ? "is-pinned" : ""
                } ${isReadOnly ? "is-read-only" : ""} ${
                  isDragging ? "is-dragging" : ""
                } ${dropEdge ? `drop-${dropEdge}` : ""}`}
                onPointerDown={(event) => {
                  if (event.button !== 0 || isRenaming) {
                    return;
                  }
                  const target = event.target;
                  if (
                    target instanceof Element &&
                    target.closest(".tab-close, .tab-rename-input")
                  ) {
                    return;
                  }
                  tabPointerDragRef.current = {
                    pointerId: event.pointerId,
                    sourceId: tab.id,
                    paneId: pane.id,
                    startX: event.clientX,
                    startY: event.clientY,
                    dragging: false,
                  };
                }}
                onClick={(event) => {
                  if (suppressTabClickRef.current) {
                    event.preventDefault();
                    event.stopPropagation();
                    return;
                  }
                  const wasActive =
                    activePaneIdRef.current === pane.id &&
                    tab.id === activeTabIdRef.current;
                  preserveTabFocusOnEditorMountRef.current = false;
                  setActivePaneId(pane.id);
                  setActiveTabId(tab.id, pane.id);
                  if (wasActive) {
                    editorPaneRefs.current[pane.id]?.focus();
                  }
                }}
                onAuxClick={(event) => {
                  if (event.button === 1) {
                    event.preventDefault();
                    event.stopPropagation();
                    closeTab(pane.id, tab.id);
                  }
                }}
                onMouseDown={(event) => {
                  if (event.button === 1) {
                    event.preventDefault();
                  }
                }}
                onKeyDown={(event) =>
                  handleTabKeyDown(event, tabIndex, pane.id)
                }
                data-tooltip={tabTooltip}
              >
                {isPinned ? (
                  <span className="tab-monogram" aria-hidden="true">
                    {tabMonogram(tab.name)}
                  </span>
                ) : (
                  <FileText
                    className="tab-file-icon"
                    size={14}
                    strokeWidth={1.7}
                  />
                )}
                {!isPinned ? (
                  isRenaming ? (
                    <input
                      className="tab-rename-input"
                      value={renameDraft}
                      aria-label={`${text.rename} ${tab.name}`}
                      autoFocus
                      onChange={(event) => setRenameDraft(event.target.value)}
                      onClick={(event) => event.stopPropagation()}
                      onBlur={() => void commitTabRename(tab.id)}
                      onKeyDown={(event) => {
                        if (event.key === "Enter") {
                          event.preventDefault();
                          event.stopPropagation();
                          void commitTabRename(tab.id, true);
                        } else if (event.key === "Escape") {
                          event.preventDefault();
                          event.stopPropagation();
                          cancelTabRename();
                          restoreTabFocus(tab.id, pane.id);
                        }
                      }}
                    />
                  ) : (
                    <span
                      className="tab-name"
                      onDoubleClick={(event) => {
                        if (isReadOnly) {
                          return;
                        }
                        event.stopPropagation();
                        setActivePaneId(pane.id);
                        beginTabRename(tab.id, pane.id);
                      }}
                    >
                      {tab.name}
                    </span>
                  )
                ) : null}
                {isReadOnly && !isPinned ? (
                  <Lock
                    className="tab-readonly-icon"
                    size={12}
                    strokeWidth={1.9}
                    aria-hidden="true"
                  />
                ) : null}
                {isDirty(tab) ? (
                  <span className="tab-dirty-indicator" aria-hidden="true" />
                ) : null}
                {isPinned && isReadOnly ? (
                  <span className="tab-readonly-badge" aria-hidden="true">
                    <Lock size={10} strokeWidth={2.1} />
                  </span>
                ) : null}
                {!isPinned ? (
                  <button
                    type="button"
                    className="tab-close"
                    tabIndex={-1}
                    aria-label={`${text.closeTab} ${tab.name}`}
                    onClick={(event) => {
                      event.stopPropagation();
                      closeTab(pane.id, tab.id);
                      window.requestAnimationFrame(() => {
                        if (
                          document.querySelector(
                            '[role="dialog"][aria-modal="true"]',
                          )
                        ) {
                          return;
                        }
                        const active = document.activeElement;
                        if (!active || active === document.body) {
                          focusPrimaryRef.current();
                        }
                      });
                    }}
                    onKeyDown={(event) => {
                      if (event.key === "Enter" || event.key === " ") {
                        event.preventDefault();
                        event.stopPropagation();
                        closeTab(pane.id, tab.id);
                      }
                    }}
                  >
                    <X size={13} strokeWidth={2} />
                  </button>
                ) : null}
              </div>
            );
          })}
        </nav>

        <button
          className="tab-scroll-button tab-scroll-right"
          type="button"
          data-tab-list-trigger
          hidden={!paneScroll.hasOverflow}
          aria-disabled={!paneScroll.canScrollRight}
          onClick={() => {
            closeTabList();
            if (paneScroll.canScrollRight) {
              scrollTabStrip(1, pane.id);
            }
          }}
          onContextMenu={(event) => {
            event.preventDefault();
            event.stopPropagation();
            openTabListAt(
              event.clientX,
              event.clientY + 4,
              event.currentTarget,
            );
          }}
          data-tooltip={text.scrollTabsRight}
          aria-label={text.scrollTabsRight}
        >
          <ChevronRight size={16} strokeWidth={1.8} />
        </button>

        <button
          className="tab-list-button"
          type="button"
          data-tab-list-trigger
          hidden={!paneScroll.hasOverflow || paneTabs.length === 0}
          aria-haspopup="dialog"
          aria-expanded={tabListOpen && tabListPaneId === pane.id}
          aria-controls="open-tabs-list"
          data-tooltip={text.openTabsList}
          aria-label={text.openTabsList}
          onClick={(event) => {
            if (tabListOpen && tabListPaneId === pane.id) {
              closeTabList();
              return;
            }
            setActivePaneId(pane.id);
            const rect = event.currentTarget.getBoundingClientRect();
            openTabListAt(
              rect.right - 360,
              rect.bottom + 4,
              event.currentTarget,
            );
          }}
          onContextMenu={(event) => {
            event.preventDefault();
            event.stopPropagation();
            setActivePaneId(pane.id);
            const rect = event.currentTarget.getBoundingClientRect();
            openTabListAt(
              rect.right - 360,
              rect.bottom + 4,
              event.currentTarget,
            );
          }}
        >
          <ChevronDown size={15} strokeWidth={1.8} />
        </button>
      </>
    );
  };

  const renderPane = (pane: EditorPaneState) => {
    const isActivePane = pane.id === activePaneId;
    const paneDocument =
      tabs.find((tab) => tab.id === pane.activeTabId) ?? null;
    const viewState = pane.activeTabId
      ? pane.viewStates[pane.activeTabId]
      : undefined;
    const singlePanePreview =
      panes.length === 1 && paneDocument ? effectivePreviewMode : "off";
    const paneHasPreview = singlePanePreview === "split";
    const panePreviewOnly = singlePanePreview === "previewOnly";
    const paneShowsPreview = singlePanePreview !== "off";
    const paneShowsEditor = !panePreviewOnly;

    return (
      <section
        className={`editor-pane-shell ${isActivePane ? "is-active" : ""}`}
        key={pane.id}
        data-pane-id={pane.id}
        onPointerDown={() => setActivePaneId(pane.id)}
        onFocusCapture={() => setActivePaneId(pane.id)}
      >
        <div
          className={`pane-body ${paneHasPreview ? "has-preview" : ""} ${
            panePreviewOnly ? "is-preview-only" : ""
          }`}
          ref={panes.length === 1 ? paneBodyRef : undefined}
          style={
            {
              "--editor-share": `${splitPercent * 100}%`,
            } as CSSProperties
          }
        >
          {paneDocument ? (
            <>
              {paneShowsEditor ? (
                <section
                  className="editor-pane"
                  data-pane-id={pane.id}
                  aria-label={
                    panes.length > 1 ? `${text.editor} ${pane.id}` : text.editor
                  }
                >
                  <EditorPane
                    key={`${pane.id}:${paneDocument.id}`}
                    ref={(handle) => {
                      editorPaneRefs.current[pane.id] = handle;
                    }}
                    value={paneDocument.content}
                    name={paneDocument.name}
                    themeMode={themeMode}
                    wordWrap={editorSettings.wordWrap}
                    tabSize={editorSettings.tabSize}
                    showLineNumbers={editorSettings.lineNumbers}
                    vimMode={editorSettings.vimMode}
                    vimRelativeLineNumbers={
                      editorSettings.vimRelativeLineNumbers
                    }
                    readOnly={isTabReadOnly(pane, paneDocument.id)}
                    autoFocus={
                      isActivePane && !preserveTabFocusOnEditorMountRef.current
                    }
                    onVimModeChange={
                      isActivePane ? setVimModeLabel : () => undefined
                    }
                    actions={{
                      save: saveActiveTab,
                      quit: quitActiveTab,
                      saveAndQuit: saveAndQuitActiveTab,
                      saveAll: saveAllTabs,
                      quitAll: quitAllTabs,
                      newTab: () => {
                        setActivePaneId(pane.id);
                        createNewTab();
                      },
                      nextTab: () => {
                        setActivePaneId(pane.id);
                        stepActiveTab(1);
                      },
                      previousTab: () => {
                        setActivePaneId(pane.id);
                        stepActiveTab(-1);
                      },
                      openFile: openVimFile,
                      reloadFile: reloadActiveVimFile,
                    }}
                    initialCursor={viewState?.cursor ?? 0}
                    initialScrollTop={viewState?.scrollTop ?? 0}
                    onChange={(content) =>
                      updateTabById(paneDocument.id, (tab) => ({
                        ...tab,
                        content,
                      }))
                    }
                    onCursorChange={(cursor, line, column) =>
                      setPanes((current) =>
                        updatePaneViewState(
                          current,
                          pane.id,
                          paneDocument.id,
                          (state) => ({
                            ...state,
                            cursor,
                            line,
                            column,
                          }),
                        ),
                      )
                    }
                    onContentClick={(_, line) => {
                      if (panes.length === 1) {
                        syncPreviewToEditorClick(line);
                      }
                    }}
                    onScrollChange={(scrollTop) =>
                      setPanes((current) =>
                        updatePaneViewState(
                          current,
                          pane.id,
                          paneDocument.id,
                          (state) => ({ ...state, scrollTop }),
                        ),
                      )
                    }
                  />
                </section>
              ) : null}

              {paneHasPreview ? (
                <div
                  className="pane-divider preview-pane-divider"
                  role="separator"
                  tabIndex={0}
                  aria-label={text.resizeEditorPreview}
                  aria-orientation={compactLayout ? "horizontal" : "vertical"}
                  aria-valuemin={Math.round(MIN_SPLIT * 100)}
                  aria-valuemax={Math.round(MAX_SPLIT * 100)}
                  aria-valuenow={Math.round(splitPercent * 100)}
                  data-tooltip={text.resizeEditorPreviewHelp}
                  onPointerDown={startDividerResize}
                  onPointerMove={moveDivider}
                  onPointerUp={stopDividerResize}
                  onPointerCancel={stopDividerResize}
                  onDoubleClick={() => setSplitPercent(0.5)}
                  onKeyDown={(event) => {
                    const decrease = compactLayout
                      ? event.key === "ArrowUp"
                      : event.key === "ArrowLeft";
                    const increase = compactLayout
                      ? event.key === "ArrowDown"
                      : event.key === "ArrowRight";
                    if (decrease || increase) {
                      event.preventDefault();
                      event.stopPropagation();
                      const step = event.shiftKey ? 0.05 : 0.02;
                      setSplitPercent((current) =>
                        clamp(
                          current + (increase ? step : -step),
                          MIN_SPLIT,
                          MAX_SPLIT,
                        ),
                      );
                    } else if (event.key === "Home") {
                      event.preventDefault();
                      event.stopPropagation();
                      setSplitPercent(0.5);
                    }
                  }}
                />
              ) : null}

              {paneShowsPreview ? (
                <section
                  className="preview-pane"
                  aria-label={text.preview}
                  style={previewThemeStyle as CSSProperties}
                  onContextMenu={(event) => {
                    event.preventDefault();
                    event.stopPropagation();
                    setContextMenu(null);
                  }}
                >
                  <Suspense
                    fallback={
                      <div className="preview-loading">{text.loading}</div>
                    }
                  >
                    <MarkdownPreview
                      ref={previewRef}
                      content={paneDocument.content}
                      label={text.preview}
                      onSourceLineClick={syncEditorToPreviewClick}
                      onEscape={() => editorPaneRefs.current[pane.id]?.focus()}
                      sourcePath={paneDocument.path}
                      themeMode={themeMode}
                    />
                  </Suspense>
                </section>
              ) : null}
            </>
          ) : (
            <section className="empty-state">
              <div className="empty-icon">
                <FileText size={30} strokeWidth={1.35} />
              </div>
              <h1>{text.emptyTitle}</h1>
              <p>{text.emptyDescription}</p>
              <div className="empty-actions">
                <button
                  className="primary-button"
                  onClick={() => void openFilePicker()}
                  aria-keyshortcuts="Control+O"
                >
                  <FolderOpen size={16} />
                  {text.openFile}
                </button>
                <button
                  className="secondary-button"
                  onClick={() => {
                    setActivePaneId(pane.id);
                    createNewTab();
                  }}
                  aria-keyshortcuts="Control+N"
                >
                  <FilePlus2 size={16} />
                  {text.newFile}
                </button>
              </div>
            </section>
          )}
        </div>
      </section>
    );
  };

  const renderWindowDragRegion = (paneId: PaneId) => (
    <div
      className="window-drag-region"
      data-pane-id={paneId}
      aria-hidden="true"
      data-tooltip={text.windowDragHelp}
      onPointerDown={(event) => {
        if (event.button !== 0) {
          return;
        }
        setActivePaneId(paneId);
        windowDragRef.current = {
          pointerId: event.pointerId,
          startX: event.clientX,
          startY: event.clientY,
          started: false,
        };
        event.currentTarget.setPointerCapture(event.pointerId);
      }}
      onPointerMove={(event) => {
        const drag = windowDragRef.current;
        if (
          !drag ||
          drag.pointerId !== event.pointerId ||
          drag.started ||
          Math.hypot(event.clientX - drag.startX, event.clientY - drag.startY) <
            4
        ) {
          return;
        }
        drag.started = true;
        void startWindowDragging().catch((error) => {
          showError(`Could not move window: ${String(error)}`);
        });
      }}
      onPointerUp={(event) => {
        if (windowDragRef.current?.pointerId === event.pointerId) {
          windowDragRef.current = null;
        }
      }}
      onPointerCancel={() => {
        windowDragRef.current = null;
      }}
      onLostPointerCapture={() => {
        windowDragRef.current = null;
      }}
      onDoubleClick={(event) => {
        event.preventDefault();
        event.stopPropagation();
        windowDragRef.current = null;
        setActivePaneId(paneId);
        closeTabList();
        setMenuOpen(false);
        if (windowDragDoubleClickAction(event) === "toggle-maximize") {
          toggleAppWindowMaximized();
        } else {
          createNewTab();
        }
      }}
      onContextMenu={(event) => {
        setActivePaneId(paneId);
        openWindowSystemMenu(event);
      }}
    />
  );

  return (
    <div
      className={`app-shell ${draggedTabId ? "is-tab-dragging" : ""}`}
      data-theme-palette={themePalette}
      data-preview-theme={previewSettings.theme}
      style={
        {
          ...colorThemeStyle,
          "--editor-font-family": editorSettings.fontFamily,
          "--editor-font-size": `${editorSettings.fontSize}px`,
          "--editor-line-height": String(editorSettings.lineHeight),
          "--preview-font-family": previewSettings.fontFamily,
          "--preview-font-size": `${previewSettings.fontSize}px`,
          "--preview-max-width": `${previewSettings.maxWidth}px`,
          "--preview-table-font-size": `${previewSettings.tableFontSize}px`,
          "--preview-code-font-size": `${previewSettings.codeFontSize}px`,
          "--preview-badge-height": `${previewSettings.badgeHeight}px`,
        } as CSSProperties
      }
      onDragOver={(event) => event.preventDefault()}
      onDrop={(event) => void onBrowserDrop(event)}
      onContextMenu={openContextMenu}
    >
      <header
        className={`top-bar ${hasTwoPanes ? "has-editor-panes" : ""}`}
        style={
          {
            "--pane-split": String(paneSplitPercent),
          } as CSSProperties
        }
      >
        <div
          className="menu-anchor"
          ref={menuRef}
          onContextMenu={suppressNativeContextMenu}
        >
          <button
            className="topbar-button"
            type="button"
            ref={menuButtonRef}
            onClick={() => {
              closeTabList();
              if (menuOpen) {
                closeApplicationMenu();
              } else {
                setAppSubmenu(null);
                setMenuOpen(true);
              }
            }}
            data-tooltip={text.menuButton}
            aria-label={text.openApplicationMenu}
            aria-haspopup="menu"
            aria-expanded={menuOpen}
            aria-controls="application-menu"
            aria-keyshortcuts="F10"
          >
            <Menu size={17} strokeWidth={1.8} />
          </button>

          {menuOpen ? (
            <div
              className="app-menu"
              id="application-menu"
              role="menu"
              aria-label={text.applicationMenu}
              onKeyDown={handleMenuKeyDown}
            >
              <div className="menu-parent">
                <button
                  className="menu-item menu-parent-trigger"
                  type="button"
                  role="menuitem"
                  ref={firstMenuItemRef}
                  aria-haspopup="menu"
                  aria-expanded={appSubmenu === "file"}
                  onMouseEnter={() => setAppSubmenu("file")}
                  onClick={() =>
                    setAppSubmenu((current) =>
                      current === "file" ? null : "file",
                    )
                  }
                >
                  <span>{text.file}</span>
                  <ChevronRight
                    aria-hidden="true"
                    className={`menu-chevron ${
                      appSubmenu === "file" ? "is-open" : ""
                    }`}
                    size={14}
                  />
                </button>
                {appSubmenu === "file" ? (
                  <div
                    className="app-submenu file-menu"
                    role="menu"
                    aria-label={text.file}
                  >
                    <button
                      className="menu-item"
                      type="button"
                      role="menuitem"
                      aria-keyshortcuts="Control+O"
                      onClick={() => {
                        closeApplicationMenu();
                        void openFilePicker();
                      }}
                    >
                      <span>{text.openFile}</span>
                      <kbd>Ctrl+O</kbd>
                    </button>
                    <button
                      className="menu-item"
                      type="button"
                      role="menuitem"
                      aria-keyshortcuts="Control+N"
                      onClick={() => {
                        closeApplicationMenu();
                        createNewTab();
                      }}
                    >
                      <span>{text.newFile}</span>
                      <kbd>Ctrl+N</kbd>
                    </button>
                    <div className="menu-parent">
                      <button
                        className="menu-item menu-parent-trigger"
                        type="button"
                        role="menuitem"
                        aria-haspopup="menu"
                        aria-expanded={recentMenuOpen}
                        onMouseEnter={() => setRecentMenuOpen(true)}
                        onClick={() => setRecentMenuOpen((current) => !current)}
                      >
                        <span>{text.recentlyOpened}</span>
                        <ChevronRight
                          aria-hidden="true"
                          className={`menu-chevron ${
                            recentMenuOpen ? "is-open" : ""
                          }`}
                          size={14}
                        />
                      </button>
                      {recentMenuOpen ? (
                        <div
                          className="app-submenu recent-files-menu"
                          role="menu"
                          aria-label={text.recentlyOpened}
                        >
                          {visibleRecentPaths.length > 0 ? (
                            visibleRecentPaths.map((path) => (
                              <button
                                key={path}
                                className="menu-item recent-file-item"
                                type="button"
                                role="menuitem"
                                data-tooltip={displayPath(path)}
                                onClick={() => {
                                  closeApplicationMenu();
                                  void openPaths([path]);
                                }}
                              >
                                <span>{fileName(path)}</span>
                              </button>
                            ))
                          ) : (
                            <button
                              className="menu-item"
                              type="button"
                              role="menuitem"
                              disabled
                            >
                              <span>{text.noRecentFiles}</span>
                            </button>
                          )}
                        </div>
                      ) : null}
                    </div>
                    <button
                      className="menu-item"
                      type="button"
                      role="menuitem"
                      disabled={!activeTab}
                      aria-keyshortcuts="Control+S"
                      onClick={() => {
                        closeApplicationMenu();
                        if (activeTab) {
                          void saveTab(activeTab.id);
                        }
                      }}
                    >
                      <span>{text.save}</span>
                      <kbd>Ctrl+S</kbd>
                    </button>
                    <button
                      className="menu-item"
                      type="button"
                      role="menuitem"
                      disabled={!activeTab}
                      aria-keyshortcuts="Control+Shift+S"
                      onClick={() => {
                        closeApplicationMenu();
                        if (activeTab) {
                          void saveTab(activeTab.id, true);
                        }
                      }}
                    >
                      <span>{text.saveAs}</span>
                      <kbd>Ctrl+Shift+S</kbd>
                    </button>
                    <button
                      className="menu-item"
                      type="button"
                      role="menuitem"
                      disabled={!activeTab || activeTabPinned}
                      aria-keyshortcuts="Control+W"
                      onClick={() => {
                        closeApplicationMenu();
                        const tabId = activeTabIdRef.current;
                        if (tabId) {
                          closeTab(activePaneIdRef.current, tabId);
                        }
                      }}
                    >
                      <span>{text.closeFile}</span>
                      <kbd>Ctrl+W</kbd>
                    </button>
                    <div className="menu-separator" role="separator" />
                    <button
                      className="menu-item"
                      type="button"
                      role="menuitem"
                      aria-keyshortcuts="Alt+F4"
                      onClick={() => {
                        closeApplicationMenu();
                        closeApp();
                      }}
                    >
                      <span>{text.exit}</span>
                      <kbd>Alt+F4</kbd>
                    </button>
                  </div>
                ) : null}
              </div>

              <div className="menu-parent">
                <button
                  className="menu-item menu-parent-trigger"
                  type="button"
                  role="menuitem"
                  aria-haspopup="menu"
                  aria-expanded={appSubmenu === "edit"}
                  onMouseEnter={() => setAppSubmenu("edit")}
                  onClick={() =>
                    setAppSubmenu((current) =>
                      current === "edit" ? null : "edit",
                    )
                  }
                >
                  <span>{text.edit}</span>
                  <ChevronRight
                    aria-hidden="true"
                    className={`menu-chevron ${
                      appSubmenu === "edit" ? "is-open" : ""
                    }`}
                    size={14}
                  />
                </button>
                {appSubmenu === "edit" ? (
                  <div
                    className="app-submenu"
                    role="menu"
                    aria-label={text.edit}
                  >
                    {editorMenuItems.map(({ command, label, shortcut }) => (
                      <button
                        key={command}
                        className="menu-item"
                        type="button"
                        role="menuitem"
                        disabled={
                          !activeTab ||
                          (activeTabReadOnly &&
                            READ_ONLY_BLOCKED_EDITOR_COMMANDS.has(command))
                        }
                        onClick={() => runEditorCommand(command)}
                      >
                        <span>{label}</span>
                        <kbd>{shortcut}</kbd>
                      </button>
                    ))}
                  </div>
                ) : null}
              </div>

              <div className="menu-parent">
                <button
                  className="menu-item menu-parent-trigger"
                  type="button"
                  role="menuitem"
                  aria-haspopup="menu"
                  aria-expanded={appSubmenu === "view"}
                  onMouseEnter={() => setAppSubmenu("view")}
                  onClick={() =>
                    setAppSubmenu((current) =>
                      current === "view" ? null : "view",
                    )
                  }
                >
                  <span>{text.view}</span>
                  <ChevronRight
                    aria-hidden="true"
                    className={`menu-chevron ${
                      appSubmenu === "view" ? "is-open" : ""
                    }`}
                    size={14}
                  />
                </button>
                {appSubmenu === "view" ? (
                  <div
                    className="app-submenu"
                    role="menu"
                    aria-label={text.view}
                  >
                    <button
                      className="menu-item"
                      type="button"
                      role="menuitem"
                      disabled={!hasTwoPanes}
                      aria-keyshortcuts={"Control+\\"}
                      onClick={() => {
                        closeApplicationMenu();
                        toggleActivePane();
                      }}
                    >
                      <span>{text.focusOtherPane}</span>
                      <kbd>{FOCUS_OTHER_PANE_SHORTCUT}</kbd>
                    </button>
                    <button
                      className="menu-item"
                      type="button"
                      role="menuitem"
                      disabled={!canMoveActiveTabToOtherPane}
                      aria-keyshortcuts={"Control+Shift+\\"}
                      onClick={() => {
                        closeApplicationMenu();
                        const tabId = activeTabIdRef.current;
                        if (tabId) {
                          moveSelectedTabToOtherView(
                            activePaneIdRef.current,
                            tabId,
                          );
                        }
                      }}
                    >
                      <span>{text.moveToOtherView}</span>
                      <kbd>{MOVE_TO_OTHER_PANE_SHORTCUT}</kbd>
                    </button>
                    <button
                      className="menu-item"
                      type="button"
                      role="menuitem"
                      disabled={!canCloneActiveTabToOtherPane}
                      aria-keyshortcuts={"Control+Alt+\\"}
                      onClick={() => {
                        closeApplicationMenu();
                        const tabId = activeTabIdRef.current;
                        if (tabId) {
                          cloneSelectedTabToOtherView(
                            activePaneIdRef.current,
                            tabId,
                          );
                        }
                      }}
                    >
                      <span>{text.cloneToOtherView}</span>
                      <kbd>{CLONE_TO_OTHER_PANE_SHORTCUT}</kbd>
                    </button>
                  </div>
                ) : null}
              </div>

              <div className="menu-parent">
                <button
                  className="menu-item menu-parent-trigger"
                  type="button"
                  role="menuitem"
                  aria-haspopup="menu"
                  aria-expanded={appSubmenu === "tools"}
                  onMouseEnter={() => setAppSubmenu("tools")}
                  onClick={() =>
                    setAppSubmenu((current) =>
                      current === "tools" ? null : "tools",
                    )
                  }
                >
                  <span>{text.tools}</span>
                  <ChevronRight
                    aria-hidden="true"
                    className={`menu-chevron ${
                      appSubmenu === "tools" ? "is-open" : ""
                    }`}
                    size={14}
                  />
                </button>
                {appSubmenu === "tools" ? (
                  <div
                    className="app-submenu"
                    role="menu"
                    aria-label={text.tools}
                  >
                    <button
                      className="menu-item"
                      type="button"
                      role="menuitem"
                      aria-keyshortcuts="Control+Shift+L"
                      onClick={() => {
                        closeApplicationMenu();
                        toggleLineNumbers();
                      }}
                    >
                      <span>
                        {editorSettings.lineNumbers
                          ? text.hideLineNumbers
                          : text.showLineNumbers}
                      </span>
                      <kbd>{TOGGLE_LINE_NUMBERS_SHORTCUT}</kbd>
                    </button>
                    <button
                      className="menu-item"
                      type="button"
                      role="menuitem"
                      aria-keyshortcuts="Alt+Z"
                      onClick={() => {
                        closeApplicationMenu();
                        toggleWordWrap();
                      }}
                    >
                      <span>
                        {editorSettings.wordWrap
                          ? text.disableWordWrap
                          : text.enableWordWrap}
                      </span>
                      <kbd>{TOGGLE_WORD_WRAP_SHORTCUT}</kbd>
                    </button>
                    <button
                      className="menu-item"
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        closeApplicationMenu();
                        toggleThemeMode();
                      }}
                    >
                      <span>
                        {themeMode === "dark"
                          ? text.useLightTheme
                          : text.useDarkTheme}
                      </span>
                    </button>
                    <div className="menu-separator" role="separator" />
                    <button
                      className="menu-item"
                      type="button"
                      role="menuitem"
                      aria-keyshortcuts="Control+Comma"
                      onClick={() => {
                        closeApplicationMenu();
                        setSettingsOpen(true);
                      }}
                    >
                      <span>{text.settings}</span>
                      <kbd>Ctrl+,</kbd>
                    </button>
                  </div>
                ) : null}
              </div>

              <button
                className="menu-item"
                type="button"
                role="menuitem"
                onClick={() => {
                  closeApplicationMenu();
                  setAboutOpen(true);
                }}
              >
                <span>{text.about}</span>
              </button>
            </div>
          ) : null}
        </div>

        {hasTwoPanes && panes[0] ? (
          <div className="topbar-pane-tab-group" data-pane-id={panes[0].id}>
            {renderPaneTabBar(panes[0])}
            {renderWindowDragRegion(panes[0].id)}
          </div>
        ) : null}

        {hasTwoPanes ? (
          <div className="topbar-pane-divider" aria-hidden="true" />
        ) : null}

        <div className="topbar-trailing">
          {hasTwoPanes && panes[1] ? (
            <div
              className="topbar-pane-tab-group is-secondary"
              data-pane-id={panes[1].id}
            >
              {renderPaneTabBar(panes[1])}
              {renderWindowDragRegion(panes[1].id)}
            </div>
          ) : !hasTwoPanes && activePane ? (
            <div className="topbar-pane-tab-group" data-pane-id={activePane.id}>
              {renderPaneTabBar(activePane)}
              {renderWindowDragRegion(activePane.id)}
            </div>
          ) : null}

          <div
            className="tab-bar-actions"
            onContextMenu={suppressNativeContextMenu}
          >
            <button
              className="new-tab-button"
              onClick={createNewTab}
              data-tooltip={text.newFile}
              aria-label={text.newFile}
              aria-keyshortcuts="Control+N"
            >
              <FilePlus2 size={15} strokeWidth={1.8} />
            </button>
            {panes.length === 1 ? (
              <button
                className={`preview-button ${showPreview ? "is-active" : ""}`}
                disabled={!previewable}
                onClick={() =>
                  setPreviewMode((current) => nextPreviewMode(current))
                }
                data-tooltip={previewModeTooltip}
                aria-label={previewModeTooltip}
                aria-keyshortcuts="Control+Shift+M"
              >
                {effectivePreviewMode === "previewOnly" ? (
                  <Square size={17} strokeWidth={1.8} />
                ) : effectivePreviewMode === "split" ? (
                  <Columns2 size={17} strokeWidth={1.8} />
                ) : (
                  <EyeOff size={17} strokeWidth={1.8} />
                )}
              </button>
            ) : null}
          </div>

          <div
            className="window-controls"
            aria-label="Window controls"
            onContextMenu={suppressNativeContextMenu}
          >
            <button
              className="window-control-button"
              type="button"
              onClick={minimizeAppWindow}
              data-tooltip={text.minimize}
              aria-label={text.minimizeWindow}
            >
              <Minus size={14} strokeWidth={1.7} />
            </button>
            <button
              className={`window-control-button ${snapOverlayHovered ? "is-snap-hover" : ""}`}
              type="button"
              ref={maximizeButtonRef}
              onClick={toggleAppWindowMaximized}
              data-tooltip={windowMaximized ? text.restore : text.maximize}
              aria-label={
                windowMaximized ? text.restoreWindow : text.maximizeWindow
              }
            >
              {windowMaximized ? (
                <RestoreIcon size={12} strokeWidth={1.7} />
              ) : (
                <Square size={12} strokeWidth={1.7} />
              )}
            </button>
            <button
              className="window-control-button window-close-button"
              type="button"
              onClick={closeApp}
              data-tooltip={text.close}
              aria-label={text.closeWindow}
            >
              <X size={14} strokeWidth={1.8} />
            </button>
          </div>
        </div>
      </header>

      <main
        className={`workspace ${
          hasTwoPanes ? "has-editor-panes" : ""
        } ${isResizing || isPaneResizing ? "is-resizing" : ""}`}
        ref={workspaceRef}
        style={
          {
            "--pane-split": String(paneSplitPercent),
          } as CSSProperties
        }
      >
        {renderPane(panes[0])}
        {panes.length > 1 ? (
          <div
            className="pane-divider editor-pane-divider"
            role="separator"
            tabIndex={0}
            aria-label={text.resizeEditorPanes}
            aria-orientation="vertical"
            aria-valuemin={Math.round(MIN_SPLIT * 100)}
            aria-valuemax={Math.round(MAX_SPLIT * 100)}
            aria-valuenow={Math.round(paneSplitPercent * 100)}
            data-tooltip={text.resizeEditorPanesHelp}
            onPointerDown={startPaneDividerResize}
            onPointerMove={movePaneDivider}
            onPointerUp={stopPaneDividerResize}
            onPointerCancel={stopPaneDividerResize}
            onDoubleClick={() => setPaneSplitPercent(0.5)}
            onKeyDown={(event) => {
              if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
                event.preventDefault();
                event.stopPropagation();
                const step = event.shiftKey ? 0.05 : 0.02;
                setPaneSplitPercent((current) =>
                  clamp(
                    current + (event.key === "ArrowRight" ? step : -step),
                    MIN_SPLIT,
                    MAX_SPLIT,
                  ),
                );
              } else if (event.key === "Home") {
                event.preventDefault();
                event.stopPropagation();
                setPaneSplitPercent(0.5);
              }
            }}
          />
        ) : null}
        {panes[1] ? renderPane(panes[1]) : null}
      </main>

      <footer className="status-bar" onContextMenu={suppressNativeContextMenu}>
        <div
          className="status-path"
          data-tooltip={displayPath(activeTab?.path) || undefined}
        >
          {displayPath(activeTab?.path) || (activeTab ? text.notSavedYet : "")}
        </div>
        <div className="status-meta">
          {activeTab ? (
            <>
              <span>{languageLabel(activeTab.name)}</span>
              {activeTabReadOnly ? (
                <span className="status-readonly">{text.readOnly}</span>
              ) : null}
              {editorSettings.vimMode && !activeTabReadOnly ? (
                <span className="status-vim-mode" aria-live="polite">
                  {vimModeLabel}
                </span>
              ) : null}
              <span>
                {text.line} {lineColumn.line}, {text.column} {lineColumn.column}
              </span>
              <span>{activeTab.encoding || "UTF-8"}</span>
              <span>{Math.round(zoomLevel * 100)}%</span>
            </>
          ) : null}
        </div>
      </footer>

      {tabListOpen ? (
        <section
          className="tab-list-menu"
          id="open-tabs-list"
          ref={tabListRef}
          role="dialog"
          aria-label={text.openTabsList}
          style={{ left: tabListPosition.x, top: tabListPosition.y }}
        >
          <header className="tab-list-header">
            <span>{text.openTabsList}</span>
            <span className="tab-list-count">
              {getPane(panes, tabListPaneId)?.tabIds.length ?? 0}
            </span>
          </header>
          <div className="tab-list-search">
            <Search size={14} strokeWidth={1.8} aria-hidden="true" />
            <input
              ref={tabListInputRef}
              type="search"
              value={tabListQuery}
              placeholder={text.searchOpenTabs}
              aria-label={text.searchOpenTabs}
              aria-keyshortcuts="Control+ArrowUp Control+ArrowDown"
              onChange={(event) => setTabListQuery(event.target.value)}
              onKeyDown={(event) => {
                if (handleTabListReorder(event)) {
                  return;
                }
                if (
                  event.nativeEvent.isComposing ||
                  event.nativeEvent.keyCode === 229
                ) {
                  return;
                }
                if (event.key === "Enter" && filteredTabList[0]) {
                  event.preventDefault();
                  selectTabFromList(filteredTabList[0].id);
                } else if (event.key === "ArrowDown") {
                  event.preventDefault();
                  moveTabListFocus(1, "first");
                } else if (event.key === "ArrowUp") {
                  event.preventDefault();
                  moveTabListFocus(-1, "last");
                }
              }}
            />
          </div>
          <div
            className="tab-list-items"
            ref={tabListItemsRef}
            role="listbox"
            aria-label={text.openFiles}
          >
            {filteredTabList.length > 0 ? (
              filteredTabList.map((tab) => {
                const listPane = getPane(panes, tabListPaneId);
                const isPinned = isTabPinned(listPane, tab.id);
                const isReadOnly = isTabReadOnly(listPane, tab.id);
                const stateLabels = [
                  isPinned ? text.pinned : null,
                  isReadOnly ? text.readOnly : null,
                ].filter((label): label is string => Boolean(label));
                const tabName = displayPath(tab.path) || tab.name;
                const tabListAriaLabel =
                  stateLabels.length > 0
                    ? `${tab.name} (${stateLabels.join(", ")})`
                    : tab.name;
                const tabListTooltip =
                  stateLabels.length > 0
                    ? `${tabName} | ${stateLabels.join(" | ")}`
                    : tabName;
                const isActive =
                  tabListPaneId === activePaneId && tab.id === activeTabId;
                return (
                  <button
                    key={tab.id}
                    data-tab-id={tab.id}
                    className={`tab-list-item ${
                      isActive ? "is-active" : ""
                    } ${isPinned ? "is-pinned" : ""} ${
                      isReadOnly ? "is-read-only" : ""
                    }`}
                    type="button"
                    role="option"
                    aria-selected={isActive}
                    aria-label={tabListAriaLabel}
                    aria-keyshortcuts="Control+ArrowUp Control+ArrowDown"
                    data-tooltip={tabListTooltip}
                    onClick={() => selectTabFromList(tab.id)}
                    onAuxClick={(event) => {
                      if (event.button === 1) {
                        event.preventDefault();
                        event.stopPropagation();
                        closeTab(tabListPaneId, tab.id);
                      }
                    }}
                    onMouseDown={(event) => {
                      if (event.button === 1) {
                        event.preventDefault();
                      }
                    }}
                    onKeyDown={(event) => {
                      if (handleTabListReorder(event)) {
                        return;
                      }
                      if (
                        event.key === " " &&
                        !event.ctrlKey &&
                        !event.metaKey &&
                        !event.altKey &&
                        !event.shiftKey &&
                        !event.nativeEvent.isComposing &&
                        event.nativeEvent.keyCode !== 229
                      ) {
                        event.preventDefault();
                        event.stopPropagation();
                        setActivePaneId(tabListPaneId);
                        setActiveTabId(tab.id, tabListPaneId);
                        return;
                      }
                      if (event.key === "ArrowDown") {
                        event.preventDefault();
                        event.stopPropagation();
                        moveTabListFocus(1);
                      } else if (event.key === "ArrowUp") {
                        event.preventDefault();
                        event.stopPropagation();
                        const items = Array.from(
                          tabListItemsRef.current?.querySelectorAll<HTMLButtonElement>(
                            ".tab-list-item",
                          ) ?? [],
                        );
                        if (items[0] === event.currentTarget) {
                          tabListInputRef.current?.focus();
                        } else {
                          moveTabListFocus(-1);
                        }
                      } else if (event.key === "Home") {
                        event.preventDefault();
                        moveTabListFocus(1, "first");
                      } else if (event.key === "End") {
                        event.preventDefault();
                        moveTabListFocus(-1, "last");
                      }
                    }}
                    onKeyUp={(event) => {
                      if (
                        event.key === " " &&
                        !event.nativeEvent.isComposing &&
                        event.nativeEvent.keyCode !== 229
                      ) {
                        event.preventDefault();
                        event.stopPropagation();
                      }
                    }}
                  >
                    <FileText
                      className="tab-list-file-icon"
                      size={16}
                      strokeWidth={1.6}
                    />
                    <span className="tab-list-copy">
                      <span className="tab-list-name">
                        <span className="tab-list-name-text">{tab.name}</span>
                        {isPinned ? (
                          <Pin
                            className="tab-list-state-icon tab-list-pin-icon"
                            size={12}
                            strokeWidth={1.9}
                            aria-hidden="true"
                          />
                        ) : null}
                        {isReadOnly ? (
                          <Lock
                            className="tab-list-state-icon tab-list-lock-icon"
                            size={12}
                            strokeWidth={1.9}
                            aria-hidden="true"
                          />
                        ) : null}
                        {isDirty(tab) ? (
                          <span
                            className="tab-list-dirty-dot"
                            aria-hidden="true"
                          />
                        ) : null}
                      </span>
                      <span className="tab-list-path">
                        {stateLabels.length > 0 ? (
                          <span className="tab-list-state-text">
                            {stateLabels.join(" · ")} ·{" "}
                          </span>
                        ) : null}
                        {displayPath(tab.path) || text.notSavedYet}
                      </span>
                    </span>
                  </button>
                );
              })
            ) : (
              <div className="tab-list-empty">{text.noMatchingTabs}</div>
            )}
          </div>
        </section>
      ) : null}

      {contextMenu ? (
        <div
          className="context-menu tab-context-menu"
          ref={contextMenuRef}
          role="menu"
          aria-label={text.tabActions}
          style={{ left: contextMenu.x, top: contextMenu.y }}
          onContextMenu={(event) => event.preventDefault()}
          onKeyDown={handleMenuKeyDown}
        >
          <button
            className="context-menu-item"
            type="button"
            role="menuitem"
            ref={firstTabContextMenuItemRef}
            disabled={!contextMenuTab || contextMenuTabPinned}
            onClick={() =>
              onTabContextAction("close", contextMenu.paneId, contextMenu.tabId)
            }
          >
            <span>{text.closeTab}</span>
            <kbd>Ctrl+W</kbd>
          </button>
          <button
            className="context-menu-item"
            type="button"
            role="menuitem"
            disabled={contextMenuOtherClosableIds.length === 0}
            onClick={() =>
              onTabContextAction(
                "close-others",
                contextMenu.paneId,
                contextMenu.tabId,
              )
            }
          >
            <span>{text.closeOtherTabs}</span>
          </button>
          <button
            className="context-menu-item"
            type="button"
            role="menuitem"
            disabled={contextMenuRightClosableIds.length === 0}
            onClick={() =>
              onTabContextAction(
                "close-right",
                contextMenu.paneId,
                contextMenu.tabId,
              )
            }
          >
            <span>{text.closeTabsRight}</span>
          </button>
          <button
            className="context-menu-item"
            type="button"
            role="menuitem"
            disabled={contextMenuSavedClosableIds.length === 0}
            onClick={() =>
              onTabContextAction(
                "close-saved",
                contextMenu.paneId,
                contextMenu.tabId,
              )
            }
          >
            <span>{text.closeSavedTabs}</span>
          </button>
          <div className="context-menu-separator" role="separator" />
          <button
            className="context-menu-item"
            type="button"
            role="menuitem"
            disabled={!contextMenuTab}
            onClick={() =>
              onTabContextAction(
                "toggle-pin",
                contextMenu.paneId,
                contextMenu.tabId,
              )
            }
          >
            <span>{contextMenuTabPinned ? text.unpinTab : text.pinTab}</span>
          </button>
          <button
            className="context-menu-item"
            type="button"
            role="menuitem"
            disabled={!contextMenuTab}
            onClick={() =>
              onTabContextAction(
                "toggle-read-only",
                contextMenu.paneId,
                contextMenu.tabId,
              )
            }
          >
            <span>
              {contextMenuTabReadOnly ? text.disableReadOnly : text.setReadOnly}
            </span>
          </button>
          <div className="context-menu-separator" role="separator" />
          <button
            className="context-menu-item"
            type="button"
            role="menuitem"
            disabled={!contextMenuCanMove}
            onClick={() =>
              onTabContextAction(
                "move-to-other",
                contextMenu.paneId,
                contextMenu.tabId,
              )
            }
          >
            <span>{text.moveToOtherView}</span>
          </button>
          <button
            className="context-menu-item"
            type="button"
            role="menuitem"
            disabled={!contextMenuCanClone}
            onClick={() =>
              onTabContextAction(
                "clone-to-other",
                contextMenu.paneId,
                contextMenu.tabId,
              )
            }
          >
            <span>{text.cloneToOtherView}</span>
          </button>
          <div className="context-menu-separator" role="separator" />
          <button
            className="context-menu-item"
            type="button"
            role="menuitem"
            disabled={!contextMenuTab?.path}
            onClick={() =>
              onTabContextAction(
                "copy-path",
                contextMenu.paneId,
                contextMenu.tabId,
              )
            }
          >
            <span>{text.copyFullPath}</span>
          </button>
          <button
            className="context-menu-item"
            type="button"
            role="menuitem"
            disabled={!contextMenuTab?.path}
            onClick={() =>
              onTabContextAction(
                "open-folder",
                contextMenu.paneId,
                contextMenu.tabId,
              )
            }
          >
            <span>{text.openContainingFolder}</span>
          </button>
          <button
            className="context-menu-item"
            type="button"
            role="menuitem"
            disabled={!contextMenuTab?.path}
            onClick={() =>
              onTabContextAction(
                "reload-disk",
                contextMenu.paneId,
                contextMenu.tabId,
              )
            }
          >
            <span>{text.reloadFromDisk}</span>
            <kbd>F5</kbd>
          </button>
          <div className="context-menu-separator" role="separator" />
          <button
            className="context-menu-item"
            type="button"
            role="menuitem"
            disabled={
              !contextMenuTab || contextMenuTabPinned || contextMenuTabReadOnly
            }
            onClick={() =>
              onTabContextAction(
                "rename",
                contextMenu.paneId,
                contextMenu.tabId,
              )
            }
          >
            <span>{text.rename}</span>
            <kbd>F2</kbd>
          </button>
        </div>
      ) : null}

      {settingsOpen ? (
        <SettingsDialog
          settings={currentSettings}
          language={uiLanguage}
          onClose={() => setSettingsOpen(false)}
          onApply={applyGuiSettings}
          onSave={saveGuiSettingsAndClose}
          onOpenAdvanced={openAdvancedSettings}
          fallbackFocus={focusPrimary}
        />
      ) : null}

      {aboutOpen ? (
        <ModalFocusLayer
          backdropClassName="about-backdrop"
          className="about-window"
          role="dialog"
          labelledBy="about-window-title"
          initialFocusRef={aboutCloseButtonRef}
          onEscape={() => setAboutOpen(false)}
          fallbackFocus={focusPrimary}
        >
          <button
            className="about-close-button dialog-close-button"
            type="button"
            ref={aboutCloseButtonRef}
            onClick={() => setAboutOpen(false)}
            data-tooltip={text.close}
            aria-label={text.close}
          >
            <X size={16} strokeWidth={1.8} />
          </button>
          <div className="about-window-body">
            <div className="about-hero">
              <img
                className="about-app-icon"
                src={appIcon}
                alt=""
                draggable={false}
              />
              <div className="about-identity">
                <span className="about-eyebrow">{text.aboutTitle}</span>
                <h2 id="about-window-title">Simple Editor</h2>
                <div className="about-release">
                  <span>v{__APP_VERSION__}</span>
                  <span className="about-edition">{text.desktopApp}</span>
                </div>
              </div>
            </div>
            <div className="about-accent-line" aria-hidden="true" />
            <p className="about-description">{text.aboutDescription}</p>
            <p className="about-vibe-coder">
              <span>Vibe Coder:</span> Allen Hung{" "}
              <strong>&ldquo;Tools suck, so I ViCo!&rdquo;</strong>
            </p>
            <dl className="about-metadata">
              <div>
                <dt>{text.version}</dt>
                <dd>{__APP_VERSION__}</dd>
              </div>
              <div>
                <dt>{text.build}</dt>
                <dd>
                  <code>{__BUILD_SHA__}</code>
                </dd>
              </div>
              <div>
                <dt>{text.built}</dt>
                <dd>{buildTimeLabel}</dd>
              </div>
            </dl>
          </div>
        </ModalFocusLayer>
      ) : null}

      {pendingCloseTabs.length > 0 ? (
        <ModalFocusLayer
          className="confirm-dialog"
          role="dialog"
          labelledBy="close-dialog-title"
          describedBy="close-dialog-description"
          initialFocusRef={cancelCloseButtonRef}
          onEscape={cancelPendingClose}
          onBackdropMouseDown={cancelPendingClose}
          fallbackFocus={focusPrimary}
        >
          <div className="confirm-dialog-heading">
            <span className="confirm-dialog-icon">
              <TriangleAlert size={18} strokeWidth={1.8} />
            </span>
            <div className="confirm-dialog-copy">
              <h2 id="close-dialog-title">
                {pendingCloseTabs.length === 1
                  ? text.closeWithoutSaving
                  : text.closeTabsWithoutSaving}
              </h2>
              <p id="close-dialog-description">
                {pendingCloseTab ? (
                  <>
                    <strong>{pendingCloseTab.name}</strong>{" "}
                    {text.hasUnsavedChanges}
                  </>
                ) : (
                  text.unsavedTabCount(pendingDirtyTabs.length)
                )}
              </p>
            </div>
            <button
              className="dialog-close-button"
              onClick={cancelPendingClose}
              data-tooltip={text.cancelClose}
              aria-label={text.cancelClose}
            >
              <X size={15} strokeWidth={2} />
            </button>
          </div>
          <div className="confirm-dialog-actions">
            <button
              className="secondary-button"
              ref={cancelCloseButtonRef}
              onClick={cancelPendingClose}
            >
              {text.cancel}
            </button>
            <button className="danger-button" onClick={confirmPendingClose}>
              {text.closeWithoutSavingAction}
            </button>
          </div>
        </ModalFocusLayer>
      ) : null}

      {pendingExternalReload ? (
        <ModalFocusLayer
          className="confirm-dialog"
          role="dialog"
          labelledBy="reload-dialog-title"
          describedBy="reload-dialog-description"
          initialFocusRef={keepExternalChangesButtonRef}
          onEscape={cancelExternalReload}
          onBackdropMouseDown={cancelExternalReload}
          fallbackFocus={focusPrimary}
        >
          <div className="confirm-dialog-heading">
            <span className="confirm-dialog-icon">
              <TriangleAlert size={18} strokeWidth={1.8} />
            </span>
            <div className="confirm-dialog-copy">
              <h2 id="reload-dialog-title">{text.reloadModifiedTitle}</h2>
              <p id="reload-dialog-description">
                <strong>{pendingExternalReload.name}</strong>{" "}
                {text.hasExternalChanges}
              </p>
            </div>
            <button
              className="dialog-close-button"
              onClick={cancelExternalReload}
              data-tooltip={
                pendingExternalReload.kind === "save"
                  ? text.cancel
                  : text.keepEditorChanges
              }
              aria-label={
                pendingExternalReload.kind === "save"
                  ? text.cancel
                  : text.keepEditorChanges
              }
            >
              <X size={15} strokeWidth={2} />
            </button>
          </div>
          <div className="confirm-dialog-actions">
            {pendingExternalReload.kind === "save" ? (
              <>
                <button
                  className="secondary-button"
                  ref={keepExternalChangesButtonRef}
                  onClick={cancelExternalReload}
                >
                  {text.cancel}
                </button>
                <button
                  className="secondary-button"
                  onClick={confirmExternalReload}
                >
                  {text.reloadFromDisk}
                </button>
                <button
                  className="danger-button"
                  onClick={overwritePendingExternalSave}
                >
                  {text.overwriteFile}
                </button>
              </>
            ) : (
              <>
                <button
                  className="secondary-button"
                  ref={keepExternalChangesButtonRef}
                  onClick={cancelExternalReload}
                >
                  {text.keepEditorChanges}
                </button>
                <button
                  className="danger-button"
                  onClick={confirmExternalReload}
                >
                  {text.reloadAndLoseChanges}
                </button>
              </>
            )}
          </div>
        </ModalFocusLayer>
      ) : null}

      {commandPaletteOpen ? (
        <CommandPalette
          commands={paletteCommands}
          language={uiLanguage}
          onClose={() => setCommandPaletteOpen(false)}
          fallbackFocus={focusPrimary}
        />
      ) : null}

      {!ready ? (
        <div className="loading-screen">
          <span>{text.loading}</span>
        </div>
      ) : null}

      {errorMessage ? (
        <div className="toast" role="alert">
          {errorMessage}
        </div>
      ) : null}
      <TooltipLayer />
    </div>
  );
}

export default App;
