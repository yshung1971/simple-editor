export type FontPreset = {
  id: string;
  label: string;
  family: string;
  aliases?: readonly string[];
};

export const MONOSPACE_FONT_PRESETS = [
  {
    id: "cascadia-code",
    label: "Cascadia Code",
    family:
      '"Cascadia Code", "Cascadia Mono", Consolas, "Courier New", monospace',
    aliases: ["Cascadia Code", "Cascadia Code, Consolas, monospace"],
  },
  {
    id: "consolas",
    label: "Consolas",
    family: 'Consolas, "Cascadia Mono", "Courier New", monospace',
    aliases: ["Consolas"],
  },
  {
    id: "jetbrains-mono",
    label: "JetBrains Mono",
    family: '"JetBrains Mono", "Cascadia Code", Consolas, monospace',
    aliases: ["JetBrains Mono"],
  },
  {
    id: "fira-code",
    label: "Fira Code",
    family: '"Fira Code", "Cascadia Code", Consolas, monospace',
    aliases: ["Fira Code"],
  },
  {
    id: "source-code-pro",
    label: "Source Code Pro",
    family: '"Source Code Pro", "Cascadia Code", Consolas, monospace',
    aliases: ["Source Code Pro"],
  },
  {
    id: "system-monospace",
    label: "System Monospace",
    family:
      'ui-monospace, "SFMono-Regular", Menlo, Monaco, Consolas, monospace',
    aliases: ["ui-monospace", "monospace"],
  },
] as const satisfies readonly FontPreset[];

export const SANS_SERIF_FONT_PRESETS = [
  {
    id: "segoe-ui",
    label: "Segoe UI",
    family: '"Segoe UI Variable Text", "Segoe UI", system-ui, sans-serif',
    aliases: ["Segoe UI", "Segoe UI Variable Text"],
  },
  {
    id: "system-sans",
    label: "System Sans",
    family: 'system-ui, -apple-system, "Segoe UI", sans-serif',
  },
] as const satisfies readonly FontPreset[];

export const READING_FONT_PRESETS = [
  {
    id: "charter",
    label: "Charter",
    family: "Charter, Georgia, serif",
    aliases: ["Charter"],
  },
  {
    id: "georgia",
    label: "Georgia",
    family: 'Georgia, Cambria, "Times New Roman", serif',
    aliases: ["Georgia"],
  },
  {
    id: "palatino",
    label: "Palatino",
    family: '"Iowan Old Style", "Palatino Linotype", Palatino, Georgia, serif',
    aliases: ["Palatino"],
  },
] as const satisfies readonly FontPreset[];

export type PreviewFontGroupKey = "monospace" | "sansSerif" | "reading";

export const PREVIEW_FONT_GROUPS = [
  { key: "monospace", options: MONOSPACE_FONT_PRESETS },
  { key: "sansSerif", options: SANS_SERIF_FONT_PRESETS },
  { key: "reading", options: READING_FONT_PRESETS },
] as const satisfies readonly {
  key: PreviewFontGroupKey;
  options: readonly FontPreset[];
}[];

export const PREVIEW_FONT_PRESETS = [
  ...MONOSPACE_FONT_PRESETS,
  ...SANS_SERIF_FONT_PRESETS,
  ...READING_FONT_PRESETS,
];

export function findFontPreset(value: string, presets: readonly FontPreset[]) {
  const normalized = value.trim();
  return presets.find(
    (preset) =>
      preset.family === normalized || preset.aliases?.includes(normalized),
  );
}
