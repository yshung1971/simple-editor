import type { EditorPaneState, EditorViewState } from "../types";

export type PaneId = EditorPaneState["id"];

export const LEFT_PANE_ID: PaneId = "left";
export const RIGHT_PANE_ID: PaneId = "right";
export const EMPTY_VIEW_STATE: EditorViewState = {
  cursor: 0,
  line: 1,
  column: 1,
  scrollTop: 0,
};

export function createEmptyPane(id: PaneId): EditorPaneState {
  return {
    id,
    tabIds: [],
    activeTabId: null,
    viewStates: {},
  };
}

export function createInitialPanes(
  tabIds: string[],
  activeTabId: string | null,
): EditorPaneState[] {
  const uniqueTabIds = [...new Set(tabIds)];
  const activeId = uniqueTabIds.includes(activeTabId ?? "")
    ? activeTabId
    : (uniqueTabIds[0] ?? null);
  return [
    {
      id: LEFT_PANE_ID,
      tabIds: uniqueTabIds,
      activeTabId: activeId,
      viewStates: Object.fromEntries(
        uniqueTabIds.map((tabId) => [tabId, { ...EMPTY_VIEW_STATE }]),
      ),
    },
  ];
}

export function otherPaneId(paneId: PaneId): PaneId {
  return paneId === LEFT_PANE_ID ? RIGHT_PANE_ID : LEFT_PANE_ID;
}

export function getPane(
  panes: EditorPaneState[],
  paneId: PaneId,
): EditorPaneState | null {
  return panes.find((pane) => pane.id === paneId) ?? null;
}

export function findPaneWithTab(
  panes: EditorPaneState[],
  tabId: string,
): EditorPaneState | null {
  return panes.find((pane) => pane.tabIds.includes(tabId)) ?? null;
}

export function isTabInPane(
  panes: EditorPaneState[],
  paneId: PaneId,
  tabId: string,
): boolean {
  return Boolean(getPane(panes, paneId)?.tabIds.includes(tabId));
}

export function getReferencedTabIds(panes: EditorPaneState[]): Set<string> {
  return new Set(panes.flatMap((pane) => pane.tabIds));
}

function fallbackActiveTabId(
  previousTabs: string[],
  removedIds: Set<string>,
  nextTabs: string[],
): string | null {
  const firstRemovedIndex = previousTabs.findIndex((tabId) =>
    removedIds.has(tabId),
  );
  if (firstRemovedIndex < 0) {
    return nextTabs[0] ?? null;
  }
  return nextTabs[Math.min(firstRemovedIndex, nextTabs.length - 1)] ?? null;
}

function collapseEmptyPanes(
  panes: EditorPaneState[],
  activePaneId: PaneId,
): { panes: EditorPaneState[]; activePaneId: PaneId } {
  const nonEmpty = panes.filter((pane) => pane.tabIds.length > 0);
  if (nonEmpty.length === 0) {
    return {
      panes: [createEmptyPane(LEFT_PANE_ID)],
      activePaneId: LEFT_PANE_ID,
    };
  }
  if (nonEmpty.length === 1) {
    return {
      panes: [{ ...nonEmpty[0], id: LEFT_PANE_ID }],
      activePaneId: LEFT_PANE_ID,
    };
  }
  return {
    panes: [
      { ...nonEmpty[0], id: LEFT_PANE_ID },
      { ...nonEmpty[1], id: RIGHT_PANE_ID },
    ],
    activePaneId,
  };
}

export function setPaneActiveTab(
  panes: EditorPaneState[],
  paneId: PaneId,
  tabId: string | null,
): EditorPaneState[] {
  return panes.map((pane) => {
    if (pane.id !== paneId) {
      return pane;
    }
    if (tabId && !pane.tabIds.includes(tabId)) {
      return pane;
    }
    return {
      ...pane,
      activeTabId: tabId,
      viewStates: tabId
        ? {
            ...pane.viewStates,
            [tabId]: pane.viewStates[tabId] ?? { ...EMPTY_VIEW_STATE },
          }
        : pane.viewStates,
    };
  });
}

