import type { EditorTab, FilePayload } from "../types";

let untitledCounter = 1;

export function fileName(path: string) {
  const normalized = path.replaceAll("\\", "/");
  return normalized.slice(normalized.lastIndexOf("/") + 1) || "untitled";
}

export function tabMonogram(name: string) {
  const match = name.match(/[\p{L}\p{N}]/u);
  return match ? (Array.from(match[0].toLocaleUpperCase())[0] ?? "•") : "•";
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

export type EditorLineSeparator = "\n" | "\r\n" | "\r";

export function detectEditorLineSeparator(
  content: string,
): EditorLineSeparator {
  const crlf = (content.match(/\r\n/g) ?? []).length;
  const lf = (content.match(/\n/g) ?? []).length - crlf;
  const cr = (content.match(/\r/g) ?? []).length - crlf;

  if (crlf > 0 && crlf >= lf && crlf >= cr) {
    return "\r\n";
  }
  if (cr > 0 && cr > lf) {
    return "\r";
  }
  return "\n";
}

export function normalizeLineSeparators(
  content: string,
  lineSeparator: EditorLineSeparator = "\n",
) {
  const normalized = content.replace(/\r\n|\r/g, "\n");
  return lineSeparator === "\n"
    ? normalized
    : normalized.replaceAll("\n", lineSeparator);
}

export function normalizeClipboardText(content: string, lineBreak: string) {
  const lineSeparator: EditorLineSeparator =
    lineBreak === "\r\n" || lineBreak === "\r" ? lineBreak : "\n";
  return normalizeLineSeparators(content, lineSeparator);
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
  };
}
