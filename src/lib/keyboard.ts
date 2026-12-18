export type KeyLike = {
  key: string;
  code?: string;
  ctrlKey?: boolean;
  metaKey?: boolean;
  altKey?: boolean;
  shiftKey?: boolean;
  isComposing?: boolean;
  keyCode?: number;
};

export type CommandCategory =
  "file" | "edit" | "view" | "tabs" | "tools" | "window" | "help";

export type AppCommand = {
  id: string;
  category: CommandCategory;
  label: string;
  keywords?: string;
  shortcut?: string;
  aliases?: string[];
  enabled?: boolean;
  run: () => void | Promise<void>;
};

function normalizedKey(event: KeyLike) {
  if (event.code === "Backslash") {
    return "\\";
  }
  if (event.code?.startsWith("Key")) {
    return event.code.slice(3);
  }
  if (event.code?.startsWith("Digit")) {
    return event.code.slice(5);
  }
  if (event.code === "NumpadAdd") {
    return "+";
  }
  if (event.code === "NumpadSubtract") {
    return "-";
  }
  if (event.code === "Numpad0") {
    return "0";
  }
  if (event.code === "Space" || event.key === " ") {
    return "Space";
  }
  if (event.key.length === 1) {
    return event.key.toUpperCase();
  }
  return event.key;
}

export function normalizeShortcut(event: KeyLike) {
  if (event.isComposing || event.keyCode === 229) {
    return null;
  }
  const hasModifier = Boolean(
    event.ctrlKey || event.metaKey || event.altKey || event.shiftKey,
  );
  if (!hasModifier && (event.key === "Process" || event.key === "Dead")) {
    return null;
  }

  const key = normalizedKey(event);
  if (!key || key === "Unidentified") {
    return null;
  }

  const parts: string[] = [];
  if (event.ctrlKey || event.metaKey) {
    parts.push("Ctrl");
  }
  if (event.altKey) {
    parts.push("Alt");
  }
  if (event.shiftKey) {
    parts.push("Shift");
  }
  parts.push(key);
  return parts.join("+");
}

export function matchesShortcut(event: KeyLike, shortcut: string) {
  const normalized = normalizeShortcut(event);
  return normalized !== null && normalized === shortcut;
}

export function nextEnabledIndex(
  current: number,
  delta: number,
  items: Array<{ disabled?: boolean; enabled?: boolean }>,
) {
  if (items.length === 0) {
    return -1;
  }
  const direction = delta < 0 ? -1 : 1;
  const isDisabled = (item: { disabled?: boolean; enabled?: boolean }) =>
    Boolean(item.disabled || item.enabled === false);
  if (current < 0) {
    if (direction > 0) {
      for (let index = 0; index < items.length; index += 1) {
        if (!isDisabled(items[index])) {
          return index;
        }
      }
      return -1;
    }
    for (let index = items.length - 1; index >= 0; index -= 1) {
      if (!isDisabled(items[index])) {
        return index;
      }
    }
    return -1;
  }
  let index = current;
  for (let attempts = 0; attempts < items.length; attempts += 1) {
    index = (index + direction + items.length) % items.length;
    if (!isDisabled(items[index])) {
      return index;
    }
  }
  return -1;
}

export function filterCommands(commands: AppCommand[], query: string) {
  const normalized = query.trim().toLocaleLowerCase();
  const available = commands.filter((command) => command.enabled !== false);
  if (!normalized) {
    return available;
  }
  const terms = normalized.split(/\s+/);
  return available
    .map((command) => {
      const label = command.label.toLocaleLowerCase();
      const haystack =
        `${label} ${command.id} ${command.keywords ?? ""} ${command.shortcut ?? ""}`.toLocaleLowerCase();
      if (!terms.every((term) => haystack.includes(term))) {
        return null;
      }
      const score = label.startsWith(normalized)
        ? 0
        : label.includes(normalized)
          ? 1
          : 2;
      return { command, score };
    })
    .filter(
      (entry): entry is { command: AppCommand; score: number } =>
        entry !== null,
    )
    .sort((left, right) => left.score - right.score)
    .map((entry) => entry.command);
}

export function tabIndexForShortcut(key: string, count: number) {
  if (count <= 0 || !/^[1-9]$/.test(key)) {
    return null;
  }
  const number = Number(key);
  if (number === 9) {
    return count - 1;
  }
  return number - 1 < count ? number - 1 : null;
}

export function tabReorderDirection(
  event: KeyLike,
  axis: "horizontal" | "vertical" = "horizontal",
) {
  if (event.isComposing || event.keyCode === 229) {
    return null;
  }
  const backwardKey = axis === "horizontal" ? "ArrowLeft" : "ArrowUp";
  const forwardKey = axis === "horizontal" ? "ArrowRight" : "ArrowDown";
  if (
    !(event.ctrlKey || event.metaKey) ||
    event.altKey ||
    event.shiftKey ||
    (event.key !== backwardKey && event.key !== forwardKey)
  ) {
    return null;
  }
  return event.key === backwardKey ? -1 : 1;
}
