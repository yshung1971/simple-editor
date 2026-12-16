import type {
  EditorTab,
  PreviewMode,
  ThemeMode,
  WorkspaceSnapshot,
} from "../types";

type WorkspaceSnapshotInput = {
  tabs: EditorTab[];
  activeTabId: string | null;
  themeMode: ThemeMode;
  previewMode: PreviewMode;
  splitPercent: number;
  zoomLevel: number;
  recentPaths: readonly string[];
  updatedAt?: number;
};

export function createWorkspaceSnapshot({
  tabs,
  activeTabId,
  themeMode,
  previewMode,
  splitPercent,
  zoomLevel,
  recentPaths,
  updatedAt = Date.now(),
}: WorkspaceSnapshotInput): WorkspaceSnapshot {
  return {
    version: 2,
    updatedAt,
    tabs,
    recentPaths: [...recentPaths],
    activeTabId,
    themeMode,
    previewMode,
    splitPercent,
    zoomLevel,
  };
}
