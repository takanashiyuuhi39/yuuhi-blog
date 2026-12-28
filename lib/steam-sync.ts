import { randomUUID } from "node:crypto";
import { setTimeout as delay } from "node:timers/promises";
import { z } from "zod";
import type { Prisma } from "@prisma/client";
import { db } from "./db";
import {
  shelfMetaReady,
  shelfPlaytimeReady,
  shelfSyncReady,
} from "./shelf-repository";
import {
  SteamError,
  fetchOwnedGames,
  fetchSteamAppDetails,
  steamConfigured,
  steamPreferences,
  type SteamGameEntry,
  type SteamPreferences,
} from "./steam";

const summarySchema = z.object({
  fetched: z.int(),
  created: z.int(),
  updated: z.int(),
  skipped: z.int(),
  enriched: z.int().default(0),
  failed: z.int(),
  elapsedMs: z.int(),
  errors: z.array(z.string()),
  syncedAt: z.iso.datetime(),
});
export type SteamSyncSummary = z.infer<typeof summarySchema>;

const storedSchema = steamPreferences.extend({
  lastSyncSummary: summarySchema.nullish(),
  lockedUntil: z.number().optional(),
});

export type SteamSyncConfig = SteamPreferences & {
  configured: boolean;
  lastSyncSummary?: SteamSyncSummary | null;
  migrationRequired?: boolean;
};

const CONFIG_ID = "shelf-sync:steam";
const BUSY_MSG = "Steam 同步正在进行或配置已变化，请稍后刷新再试。";

export class SteamSyncConflict extends Error {}

async function snapshot() {
  const row = await db.siteConfig.findUnique({
    where: { id: CONFIG_ID },
    select: { reading: true, revision: true },
  });
  return row && { config: storedSchema.parse(row.reading), revision: row.revision };
}

function checkLock(until = 0) {
  if (until > Date.now()) throw new SteamSyncConflict(BUSY_MSG);
}

export async function steamSchemaReady() {
  const [hasSync, hasMeta, hasPlaytime] = await Promise.all([
    shelfSyncReady(),
    shelfMetaReady(),
    shelfPlaytimeReady(),
  ]);
  return hasSync && hasMeta && hasPlaytime;
}

export async function readSteamSyncConfig(): Promise<SteamSyncConfig> {
  const configured = steamConfigured();
  if (!(await steamSchemaReady())) {
    return {
      enabled: false,
      skipZeroPlaytime: true,
      includeFreeGames: false,
      enrichChinese: false,
      configured,
      migrationRequired: true,
    };
  }
  const row = await snapshot();
  if (!row) {
    return {
      enabled: false,
      skipZeroPlaytime: true,
      includeFreeGames: false,
      enrichChinese: false,
      configured,
    };
  }
  const { enabled, skipZeroPlaytime, includeFreeGames, enrichChinese, lastSyncSummary } =
    row.config;
  return {
    enabled,
    skipZeroPlaytime,
    includeFreeGames,
    enrichChinese,
    configured,
    lastSyncSummary,
  };
}

export async function saveSteamSyncConfig(input: SteamPreferences) {
  const config = steamPreferences.parse(input);
  if (!(await steamSchemaReady())) {
    throw new SteamError("请先应用批次 2B 阅览迁移。");
  }
  const row = await snapshot();
  if (!row) {
    const result = await db.siteConfig.createMany({
      data: [
        {
          id: CONFIG_ID,
          profile: {},
          about: {},
          theme: {},
          homeModules: [],
          reading: config,
        },
      ],
      skipDuplicates: true,
    });
    if (!result.count) throw new SteamSyncConflict(BUSY_MSG);
    return { ...config, configured: steamConfigured() };
  }
  checkLock(row.config.lockedUntil);
  const next = {
    ...config,
    lastSyncSummary: row.config.lastSyncSummary ?? null,
  };
  const result = await db.siteConfig.updateMany({
    where: { id: CONFIG_ID, revision: row.revision },
    data: { reading: next, revision: { increment: 1 } },
  });
  if (!result.count) throw new SteamSyncConflict(BUSY_MSG);
  return { ...next, configured: steamConfigured() };
}

