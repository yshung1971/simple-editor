import assert from "node:assert/strict";
import test from "node:test";
import {
  addDocumentToOtherPane,
  createInitialPanes,
  getReferencedTabIds,
  isTabPinned,
  isTabReadOnly,
  movePaneTabByOffset,
  moveTabToOtherPane,
  normalizePaneTabFlags,
  normalizeRestoredPanes,
  prunePanesToTabIds,
  removeTabsFromPane,
  reorderPaneTab,
  setPaneActiveTab,
  togglePaneTabPin,
  togglePaneTabReadOnly,
  updatePaneViewState,
} from "../src/lib/editorPanes.ts";

test("moving a tab creates a right pane and preserves its view state", () => {
  let panes = createInitialPanes(["a", "b"], "b");
  panes = updatePaneViewState(panes, "left", "b", () => ({
    cursor: 7,
    line: 2,
    column: 3,
    scrollTop: 45,
  }));

  const result = moveTabToOtherPane(panes, "left", "b");

  assert.equal(result.changed, true);
  assert.equal(result.activePaneId, "right");
  assert.deepEqual(result.panes[0].tabIds, ["a"]);
  assert.deepEqual(result.panes[1].tabIds, ["b"]);
  assert.equal(result.panes[1].activeTabId, "b");
  assert.deepEqual(result.panes[1].viewStates.b, {
    cursor: 7,
    line: 2,
    column: 3,
    scrollTop: 45,
  });
});

test("move is rejected when it cannot create or populate another pane", () => {
  const panes = createInitialPanes(["only"], "only");
  const result = moveTabToOtherPane(panes, "left", "only");

  assert.equal(result.changed, false);
  assert.equal(result.panes.length, 1);
  assert.deepEqual(result.panes[0].tabIds, ["only"]);
});

test("cloning shares the document id while keeping independent view state", () => {
  let panes = createInitialPanes(["a", "b"], "a");
  panes = updatePaneViewState(panes, "left", "a", () => ({
    cursor: 3,
    line: 1,
    column: 4,
    scrollTop: 12,
  }));

  const cloned = addDocumentToOtherPane(panes, "left", "a");
  assert.equal(cloned.changed, true);
  assert.equal(cloned.activePaneId, "right");
  assert.deepEqual(cloned.panes[0].tabIds, ["a", "b"]);
  assert.deepEqual(cloned.panes[1].tabIds, ["a"]);
  assert.equal(cloned.panes[1].viewStates.a.cursor, 3);

  const independent = updatePaneViewState(cloned.panes, "right", "a", () => ({
    cursor: 99,
    line: 8,
    column: 2,
    scrollTop: 300,
  }));
  assert.equal(independent[0].viewStates.a.cursor, 3);
  assert.equal(independent[1].viewStates.a.cursor, 99);

  const duplicate = addDocumentToOtherPane(cloned.panes, "left", "a");
  assert.equal(duplicate.changed, false);
});

test("closing one clone keeps the document in the other pane", () => {
  const cloned = addDocumentToOtherPane(
    createInitialPanes(["a"], "a"),
    "left",
    "a",
  ).panes;

  const closedRight = removeTabsFromPane(cloned, "right", ["a"], "right");
  assert.equal(closedRight.panes.length, 1);
  assert.equal(closedRight.panes[0].id, "left");
  assert.deepEqual(closedRight.panes[0].tabIds, ["a"]);
  assert.deepEqual([...getReferencedTabIds(closedRight.panes)], ["a"]);

  const closedLeft = removeTabsFromPane(
    closedRight.panes,
    "left",
    ["a"],
    "left",
  );
  assert.deepEqual(closedLeft.panes[0].tabIds, []);
  assert.equal(getReferencedTabIds(closedLeft.panes).size, 0);
});

test("pane tab ordering is isolated from other panes", () => {
  let panes = createInitialPanes(["a", "b", "c"], "b");
  panes = reorderPaneTab(panes, "left", "c", "a", "before");
  assert.deepEqual(panes[0].tabIds, ["c", "a", "b"]);
  panes = movePaneTabByOffset(panes, "left", "b", -1);
  assert.deepEqual(panes[0].tabIds, ["c", "b", "a"]);
  assert.equal(panes[0].activeTabId, "b");
});

test("pruning unsaved documents removes clones from both panes", () => {
  const cloned = addDocumentToOtherPane(
    createInitialPanes(["clean", "dirty"], "dirty"),
    "left",
    "dirty",
  ).panes;
  const pruned = prunePanesToTabIds(cloned, new Set(["clean"]), "left");

  assert.equal(pruned.panes.length, 1);
  assert.deepEqual(pruned.panes[0].tabIds, ["clean"]);
  assert.equal(pruned.panes[0].activeTabId, "clean");
});

