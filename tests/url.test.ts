import assert from "node:assert/strict";
import test from "node:test";
import { normalizeExternalUrl } from "../src/lib/url.ts";

test("external URL normalization allows only browser-safe protocols", () => {
  assert.equal(
    normalizeExternalUrl("https://example.com/path"),
    "https://example.com/path",
  );
  assert.equal(
    normalizeExternalUrl("mailto:hello@example.com"),
    "mailto:hello@example.com",
  );
  assert.equal(normalizeExternalUrl("javascript:alert(1)"), null);
  assert.equal(normalizeExternalUrl("file:///C:/Windows/win.ini"), null);
  assert.equal(normalizeExternalUrl("data:text/html,test"), null);
  assert.equal(normalizeExternalUrl("/relative/path"), null);
});
