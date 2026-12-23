import { invoke } from "@tauri-apps/api/core";
import { open, save } from "@tauri-apps/plugin-dialog";
import type {
  EditorPaneState,
  EditorTab,
  FilePayload,
  UserSettings,
  WindowSettings,
  WorkspaceSnapshot,
} from "../types";
import { normalizeRestoredPanes } from "./editorPanes";
import {
  cssFontFamilyStack,
  normalizeSystemFonts,
  type SystemFont,
} from "./fonts";
import { normalizeRecentPaths } from "./recentFiles";
import { normalizePreviewMode } from "./previewMode";
import { parseUserSettings, serializeUserSettings } from "./settings";
import { normalizeExternalUrl } from "./url";

export const isTauriRuntime =
  typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;

const SESSION_KEY = "simple-editor.workspace.v1";
const SETTINGS_KEY = "simple-editor.settings.v1";
const MAX_LOCAL_WORKSPACE_CACHE_LENGTH = 4 * 1024 * 1024;
const MAX_INLINE_WORKSPACE_TAB_LENGTH = 1024 * 1024;

type LocalFontData = {
  family: string;
};

type LocalFontWindow = Window & {
  queryLocalFonts?: () => Promise<LocalFontData[]>;
};

type StoredPaneState = Omit<
  EditorPaneState,
  "pinnedTabIds" | "readOnlyTabIds"
> & {
  pinnedTabIds?: string[];
  readOnlyTabIds?: string[];
};

type StoredWorkspaceSnapshot = Omit<
  WorkspaceSnapshot,
  | "version"
  | "previewMode"
  | "tabs"
  | "panes"
  | "activePaneId"
  | "paneSplitPercent"
> & {
  version: 1 | 2 | 3 | 4;
  previewMode?: WorkspaceSnapshot["previewMode"];
  previewVisible?: boolean;
  panes?: StoredPaneState[];
  activePaneId?: WorkspaceSnapshot["activePaneId"];
  paneSplitPercent?: number;
  tabs: Array<
    EditorTab & {
      cursor?: number;
      line?: number;
      column?: number;
      scrollTop?: number;
    }
  >;
};

function fileName(path: string) {
  const normalized = path.replaceAll("\\", "/");
  return normalized.slice(normalized.lastIndexOf("/") + 1) || "untitled";
}

function isBrowserMonospaceFont(family: string) {
  if (typeof document === "undefined") {
    return false;
  }
  const context = document.createElement("canvas").getContext("2d");
  if (!context) {
    return /mono|courier|consolas|fixed|terminal/i.test(family);
  }
  const characters = ["i", "m", "W", "0"];
  const measureAll = () =>
    characters.map(
      (character) => context.measureText(character.repeat(20)).width,
    );
  context.font = "100px monospace";
  const genericWidths = measureAll();
  context.font = `100px ${cssFontFamilyStack(family, true)}`;
  const widths = measureAll();
  const familyResolved = widths.some(
    (width, index) => Math.abs(width - genericWidths[index]) >= 0.5,
  );
  if (!familyResolved) {
    return /mono|code|courier|consolas|fixed|terminal|console|typewriter|hack|lilex|cascadia/i.test(
      family,
    );
  }
  return Math.max(...widths) - Math.min(...widths) < 0.5;
}

export async function listSystemFonts(): Promise<SystemFont[]> {
  let nativeError: unknown;
  if (isTauriRuntime) {
    try {
      const nativeFonts = await invoke<SystemFont[]>("list_system_fonts");
      const normalized = normalizeSystemFonts(nativeFonts);
      if (normalized.length > 0) {
        return normalized;
      }
    } catch (error) {
      nativeError = error;
    }
  }

  const queryLocalFonts =
    typeof window === "undefined"
      ? undefined
      : (window as LocalFontWindow).queryLocalFonts;
  if (typeof queryLocalFonts !== "function") {
    if (nativeError) {
      throw nativeError;
    }
    throw new Error("System font access is not available in this environment.");
  }
  const faces = await queryLocalFonts.call(window);
  const families = normalizeSystemFonts(
    faces.map((face) => ({ family: face.family, monospace: false })),
  );
  if (families.length === 0) {
    throw new Error("The browser returned no installed fonts.");
  }
  return normalizeSystemFonts(
    families.map(({ family }) => ({
      family,
      monospace: isBrowserMonospaceFont(family),
    })),
  );
}