export function appendDocumentToPane(
  panes: EditorPaneState[],
  paneId: PaneId,
  tabId: string,
  viewState: EditorViewState = EMPTY_VIEW_STATE,
): EditorPaneState[] {
  const existing = getPane(panes, paneId);
  if (!existing) {
    return [
      ...panes,
      {
        id: paneId,
        tabIds: [tabId],
        activeTabId: tabId,
        viewStates: { [tabId]: { ...viewState } },
      },
    ];
  }
  return panes.map((pane) =>
    pane.id === paneId
      ? {
          ...pane,
          tabIds: pane.tabIds.includes(tabId)
            ? pane.tabIds
            : [...pane.tabIds, tabId],
          activeTabId: tabId,
          viewStates: {
            ...pane.viewStates,
            [tabId]: pane.viewStates[tabId] ?? { ...viewState },
          },
        }
      : pane,
  );
}

export function updatePaneViewState(
  panes: EditorPaneState[],
  paneId: PaneId,
  tabId: string,
  updater: (state: EditorViewState) => EditorViewState,
): EditorPaneState[] {
  return panes.map((pane) => {
    if (pane.id !== paneId || !pane.tabIds.includes(tabId)) {
      return pane;
    }
    const current = pane.viewStates[tabId] ?? EMPTY_VIEW_STATE;
    return {
      ...pane,
      viewStates: {
        ...pane.viewStates,
        [tabId]: updater(current),
      },
    };
  });
}

export function moveTabToOtherPane(
  panes: EditorPaneState[],
  sourcePaneId: PaneId,
  tabId: string,
): { panes: EditorPaneState[]; activePaneId: PaneId; changed: boolean } {
  const source = getPane(panes, sourcePaneId);
  if (!source?.tabIds.includes(tabId)) {
    return { panes, activePaneId: sourcePaneId, changed: false };
  }
  const destinationId = otherPaneId(sourcePaneId);
  const destination = getPane(panes, destinationId);
  if (!destination && source.tabIds.length <= 1) {
    return { panes, activePaneId: sourcePaneId, changed: false };
  }

  const sourceIndex = source.tabIds.indexOf(tabId);
  const nextSourceTabIds = source.tabIds.filter((id) => id !== tabId);
  const sourceViewStates = { ...source.viewStates };
  const movedViewState = sourceViewStates[tabId] ?? { ...EMPTY_VIEW_STATE };
  delete sourceViewStates[tabId];
  const nextSource: EditorPaneState = {
    ...source,
    tabIds: nextSourceTabIds,
    activeTabId:
      source.activeTabId === tabId
        ? (nextSourceTabIds[
            Math.min(sourceIndex, nextSourceTabIds.length - 1)
          ] ?? null)
        : source.activeTabId,
    viewStates: sourceViewStates,
  };

  const nextDestination: EditorPaneState = destination
    ? {
        ...destination,
        tabIds: destination.tabIds.includes(tabId)
          ? destination.tabIds
          : [...destination.tabIds, tabId],
        activeTabId: tabId,
        viewStates: {
          ...destination.viewStates,
          [tabId]: destination.viewStates[tabId] ?? movedViewState,
        },
      }
    : {
        id: destinationId,
        tabIds: [tabId],
        activeTabId: tabId,
        viewStates: { [tabId]: movedViewState },
      };

  const merged = panes.some((pane) => pane.id === destinationId)
    ? panes.map((pane) =>
        pane.id === sourcePaneId
          ? nextSource
          : pane.id === destinationId
            ? nextDestination
            : pane,
      )
    : [
        ...panes.map((pane) => (pane.id === sourcePaneId ? nextSource : pane)),
        nextDestination,
      ];
  const collapsed = collapseEmptyPanes(merged, destinationId);
  return {
    panes: collapsed.panes,
    activePaneId: collapsed.activePaneId,
    changed: true,
  };
}

