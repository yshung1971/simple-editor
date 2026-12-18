import assert from "node:assert/strict";
import test from "node:test";
import { createWorkspaceSnapshot } from "../src/lib/workspace.ts";

test("workspace snapshots retain unsaved content for hot exit", () => {
  const tabs = [
    {
      id: "tab-1",
      path: "C:\\notes\\today.md",
      name: "today.md",
      content: "unsaved editor content",
      savedContent: "saved content",
      encoding: "UTF-8",
    },
  ];
  const panes = [
    {
      id: "left" as const,
      tabIds: ["tab-1"],
      pinnedTabIds: [],
      readOnlyTabIds: ["tab-1"],
      activeTabId: "tab-1",
      viewStates: {
        "tab-1": { cursor: 4, line: 1, column: 5, scrollTop: 20 },
      },
    },
  ];

  const snapshot = createWorkspaceSnapshot({
    tabs,
    panes,
    activePaneId: "left",
    paneSplitPercent: 0.5,
    themeMode: "dark",
    previewMode: "split",
    splitPercent: 0.5,
    zoomLevel: 1,
    recentPaths: ["C:\\notes\\today.md"],
    updatedAt: 123,
  });

  assert.equal(snapshot.version, 4);
  assert.equal(snapshot.updatedAt, 123);
  assert.equal(snapshot.previewMode, "split");
  assert.equal(snapshot.tabs[0].content, "unsaved editor content");
  assert.equal(snapshot.activeTabId, "tab-1");
  assert.equal(snapshot.panes[0].viewStates["tab-1"].cursor, 4);
  assert.equal(snapshot.paneSplitPercent, 0.5);
  assert.deepEqual(snapshot.recentPaths, ["C:\\notes\\today.md"]);
  assert.deepEqual(snapshot.panes[0].readOnlyTabIds, ["tab-1"]);
});

test("workspace snapshots preserve a cloned document in both panes", () => {
  const tabs = [
    {
      id: "doc-1",
      path: null,
      name: "untitled",
      content: "shared draft",
      savedContent: "",
      encoding: "UTF-8",
    },
  ];
  const panes = [
    {
      id: "left" as const,
      tabIds: ["doc-1"],
      pinnedTabIds: ["doc-1"],
      readOnlyTabIds: ["doc-1"],
      activeTabId: "doc-1",
      viewStates: {
        "doc-1": { cursor: 2, line: 1, column: 3, scrollTop: 0 },
      },
    },
    {
      id: "right" as const,
      tabIds: ["doc-1"],
      pinnedTabIds: [],
      readOnlyTabIds: [],
      activeTabId: "doc-1",
      viewStates: {
        "doc-1": { cursor: 9, line: 1, column: 10, scrollTop: 40 },
      },
    },
  ];
  const snapshot = createWorkspaceSnapshot({
    tabs,
    panes,
    activePaneId: "right",
    paneSplitPercent: 0.4,
    themeMode: "light",
    previewMode: "off",
    splitPercent: 0.5,
    zoomLevel: 1,
    recentPaths: [],
  });

  assert.equal(snapshot.tabs.length, 1);
  assert.deepEqual(snapshot.panes[0].tabIds, ["doc-1"]);
  assert.deepEqual(snapshot.panes[1].tabIds, ["doc-1"]);
  assert.equal(snapshot.activePaneId, "right");
  assert.equal(snapshot.activeTabId, "doc-1");
  assert.equal(snapshot.panes[0].viewStates["doc-1"].cursor, 2);
  assert.equal(snapshot.panes[1].viewStates["doc-1"].cursor, 9);
  assert.deepEqual(snapshot.panes[0].pinnedTabIds, ["doc-1"]);
  assert.deepEqual(snapshot.panes[0].readOnlyTabIds, ["doc-1"]);
  assert.deepEqual(snapshot.panes[1].pinnedTabIds, []);
  assert.deepEqual(snapshot.panes[1].readOnlyTabIds, []);
});
