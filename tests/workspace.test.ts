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
      cursor: 4,
      scrollTop: 20,
    },
  ];

  const snapshot = createWorkspaceSnapshot({
    tabs,
    activeTabId: "tab-1",
    themeMode: "dark",
    previewMode: "split",
    splitPercent: 0.5,
    zoomLevel: 1,
    recentPaths: ["C:\\notes\\today.md"],
    updatedAt: 123,
  });

  assert.equal(snapshot.version, 2);
  assert.equal(snapshot.updatedAt, 123);
  assert.equal(snapshot.previewMode, "split");
  assert.equal(snapshot.tabs[0].content, "unsaved editor content");
  assert.equal(snapshot.activeTabId, "tab-1");
  assert.deepEqual(snapshot.recentPaths, ["C:\\notes\\today.md"]);
});
