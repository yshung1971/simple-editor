import { samePath } from "./editorTabs.ts";

export const MIN_RECENT_FILES = 3;
export const MAX_RECENT_FILES = 10;
export const DEFAULT_RECENT_FILES = 5;

export function addRecentPath(current: readonly string[], path: string) {
  const normalizedPath = path.trim();
  if (!normalizedPath) {
    return [...current];
  }
  return [
    normalizedPath,
    ...current.filter((candidate) => !samePath(candidate, normalizedPath)),
  ].slice(0, MAX_RECENT_FILES);
}

export function normalizeRecentPaths(value: unknown) {
  if (!Array.isArray(value)) {
    return [];
  }

  const paths: string[] = [];
  for (const item of value) {
    if (typeof item !== "string") {
      continue;
    }
    const path = item.trim();
    if (!path || paths.some((candidate) => samePath(candidate, path))) {
      continue;
    }
    paths.push(path);
    if (paths.length === MAX_RECENT_FILES) {
      break;
    }
  }
  return paths;
}
