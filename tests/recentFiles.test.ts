import assert from "node:assert/strict";
import test from "node:test";
import {
  addRecentPath,
  MAX_RECENT_FILES,
  normalizeRecentPaths,
} from "../src/lib/recentFiles.ts";

test("recent paths move duplicates to the front and keep the newest 10", () => {
  let paths = ["C:\\notes\\second.md", "C:\\notes\\first.md"];
  paths = addRecentPath(paths, "c:\\NOTES\\SECOND.MD");
  assert.deepEqual(paths, ["c:\\NOTES\\SECOND.MD", "C:\\notes\\first.md"]);

  for (let index = 0; index < 12; index += 1) {
    paths = addRecentPath(paths, `C:\\notes\\${index}.md`);
  }
  assert.equal(paths.length, MAX_RECENT_FILES);
});

test("recent path restoration ignores invalid values and duplicates", () => {
  assert.deepEqual(
    normalizeRecentPaths([
      "C:\\notes\\today.md",
      null,
      "c:\\NOTES\\TODAY.MD",
      "",
      "C:\\notes\\yesterday.md",
    ]),
    ["C:\\notes\\today.md", "C:\\notes\\yesterday.md"],
  );
});
