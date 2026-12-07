import assert from "node:assert/strict";
import test from "node:test";
import {
  comparablePath,
  fileName,
  hasExternalDiskConflict,
  isDirty,
  samePath,
} from "../src/lib/editorTabs.ts";

test("fileName supports Windows and POSIX paths", () => {
  assert.equal(fileName("C:\\notes\\today.md"), "today.md");
  assert.equal(fileName("/home/user/today.md"), "today.md");
});

test("Windows paths compare case-insensitively and normalize extended prefixes", () => {
  assert.equal(
    comparablePath("\\\\?\\C:\\Notes\\Today.md"),
    comparablePath("C:\\notes\\today.md"),
  );
  assert.equal(
    comparablePath("\\\\?\\UNC\\server\\share\\Today.md"),
    comparablePath("\\\\server\\share\\today.md"),
  );
  assert.equal(samePath("C:\\Notes\\Today.md", "c:\\notes\\today.md"), true);
  assert.equal(samePath(null, "c:\\notes\\today.md"), false);
});

test("dirty and external conflict detection distinguish saved and editor content", () => {
  const tab = {
    content: "editor copy",
    savedContent: "saved copy",
  };
  assert.equal(isDirty(tab), true);
  assert.equal(hasExternalDiskConflict(tab, "saved copy"), false);
  assert.equal(hasExternalDiskConflict(tab, "editor copy"), false);
  assert.equal(hasExternalDiskConflict(tab, "external copy"), true);
});
