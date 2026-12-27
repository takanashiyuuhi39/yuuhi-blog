import { searchClient } from "@/lib/search-client";
import { runSiteSearch } from "@/lib/search";

const MAX_QUERY_LENGTH = 60;
const WINDOW_MS = 10_000;
const MAX_REQUESTS_PER_WINDOW = 30;
const MAX_TRACKED_KEYS = 500;

const buckets = new Map<string, { count: number; resetAt: number }>();

function checkRateLimit(key: string): boolean {
  const now = Date.now();
  if (buckets.size > MAX_TRACKED_KEYS) {
    for (const [k, v] of buckets) {
      if (v.resetAt <= now) buckets.delete(k);
    }
    while (buckets.size > MAX_TRACKED_KEYS)
      buckets.delete(buckets.keys().next().value!);
  }
  const current = buckets.get(key);
  if (!current || current.resetAt <= now) {
    buckets.set(key, { count: 1, resetAt: now + WINDOW_MS });
    return true;
  }
  if (current.count >= MAX_REQUESTS_PER_WINDOW) return false;
  current.count += 1;
  return true;
}

function respond(data: unknown, status = 200, extraHeaders?: HeadersInit) {
  return Response.json(data, {
    status,
    headers: {
      "Cache-Control": "private, no-store",
      ...extraHeaders,
    },
  });
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const raw = url.searchParams.get("q") ?? "";
  const query = raw.replace(/\s+/g, " ").trim();

  if (!query) {
    return respond({ query: "", groups: [] });
  }

  if (query.length > MAX_QUERY_LENGTH) {
    return respond(
      { error: `搜索关键词请控制在 ${MAX_QUERY_LENGTH} 个字符以内。` },
      400,
    );
  }

  const { key, cookie } = searchClient(request.headers);
  if (!checkRateLimit(key)) {
    return respond({ error: "搜索过于频繁，请稍后再试。" }, 429, {
      "Retry-After": "5",
    });
  }

  try {
    const groups = await runSiteSearch(query);
    return respond(
      { query, groups },
      200,
      cookie ? { "Set-Cookie": cookie } : undefined,
    );
  } catch {
    return respond({ error: "搜索暂时不可用，请稍后重试。" }, 503);
  }
}