async function upsertSteamBatch(
  tx: Prisma.TransactionClient,
  entries: SteamGameEntry[],
  syncedAt: Date,
) {
  const rows = entries.map((e) => ({ ...e, id: randomUUID() }));
  const insertedIds = new Set<string>(rows.map((r) => r.id));

  // Plan C: newly imported Steam games MUST start hidden (isVisible=false, isFeatured=false).
  // Repeat syncs NEVER overwrite isVisible, isFeatured, title, review, rating,
  // custom covers, embedProvider/embedId, or syncLocked.
  // Only write updates when playtime/lastPlayedAt actually changed (or cover is empty),
  // avoiding unnecessary updatedAt bumps.
  const written = await tx.$queryRaw<{ id: string; externalId: string }[]>`
    INSERT INTO "Shelf" AS s (
      "id","source","externalId","externalUrl","syncedAt","updatedAt",
      "title","category","status","progress","cover","rating","review",
      "isVisible","isFeatured","playtimeMinutes","lastPlayedAt"
    )
    SELECT
      "id",'steam',"externalId","externalUrl",${syncedAt.toISOString()}::timestamptz,
      coalesce("lastPlayedAt",${syncedAt.toISOString()}::timestamptz),
      "title",'GAME'::"Category",
      CASE WHEN "playtimeMinutes" > 0 THEN 'watching' ELSE 'planned' END,
      CASE WHEN "playtimeMinutes" > 0 THEN 'ACTIVE'::"Progress" ELSE 'WISH'::"Progress" END,
      "cover",0,'',
      false,false,"playtimeMinutes","lastPlayedAt"
    FROM jsonb_to_recordset(${JSON.stringify(rows)}::jsonb) AS x(
      "id" text,"externalId" text,"externalUrl" text,"title" text,"cover" text,
      "playtimeMinutes" int,"lastPlayedAt" timestamptz
    )
    ON CONFLICT ("source","externalId") DO UPDATE SET
      "externalUrl"=excluded."externalUrl",
      "syncedAt"=excluded."syncedAt",
      "playtimeMinutes"=excluded."playtimeMinutes",
      "lastPlayedAt"=coalesce(excluded."lastPlayedAt",s."lastPlayedAt"),
      "cover"=CASE WHEN s."cover"='' THEN excluded."cover" ELSE s."cover" END,
      "updatedAt"=CASE
        WHEN (s."playtimeMinutes",s."lastPlayedAt")
          IS DISTINCT FROM (excluded."playtimeMinutes",coalesce(excluded."lastPlayedAt",s."lastPlayedAt"))
        THEN excluded."syncedAt" ELSE s."updatedAt" END
    WHERE NOT s."syncLocked"
      AND (
        (s."playtimeMinutes",s."lastPlayedAt")
          IS DISTINCT FROM (excluded."playtimeMinutes",coalesce(excluded."lastPlayedAt",s."lastPlayedAt"))
        OR s."cover" = ''
      )
    RETURNING s."id", s."externalId"`;

  const createdIds = written
    .filter((r) => insertedIds.has(r.id))
    .map((r) => ({ id: r.id, externalId: r.externalId }));
  return {
    createdIds,
    created: createdIds.length,
    updated: written.length - createdIds.length,
    unchangedOrSkipped: rows.length - written.length,
  };
}