export function displayPath(path: string | null | undefined) {
  if (!path) {
    return "";
  }
  if (path.startsWith("\\\\?\\UNC\\")) {
    return `\\\\${path.slice(8)}`;
  }
  if (path.startsWith("\\\\?\\")) {
    return path.slice(4);
  }
  return path;
}

function browserFilePayload(file: File, content: string): FilePayload {
  return {
    path: file.name,
    name: fileName(file.name),
    content,
    encoding: "UTF-8",
  };
}

function pickBrowserFile(): Promise<FilePayload | null> {
  return new Promise((resolve) => {
    const input = document.createElement("input");
    input.type = "file";
    input.accept =
      ".txt,.md,.markdown,.log,.json,.js,.jsx,.ts,.tsx,.css,.html,.py,.rs,.cpp,.c,.h,.hpp,.yaml,.yml,.sql,.sh,.bash,.ps1,.ini,.inc";
    input.onchange = async () => {
      const file = input.files?.[0];
      if (!file) {
        resolve(null);
        return;
      }
      resolve(browserFilePayload(file, await file.text()));
    };
    input.click();
  });
}

export async function chooseTextFile(): Promise<FilePayload | null> {
  if (!isTauriRuntime) {
    return pickBrowserFile();
  }

  const selected = await open({
    multiple: false,
    directory: false,
    filters: [
      {
        name: "Text files",
        extensions: [
          "txt",
          "md",
          "markdown",
          "log",
          "json",
          "js",
          "jsx",
          "ts",
          "tsx",
          "css",
          "html",
          "py",
          "rs",
          "cpp",
          "c",
          "h",
          "hpp",
          "yaml",
          "yml",
          "ini",
          "inc",
          "sql",
          "sh",
          "bash",
          "ps1",
        ],
      },
      { name: "All files", extensions: ["*"] },
    ],
  });

  if (!selected || Array.isArray(selected)) {
    return null;
  }
  return invoke<FilePayload>("read_text_file", { path: selected });
}

export async function readFile(path: string): Promise<FilePayload> {
  if (!isTauriRuntime) {
    return {
      path,
      name: fileName(path),
      content: "",
      encoding: "UTF-8",
    };
  }
  return invoke<FilePayload>("read_text_file", { path });
}

export async function resolveMarkdownImage(
  markdownPath: string,
  source: string,
): Promise<string> {
  if (!isTauriRuntime) {
    return source;
  }
  return invoke<string>("read_markdown_image", {
    markdownPath,
    source,
  });
}

export async function chooseSavePath(
  suggestedName: string,
): Promise<string | null> {
  if (!isTauriRuntime) {
    return suggestedName;
  }

  return save({
    defaultPath: suggestedName,
  });
}

