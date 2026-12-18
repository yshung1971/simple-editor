import type { EditorPaneState, EditorTab, EditorViewState } from "../types";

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
    pinnedTabIds: [],
    readOnlyTabIds: [],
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
      pinnedTabIds: [],
      readOnlyTabIds: [],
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

export function isTabPinned(
  pane: EditorPaneState | null | undefined,
  tabId: string,
): boolean {
  return Boolean(pane?.pinnedTabIds?.includes(tabId));
}

export function isTabReadOnly(
  pane: EditorPaneState | null | undefined,
  tabId: string,
): boolean {
  return Boolean(pane?.readOnlyTabIds?.includes(tabId));
}

export function normalizePaneTabFlags(pane: EditorPaneState): EditorPaneState {
  const uniqueTabIds = [...new Set(pane.tabIds)];
  const validIds = new Set(uniqueTabIds);
  const pinnedSource = Array.isArray(pane.pinnedTabIds)
    ? pane.pinnedTabIds
    : [];
  const readOnlySource = Array.isArray(pane.readOnlyTabIds)
    ? pane.readOnlyTabIds
    : [];
  const pinnedSet = new Set(
    pinnedSource.filter((tabId) => validIds.has(tabId)),
  );
  const pinnedTabIds = uniqueTabIds.filter((tabId) => pinnedSet.has(tabId));
  const tabIds = [
    ...pinnedTabIds,
    ...uniqueTabIds.filter((tabId) => !pinnedSet.has(tabId)),
  ];
  const readOnlySet = new Set(
    readOnlySource.filter((tabId) => validIds.has(tabId)),
  );
  return {
    ...pane,
    tabIds,
    pinnedTabIds,
    readOnlyTabIds: tabIds.filter((tabId) => readOnlySet.has(tabId)),
  };
}

type RestoredPaneInput = {
  id?: string;
  tabIds?: string[];
  pinnedTabIds?: string[];
  readOnlyTabIds?: string[];
  activeTabId?: string | null;
  viewStates?: Record<string, Partial<EditorViewState> | undefined>;
};

function normalizeStoredViewState(
  raw: Partial<EditorViewState> | undefined,
  contentLength: number,
): EditorViewState {
  const cursor = Math.min(
    contentLength,
    Math.max(0, Math.trunc(Number(raw?.cursor) || 0)),
  );
  return {
    cursor,
    line:
      Number.isFinite(raw?.line) && Number(raw?.line) > 0
        ? Math.trunc(Number(raw?.line))
        : 1,
    column:
      Number.isFinite(raw?.column) && Number(raw?.column) > 0
        ? Math.trunc(Number(raw?.column))
        : 1,
    scrollTop: Math.max(0, Number(raw?.scrollTop) || 0),
  };
}

export function normalizeRestoredPanes(
  rawPanes: readonly RestoredPaneInput[] | undefined,
  tabs: readonly (Pick<EditorTab, "id" | "content"> & {
    cursor?: number;
    line?: number;
    column?: number;
    scrollTop?: number;
  })[],
  legacyActiveTabId: string | null,
): EditorPaneState[] {
  const tabById = new Map(tabs.map((tab) => [tab.id, tab]));
  const panes: EditorPaneState[] = [];

  for (const paneId of ["left", "right"] as const) {
    const rawPane = rawPanes?.find((pane) => pane?.id === paneId);
    if (!rawPane || !Array.isArray(rawPane.tabIds)) {
      continue;
    }
    const tabIds = [
      ...new Set(
        rawPane.tabIds.filter(
          (tabId): tabId is string =>
            typeof tabId === "string" && tabById.has(tabId),
        ),
      ),
    ];
    if (tabIds.length === 0) {
      continue;
    }
    const requestedActiveTabId = rawPane.activeTabId ?? null;
    const normalized = normalizePaneTabFlags({
      id: paneId,
      tabIds,
      pinnedTabIds: Array.isArray(rawPane.pinnedTabIds)
        ? rawPane.pinnedTabIds
        : [],
      readOnlyTabIds: Array.isArray(rawPane.readOnlyTabIds)
        ? rawPane.readOnlyTabIds
        : [],
      activeTabId: requestedActiveTabId,
      viewStates: Object.fromEntries(
        tabIds.map((tabId) => [
          tabId,
          normalizeStoredViewState(
            rawPane.viewStates?.[tabId],
            tabById.get(tabId)?.content.length ?? 0,
          ),
        ]),
      ),
    });
    panes.push({
      ...normalized,
      activeTabId:
        normalized.activeTabId &&
        normalized.tabIds.includes(normalized.activeTabId)
          ? normalized.activeTabId
          : (normalized.tabIds[0] ?? null),
    });
  }

  if (panes.length === 0) {
    const tabIds = tabs.map((tab) => tab.id);
    return [
      {
        id: LEFT_PANE_ID,
        tabIds,
        pinnedTabIds: [],
        readOnlyTabIds: [],
        activeTabId: tabIds.includes(legacyActiveTabId ?? "")
          ? legacyActiveTabId
          : (tabIds[0] ?? null),
        viewStates: Object.fromEntries(
          tabs.map((tab) => [
            tab.id,
            normalizeStoredViewState(tab, tab.content.length),
          ]),
        ),
      },
    ];
  }

  if (panes.length === 1) {
    return [{ ...panes[0], id: LEFT_PANE_ID }];
  }
  return [
    { ...panes[0], id: LEFT_PANE_ID },
    { ...panes[1], id: RIGHT_PANE_ID },
  ];
}