export async function syncSteam() {
  const start = Date.now();
  if (!(await steamSchemaReady())) {
    throw new SteamError("请先应用批次 2B 阅览迁移。");
  }
  if (!steamConfigured()) {
    throw new SteamError("服务端尚未配置有效的 STEAM_API_KEY 或 STEAM_ID_64。");
  }

  // Ensure config row exists before claiming lease
  let row = await snapshot();
  if (!row) {
    await saveSteamSyncConfig({
      enabled: false,
      skipZeroPlaytime: true,
      includeFreeGames: false,
      enrichChinese: false,
    });
    row = await snapshot();
    if (!row) throw new SteamSyncConflict(BUSY_MSG);
  }
  checkLock(row.config.lockedUntil);
  const { enabled, skipZeroPlaytime, includeFreeGames, enrichChinese, lastSyncSummary } =
    row.config;
  const config = { enabled, skipZeroPlaytime, includeFreeGames, enrichChinese };

  const claim = await db.siteConfig.updateMany({
    where: { id: CONFIG_ID, revision: row.revision },
    data: {
      reading: {
        ...config,
        lastSyncSummary: lastSyncSummary ?? null,
        lockedUntil: start + 180000,
      },
      revision: { increment: 1 },
    },
  });
  if (!claim.count) throw new SteamSyncConflict(BUSY_MSG);
  const where = { id: CONFIG_ID, revision: row.revision + 1 };

  const stats: SteamSyncSummary = {
    fetched: 0,
    created: 0,
    updated: 0,
    skipped: 0,
    enriched: 0,
    failed: 0,
    elapsedMs: 0,
    errors: [],
    syncedAt: "",
  };

  function finish() {
    stats.elapsedMs = Date.now() - start;
    stats.syncedAt = new Date().toISOString();
    return {
      reading: { ...config, lastSyncSummary: stats },
      revision: { increment: 1 },
    };
  }

  try {
    const result = await fetchOwnedGames({
      skipZeroPlaytime,
      includeFreeGames,
    });
    stats.fetched = result.fetched;
    stats.skipped += result.skipped;

    const createdForEnrich: { id: string; externalId: string }[] = [];
    await db.$transaction(
      async (tx) => {
        const time = new Date();
        for (let i = 0; i < result.games.length; i += 300) {
          const batch = await upsertSteamBatch(
            tx,
            result.games.slice(i, i + 300),
            time,
          );
          stats.created += batch.created;
          stats.updated += batch.updated;
          stats.skipped += batch.unchangedOrSkipped;
          createdForEnrich.push(...batch.createdIds);
        }
        const saved = await tx.siteConfig.updateMany({ where, data: finish() });
        if (!saved.count) throw new SteamSyncConflict(BUSY_MSG);
      },
      { timeout: 30000 },
    );

    // Optional low-frequency Chinese enrichment: max 5 newly created games per sync.
    if (enrichChinese && createdForEnrich.length > 0) {
      const targets = createdForEnrich.slice(0, 5);
      for (const [idx, item] of targets.entries()) {
        if (idx > 0) await delay(600);
        try {
          const { detail, rateLimited } = await fetchSteamAppDetails(
            item.externalId,
          );
          if (rateLimited) {
            stats.errors.push("Steam 商店限流，已提前停止自动补全中文名。");
            break;
          }
          if (!detail?.title) continue;
          await db.shelf.updateMany({
            where: { id: item.id, source: "steam", syncLocked: false },
            data: {
              title: detail.title,
              ...(detail.year ? { year: detail.year } : {}),
              ...(detail.creator ? { creator: detail.creator } : {}),
            },
          });
          stats.enriched++;
        } catch {
          stats.failed++;
          stats.errors.push("Steam 中文名补全失败，已保留原条目。");
        }
      }
      // Update summary with enriched count (without overwriting concurrent config changes).
      const latest = await snapshot();
      if (latest) {
        await db.siteConfig.updateMany({
          where: { id: CONFIG_ID, revision: latest.revision },
          data: {
            reading: { ...config, lastSyncSummary: { ...stats, elapsedMs: Date.now() - start, syncedAt: new Date().toISOString() } },
            revision: { increment: 1 },
          },
        });
      }
    }

    return { summary: stats, status: 200 };
  } catch (error) {
    if (error instanceof SteamSyncConflict) throw error;
    stats.created = stats.updated = 0;
    stats.failed++;
    stats.errors.unshift(
      error instanceof SteamError
        ? error.message
        : "Steam 同步写入失败，未改动本地阅览数据。",
    );
    await db.siteConfig.updateMany({ where, data: finish() });
    return {
      summary: stats,
      status: error instanceof SteamError ? 502 : 503,
    };
  }
}

export async function enrichSteamItem(id: string) {
  if (!(await steamSchemaReady())) {
    throw new SteamError("请先应用批次 2B 阅览迁移。");
  }
  const row = await db.shelf.findUnique({
    where: { id },
    select: {
      source: true,
      externalId: true,
      title: true,
      cover: true,
      year: true,
      creator: true,
    },
  });
  if (!row || row.source !== "steam" || !row.externalId) {
    throw new SteamError("找不到对应的 Steam 阅览条目。");
  }
  const { detail, rateLimited } = await fetchSteamAppDetails(row.externalId);
  if (rateLimited) {
    throw new SteamError("Steam 商店请求过于频繁（429），请稍后再试。");
  }
  if (!detail) {
    throw new SteamError("未从 Steam 商店获取到公开中文详情。");
  }

  const shouldUpdateCover =
    !row.cover || row.cover.includes("steamstatic.com/");
  await db.shelf.update({
    where: { id },
    select: { id: true },
    data: {
      ...(detail.title ? { title: detail.title } : {}),
      ...(!row.year && detail.year ? { year: detail.year } : {}),
      ...(!row.creator && detail.creator ? { creator: detail.creator } : {}),
      ...(shouldUpdateCover && !row.cover && detail.cover
        ? { cover: detail.cover }
        : {}),
    },
  });
  return {
    id,
    title: detail.title || row.title,
    year: row.year ?? detail.year,
    creator: row.creator || detail.creator,
  };
}
