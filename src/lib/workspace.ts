import type { EditorTab, ThemeMode, WorkspaceSnapshot } from "../types";

type WorkspaceSnapshotInput = {
  tabs: EditorTab[];
  activeTabId: string | null;
  themeMode: ThemeMode;
  previewVisible: boolean;
  splitPercent: number;
  zoomLevel: number;
  recentPaths: readonly string[];
  updatedAt?: number;
};

export function createWorkspaceSnapshot({
  tabs,
  activeTabId,
  themeMode,
  previewVisible,
  splitPercent,
  zoomLevel,
  recentPaths,
  updatedAt = Date.now(),
}: WorkspaceSnapshotInput): WorkspaceSnapshot {
  return {
    version: 1,
    updatedAt,
    tabs,
    recentPaths: [...recentPaths],
    activeTabId,
    themeMode,
    previewVisible,
    splitPercent,
    zoomLevel,
  };
}
