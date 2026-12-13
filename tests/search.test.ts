import assert from "node:assert/strict";
import test from "node:test";
import {
  getSearchQuery,
  SearchQuery,
  search,
  setSearchQuery,
} from "@codemirror/search";
import { EditorState } from "@codemirror/state";
import { searchMatchSummary, updateSearchQuery } from "../src/lib/search.ts";

const source = "alpha one\nbeta two\nalpha three\ngamma four\nalpha five";

function searchState(query: SearchQuery) {
  return EditorState.create({
    doc: source,
    extensions: [search()],
  }).update({
    effects: setSearchQuery.of(query),
  }).state;
}

test("search match summary reports the selected match and total", () => {
  const state = searchState(new SearchQuery({ search: "alpha" })).update({
    selection: { anchor: 0, head: 5 },
  }).state;

  assert.deepEqual(searchMatchSummary(state), { current: 1, total: 3 });
});

test("search query updates preserve existing options", () => {
  const current = new SearchQuery({
    search: "alpha",
    caseSensitive: false,
    replace: "beta",
  });
  const updated = updateSearchQuery(current, {
    search: "gamma",
    caseSensitive: true,
  });

  assert.equal(updated.search, "gamma");
  assert.equal(updated.caseSensitive, true);
  assert.equal(updated.replace, "beta");
});

test("invalid regular expressions report no matches", () => {
  const state = searchState(new SearchQuery({ search: "[", regexp: true }));

  assert.deepEqual(searchMatchSummary(state), { current: 0, total: 0 });
  assert.equal(getSearchQuery(state).valid, false);
});
