import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import {
  findExternalUrlAtPosition,
  normalizeExternalUrl,
} from "../src/lib/url.ts";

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

test("external URL lookup finds URLs at editor positions", () => {
  const bare = "See https://example.com/path now";
  assert.deepEqual(findExternalUrlAtPosition(bare, bare.indexOf("example")), {
    url: "https://example.com/path",
    from: 4,
    to: 28,
  });
  assert.equal(findExternalUrlAtPosition(bare, 2), null);
  assert.deepEqual(findExternalUrlAtPosition("mailto:hello@example.com", 6), {
    url: "mailto:hello@example.com",
    from: 0,
    to: 24,
  });
});

test("external URL lookup trims Markdown and sentence punctuation safely", () => {
  const markdown = "[Video](https://www.youtube.com/watch?v=ezFxXRWquQ0)";
  assert.deepEqual(
    findExternalUrlAtPosition(markdown, markdown.indexOf("youtube")),
    {
      url: "https://www.youtube.com/watch?v=ezFxXRWquQ0",
      from: 8,
      to: markdown.length - 1,
    },
  );

  const sentence = "Visit (https://example.com/test).";
  assert.deepEqual(
    findExternalUrlAtPosition(sentence, sentence.indexOf("example")),
    {
      url: "https://example.com/test",
      from: 7,
      to: 31,
    },
  );

  const balanced = "https://en.wikipedia.org/wiki/Foo_(bar)";
  assert.equal(findExternalUrlAtPosition(balanced, 10)?.url, balanced);
});

test("external URL lookup handles multiple URLs and rejects unsupported schemes", () => {
  const line =
    "[one](https://one.example) https://two.example/path javascript:alert(1)";
  assert.equal(
    findExternalUrlAtPosition(line, line.indexOf("one.example"))?.url,
    "https://one.example/",
  );
  assert.equal(
    findExternalUrlAtPosition(line, line.indexOf("two.example"))?.url,
    "https://two.example/path",
  );
  assert.equal(
    findExternalUrlAtPosition(line, line.indexOf("javascript")),
    null,
  );
  assert.equal(findExternalUrlAtPosition("www.example.com", 4), null);
});

test("Tauri opener capability grants default web URL scopes", () => {
  const capability = JSON.parse(
    readFileSync(
      new URL("../src-tauri/capabilities/default.json", import.meta.url),
      "utf8",
    ),
  ) as { permissions: string[] };

  assert.equal(capability.permissions.includes("opener:allow-open-url"), true);
  assert.equal(
    capability.permissions.includes("opener:allow-default-urls"),
    true,
  );
});
