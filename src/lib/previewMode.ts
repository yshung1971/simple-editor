import type { PreviewMode } from "../types";

export const DEFAULT_PREVIEW_MODE: PreviewMode = "split";

export const PREVIEW_MODE_CYCLE: readonly PreviewMode[] = [
  "off",
  "split",
  "previewOnly",
];

export function isPreviewMode(value: unknown): value is PreviewMode {
  return value === "off" || value === "split" || value === "previewOnly";
}

export function normalizePreviewMode(
  value: unknown,
  legacyPreviewVisible?: unknown,
): PreviewMode {
  if (isPreviewMode(value)) {
    return value;
  }
  if (typeof legacyPreviewVisible === "boolean") {
    return legacyPreviewVisible ? "split" : "off";
  }
  return DEFAULT_PREVIEW_MODE;
}

export function nextPreviewMode(mode: PreviewMode): PreviewMode {
  const index = PREVIEW_MODE_CYCLE.indexOf(mode);
  return PREVIEW_MODE_CYCLE[(index + 1) % PREVIEW_MODE_CYCLE.length];
}
