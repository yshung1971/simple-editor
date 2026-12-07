import type { EditorTab, ThemeMode, WorkspaceSnapshot } from "../types";

type WorkspaceSnapshotInput = {
  tabs: EditorTab[];
  activeTabId: string | null;
  themeMode: ThemeMode;
  previewVisible: boolean;
  splitPercent: number;
  zoomLevel: number;
  updatedAt?: number;
};

export function createWorkspaceSnapshot({
  tabs,
  activeTabId,
  themeMode,
  previewVisible,
  splitPercent,
  zoomLevel,
  updatedAt = Date.now(),
}: WorkspaceSnapshotInput): WorkspaceSnapshot {
  return {
    version: 1,
    updatedAt,
    tabs,
    activeTabId,
    themeMode,
    previewVisible,
    splitPercent,
    zoomLevel,
  };
}
