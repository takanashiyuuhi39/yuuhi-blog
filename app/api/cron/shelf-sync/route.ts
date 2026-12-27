import { timingSafeEqual } from "node:crypto";
import { revalidatePath } from "next/cache";
import { respond } from "@/app/api/shelf-sync";
import { readSyncConfig, syncBangumi } from "@/lib/bangumi-sync";
import { readSteamSyncConfig, syncSteam } from "@/lib/steam-sync";

export async function POST(request: Request) {
  const secret = process.env.CRON_SYNC_SECRET?.trim();
  if (!secret) return respond({ error: "定时同步未启用。" }, 503);
  const expected = Buffer.from("Bearer " + secret);
  const actual = Buffer.from(request.headers.get("authorization") ?? "");
  if (expected.length !== actual.length || !timingSafeEqual(expected, actual))
    return respond({ error: "定时同步凭据无效。" }, 401);

  const started = Date.now();
  const results: Record<string, unknown> = {};
  let anyChanged = false;

  type SyncResult = Awaited<ReturnType<typeof syncBangumi | typeof syncSteam>>;
  async function run(
    source: "bangumi" | "steam",
    sync: () => Promise<SyncResult | null>,
  ) {
    const start = Date.now();
    let result: SyncResult | null | undefined;
    try {
      result = await sync();
      results[source] = result ?? { skipped: true };
    } catch {
      results[source] = { status: 500, error: "同步失败" };
    }
    const summary = result?.summary;
    if (
      summary?.created ||
      summary?.updated ||
      (summary && "enriched" in summary && summary.enriched)
    ) {
      anyChanged = true;
    }

    // Only project counters into logs. Summaries may include upstream errors.
    return {
      source,
      status: result === null ? ("skipped" as const) : (result?.status ?? 500),
      elapsedMs: Date.now() - start,
      created: summary?.created ?? 0,
      updated: summary?.updated ?? 0,
      skipped: summary?.skipped ?? 0,
      failed: summary?.failed ?? (result === null ? 0 : 1),
    };
  }

  const sources = [
    await run("bangumi", async () => {
      const cfg = await readSyncConfig();
      return !cfg.migrationRequired && cfg.username ? syncBangumi() : null;
    }),
    await run("steam", async () => {
      const cfg = await readSteamSyncConfig();
      return !cfg.migrationRequired && cfg.enabled && cfg.configured
        ? syncSteam()
        : null;
    }),
  ];

  if (anyChanged) {
    revalidatePath("/");
    revalidatePath("/shelf");
    revalidatePath("/shelf/[id]", "page");
    revalidatePath("/sitemap.xml");
  }
  revalidatePath("/admin");
  const attempted = sources.filter((s) => s.status !== "skipped");
  const failures = sources.filter(
    (s) => s.status !== "skipped" && s.status >= 400,
  ).length;
  const status = !failures ? 200 : failures === attempted.length ? 500 : 207;
  const log = JSON.stringify({
    event: "shelf-sync",
    status,
    elapsedMs: Date.now() - started,
    sources,
  });
  if (status === 500) console.error(log);
  else if (status === 207) console.warn(log);
  else console.info(log);
  return respond(results, status);
}
