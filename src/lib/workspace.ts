import type {
  EditorPaneState,
  EditorTab,
  PreviewMode,
  ThemeMode,
  WorkspaceSnapshot,
} from "../types";

type WorkspaceSnapshotInput = {
  tabs: EditorTab[];
  panes: EditorPaneState[];
  activePaneId: WorkspaceSnapshot["activePaneId"];
  paneSplitPercent: number;
  themeMode: ThemeMode;
  previewMode: PreviewMode;
  splitPercent: number;
  zoomLevel: number;
  recentPaths: readonly string[];
  updatedAt?: number;
};

export function createWorkspaceSnapshot({
  tabs,
  panes,
  activePaneId,
  paneSplitPercent,
  themeMode,
  previewMode,
  splitPercent,
  zoomLevel,
  recentPaths,
  updatedAt = Date.now(),
}: WorkspaceSnapshotInput): WorkspaceSnapshot {
  const activePane =
    panes.find((pane) => pane.id === activePaneId) ?? panes[0] ?? null;
  return {
    version: 3,
    updatedAt,
    tabs,
    panes,
    activePaneId,
    paneSplitPercent,
    recentPaths: [...recentPaths],
    activeTabId: activePane?.activeTabId ?? null,
    themeMode,
    previewMode,
    splitPercent,
    zoomLevel,
  };
}
