const DEFAULT_SITE_URL = "http://127.0.0.1:3000";

export function siteUrl() {
  const candidate =
    process.env.NEXT_PUBLIC_SITE_URL ?? process.env.SITE_URL ?? "";
  const trimmed = candidate.trim().replace(/\/+$/, "");
  if (!trimmed) return DEFAULT_SITE_URL;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === "http:" || parsed.protocol === "https:") {
      return parsed.origin + parsed.pathname.replace(/\/+$/, "");
    }
  } catch {}
  return DEFAULT_SITE_URL;
}