test("active tab selection stays inside its pane", () => {
  const panes = createInitialPanes(["a", "b"], "a");
  const updated = setPaneActiveTab(panes, "left", "b");
  assert.equal(updated[0].activeTabId, "b");
  assert.equal(setPaneActiveTab(updated, "right", "a")[0].activeTabId, "b");
});

test("pinning keeps pinned tabs at the left and unpinning returns to unpinned group", () => {
  let panes = createInitialPanes(["a", "b", "c"], "b");

  panes = togglePaneTabPin(panes, "left", "c");
  assert.deepEqual(panes[0].pinnedTabIds, ["c"]);
  assert.deepEqual(panes[0].tabIds, ["c", "a", "b"]);
  assert.equal(panes[0].activeTabId, "b");

  panes = togglePaneTabPin(panes, "left", "a");
  assert.deepEqual(panes[0].pinnedTabIds, ["c", "a"]);
  assert.deepEqual(panes[0].tabIds, ["c", "a", "b"]);

  panes = togglePaneTabPin(panes, "left", "c");
  assert.deepEqual(panes[0].pinnedTabIds, ["a"]);
  assert.deepEqual(panes[0].tabIds, ["a", "c", "b"]);
});

test("pin reorder stays inside each group and keyboard moves stop at boundaries", () => {
  let panes = createInitialPanes(["a", "b", "c", "d"], "a");
  panes = togglePaneTabPin(panes, "left", "a");
  panes = togglePaneTabPin(panes, "left", "b");

  panes = reorderPaneTab(panes, "left", "d", "a", "before");
  assert.deepEqual(panes[0].tabIds, ["a", "b", "d", "c"]);
  assert.deepEqual(panes[0].pinnedTabIds, ["a", "b"]);

  panes = reorderPaneTab(panes, "left", "a", "d", "after");
  assert.deepEqual(panes[0].tabIds, ["b", "a", "d", "c"]);
  assert.deepEqual(panes[0].pinnedTabIds, ["b", "a"]);

  assert.deepEqual(movePaneTabByOffset(panes, "left", "b", -1)[0].tabIds, [
    "b",
    "a",
    "d",
    "c",
  ]);
  assert.deepEqual(movePaneTabByOffset(panes, "left", "a", 1)[0].tabIds, [
    "b",
    "a",
    "d",
    "c",
  ]);

  panes = movePaneTabByOffset(panes, "left", "c", -1);
  assert.deepEqual(panes[0].tabIds, ["b", "a", "c", "d"]);
});

test("read-only toggles independently per pane member without moving the tab", () => {
  let panes = createInitialPanes(["a", "b"], "a");
  panes = togglePaneTabReadOnly(panes, "left", "b");

  assert.deepEqual(panes[0].tabIds, ["a", "b"]);
  assert.deepEqual(panes[0].readOnlyTabIds, ["b"]);
  assert.equal(isTabReadOnly(panes[0], "b"), true);
  assert.equal(isTabReadOnly(panes[0], "a"), false);

  panes = togglePaneTabReadOnly(panes, "left", "b");
  assert.deepEqual(panes[0].readOnlyTabIds, []);
});

test("moving a pinned read-only tab preserves flags and inserts into destination pinned group", () => {
  let panes = createInitialPanes(["p1", "u1", "u2", "ro"], "u2");
  panes = togglePaneTabPin(panes, "left", "p1");
  panes = togglePaneTabPin(panes, "left", "u2");
  panes = togglePaneTabReadOnly(panes, "left", "u2");
  assert.deepEqual(panes[0].tabIds, ["p1", "u2", "u1", "ro"]);

  panes = addDocumentToOtherPane(panes, "left", "ro").panes;
  panes = togglePaneTabPin(panes, "right", "ro");
  const moved = moveTabToOtherPane(panes, "left", "u2");

  assert.equal(moved.changed, true);
  assert.deepEqual(moved.panes[0].tabIds, ["p1", "u1", "ro"]);
  assert.deepEqual(moved.panes[0].pinnedTabIds, ["p1"]);
  assert.deepEqual(moved.panes[0].readOnlyTabIds, []);
  assert.deepEqual(moved.panes[1].tabIds, ["ro", "u2"]);
  assert.deepEqual(moved.panes[1].pinnedTabIds, ["ro", "u2"]);
  assert.deepEqual(moved.panes[1].readOnlyTabIds, ["u2"]);
  assert.equal(isTabPinned(moved.panes[1], "u2"), true);
});

