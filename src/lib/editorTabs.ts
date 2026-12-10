import type { EditorTab, FilePayload } from "../types";

let untitledCounter = 1;

export function fileName(path: string) {
  const normalized = path.replaceAll("\\", "/");
  return normalized.slice(normalized.lastIndexOf("/") + 1) || "untitled";
}

export function comparablePath(path: string) {
  let normalized = path.replaceAll("\\", "/");
  if (normalized.startsWith("//?/UNC/")) {
    normalized = `//${normalized.slice(8)}`;
  } else if (normalized.startsWith("//?/")) {
    normalized = normalized.slice(4);
  }
  return normalized.toLowerCase();
}

export function samePath(left: string | null, right: string | null) {
  return Boolean(
    left && right && comparablePath(left) === comparablePath(right),
  );
}

export function isDirty(tab: EditorTab) {
  return tab.content !== tab.savedContent;
}

export function hasExternalDiskConflict(
  tab: Pick<EditorTab, "content" | "savedContent">,
  diskContent: string,
) {
  return diskContent !== tab.savedContent && diskContent !== tab.content;
}

export function createUntitledTab(): EditorTab {
  const number = untitledCounter++;
  return {
    id: crypto.randomUUID(),
    path: null,
    name: number === 1 ? "untitled" : `untitled-${number}`,
    content: "",
    savedContent: "",
    encoding: "UTF-8",
    cursor: 0,
    line: 1,
    column: 1,
    scrollTop: 0,
  };
}

export function tabFromPayload(payload: FilePayload): EditorTab {
  return {
    id: crypto.randomUUID(),
    path: payload.path,
    name: payload.name || fileName(payload.path),
    content: payload.content,
    savedContent: payload.content,
    encoding: payload.encoding || "UTF-8",
    cursor: 0,
    line: 1,
    column: 1,
    scrollTop: 0,
  };
}
