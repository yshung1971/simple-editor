export function lineNumberLabel(
  lineNumber: number,
  activeLine: number,
  relative: boolean,
) {
  if (!relative || lineNumber === activeLine) {
    return String(lineNumber);
  }
  return String(Math.abs(lineNumber - activeLine));
}

export function maxLineNumberLabel(lines: number) {
  return "9".repeat(String(Math.max(1, Math.trunc(lines))).length);
}
