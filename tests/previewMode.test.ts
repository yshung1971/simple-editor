import assert from "node:assert/strict";
import test from "node:test";
import {
  nextPreviewMode,
  normalizePreviewMode,
} from "../src/lib/previewMode.ts";

test("preview mode cycles through off, split, and preview only", () => {
  assert.equal(nextPreviewMode("off"), "split");
  assert.equal(nextPreviewMode("split"), "previewOnly");
  assert.equal(nextPreviewMode("previewOnly"), "off");
});

test("legacy preview visibility migrates to the closest preview mode", () => {
  assert.equal(normalizePreviewMode(undefined, true), "split");
  assert.equal(normalizePreviewMode(undefined, false), "off");
  assert.equal(normalizePreviewMode("previewOnly", false), "previewOnly");
  assert.equal(normalizePreviewMode("invalid"), "split");
});
