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
  Menu,
  Minus,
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
import {
  createUntitledTab,
  fileName,
  hasExternalDiskConflict,
  isDirty,
  samePath,
  tabFromPayload,
} from "./lib/editorTabs";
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
import type {
  BehaviorSettings,
  EditorSettings,
  EditorTab,
  PreviewMode,
  PreviewSettings,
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
type AppSubmenu = "file" | "edit" | "tools";
const MIN_SPLIT = 0.25;
const MAX_SPLIT = 0.75;
const DIVIDER_SIZE = 7;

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
  const [recentPaths, setRecentPaths] = useState<string[]>([]);
  const [activeTabId, setActiveTabId] = useState<string | null>(null);
  const [vimModeLabel, setVimModeLabel] = useState("NORMAL");
  const [themeMode, setThemeMode] = useState<ThemeMode>(initialTheme);
  const [uiLanguage, setUiLanguage] = useState<UiLanguage>("en");
  const [previewMode, setPreviewMode] =
    useState<PreviewMode>(DEFAULT_PREVIEW_MODE);
  const [splitPercent, setSplitPercent] = useState(0.5);
  const [zoomLevel, setZoomLevel] = useState(1);
  const [isResizing, setIsResizing] = useState(false);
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
  const [pendingExternalReload, setPendingExternalReload] = useState<{
    tabId: string;
    path: string;
    name: string;
    content: string;
    encoding: string;
    kind: "reload" | "save";
  } | null>(null);
  const [renamingTabId, setRenamingTabId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState("");
  const [draggedTabId, setDraggedTabId] = useState<string | null>(null);
  const [tabDropTarget, setTabDropTarget] = useState<{
    tabId: string;
    edge: "before" | "after";
  } | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [appSubmenu, setAppSubmenu] = useState<AppSubmenu | null>(null);
  const [recentMenuOpen, setRecentMenuOpen] = useState(false);
  const [commandPaletteOpen, setCommandPaletteOpen] = useState(false);
  const [aboutOpen, setAboutOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [tabScrollState, setTabScrollState] = useState({
    hasOverflow: false,
    canScrollLeft: false,
    canScrollRight: false,
  });
  const [contextMenu, setContextMenu] = useState<{
    x: number;
    y: number;
    tabId: string;
  } | null>(null);
  const [tabListOpen, setTabListOpen] = useState(false);
  const [tabListQuery, setTabListQuery] = useState("");
  const [tabListPosition, setTabListPosition] = useState({ x: 8, y: 40 });
  const [windowMaximized, setWindowMaximized] = useState(false);
  const [snapOverlayHovered, setSnapOverlayHovered] = useState(false);
  const [compactLayout, setCompactLayout] = useState(
    () => window.matchMedia("(max-width: 860px)").matches,
  );
  const [ready, setReady] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const activeTabIdRef = useRef(activeTabId);
  const tabsRef = useRef(tabs);
  const lastSettingsContentRef = useRef<string | null>(null);
  const workspaceRef = useRef<HTMLElement>(null);
  const editorPaneRef = useRef<EditorPaneHandle>(null);
  const previewRef = useRef<MarkdownPreviewHandle>(null);
  const tabStripRef = useRef<HTMLElement>(null);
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
    startX: number;
    startY: number;
    dragging: boolean;
  } | null>(null);
  const tabDropTargetRef = useRef<{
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

  activeTabIdRef.current = activeTabId;
  tabsRef.current = tabs;
  pendingExternalReloadRef.current = pendingExternalReload;

  const activeTab = useMemo(
    () => tabs.find((tab) => tab.id === activeTabId) ?? null,
    [tabs, activeTabId],
  );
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
    const query = tabListQuery.trim().toLocaleLowerCase();
    if (!query) {
      return tabs;
    }
    return tabs.filter((tab) =>
      `${tab.name}\n${displayPath(tab.path)}`
        .toLocaleLowerCase()
        .includes(query),
    );
  }, [tabs, tabListQuery]);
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
      version: 9,
      uiLanguage,
      themeMode,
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
      editorSettings,
      previewMode,
      previewSettings,
      splitPercent,
      themeMode,
      uiLanguage,
      windowSettings,
      zoomLevel,
    ],
  );
  const currentSettingsRef = useRef(currentSettings);
  currentSettingsRef.current = currentSettings;

  const showError = useCallback((message: string) => {
    setErrorMessage(message);
    window.setTimeout(() => {
      setErrorMessage((current) => (current === message ? null : current));
    }, 4500);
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

  const updateTabScrollState = useCallback(() => {
    const strip = tabStripRef.current;
    if (!strip) {
      return;
    }

    const maxScrollLeft = Math.max(0, strip.scrollWidth - strip.clientWidth);
    const hasOverflow = maxScrollLeft > 1;
    setTabScrollState({
      hasOverflow,
      canScrollLeft: hasOverflow && strip.scrollLeft > 1,
      canScrollRight: hasOverflow && strip.scrollLeft < maxScrollLeft - 1,
    });
  }, []);

  const scrollTabStrip = useCallback((direction: -1 | 1) => {
    const strip = tabStripRef.current;
    if (!strip) {
      return;
    }
    strip.scrollBy({
      left: direction * Math.max(96, strip.clientWidth * 0.72),
      behavior: "smooth",
    });
  }, []);

  const revealTab = useCallback(
    (tabId: string | null) => {
      const strip = tabStripRef.current;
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
      updateTabScrollState();
    },
    [updateTabScrollState],
  );

  const revealActiveTab = useCallback(() => {
    revealTab(activeTabId);
  }, [activeTabId, revealTab]);

  const selectTabFromList = useCallback(
    (tabId: string) => {
      const tab = tabsRef.current.find((candidate) => candidate.id === tabId);
      if (!tab) {
        return;
      }
      closeTabList();
      setActiveTabId(tab.id);
      window.requestAnimationFrame(() => {
        const strip = tabStripRef.current;
        const target = strip
          ? Array.from(
              strip.querySelectorAll<HTMLElement>("[data-tab-id]"),
            ).find((element) => element.dataset.tabId === tab.id)
          : null;
        target?.scrollIntoView({ block: "nearest", inline: "nearest" });
        updateTabScrollState();
        const active = document.activeElement;
        if (!active || active === document.body) {
          focusPrimaryRef.current();
        }
      });
    },
    [closeTabList, updateTabScrollState],
  );

  const focusPath = useCallback((path: string) => {
    const existing = tabsRef.current.find((tab) => samePath(tab.path, path));
    if (existing) {
      setActiveTabId(existing.id);
      return true;
    }
    return false;
  }, []);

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
          setTabs((current) => [...current, tab]);
          setActiveTabId(tab.id);
          rememberRecentPath(payload.path);
        } catch (error) {
          setRecentPaths((current) =>
            current.filter((candidate) => !samePath(candidate, path)),
          );
          showError(`Could not open ${fileName(path)}: ${String(error)}`);
        }
      }
    },
    [focusPath, rememberRecentPath, showError],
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
          const nextActive =
            restoredTabs.find((tab) => tab.id === restored.activeTabId) ??
            restoredTabs[0];
          setTabs(restoredTabs);
          setActiveTabId(nextActive.id);
        } else {
          const tab = createUntitledTab();
          setTabs([tab]);
          setActiveTabId(tab.id);
        }
      } else {
        const tab = createUntitledTab();
        setTabs([tab]);
        setActiveTabId(tab.id);
      }

      setRecentPaths(
        normalizeRecentPaths([
          ...(restored?.recentPaths ?? []),
          ...(restored?.tabs.flatMap((tab) => (tab.path ? [tab.path] : [])) ??
            []),
        ]),
      );
      setThemeMode(effectiveSettings.themeMode);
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
  }, [openPaths, showError]);

  useEffect(() => {
    document.documentElement.dataset.theme = themeMode;
  }, [themeMode]);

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
    const strip = tabStripRef.current;
    if (!strip) {
      return;
    }

    const syncScrollState = () => {
      updateTabScrollState();
      revealActiveTab();
    };

    syncScrollState();
    const observer = new ResizeObserver(syncScrollState);
    observer.observe(strip);
    window.addEventListener("resize", syncScrollState);

    return () => {
      observer.disconnect();
      window.removeEventListener("resize", syncScrollState);
    };
  }, [revealActiveTab, updateTabScrollState]);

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
      const activeId = activeTabIdRef.current;
      const editorContent = editorPaneRef.current?.getValue();
      const tabs = tabsRef.current.map((tab) =>
        tab.id === activeId && editorContent !== undefined
          ? { ...tab, content: editorContent }
          : tab,
      );
      const snapshot = createWorkspaceSnapshot({
        tabs,
        activeTabId: activeId,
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
  }, [persistCurrentSettings, ready, recentPaths, showError]);

  useEffect(() => {
    if (!contextMenu) {
      return;
    }

    const frame = requestAnimationFrame(() => {
      firstTabContextMenuItemRef.current?.focus();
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
        setContextMenu(null);
        window.requestAnimationFrame(() => {
          const tab = tabStripRef.current
            ? Array.from(
                tabStripRef.current.querySelectorAll<HTMLElement>(
                  "[data-tab-id]",
                ),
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
      activeTabId,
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

  const syncEditorToPreviewClick = useCallback((sourceLine: number) => {
    editorPaneRef.current?.scrollToLine(sourceLine);
  }, []);

  const moveTab = useCallback(
    (sourceId: string, targetId: string, edge: "before" | "after") => {
      if (sourceId === targetId) {
        return;
      }

      setTabs((current) => {
        const source = current.find((tab) => tab.id === sourceId);
        if (!source || !current.some((tab) => tab.id === targetId)) {
          return current;
        }

        const next = current.filter((tab) => tab.id !== sourceId);
        const targetIndex = next.findIndex((tab) => tab.id === targetId);
        if (targetIndex === -1) {
          return current;
        }
        next.splice(
          edge === "before" ? targetIndex : targetIndex + 1,
          0,
          source,
        );

        return next.every((tab, index) => tab.id === current[index]?.id)
          ? current
          : next;
      });
    },
    [],
  );

  const updateTabDropTarget = useCallback(
    (
      target: {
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
      if (!target || !targetId || targetId === drag.sourceId) {
        updateTabDropTarget(null);
        return;
      }

      const bounds = target.getBoundingClientRect();
      const edge =
        clientX < bounds.left + bounds.width / 2 ? "before" : "after";
      const current = tabDropTargetRef.current;
      if (current?.tabId !== targetId || current.edge !== edge) {
        updateTabDropTarget({ tabId: targetId, edge });
      }
    };

    // Keep scrolling while a dragged tab stays near either end of the strip.
    const scrollStep = () => {
      autoScrollFrame = null;
      const drag = tabPointerDragRef.current;
      const strip = tabStripRef.current;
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
      }

      event.preventDefault();
      pointerX = event.clientX;
      pointerY = event.clientY;
      updateDropTargetAt(pointerX, pointerY);

      const strip = tabStripRef.current;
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
        if (!cancelled && target) {
          moveTab(drag.sourceId, target.tabId, target.edge);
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

  const createNewTab = useCallback(() => {
    const tab = createUntitledTab();
    setTabs((current) => [...current, tab]);
    setActiveTabId(tab.id);
  }, []);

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
      setTabs((current) => [...current, tab]);
      setActiveTabId(tab.id);
      rememberRecentPath(payload.path);
    } catch (error) {
      showError(`Could not open file: ${String(error)}`);
    }
  }, [focusPath, rememberRecentPath, showError]);

  const applyUserSettings = useCallback(
    (settings: UserSettings) => {
      setUiLanguage(settings.uiLanguage);
      setThemeMode(settings.themeMode);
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
        setActiveTabId(existing.id);
        return;
      }
      const tab = tabFromPayload(payload);
      setTabs((current) => [...current, tab]);
      setActiveTabId(tab.id);
    } catch (error) {
      showError(`Could not open settings file: ${String(error)}`);
    }
  }, [currentSettings, showError]);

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
      const editorContent =
        tabId === activeTabIdRef.current
          ? (editorPaneRef.current?.getValue() ?? sourceTab.content)
          : sourceTab.content;
      const tab =
        editorContent === sourceTab.content
          ? sourceTab
          : { ...sourceTab, content: editorContent };
      if (editorContent !== sourceTab.content) {
        setTabs((current) =>
          current.map((candidate) =>
            candidate.id === tabId
              ? { ...candidate, content: editorContent }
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
    [applyUserSettings, rememberRecentPath, settingsFilePath, showError],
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
            cursor: Math.min(candidate.cursor, payload.content.length),
            line: 1,
            column: 1,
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
      const activeId = activeTabIdRef.current;
      if (activeId) {
        void syncTabWithDisk(activeId);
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

  const removeTabs = useCallback((tabIds: string[]) => {
    const ids = new Set(tabIds);
    if (ids.size === 0) {
      return;
    }
    for (const id of ids) {
      dismissedExternalContentRef.current.delete(id);
    }
    if (
      pendingExternalReloadRef.current &&
      ids.has(pendingExternalReloadRef.current.tabId)
    ) {
      setPendingExternalReload(null);
    }
    const current = tabsRef.current;
    const firstRemovedIndex = current.findIndex((tab) => ids.has(tab.id));
    if (firstRemovedIndex === -1) {
      return;
    }

    const next = current.filter((candidate) => !ids.has(candidate.id));
    setTabs(next);
    if (activeTabIdRef.current && ids.has(activeTabIdRef.current)) {
      const fallback =
        next[Math.min(firstRemovedIndex, next.length - 1)] ?? null;
      setActiveTabId(fallback?.id ?? null);
    }
  }, []);

  const requestCloseTabs = useCallback(
    (tabIds: string[]) => {
      const uniqueIds = [...new Set(tabIds)];
      const closingTabs = tabsRef.current.filter((tab) =>
        uniqueIds.includes(tab.id),
      );
      if (closingTabs.length === 0) {
        return;
      }
      const ids = closingTabs.map((tab) => tab.id);
      if (
        !behaviorSettings.confirmOnClose ||
        closingTabs.every((tab) => !isDirty(tab))
      ) {
        removeTabs(ids);
        return;
      }
      setPendingCloseTabIds(ids);
    },
    [behaviorSettings.confirmOnClose, removeTabs],
  );

  const closeTab = useCallback(
    (tabId: string) => {
      requestCloseTabs([tabId]);
    },
    [requestCloseTabs],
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
      const tabId = activeTabIdRef.current;
      if (!tabId) {
        return;
      }
      if (force) {
        removeTabs([tabId]);
      } else {
        closeTab(tabId);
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
      const saved = await saveTab(tabId, false, {
        overwriteExternal: force,
      });
      if (saved && tabsRef.current.some((tab) => tab.id === tabId)) {
        removeTabs([tabId]);
      }
      return saved;
    },
    [removeTabs, saveTab],
  );

  const quitAllTabs = useCallback(
    (force: boolean) => {
      const tabIds = tabsRef.current.map((tab) => tab.id);
      if (tabIds.length === 0) {
        return;
      }
      if (force) {
        removeTabs(tabIds);
      } else {
        requestCloseTabs(tabIds);
      }
    },
    [removeTabs, requestCloseTabs],
  );

  const stepActiveTab = useCallback((direction: 1 | -1) => {
    const currentTabs = tabsRef.current;
    if (currentTabs.length === 0) {
      return;
    }
    const fromTabStrip = Boolean(
      tabStripRef.current?.contains(document.activeElement),
    );
    const currentIndex = currentTabs.findIndex(
      (tab) => tab.id === activeTabIdRef.current,
    );
    const nextIndex =
      currentIndex < 0
        ? 0
        : (currentIndex + direction + currentTabs.length) % currentTabs.length;
    const nextId = currentTabs[nextIndex].id;
    preserveTabFocusOnEditorMountRef.current =
      fromTabStrip && nextId !== activeTabIdRef.current;
    setActiveTabId(nextId);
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
  }, []);

  const selectTabByIndex = useCallback(
    (index: number, keepTabStripFocus = false) => {
      const currentTabs = tabsRef.current;
      const tab = currentTabs[index];
      if (!tab) {
        return;
      }
      preserveTabFocusOnEditorMountRef.current =
        keepTabStripFocus && tab.id !== activeTabIdRef.current;
      setActiveTabId(tab.id);
      if (keepTabStripFocus) {
        window.requestAnimationFrame(() => {
          const target = tabStripRef.current
            ? Array.from(
                tabStripRef.current.querySelectorAll<HTMLElement>(
                  "[data-tab-id]",
                ),
              ).find((element) => element.dataset.tabId === tab.id)
            : null;
          target?.focus();
        });
      }
    },
    [],
  );

  const moveTabByDirection = useCallback(
    (tabId: string, direction: -1 | 1) => {
      const current = tabsRef.current;
      const index = current.findIndex((tab) => tab.id === tabId);
      const targetIndex = index + direction;
      if (index < 0 || targetIndex < 0 || targetIndex >= current.length) {
        return;
      }
      setTabs((current) => {
        const liveIndex = current.findIndex((tab) => tab.id === tabId);
        const liveTargetIndex = liveIndex + direction;
        if (
          liveIndex < 0 ||
          liveTargetIndex < 0 ||
          liveTargetIndex >= current.length
        ) {
          return current;
        }
        const next = [...current];
        const [tab] = next.splice(liveIndex, 1);
        next.splice(liveTargetIndex, 0, tab);
        return next;
      });
      window.requestAnimationFrame(() => revealTab(tabId));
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
    setPendingCloseTabIds([]);
    removeTabs(tabIds);
  }, [pendingCloseTabIds, removeTabs]);

  const beginTabRename = useCallback((tabId: string) => {
    const tab = tabsRef.current.find((candidate) => candidate.id === tabId);
    if (!tab) {
      return;
    }
    setContextMenu(null);
    setRenamingTabId(tabId);
    setRenameDraft(tab.name);
  }, []);

  const cancelTabRename = useCallback(() => {
    setRenamingTabId(null);
    setRenameDraft("");
  }, []);

  const restoreTabFocus = useCallback((tabId: string) => {
    window.requestAnimationFrame(() => {
      const target = tabStripRef.current
        ? Array.from(
            tabStripRef.current.querySelectorAll<HTMLElement>("[data-tab-id]"),
          ).find((element) => element.dataset.tabId === tabId)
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
          restoreTabFocus(tabId);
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
          restoreTabFocus(tabId);
        }
      } catch (error) {
        showError(`Could not rename ${tab.name}: ${String(error)}`);
      }
    },
    [
      cancelTabRename,
      renameDraft,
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
      const workspace = workspaceRef.current;
      if (!workspace) {
        return;
      }

      const bounds = workspace.getBoundingClientRect();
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
      setTabs((current) => [...current, ...dropped]);
      setActiveTabId(dropped[dropped.length - 1].id);
    }
  };

  const activeLine = activeTab?.line ?? 1;
  const activeColumn = activeTab?.column ?? 1;
  const lineColumn = useMemo(
    () => ({ line: activeLine, column: activeColumn }),
    [activeColumn, activeLine],
  );

  const showTabContextMenu = useCallback(
    (tabId: string, clientX: number, clientY: number) => {
      const menuWidth = 214;
      const menuHeight = 330;
      setMenuOpen(false);
      setCommandPaletteOpen(false);
      setActiveTabId(tabId);
      setContextMenu({
        x: Math.max(8, Math.min(clientX, innerWidth - menuWidth - 8)),
        y: Math.max(8, Math.min(clientY, innerHeight - menuHeight - 8)),
        tabId,
      });
    },
    [],
  );

  const openTabContextMenuForElement = useCallback(
    (tabId: string, element: HTMLElement) => {
      const rect = element.getBoundingClientRect();
      showTabContextMenu(tabId, rect.left + 12, rect.bottom + 4);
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
    if (!tabId) {
      return;
    }

    showTabContextMenu(tabId, event.clientX, event.clientY);
  };

  const onTabContextAction = useCallback(
    (action: string, tabId: string) => {
      const currentTabs = tabsRef.current;
      const index = currentTabs.findIndex((tab) => tab.id === tabId);
      const tab = index >= 0 ? currentTabs[index] : null;
      setContextMenu(null);
      if (!tab) {
        return;
      }

      if (action === "close") {
        closeTab(tabId);
      } else if (action === "close-others") {
        requestCloseTabs(
          currentTabs
            .filter((candidate) => candidate.id !== tabId)
            .map((candidate) => candidate.id),
        );
      } else if (action === "close-right") {
        requestCloseTabs(
          currentTabs.slice(index + 1).map((candidate) => candidate.id),
        );
      } else if (action === "close-saved") {
        requestCloseTabs(
          currentTabs
            .filter((candidate) => !isDirty(candidate))
            .map((candidate) => candidate.id),
        );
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
        beginTabRename(tabId);
        return;
      }
      window.requestAnimationFrame(() => {
        const target = tabStripRef.current
          ? Array.from(
              tabStripRef.current.querySelectorAll<HTMLElement>(
                "[data-tab-id]",
              ),
            ).find((element) => element.dataset.tabId === tabId)
          : null;
        if (target?.isConnected) {
          target.focus();
        } else {
          focusPrimaryRef.current();
        }
      });
    },
    [beginTabRename, closeTab, requestCloseTabs, showError, syncTabWithDisk],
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
  const effectivePreviewMode: PreviewMode = previewable ? previewMode : "off";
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
  }, []);
  focusPrimaryRef.current = focusPrimary;

  const focusActiveTabOrMenu = useCallback(() => {
    const tabId = activeTabIdRef.current;
    const tab = tabId
      ? Array.from(
          tabStripRef.current?.querySelectorAll<HTMLElement>(".tab") ?? [],
        ).find((element) => element.dataset.tabId === tabId)
      : null;
    if (tab) {
      tab.focus();
    } else {
      menuButtonRef.current?.focus();
    }
  }, []);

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
          focus: focusActiveTabOrMenu,
        });
      }
      const editor = document.querySelector<HTMLElement>(".editor-pane");
      if (editor && editorPaneRef.current) {
        regions.push({
          contains: (element) => Boolean(element && editor.contains(element)),
          focus: () => editorPaneRef.current?.focus(),
        });
      }
      const divider = document.querySelector<HTMLElement>(".pane-divider");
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
    [focusActiveTabOrMenu],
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
  }, [openTabListAt]);

  const openWindowMenuFromKeyboard = useCallback(() => {
    if (!isTauriRuntime) {
      return;
    }
    void showWindowSystemMenu(true).catch((error) => {
      showError(`Could not open the window menu: ${String(error)}`);
    });
  }, [showError]);

  const activeTabIndex = activeTabId
    ? tabs.findIndex((tab) => tab.id === activeTabId)
    : -1;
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
        enabled: Boolean(activeTab),
        run: () => {
          if (activeTabIdRef.current) {
            closeTab(activeTabIdRef.current);
          }
        },
      },
      {
        id: "tabs.openList",
        category: "tabs",
        label: text.openTabsList,
        shortcut: "Ctrl+P",
        enabled: tabs.length > 0,
        keywords: "quick open switch search tabs",
        run: openTabListFromKeyboard,
      },
      {
        id: "tabs.next",
        category: "tabs",
        label: text.nextTab,
        shortcut: "Ctrl+PageDown",
        aliases: ["Ctrl+Tab", "Alt+PageDown"],
        enabled: tabs.length > 1,
        run: () => stepActiveTab(1),
      },
      {
        id: "tabs.previous",
        category: "tabs",
        label: text.previousTab,
        shortcut: "Ctrl+PageUp",
        aliases: ["Ctrl+Shift+Tab", "Alt+PageUp"],
        enabled: tabs.length > 1,
        run: () => stepActiveTab(-1),
      },
      {
        id: "tabs.moveLeft",
        category: "tabs",
        label: text.moveTabLeft,
        shortcut: "Ctrl+Shift+PageUp",
        aliases: ["Ctrl+Alt+PageUp"],
        enabled: activeTabIndex > 0,
        run: () => moveActiveTab(-1),
      },
      {
        id: "tabs.moveRight",
        category: "tabs",
        label: text.moveTabRight,
        shortcut: "Ctrl+Shift+PageDown",
        aliases: ["Ctrl+Alt+PageDown"],
        enabled: activeTabIndex >= 0 && activeTabIndex < tabs.length - 1,
        run: () => moveActiveTab(1),
      },
      {
        id: "tabs.rename",
        category: "tabs",
        label: text.rename,
        shortcut: "F2",
        enabled: Boolean(activeTab),
        run: () => {
          if (activeTabIdRef.current) {
            beginTabRename(activeTabIdRef.current);
          }
        },
      },
      {
        id: "tabs.closeOthers",
        category: "tabs",
        label: text.closeOtherTabs,
        enabled: Boolean(activeTab) && tabs.length > 1,
        run: () => {
          const current = tabsRef.current;
          requestCloseTabs(
            current
              .filter((tab) => tab.id !== activeTabIdRef.current)
              .map((tab) => tab.id),
          );
        },
      },
      {
        id: "tabs.closeRight",
        category: "tabs",
        label: text.closeTabsRight,
        enabled: activeTabIndex >= 0 && activeTabIndex < tabs.length - 1,
        run: () => {
          requestCloseTabs(
            tabsRef.current.slice(activeTabIndex + 1).map((tab) => tab.id),
          );
        },
      },
      {
        id: "tabs.closeSaved",
        category: "tabs",
        label: text.closeSavedTabs,
        enabled: tabs.some((tab) => !isDirty(tab)),
        run: () => {
          requestCloseTabs(
            tabsRef.current.filter((tab) => !isDirty(tab)).map((tab) => tab.id),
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
    activeTabIndex,
    beginTabRename,
    changeZoom,
    closeApp,
    closeApplicationMenu,
    closeTabList,
    closeTab,
    createNewTab,
    cycleFocus,
    editorSettings.lineNumbers,
    editorSettings.wordWrap,
    effectivePreviewMode,
    minimizeAppWindow,
    moveActiveTab,
    openFilePicker,
    openSettingsFile,
    openTabListFromKeyboard,
    openWindowMenuFromKeyboard,
    previewable,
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
      enabled: Boolean(activeTab) && effectivePreviewMode !== "previewOnly",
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
        const index = tabIndexForShortcut(digit, tabsRef.current.length);
        if (index !== null) {
          event.preventDefault();
          event.stopPropagation();
          selectTabByIndex(index);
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
  }, [appCommands, blockingOverlayOpen, selectTabByIndex]);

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
      const count = tabsRef.current.length;
      const targetIndex = tabIndex + reorderDirection;
      if (targetIndex < 0 || targetIndex >= count) {
        return;
      }
      const tab = tabsRef.current[tabIndex];
      moveActiveTab(reorderDirection);
      if (tab) {
        restoreTabFocus(tab.id);
      }
      return;
    }
    if (event.key === "F2") {
      event.preventDefault();
      event.stopPropagation();
      const tab = tabsRef.current[tabIndex];
      if (tab) {
        beginTabRename(tab.id);
      }
      return;
    }
    if (
      event.key === "ContextMenu" ||
      (event.shiftKey && event.key === "F10")
    ) {
      event.preventDefault();
      event.stopPropagation();
      const tab = tabsRef.current[tabIndex];
      if (tab) {
        openTabContextMenuForElement(tab.id, event.currentTarget);
      }
      return;
    }
    const count = tabsRef.current.length;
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
      selectTabByIndex(tabIndex, true);
      return;
    }
    if (nextIndex !== null) {
      event.preventDefault();
      event.stopPropagation();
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
    const current = tabsRef.current;
    const index = current.findIndex((tab) => tab.id === tabId);
    const targetIndex = index + direction;
    if (index < 0 || targetIndex < 0 || targetIndex >= current.length) {
      return true;
    }

    moveTabByDirection(tabId, direction);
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

  return (
    <div
      className={`app-shell ${draggedTabId ? "is-tab-dragging" : ""}`}
      data-preview-theme={previewSettings.theme}
      style={
        {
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
      <header className="top-bar">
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
                      disabled={!activeTab}
                      aria-keyshortcuts="Control+W"
                      onClick={() => {
                        closeApplicationMenu();
                        const tabId = activeTabIdRef.current;
                        if (tabId) {
                          closeTab(tabId);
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
                        disabled={!activeTab}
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

        <button
          className="tab-scroll-button tab-scroll-left"
          type="button"
          data-tab-list-trigger
          hidden={!tabScrollState.hasOverflow}
          aria-disabled={!tabScrollState.canScrollLeft}
          onClick={() => {
            closeTabList();
            if (tabScrollState.canScrollLeft) {
              scrollTabStrip(-1);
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
          ref={tabStripRef}
          onScroll={updateTabScrollState}
          onContextMenu={openWindowSystemMenu}
        >
          {tabs.map((tab, tabIndex) => (
            <div
              key={tab.id}
              data-tab-id={tab.id}
              role="tab"
              aria-selected={tab.id === activeTabId}
              aria-label={displayPath(tab.path) || tab.name}
              aria-keyshortcuts="F2 Shift+F10 Control+ArrowLeft Control+ArrowRight"
              tabIndex={
                renamingTabId === tab.id ? -1 : tab.id === activeTabId ? 0 : -1
              }
              className={`tab ${tab.id === activeTabId ? "is-active" : ""} ${
                draggedTabId === tab.id ? "is-dragging" : ""
              } ${
                tabDropTarget?.tabId === tab.id && draggedTabId !== tab.id
                  ? `drop-${tabDropTarget.edge}`
                  : ""
              }`}
              onPointerDown={(event) => {
                if (event.button !== 0 || renamingTabId === tab.id) {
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
                const wasActive = tab.id === activeTabIdRef.current;
                preserveTabFocusOnEditorMountRef.current = false;
                setActiveTabId(tab.id);
                if (wasActive) {
                  editorPaneRef.current?.focus();
                }
              }}
              onAuxClick={(event) => {
                if (event.button === 1) {
                  event.preventDefault();
                  event.stopPropagation();
                  closeTab(tab.id);
                }
              }}
              onMouseDown={(event) => {
                if (event.button === 1) {
                  event.preventDefault();
                }
              }}
              onKeyDown={(event) => handleTabKeyDown(event, tabIndex)}
              data-tooltip={`${displayPath(tab.path) || tab.name} (${text.dragToReorder}; ${text.middleClickToClose})`}
            >
              <FileText className="tab-file-icon" size={14} strokeWidth={1.7} />
              {renamingTabId === tab.id ? (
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
                      restoreTabFocus(tab.id);
                    }
                  }}
                />
              ) : (
                <span
                  className="tab-name"
                  onDoubleClick={(event) => {
                    event.stopPropagation();
                    beginTabRename(tab.id);
                  }}
                >
                  {tab.name}
                </span>
              )}
              {isDirty(tab) ? (
                <span className="tab-dirty-indicator" aria-hidden="true" />
              ) : null}
              <button
                type="button"
                className="tab-close"
                tabIndex={-1}
                aria-label={`${text.closeTab} ${tab.name}`}
                onClick={(event) => {
                  event.stopPropagation();
                  closeTab(tab.id);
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
                    closeTab(tab.id);
                  }
                }}
              >
                <X size={13} strokeWidth={2} />
              </button>
            </div>
          ))}
        </nav>

        <button
          className="tab-scroll-button tab-scroll-right"
          type="button"
          data-tab-list-trigger
          hidden={!tabScrollState.hasOverflow}
          aria-disabled={!tabScrollState.canScrollRight}
          onClick={() => {
            closeTabList();
            if (tabScrollState.canScrollRight) {
              scrollTabStrip(1);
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
          hidden={!tabScrollState.hasOverflow || tabs.length === 0}
          aria-haspopup="dialog"
          aria-expanded={tabListOpen}
          aria-controls="open-tabs-list"
          data-tooltip={text.openTabsList}
          aria-label={text.openTabsList}
          onClick={(event) => {
            if (tabListOpen) {
              closeTabList();
              return;
            }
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

        <div
          className="window-drag-region"
          aria-hidden="true"
          data-tooltip={text.windowDragHelp}
          onPointerDown={(event) => {
            if (event.button !== 0) {
              return;
            }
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
              Math.hypot(
                event.clientX - drag.startX,
                event.clientY - drag.startY,
              ) < 4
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
            closeTabList();
            setMenuOpen(false);
            createNewTab();
          }}
          onContextMenu={openWindowSystemMenu}
        />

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
      </header>

      <main
        className={`workspace ${
          effectivePreviewMode === "split" ? "has-preview" : ""
        } ${
          effectivePreviewMode === "previewOnly" ? "is-preview-only" : ""
        } ${isResizing ? "is-resizing" : ""}`}
        ref={workspaceRef}
        style={
          {
            "--editor-share": `${splitPercent * 100}%`,
          } as CSSProperties
        }
      >
        {activeTab ? (
          <>
            {effectivePreviewMode !== "previewOnly" ? (
              <section
                className="editor-pane"
                key="editor-pane"
                aria-label={text.editor}
                data-editor-theme={editorSettings.theme}
              >
                <EditorPane
                  key={activeTab.id}
                  ref={editorPaneRef}
                  value={activeTab.content}
                  name={activeTab.name}
                  themeMode={themeMode}
                  editorTheme={editorSettings.theme}
                  wordWrap={editorSettings.wordWrap}
                  tabSize={editorSettings.tabSize}
                  showLineNumbers={editorSettings.lineNumbers}
                  vimMode={editorSettings.vimMode}
                  autoFocus={!preserveTabFocusOnEditorMountRef.current}
                  onVimModeChange={setVimModeLabel}
                  actions={{
                    save: saveActiveTab,
                    quit: quitActiveTab,
                    saveAndQuit: saveAndQuitActiveTab,
                    saveAll: saveAllTabs,
                    quitAll: quitAllTabs,
                    newTab: createNewTab,
                    nextTab: () => stepActiveTab(1),
                    previousTab: () => stepActiveTab(-1),
                    openFile: openVimFile,
                    reloadFile: reloadActiveVimFile,
                  }}
                  initialCursor={activeTab.cursor}
                  initialScrollTop={activeTab.scrollTop}
                  onChange={(content) =>
                    updateTabById(activeTab.id, (tab) => ({ ...tab, content }))
                  }
                  onCursorChange={(cursor, line, column) =>
                    updateTabById(activeTab.id, (tab) => ({
                      ...tab,
                      cursor,
                      line,
                      column,
                    }))
                  }
                  onContentClick={(_, line) => syncPreviewToEditorClick(line)}
                  onScrollChange={(scrollTop) =>
                    updateTabById(activeTab.id, (tab) => ({
                      ...tab,
                      scrollTop,
                    }))
                  }
                />
              </section>
            ) : null}
            {effectivePreviewMode === "split" ? (
              <div
                className="pane-divider"
                key="pane-divider"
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
            {showPreview ? (
              <section
                className="preview-pane"
                key="preview-pane"
                aria-label={text.preview}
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
                    content={activeTab.content}
                    label={text.preview}
                    onSourceLineClick={syncEditorToPreviewClick}
                    onEscape={() => editorPaneRef.current?.focus()}
                    sourcePath={activeTab.path}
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
                onClick={createNewTab}
                aria-keyshortcuts="Control+N"
              >
                <FilePlus2 size={16} />
                {text.newFile}
              </button>
            </div>
          </section>
        )}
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
              {editorSettings.vimMode ? (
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
            <span className="tab-list-count">{tabs.length}</span>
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
              filteredTabList.map((tab) => (
                <button
                  key={tab.id}
                  data-tab-id={tab.id}
                  className={`tab-list-item ${
                    tab.id === activeTabId ? "is-active" : ""
                  }`}
                  type="button"
                  role="option"
                  aria-selected={tab.id === activeTabId}
                  aria-keyshortcuts="Control+ArrowUp Control+ArrowDown"
                  data-tooltip={displayPath(tab.path) || tab.name}
                  onClick={() => selectTabFromList(tab.id)}
                  onAuxClick={(event) => {
                    if (event.button === 1) {
                      event.preventDefault();
                      event.stopPropagation();
                      closeTab(tab.id);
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
                      setActiveTabId(tab.id);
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
                      {tab.name}
                      {isDirty(tab) ? (
                        <span
                          className="tab-list-dirty-dot"
                          aria-hidden="true"
                        />
                      ) : null}
                    </span>
                    <span className="tab-list-path">
                      {displayPath(tab.path) || text.notSavedYet}
                    </span>
                  </span>
                </button>
              ))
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
            onClick={() => onTabContextAction("close", contextMenu.tabId)}
          >
            <span>{text.closeTab}</span>
            <kbd>Ctrl+W</kbd>
          </button>
          <button
            className="context-menu-item"
            type="button"
            role="menuitem"
            onClick={() =>
              onTabContextAction("close-others", contextMenu.tabId)
            }
          >
            <span>{text.closeOtherTabs}</span>
          </button>
          <button
            className="context-menu-item"
            type="button"
            role="menuitem"
            onClick={() => onTabContextAction("close-right", contextMenu.tabId)}
          >
            <span>{text.closeTabsRight}</span>
          </button>
          <button
            className="context-menu-item"
            type="button"
            role="menuitem"
            onClick={() => onTabContextAction("close-saved", contextMenu.tabId)}
          >
            <span>{text.closeSavedTabs}</span>
          </button>
          <div className="context-menu-separator" role="separator" />
          <button
            className="context-menu-item"
            type="button"
            role="menuitem"
            disabled={!contextMenuTab?.path}
            onClick={() => onTabContextAction("copy-path", contextMenu.tabId)}
          >
            <span>{text.copyFullPath}</span>
          </button>
          <button
            className="context-menu-item"
            type="button"
            role="menuitem"
            disabled={!contextMenuTab?.path}
            onClick={() => onTabContextAction("open-folder", contextMenu.tabId)}
          >
            <span>{text.openContainingFolder}</span>
          </button>
          <button
            className="context-menu-item"
            type="button"
            role="menuitem"
            disabled={!contextMenuTab?.path}
            onClick={() => onTabContextAction("reload-disk", contextMenu.tabId)}
          >
            <span>{text.reloadFromDisk}</span>
            <kbd>F5</kbd>
          </button>
          <div className="context-menu-separator" role="separator" />
          <button
            className="context-menu-item"
            type="button"
            role="menuitem"
            onClick={() => onTabContextAction("rename", contextMenu.tabId)}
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
