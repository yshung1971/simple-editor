const EXTERNAL_PROTOCOLS = new Set(["http:", "https:", "mailto:"]);
const EXTERNAL_URL_CANDIDATE = /(?:https?:\/\/|mailto:)[^\s<>"'`[\]{}|\\]+/gi;

function countCharacter(text: string, character: string) {
  let count = 0;
  for (const value of text) {
    if (value === character) {
      count += 1;
    }
  }
  return count;
}

function trimUrlCandidate(raw: string) {
  let end = raw.length;
  while (end > 0) {
    const character = raw[end - 1];
    if (".,;:!?".includes(character)) {
      end -= 1;
      continue;
    }
    if (character === ")") {
      const candidate = raw.slice(0, end);
      if (countCharacter(candidate, ")") > countCharacter(candidate, "(")) {
        end -= 1;
        continue;
      }
    }
    break;
  }
  return raw.slice(0, end);
}

export function normalizeExternalUrl(
  url: string,
  baseUrl = "http://localhost/",
) {
  if (!/^(https?|mailto):/i.test(url.trim())) {
    return null;
  }
  let parsed: URL;
  try {
    parsed = new URL(url, baseUrl);
  } catch {
    return null;
  }
  return EXTERNAL_PROTOCOLS.has(parsed.protocol) ? parsed.href : null;
}

export type ExternalUrlMatch = {
  url: string;
  from: number;
  to: number;
};

export function findExternalUrlAtPosition(
  text: string,
  position: number,
): ExternalUrlMatch | null {
  if (position < 0 || position > text.length) {
    return null;
  }

  EXTERNAL_URL_CANDIDATE.lastIndex = 0;
  for (const match of text.matchAll(EXTERNAL_URL_CANDIDATE)) {
    const from = match.index;
    const candidate = trimUrlCandidate(match[0]);
    const to = from + candidate.length;
    if (position < from || position > to) {
      continue;
    }
    const url = normalizeExternalUrl(candidate);
    if (url) {
      return { url, from, to };
    }
  }
  return null;
}
