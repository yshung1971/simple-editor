export type FontPreset = {
  id: string;
  label: string;
  family: string;
  systemFamily?: string;
};

export type SystemFont = {
  family: string;
  monospace: boolean;
};

export const DEFAULT_EDITOR_FONT_FAMILY =
  '"Cascadia Code", "Cascadia Mono", Consolas, "Courier New", monospace';
export const DEFAULT_PREVIEW_FONT_FAMILY = "Charter, Georgia, serif";

function quoteFontFamily(family: string) {
  const escaped = family.replaceAll("\\", "\\\\").replaceAll('"', '\\"');
  return `"${escaped}"`;
}

export function cssFontFamilyStack(family: string, monospace: boolean) {
  return `${quoteFontFamily(family)}, ${monospace ? "monospace" : "sans-serif"}`;
}

export function primaryFontFamily(value: string) {
  const normalized = value.trim();
  const quoted = normalized.match(/^"((?:\\.|[^"])*)"/);
  if (quoted) {
    return quoted[1].replace(/\\(["\\])/g, "$1").trim();
  }
  return (normalized.split(",")[0] ?? normalized)
    .trim()
    .replace(/^['"]|['"]$/g, "");
}

export function normalizeSystemFonts(fonts: readonly SystemFont[]) {
  const families = new Map<string, SystemFont>();
  for (const font of fonts) {
    const family = font.family.trim();
    if (!family || family.startsWith("@")) {
      continue;
    }
    const key = family.toLocaleLowerCase();
    const existing = families.get(key);
    families.set(key, {
      family: existing?.family ?? family,
      monospace: Boolean(existing?.monospace || font.monospace),
    });
  }
  return [...families.values()].sort(
    (left, right) =>
      Number(right.monospace) - Number(left.monospace) ||
      left.family.localeCompare(right.family, undefined, {
        sensitivity: "base",
        numeric: true,
      }) ||
      left.family.localeCompare(right.family),
  );
}

export function systemFontPreset(font: SystemFont): FontPreset {
  return {
    id: `system:${font.family.toLocaleLowerCase()}`,
    label: font.family,
    family: cssFontFamilyStack(font.family, font.monospace),
    systemFamily: font.family,
  };
}

export function systemFontGroups(fonts: readonly SystemFont[]) {
  const normalized = normalizeSystemFonts(fonts);
  return {
    monospace: normalized
      .filter((font) => font.monospace)
      .map(systemFontPreset),
    other: normalized.filter((font) => !font.monospace).map(systemFontPreset),
  };
}

export function findFontPreset(value: string, presets: readonly FontPreset[]) {
  const normalized = value.trim();
  const primary = primaryFontFamily(normalized).toLocaleLowerCase();
  return presets.find(
    (preset) =>
      preset.family === normalized ||
      (preset.systemFamily !== undefined &&
        preset.systemFamily.toLocaleLowerCase() === primary),
  );
}