test("moving a document already present in destination keeps destination flags", () => {
  let panes = createInitialPanes(["a", "b"], "a");
  panes = togglePaneTabPin(panes, "left", "a");
  panes = togglePaneTabReadOnly(panes, "left", "a");
  panes = addDocumentToOtherPane(panes, "left", "a").panes;

  const moved = moveTabToOtherPane(panes, "left", "a");

  assert.deepEqual(moved.panes[0].tabIds, ["b"]);
  assert.deepEqual(moved.panes[0].pinnedTabIds, []);
  assert.deepEqual(moved.panes[0].readOnlyTabIds, []);
  assert.deepEqual(moved.panes[1].tabIds, ["a"]);
  assert.deepEqual(moved.panes[1].pinnedTabIds, []);
  assert.deepEqual(moved.panes[1].readOnlyTabIds, []);
});

test("cloning resets pane-local pin and read-only flags", () => {
  let panes = createInitialPanes(["a", "b"], "a");
  panes = togglePaneTabPin(panes, "left", "a");
  panes = togglePaneTabReadOnly(panes, "left", "a");

  const cloned = addDocumentToOtherPane(panes, "left", "a");

  assert.deepEqual(cloned.panes[1].tabIds, ["a"]);
  assert.deepEqual(cloned.panes[1].pinnedTabIds, []);
  assert.deepEqual(cloned.panes[1].readOnlyTabIds, []);
});

test("removing and pruning tabs clean pane-local flags", () => {
  let panes = createInitialPanes(["a", "b", "c"], "a");
  panes = togglePaneTabPin(panes, "left", "c");
  panes = togglePaneTabReadOnly(panes, "left", "c");
  panes = togglePaneTabPin(panes, "left", "a");
  assert.deepEqual(panes[0].tabIds, ["c", "a", "b"]);

  const removed = removeTabsFromPane(panes, "left", ["c", "a"], "left");
  assert.deepEqual(removed.panes[0].tabIds, ["b"]);
  assert.deepEqual(removed.panes[0].pinnedTabIds, []);
  assert.deepEqual(removed.panes[0].readOnlyTabIds, []);

  const pruned = prunePanesToTabIds(panes, new Set(["c", "b"]), "left");
  assert.deepEqual(pruned.panes[0].tabIds, ["c", "b"]);
  assert.deepEqual(pruned.panes[0].pinnedTabIds, ["c"]);
  assert.deepEqual(pruned.panes[0].readOnlyTabIds, ["c"]);
});

test("normalizing pane flags removes invalid or duplicate ids and restores pinned prefix", () => {
  const normalized = normalizePaneTabFlags({
    id: "left",
    tabIds: ["u", "p", "p2"],
    pinnedTabIds: ["p", "missing", "p"],
    readOnlyTabIds: ["u", "missing", "u"],
    activeTabId: "u",
    viewStates: {},
  });

  assert.deepEqual(normalized.tabIds, ["p", "u", "p2"]);
  assert.deepEqual(normalized.pinnedTabIds, ["p"]);
  assert.deepEqual(normalized.readOnlyTabIds, ["u"]);
});

test("restoring legacy pane data defaults pin and read-only state to empty", () => {
  const panes = normalizeRestoredPanes(
    [
      {
        id: "left",
        tabIds: ["doc"],
        activeTabId: "doc",
        viewStates: {
          doc: { cursor: 99, line: 1, column: 4, scrollTop: 12 },
        },
      },
    ],
    [{ id: "doc", content: "hello" }],
    "doc",
  );

  assert.deepEqual(panes[0].pinnedTabIds, []);
  assert.deepEqual(panes[0].readOnlyTabIds, []);
  assert.equal(panes[0].viewStates.doc.cursor, 5);
});

test("restoring panes drops invalid ids and normalizes duplicated flags", () => {
  const panes = normalizeRestoredPanes(
    [
      {
        id: "left",
        tabIds: ["u", "p", "p", "missing"],
        pinnedTabIds: ["p", "missing", "p"],
        readOnlyTabIds: ["u", "missing", "u"],
        activeTabId: "missing",
      },
    ],
    [
      { id: "p", content: "p" },
      { id: "u", content: "u" },
    ],
    null,
  );

  assert.deepEqual(panes[0].tabIds, ["p", "u"]);
  assert.deepEqual(panes[0].pinnedTabIds, ["p"]);
  assert.deepEqual(panes[0].readOnlyTabIds, ["u"]);
  assert.equal(panes[0].activeTabId, "p");
});

test("restoring without pane data falls back to one editable left pane", () => {
  const panes = normalizeRestoredPanes(
    undefined,
    [
      { id: "a", content: "alpha" },
      { id: "b", content: "beta" },
    ],
    "b",
  );

  assert.deepEqual(panes[0].tabIds, ["a", "b"]);
  assert.deepEqual(panes[0].pinnedTabIds, []);
  assert.deepEqual(panes[0].readOnlyTabIds, []);
  assert.equal(panes[0].activeTabId, "b");
});
