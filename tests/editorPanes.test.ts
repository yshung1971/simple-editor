import assert from "node:assert/strict";
import test from "node:test";
import {
  addDocumentToOtherPane,
  createInitialPanes,
  getReferencedTabIds,
  movePaneTabByOffset,
  moveTabToOtherPane,
  prunePanesToTabIds,
  removeTabsFromPane,
  reorderPaneTab,
  setPaneActiveTab,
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
