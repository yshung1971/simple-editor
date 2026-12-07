const EXTERNAL_PROTOCOLS = new Set(["http:", "https:", "mailto:"]);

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
