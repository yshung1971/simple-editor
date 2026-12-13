import { getSearchQuery, SearchQuery } from "@codemirror/search";
import type { EditorState } from "@codemirror/state";

export type SearchQueryPatch = Partial<
  Pick<
    SearchQuery,
    "search" | "caseSensitive" | "literal" | "regexp" | "replace" | "wholeWord"
  >
>;

export type SearchMatchSummary = {
  current: number;
  total: number;
};

export type SearchLineMatches = {
  activeLine: number | null;
  lines: number[];
};

export function updateSearchQuery(
  current: SearchQuery,
  patch: SearchQueryPatch,
) {
  return new SearchQuery({
    search: patch.search ?? current.search,
    caseSensitive: patch.caseSensitive ?? current.caseSensitive,
    literal: patch.literal ?? current.literal,
    regexp: patch.regexp ?? current.regexp,
    replace: patch.replace ?? current.replace,
    wholeWord: patch.wholeWord ?? current.wholeWord,
    test: current.test,
  });
}

export function searchMatchSummary(state: EditorState): SearchMatchSummary {
  const query = getSearchQuery(state);
  if (!query.valid) {
    return { current: 0, total: 0 };
  }

  const selection = state.selection.main;
  let current = 0;
  let total = 0;
  const cursor = query.getCursor(state);

  for (let next = cursor.next(); !next.done; next = cursor.next()) {
    total += 1;
    if (next.value.from === selection.from && next.value.to === selection.to) {
      current = total;
    }
  }

  return { current, total };
}

export function searchMatchLines(state: EditorState): SearchLineMatches {
  const query = getSearchQuery(state);
  if (!query.valid || !query.search) {
    return { activeLine: null, lines: [] };
  }

  const selection = state.selection.main;
  const lines = new Set<number>();
  let activeLine: number | null = null;
  const cursor = query.getCursor(state);

  for (let next = cursor.next(); !next.done; next = cursor.next()) {
    const line = state.doc.lineAt(next.value.from);
    lines.add(line.number);
    if (next.value.from === selection.from && next.value.to === selection.to) {
      activeLine = line.number;
    }
  }

  return { activeLine, lines: Array.from(lines) };
}