export function togglePaneTabPin(
  panes: EditorPaneState[],
  paneId: PaneId,
  tabId: string,
): EditorPaneState[] {
  return panes.map((pane) => {
    if (pane.id !== paneId || !pane.tabIds.includes(tabId)) {
      return pane;
    }
    const normalized = normalizePaneTabFlags(pane);
    if (isTabPinned(normalized, tabId)) {
      const pinnedTabIds = normalized.pinnedTabIds.filter((id) => id !== tabId);
      const tabIds = normalized.tabIds.filter((id) => id !== tabId);
      tabIds.splice(pinnedTabIds.length, 0, tabId);
      return { ...normalized, tabIds, pinnedTabIds };
    }
    const tabIds = normalized.tabIds.filter((id) => id !== tabId);
    tabIds.splice(normalized.pinnedTabIds.length, 0, tabId);
    return {
      ...normalized,
      tabIds,
      pinnedTabIds: [...normalized.pinnedTabIds, tabId],
    };
  });
}

export function togglePaneTabReadOnly(
  panes: EditorPaneState[],
  paneId: PaneId,
  tabId: string,
): EditorPaneState[] {
  return panes.map((pane) => {
    if (pane.id !== paneId || !pane.tabIds.includes(tabId)) {
      return pane;
    }
    const normalized = normalizePaneTabFlags(pane);
    const readOnly = new Set(normalized.readOnlyTabIds);
    if (readOnly.has(tabId)) {
      readOnly.delete(tabId);
    } else {
      readOnly.add(tabId);
    }
    return {
      ...normalized,
      readOnlyTabIds: normalized.tabIds.filter((id) => readOnly.has(id)),
    };
  });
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
        pinnedTabIds: [],
        readOnlyTabIds: [],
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
  const rawSource = getPane(panes, sourcePaneId);
  if (!rawSource?.tabIds.includes(tabId)) {
    return { panes, activePaneId: sourcePaneId, changed: false };
  }
  const source = normalizePaneTabFlags(rawSource);
  const destinationId = otherPaneId(sourcePaneId);
  const rawDestination = getPane(panes, destinationId);
  const destination = rawDestination
    ? normalizePaneTabFlags(rawDestination)
    : null;
  if (!destination && source.tabIds.length <= 1) {
    return { panes, activePaneId: sourcePaneId, changed: false };
  }

  const movedPinned = isTabPinned(source, tabId);
  const movedReadOnly = isTabReadOnly(source, tabId);
  const sourceIndex = source.tabIds.indexOf(tabId);
  const nextSourceTabIds = source.tabIds.filter((id) => id !== tabId);
  const sourceViewStates = { ...source.viewStates };
  const movedViewState = sourceViewStates[tabId] ?? { ...EMPTY_VIEW_STATE };
  delete sourceViewStates[tabId];
  const nextSource: EditorPaneState = {
    ...source,
    tabIds: nextSourceTabIds,
    pinnedTabIds: source.pinnedTabIds.filter((id) => id !== tabId),
    readOnlyTabIds: source.readOnlyTabIds.filter((id) => id !== tabId),
    activeTabId:
      source.activeTabId === tabId
        ? (nextSourceTabIds[
            Math.min(sourceIndex, nextSourceTabIds.length - 1)
          ] ?? null)
        : source.activeTabId,
    viewStates: sourceViewStates,
  };

  let nextDestination: EditorPaneState;
  if (!destination) {
    nextDestination = {
      id: destinationId,
      tabIds: [tabId],
      pinnedTabIds: movedPinned ? [tabId] : [],
      readOnlyTabIds: movedReadOnly ? [tabId] : [],
      activeTabId: tabId,
      viewStates: { [tabId]: movedViewState },
    };
  } else if (destination.tabIds.includes(tabId)) {
    nextDestination = { ...destination, activeTabId: tabId };
  } else {
    const tabIds = [...destination.tabIds];
    tabIds.splice(
      movedPinned ? destination.pinnedTabIds.length : tabIds.length,
      0,
      tabId,
    );
    nextDestination = {
      ...destination,
      tabIds,
      pinnedTabIds: movedPinned
        ? [...destination.pinnedTabIds, tabId]
        : destination.pinnedTabIds,
      readOnlyTabIds: movedReadOnly
        ? [...destination.readOnlyTabIds, tabId]
        : destination.readOnlyTabIds,
      activeTabId: tabId,
      viewStates: {
        ...destination.viewStates,
        [tabId]: destination.viewStates[tabId] ?? movedViewState,
      },
    };
  }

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
      pinnedTabIds: pane.pinnedTabIds.filter((id) => !removed.has(id)),
      readOnlyTabIds: pane.readOnlyTabIds.filter((id) => !removed.has(id)),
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
    const normalized = normalizePaneTabFlags(pane);
    const tabIds = normalized.tabIds.filter((tabId) => validTabIds.has(tabId));
    const viewStates = Object.fromEntries(
      Object.entries(pane.viewStates).filter(([tabId]) =>
        validTabIds.has(tabId),
      ),
    );
    return {
      ...normalized,
      tabIds,
      pinnedTabIds: normalized.pinnedTabIds.filter((tabId) =>
        validTabIds.has(tabId),
      ),
      readOnlyTabIds: normalized.readOnlyTabIds.filter((tabId) =>
        validTabIds.has(tabId),
      ),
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
    const normalized = normalizePaneTabFlags(pane);
    if (
      !normalized.tabIds.includes(sourceId) ||
      !normalized.tabIds.includes(targetId)
    ) {
      return normalized;
    }
    const sourcePinned = isTabPinned(normalized, sourceId);
    const pinnedLength = normalized.pinnedTabIds.length;
    const pinnedRemaining = pinnedLength - (sourcePinned ? 1 : 0);
    const withoutSource = normalized.tabIds.filter(
      (tabId) => tabId !== sourceId,
    );
    const targetIndex = withoutSource.indexOf(targetId);
    const rawInsertIndex = edge === "before" ? targetIndex : targetIndex + 1;
    const minimumIndex = sourcePinned ? 0 : pinnedLength;
    const maximumIndex = sourcePinned ? pinnedRemaining : withoutSource.length;
    const insertIndex = Math.min(
      maximumIndex,
      Math.max(minimumIndex, rawInsertIndex),
    );
    const next = [...withoutSource];
    next.splice(insertIndex, 0, sourceId);
    if (next.every((tabId, index) => tabId === normalized.tabIds[index])) {
      return normalized;
    }
    return {
      ...normalized,
      tabIds: next,
      pinnedTabIds: next.slice(0, pinnedLength),
    };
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
    const normalized = normalizePaneTabFlags(pane);
    const index = normalized.tabIds.indexOf(tabId);
    const targetIndex = index + offset;
    if (index < 0) {
      return normalized;
    }
    const pinned = isTabPinned(normalized, tabId);
    const pinnedLength = normalized.pinnedTabIds.length;
    const groupStart = pinned ? 0 : pinnedLength;
    const groupEnd = pinned ? pinnedLength - 1 : normalized.tabIds.length - 1;
    if (targetIndex < groupStart || targetIndex > groupEnd) {
      return normalized;
    }
    const next = [...normalized.tabIds];
    const [moved] = next.splice(index, 1);
    next.splice(targetIndex, 0, moved);
    return {
      ...normalized,
      tabIds: next,
      pinnedTabIds: next.slice(0, pinnedLength),
    };
  });
}