export async function writeFile(
  path: string,
  content: string,
  encoding = "UTF-8",
) {
  if (!isTauriRuntime) {
    const blob = new Blob([content], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = fileName(path);
    anchor.click();
    URL.revokeObjectURL(url);
    return;
  }

  await invoke("write_text_file", { path, content, encoding });
}

export async function loadStartupFiles(): Promise<string[]> {
  if (!isTauriRuntime) {
    return [];
  }
  return invoke<string[]>("startup_files");
}

export async function listenForSingleInstanceOpenFiles(
  callback: (paths: string[]) => void,
): Promise<() => void> {
  if (!isTauriRuntime) {
    return () => undefined;
  }

  const { listen } = await import("@tauri-apps/api/event");
  let disposed = false;
  const drainPendingPaths = async () => {
    const paths = await invoke<string[]>("take_pending_instance_files");
    if (!disposed && paths.length > 0) {
      callback(paths);
    }
  };
  const unlisten = await listen("single-instance-files-pending", () => {
    void drainPendingPaths();
  });
  await drainPendingPaths();

  return () => {
    disposed = true;
    unlisten();
  };
}

function serializeWorkspaceSnapshot(snapshot: WorkspaceSnapshot) {
  const tabs = snapshot.tabs.map((tab) => {
    if (
      tab.path &&
      tab.content === tab.savedContent &&
      tab.content.length > MAX_INLINE_WORKSPACE_TAB_LENGTH
    ) {
      return {
        ...tab,
        content: "",
        savedContent: "",
        contentDeferred: true,
      };
    }
    return tab;
  });
  return JSON.stringify({ ...snapshot, tabs });
}

export async function persistWorkspace(snapshot: WorkspaceSnapshot) {
  let content: string;
  try {
    content = serializeWorkspaceSnapshot(snapshot);
  } catch {
    return;
  }
  cacheWorkspaceContent(content);

  if (!isTauriRuntime) {
    return;
  }
  await invoke("save_session", {
    content,
  });
}

export async function persistSettings(
  settings: UserSettings,
  expectedContent?: string | null,
) {
  const content = serializeUserSettings(settings);

  if (isTauriRuntime && expectedContent !== undefined) {
    const currentContent = await invoke<string | null>("load_settings");
    if (currentContent !== expectedContent && currentContent !== content) {
      return false;
    }
  }

  localStorage.setItem(SETTINGS_KEY, content);

  if (!isTauriRuntime) {
    return true;
  }
  await invoke("save_settings", {
    content,
  });
  return true;
}

export async function restoreSettings(): Promise<UserSettings | null> {
  const localRaw = localStorage.getItem(SETTINGS_KEY);
  const nativeRaw = isTauriRuntime
    ? await invoke<string | null>("load_settings").catch(() => null)
    : null;

  for (const content of [nativeRaw, localRaw]) {
    if (!content) {
      continue;
    }
    try {
      return parseUserSettings(content);
    } catch {
      // Try the next settings source when one file is temporarily invalid.
    }
  }
  return null;
}

export async function prepareSettingsFile(
  defaultContent: string,
): Promise<FilePayload> {
  if (!isTauriRuntime) {
    return {
      path: "settings.json",
      name: "settings.json",
      content: defaultContent,
      encoding: "UTF-8",
    };
  }
  return invoke<FilePayload>("prepare_settings_file", {
    content: defaultContent,
  });
}

export async function renameFile(
  path: string,
  newName: string,
): Promise<string> {
  if (!isTauriRuntime) {
    return newName;
  }
  return invoke<string>("rename_text_file", { path, newName });
}

export async function revealFile(path: string) {
  if (!isTauriRuntime) {
    throw new Error(
      "Opening the containing folder is only available in the desktop app",
    );
  }
  const { revealItemInDir } = await import("@tauri-apps/plugin-opener");
  await revealItemInDir(path);
}

export async function copyText(content: string) {
  if (navigator.clipboard?.writeText) {
    await navigator.clipboard.writeText(content);
    return;
  }

  const textarea = document.createElement("textarea");
  textarea.value = content;
  textarea.style.position = "fixed";
  textarea.style.opacity = "0";
  document.body.append(textarea);
  textarea.select();
  document.execCommand("copy");
  textarea.remove();
}

function clearWorkspaceCache() {
  try {
    localStorage.removeItem(SESSION_KEY);
  } catch {
    // Browser storage can be unavailable or already at its quota.
  }
}

function cacheWorkspaceContent(content: string) {
  if (content.length > MAX_LOCAL_WORKSPACE_CACHE_LENGTH) {
    clearWorkspaceCache();
    return;
  }
  try {
    localStorage.setItem(SESSION_KEY, content);
  } catch {
    clearWorkspaceCache();
  }
}

export function cacheWorkspace(snapshot: WorkspaceSnapshot) {
  try {
    cacheWorkspaceContent(serializeWorkspaceSnapshot(snapshot));
  } catch {
    clearWorkspaceCache();
  }
}

export async function restoreWorkspace(): Promise<WorkspaceSnapshot | null> {
  try {
    const localRaw = localStorage.getItem(SESSION_KEY);
    const nativeRaw = isTauriRuntime
      ? await invoke<string | null>("load_session")
      : null;
    const candidates = [localRaw, nativeRaw]
      .filter((value): value is string => Boolean(value))
      .map((value) => JSON.parse(value) as StoredWorkspaceSnapshot)
      .filter(
        (value) =>
          value.version === 1 ||
          value.version === 2 ||
          value.version === 3 ||
          value.version === 4,
      );

    if (candidates.length === 0) {
      return null;
    }
    const restored = candidates.sort(
      (left, right) => (right.updatedAt ?? 0) - (left.updatedAt ?? 0),
    )[0];
    const tabs: StoredWorkspaceSnapshot["tabs"] = [];
    for (const tab of restored.tabs) {
      if (!tab.contentDeferred || !tab.path) {
        tabs.push({ ...tab, encoding: tab.encoding || "UTF-8" });
        continue;
      }
      try {
        const payload = await readFile(tab.path);
        tabs.push({
          ...tab,
          content: payload.content,
          savedContent: payload.content,
          encoding: payload.encoding,
          contentDeferred: false,
        });
      } catch {
        // Skip files that disappeared while the workspace was closed.
      }
    }
    const previewMode = normalizePreviewMode(
      restored.previewMode,
      restored.previewVisible,
    );
    const rawPanes = normalizeRestoredPanes(
      restored.panes,
      tabs,
      restored.activeTabId,
    );
    const referencedIds = new Set(rawPanes.flatMap((pane) => pane.tabIds));
    const normalizedTabs: EditorTab[] = tabs
      .filter((tab) => referencedIds.has(tab.id))
      .map((tab) => ({
        id: tab.id,
        path: tab.path,
        name: tab.name,
        content: tab.content,
        savedContent: tab.savedContent,
        encoding: tab.encoding || "UTF-8",
        ...(tab.contentDeferred ? { contentDeferred: true } : {}),
      }));
    const panes = normalizeRestoredPanes(
      rawPanes,
      normalizedTabs,
      restored.activeTabId,
    );
    const activePaneId =
      restored.activePaneId &&
      panes.some((pane) => pane.id === restored.activePaneId)
        ? restored.activePaneId
        : "left";
    return {
      ...restored,
      version: 4,
      previewMode,
      tabs: normalizedTabs,
      panes,
      activePaneId,
      paneSplitPercent: Math.min(
        0.75,
        Math.max(0.25, Number(restored.paneSplitPercent) || 0.5),
      ),
      activeTabId:
        panes.find((pane) => pane.id === activePaneId)?.activeTabId ?? null,
      recentPaths: normalizeRecentPaths(restored.recentPaths),
    };
  } catch {
    return null;
  }
}

export async function setWindowTitle(title: string) {
  if (!isTauriRuntime) {
    document.title = title;
    return;
  }

  const { getCurrentWindow } = await import("@tauri-apps/api/window");
  await getCurrentWindow().setTitle(title);
}

export async function minimizeWindow() {
  if (!isTauriRuntime) {
    return;
  }
  const { getCurrentWindow } = await import("@tauri-apps/api/window");
  await getCurrentWindow().minimize();
}

export async function startWindowDragging() {
  if (!isTauriRuntime) {
    return;
  }
  const { getCurrentWindow } = await import("@tauri-apps/api/window");
  await getCurrentWindow().startDragging();
}

export async function toggleMaximizeWindow() {
  if (!isTauriRuntime) {
    return false;
  }
  const { getCurrentWindow } = await import("@tauri-apps/api/window");
  const windowHandle = getCurrentWindow();
  await windowHandle.toggleMaximize();
  return windowHandle.isMaximized();
}

export async function listenForWindowSnapEvents(handlers: {
  onHoverChange: (hovered: boolean) => void;
  onClick: () => void;
}): Promise<() => void> {
  if (!isTauriRuntime) {
    return () => undefined;
  }

  const { listen } = await import("@tauri-apps/api/event");
  const unlisteners = await Promise.all([
    listen("simple-editor://snap/mouseenter", () => {
      handlers.onHoverChange(true);
    }),
    listen("simple-editor://snap/mouseleave", () => {
      handlers.onHoverChange(false);
    }),
    listen("simple-editor://snap/click", handlers.onClick),
  ]);

  return () => {
    for (const unlisten of unlisteners) {
      unlisten();
    }
  };
}

export async function syncWindowSnapOverlayBounds(element: HTMLElement) {
  if (!isTauriRuntime || window.innerWidth <= 0 || window.innerHeight <= 0) {
    return;
  }

  const bounds = element.getBoundingClientRect();
  const { getCurrentWindow } = await import("@tauri-apps/api/window");
  const innerSize = await getCurrentWindow().innerSize();
  const scaleX = innerSize.width / window.innerWidth;
  const scaleY = innerSize.height / window.innerHeight;

  await invoke("set_snap_overlay_bounds", {
    x: Math.round(bounds.left * scaleX),
    y: Math.round(bounds.top * scaleY),
    width: Math.max(1, Math.round(bounds.width * scaleX)),
    height: Math.max(1, Math.round(bounds.height * scaleY)),
  });
}

export async function showWindowSystemMenu(keyboard = false) {
  if (!isTauriRuntime) {
    return;
  }
  await invoke("show_window_system_menu", { keyboard });
}

export async function closeAppWindow() {
  if (!isTauriRuntime) {
    return;
  }
  const { getCurrentWindow } = await import("@tauri-apps/api/window");
  await getCurrentWindow().close();
}

export async function setWindowSize(size: WindowSettings) {
  if (!isTauriRuntime) {
    return;
  }

  const { getCurrentWindow, LogicalSize } =
    await import("@tauri-apps/api/window");
  const windowHandle = getCurrentWindow();
  if (await windowHandle.isMaximized()) {
    return;
  }
  await windowHandle.setSize(new LogicalSize(size.width, size.height));
}

export async function showAppWindow() {
  if (!isTauriRuntime) {
    return;
  }

  const { getCurrentWindow } = await import("@tauri-apps/api/window");
  await getCurrentWindow().show();
}

export async function listenForWindowMetrics(
  callback: (state: {
    maximized: boolean;
    size: WindowSettings | null;
  }) => void,
): Promise<() => void> {
  if (!isTauriRuntime) {
    const emitBrowserSize = () => {
      callback({
        maximized: false,
        size: {
          width: window.innerWidth,
          height: window.innerHeight,
        },
      });
    };
    emitBrowserSize();
    window.addEventListener("resize", emitBrowserSize);
    return () => window.removeEventListener("resize", emitBrowserSize);
  }

  const { getCurrentWindow } = await import("@tauri-apps/api/window");
  const windowHandle = getCurrentWindow();
  const emitState = async () => {
    const [maximized, physicalSize, scaleFactor] = await Promise.all([
      windowHandle.isMaximized(),
      windowHandle.innerSize(),
      windowHandle.scaleFactor(),
    ]);
    const logicalSize = physicalSize.toLogical(scaleFactor);
    callback({
      maximized,
      size: {
        width: Math.round(logicalSize.width),
        height: Math.round(logicalSize.height),
      },
    });
  };
  const unlisten = await windowHandle.onResized(() => {
    void emitState();
  });
  await emitState();
  return unlisten;
}

export async function listenForWindowCloseRequest(
  callback: (size: WindowSettings | null) => Promise<boolean>,
): Promise<() => void> {
  if (!isTauriRuntime) {
    return () => undefined;
  }

  const { getCurrentWindow } = await import("@tauri-apps/api/window");
  const windowHandle = getCurrentWindow();
  let closing = false;
  return windowHandle.onCloseRequested(async (event) => {
    event.preventDefault();
    if (closing) {
      return;
    }
    closing = true;
    try {
      const [maximized, physicalSize, scaleFactor] = await Promise.all([
        windowHandle.isMaximized(),
        windowHandle.innerSize(),
        windowHandle.scaleFactor(),
      ]);
      const logicalSize = physicalSize.toLogical(scaleFactor);
      const shouldClose = await callback(
        maximized
          ? null
          : {
              width: Math.round(logicalSize.width),
              height: Math.round(logicalSize.height),
            },
      );
      if (shouldClose) {
        await windowHandle.destroy();
      } else {
        closing = false;
      }
    } catch (error) {
      closing = false;
      throw error;
    }
  });
}

export async function setWebviewZoom(scaleFactor: number) {
  if (!isTauriRuntime) {
    document.documentElement.style.setProperty(
      "--app-zoom",
      String(scaleFactor),
    );
    document.documentElement.style.setProperty(
      "--app-zoom-size",
      `${100 / scaleFactor}%`,
    );
    return;
  }

  document.documentElement.style.setProperty("--app-zoom", "1");
  document.documentElement.style.setProperty("--app-zoom-size", "100%");
  const { getCurrentWebview } = await import("@tauri-apps/api/webview");
  await getCurrentWebview().setZoom(scaleFactor);
}

export async function listenForFileDrops(
  callback: (paths: string[]) => void,
): Promise<() => void> {
  if (!isTauriRuntime) {
    return () => undefined;
  }

  const { getCurrentWebview } = await import("@tauri-apps/api/webview");
  return getCurrentWebview().onDragDropEvent((event) => {
    if (event.payload.type === "drop") {
      callback(event.payload.paths);
    }
  });
}

export async function openExternalUrl(url: string) {
  const normalizedUrl = normalizeExternalUrl(url, window.location.href);
  if (!normalizedUrl) {
    return false;
  }

  try {
    if (!isTauriRuntime) {
      window.open(normalizedUrl, "_blank", "noopener,noreferrer");
      return true;
    }

    const { openUrl } = await import("@tauri-apps/plugin-opener");
    await openUrl(normalizedUrl);
    return true;
  } catch (error) {
    console.error("Could not open external URL", error);
    return false;
  }
}
