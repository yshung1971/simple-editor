import assert from "node:assert/strict";
import test from "node:test";
import { lineNumberLabel, maxLineNumberLabel } from "../src/lib/lineNumbers.ts";

test("absolute line numbers ignore the active line", () => {
  assert.equal(lineNumberLabel(1, 12, false), "1");
  assert.equal(lineNumberLabel(12, 12, false), "12");
  assert.equal(lineNumberLabel(30, 12, false), "30");
});

test("hybrid relative line numbers keep the active line absolute", () => {
  assert.equal(lineNumberLabel(12, 12, true), "12");
});

test("hybrid relative line numbers show distance above and below", () => {
  assert.equal(lineNumberLabel(5, 12, true), "7");
  assert.equal(lineNumberLabel(11, 12, true), "1");
  assert.equal(lineNumberLabel(13, 12, true), "1");
  assert.equal(lineNumberLabel(27, 12, true), "15");
});

test("line number spacer reserves the widest digit count", () => {
  assert.equal(maxLineNumberLabel(1), "9");
  assert.equal(maxLineNumberLabel(9), "9");
  assert.equal(maxLineNumberLabel(10), "99");
  assert.equal(maxLineNumberLabel(999), "999");
  assert.equal(maxLineNumberLabel(1000), "9999");
});
