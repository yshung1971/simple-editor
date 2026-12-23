import assert from "node:assert/strict";
import test from "node:test";
import { windowDragDoubleClickAction } from "../src/lib/windowGestures.ts";

test("window drag region double-click toggles maximize only with Ctrl or Meta", () => {
  assert.equal(windowDragDoubleClickAction({}), "new-tab");
  assert.equal(
    windowDragDoubleClickAction({ ctrlKey: false, metaKey: false }),
    "new-tab",
  );
  assert.equal(
    windowDragDoubleClickAction({ ctrlKey: true }),
    "toggle-maximize",
  );
  assert.equal(
    windowDragDoubleClickAction({ metaKey: true }),
    "toggle-maximize",
  );
});