export function addDocumentToOtherPane(
  panes: EditorPaneState[],
  sourcePaneId: PaneId,
  tabId: string,
): { panes: EditorPaneState[]; activePaneId: PaneId; changed: boolean } {
  const source = getPane(panes, sourcePaneId);
  if (!source?.tabIds.includes(tabId)) {
    return { panes, activePaneId: sourcePaneId, changed: false };
  }
  const destinationId = otherPaneId(sourcePaneId);
  const destination = getPane(panes, destinationId);
  if (destination?.tabIds.includes(tabId)) {
    return { panes, activePaneId: sourcePaneId, changed: false };
  }
  const viewState = source.viewStates[tabId] ?? { ...EMPTY_VIEW_STATE };
  return {
    panes: appendDocumentToPane(panes, destinationId, tabId, viewState),
    activePaneId: destinationId,
    changed: true,
  };
}

export function removeTabsFromPane(
  panes: EditorPaneState[],
  paneId: PaneId,
  tabIds: readonly string[],
  activePaneId: PaneId,
): { panes: EditorPaneState[]; activePaneId: PaneId } {
  const removed = new Set(tabIds);
  const withRemovedTabs = panes.map((pane) => {
    if (pane.id !== paneId) {
      return pane;
    }
    const nextTabIds = pane.tabIds.filter((tabId) => !removed.has(tabId));
    const nextViewStates = { ...pane.viewStates };
    for (const tabId of removed) {
      delete nextViewStates[tabId];
    }
    const nextActive =
      pane.activeTabId && removed.has(pane.activeTabId)
        ? fallbackActiveTabId(pane.tabIds, removed, nextTabIds)
        : pane.activeTabId;
    return {
      ...pane,
      tabIds: nextTabIds,
      activeTabId: nextActive,
      viewStates: nextViewStates,
    };
  });
  const preferredActive = withRemovedTabs.some(
    (pane) => pane.id === activePaneId,
  )
    ? activePaneId
    : (withRemovedTabs[0]?.id ?? LEFT_PANE_ID);
  return collapseEmptyPanes(withRemovedTabs, preferredActive);
}

export function prunePanesToTabIds(
  panes: EditorPaneState[],
  validTabIds: ReadonlySet<string>,
  activePaneId: PaneId,
): { panes: EditorPaneState[]; activePaneId: PaneId } {
  const nextPanes = panes.map((pane) => {
    const tabIds = pane.tabIds.filter((tabId) => validTabIds.has(tabId));
    const viewStates = Object.fromEntries(
      Object.entries(pane.viewStates).filter(([tabId]) =>
        validTabIds.has(tabId),
      ),
    );
    return {
      ...pane,
      tabIds,
      activeTabId: tabIds.includes(pane.activeTabId ?? "")
        ? pane.activeTabId
        : (tabIds[0] ?? null),
      viewStates,
    };
  });
  return collapseEmptyPanes(nextPanes, activePaneId);
}

export function reorderPaneTab(
  panes: EditorPaneState[],
  paneId: PaneId,
  sourceId: string,
  targetId: string,
  edge: "before" | "after",
): EditorPaneState[] {
  if (sourceId === targetId) {
    return panes;
  }
  return panes.map((pane) => {
    if (pane.id !== paneId) {
      return pane;
    }
    const sourceIndex = pane.tabIds.indexOf(sourceId);
    const targetIndex = pane.tabIds.indexOf(targetId);
    if (sourceIndex < 0 || targetIndex < 0) {
      return pane;
    }
    const next = pane.tabIds.filter((tabId) => tabId !== sourceId);
    const nextTargetIndex = next.indexOf(targetId);
    next.splice(
      edge === "before" ? nextTargetIndex : nextTargetIndex + 1,
      0,
      sourceId,
    );
    return next.every((tabId, index) => tabId === pane.tabIds[index])
      ? pane
      : { ...pane, tabIds: next };
  });
}

export function movePaneTabByOffset(
  panes: EditorPaneState[],
  paneId: PaneId,
  tabId: string,
  offset: -1 | 1,
): EditorPaneState[] {
  return panes.map((pane) => {
    if (pane.id !== paneId) {
      return pane;
    }
    const index = pane.tabIds.indexOf(tabId);
    const targetIndex = index + offset;
    if (index < 0 || targetIndex < 0 || targetIndex >= pane.tabIds.length) {
      return pane;
    }
    const next = [...pane.tabIds];
    const [moved] = next.splice(index, 1);
    next.splice(targetIndex, 0, moved);
    return { ...pane, tabIds: next };
  });
}
