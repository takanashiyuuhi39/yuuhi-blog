import { randomUUID } from "node:crypto";
import { z } from "zod";
import type { Prisma } from "@prisma/client";
import { db } from "./db";
import { shelfMetaReady, shelfSyncReady } from "./shelf-repository";
import {
  BangumiError,
  collect,
  preferences,
  type Entry,
  type Preferences,
} from "./bangumi";

const summarySchema = z.object({
  fetched: z.int(),
  created: z.int(),
  updated: z.int(),
  skipped: z.int(),
  failed: z.int(),
  elapsedMs: z.int(),
  errors: z.array(z.string()),
  syncedAt: z.iso.datetime(),
});
export type SyncSummary = z.infer<typeof summarySchema>;
const stored = preferences.extend({
  lastSyncSummary: summarySchema.nullish(),
  lockedUntil: z.number().optional(),
});
export type SyncConfig = Preferences & {
  lastSyncSummary?: SyncSummary | null;
  migrationRequired?: boolean;
};

// Separate key: the public settings editor only reads/writes "default".
// No change to its JSON schemas, optimistic revision or appearance.
const id = "shelf-sync:bangumi";
async function snapshot() {
  const row = await db.siteConfig.findUnique({
    where: { id },
    select: { reading: true, revision: true },
  });
  return row && { config: stored.parse(row.reading), revision: row.revision };
}
export async function readSyncConfig(): Promise<SyncConfig> {
  if (!(await shelfSyncReady()))
    return {
      username: "",
      types: ["ANIME"],
      defaultVisible: true,
      migrationRequired: true,
    };
  const row = await snapshot();
  if (!row) return { username: "", types: ["ANIME"], defaultVisible: true };
  const { username, types, defaultVisible, lastSyncSummary } = row.config;
  return { username, types, defaultVisible, lastSyncSummary };
}

const busy = "同步正在进行或配置已变化，请稍后刷新再试。";
export class SyncConflict extends Error {}
function checkLock(until = 0) {
  if (until > Date.now()) throw new SyncConflict(busy);
}
export async function saveSyncConfig(input: Preferences) {
  const config = preferences.parse(input);
  if (!(await shelfSyncReady()))
    throw new BangumiError("请先应用阅览同步迁移。");
  const row = await snapshot();
  if (!row) {
    const result = await db.siteConfig.createMany({
      data: [
        {
          id,
          profile: {},
          about: {},
          theme: {},
          homeModules: [],
          reading: config,
        },
      ],
      skipDuplicates: true,
    });
    if (!result.count) throw new SyncConflict(busy);
    return config;
  }
  checkLock(row.config.lockedUntil);
  const next = {
    ...config,
    lastSyncSummary:
      row.config.username === config.username
        ? (row.config.lastSyncSummary ?? null)
        : null,
  };
  const result = await db.siteConfig.updateMany({
    where: { id, revision: row.revision },
    data: { reading: next, revision: { increment: 1 } },
  });
  if (!result.count) throw new SyncConflict(busy);
  return next;
}

// One parameterized statement per batch. The conflict predicate and rating
// check run against the locked row, even if an editor saved during the fetch.
async function upsertBatch(
  tx: Prisma.TransactionClient,
  entries: Entry[],
  syncedAt: Date,
  defaultVisible: boolean,
  hasMeta: boolean,
) {
  const rows = entries.map((entry) => ({ ...entry, id: randomUUID() }));
  const insertedIds = new Set<string>(rows.map((row) => row.id));
  // Never overwrite local curation flags or embeds (isVisible, isFeatured,
  // embedProvider, embedId), reviews, custom covers, ratings, or syncLocked.
  const written = hasMeta
    ? await tx.$queryRaw<{ id: string }[]>`
      INSERT INTO "Shelf" AS s (
        "id","source","externalId","externalUrl","syncedAt","updatedAt",
        "title","category","status","progress","year","cover","rating","review",
        "progressCurrent","progressTotal","progressUnit","isVisible"
      )
      SELECT "id",'bangumi',"externalId","externalUrl",${syncedAt.toISOString()}::timestamptz,
        coalesce("updatedAt",${syncedAt.toISOString()}::timestamptz),
        "title","category","status","progress","year","cover","rating",'',
        "progressCurrent","progressTotal","progressUnit",${defaultVisible}::boolean
      FROM jsonb_to_recordset(${JSON.stringify(rows)}::jsonb) AS x(
        "id" text,"externalId" text,"externalUrl" text,"updatedAt" timestamptz,
        "title" text,"category" "Category","status" text,"progress" "Progress","year" int,
        "cover" text,"rating" int,"progressCurrent" int,"progressTotal" int,"progressUnit" text
      )
      ON CONFLICT ("source","externalId") DO UPDATE SET
        "externalUrl"=excluded."externalUrl", "syncedAt"=excluded."syncedAt",
        "title"=excluded."title", "category"=excluded."category",
        "status"=excluded."status", "progress"=excluded."progress",
        "year"=coalesce(excluded."year",s."year"),
        "cover"=CASE WHEN s."cover"='' OR s."cover" LIKE 'https://lain.bgm.tv/%'
          THEN coalesce(nullif(excluded."cover",''),s."cover") ELSE s."cover" END,
        "rating"=CASE WHEN s."rating"=0 THEN excluded."rating" ELSE s."rating" END,
        "progressCurrent"=excluded."progressCurrent",
        "progressTotal"=excluded."progressTotal",
        "progressUnit"=excluded."progressUnit",
        "updatedAt"=CASE WHEN (s."status",s."progressCurrent",s."progressTotal")
          IS DISTINCT FROM (excluded."status",excluded."progressCurrent",excluded."progressTotal")
          THEN excluded."syncedAt" ELSE s."updatedAt" END
      WHERE NOT s."syncLocked"
      RETURNING s."id"`
    : await tx.$queryRaw<{ id: string }[]>`
      INSERT INTO "Shelf" AS s (
        "id","source","externalId","externalUrl","syncedAt","updatedAt",
        "title","category","status","progress","year","cover","rating","review",
        "progressCurrent","progressTotal","progressUnit"
      )
      SELECT "id",'bangumi',"externalId","externalUrl",${syncedAt.toISOString()}::timestamptz,
        coalesce("updatedAt",${syncedAt.toISOString()}::timestamptz),
        "title","category","status","progress","year","cover","rating",'',
        "progressCurrent","progressTotal","progressUnit"
      FROM jsonb_to_recordset(${JSON.stringify(rows)}::jsonb) AS x(
        "id" text,"externalId" text,"externalUrl" text,"updatedAt" timestamptz,
        "title" text,"category" "Category","status" text,"progress" "Progress","year" int,
        "cover" text,"rating" int,"progressCurrent" int,"progressTotal" int,"progressUnit" text
      )
      ON CONFLICT ("source","externalId") DO UPDATE SET
        "externalUrl"=excluded."externalUrl", "syncedAt"=excluded."syncedAt",
        "title"=excluded."title", "category"=excluded."category",
        "status"=excluded."status", "progress"=excluded."progress",
        "year"=coalesce(excluded."year",s."year"),
        "cover"=CASE WHEN s."cover"='' OR s."cover" LIKE 'https://lain.bgm.tv/%'
          THEN coalesce(nullif(excluded."cover",''),s."cover") ELSE s."cover" END,
        "rating"=CASE WHEN s."rating"=0 THEN excluded."rating" ELSE s."rating" END,
        "progressCurrent"=excluded."progressCurrent",
        "progressTotal"=excluded."progressTotal",
        "progressUnit"=excluded."progressUnit",
        "updatedAt"=CASE WHEN (s."status",s."progressCurrent",s."progressTotal")
          IS DISTINCT FROM (excluded."status",excluded."progressCurrent",excluded."progressTotal")
          THEN excluded."syncedAt" ELSE s."updatedAt" END
      WHERE NOT s."syncLocked"
      RETURNING s."id"`;
  const created = written.filter((r) => insertedIds.has(r.id)).length;
  return {
    created,
    updated: written.length - created,
    skipped: rows.length - written.length,
  };
}

export async function syncBangumi() {
  const start = Date.now();
  if (!(await shelfSyncReady()))
    throw new BangumiError("请先应用阅览同步迁移。");
  const row = await snapshot();
  if (!row)
    throw new BangumiError("请先保存 Bangumi 用户名或 UID 和同步类别。");
  const { username, types, defaultVisible, lockedUntil, lastSyncSummary } =
    row.config;
  checkLock(lockedUntil);
  const config = { username, types, defaultVisible };
  const hasMeta = await shelfMetaReady();
  // A revision-checked lease works across processes without holding a
  // database connection during remote requests. Crashes expire automatically.
  const claim = await db.siteConfig.updateMany({
    where: { id, revision: row.revision },
    data: {
      reading: {
        ...config,
        lastSyncSummary: lastSyncSummary ?? null,
        lockedUntil: start + 180000,
      },
      revision: { increment: 1 },
    },
  });
  if (!claim.count) throw new SyncConflict(busy);
  const where = { id, revision: row.revision + 1 };
  const stats: SyncSummary = {
    fetched: 0,
    created: 0,
    updated: 0,
    skipped: 0,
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
    const entries = await collect(config, stats);
    await db.$transaction(
      async (tx) => {
        const time = new Date();
        for (let i = 0; i < entries.length; i += 500) {
          const changes = await upsertBatch(
            tx,
            entries.slice(i, i + 500),
            time,
            defaultVisible,
            hasMeta,
          );
          stats.created += changes.created;
          stats.updated += changes.updated;
          stats.skipped += changes.skipped;
        }
        const saved = await tx.siteConfig.updateMany({ where, data: finish() });
        if (!saved.count) throw new SyncConflict(busy);
      },
      { timeout: 30000 },
    );
    return { summary: stats, status: 200 };
  } catch (error) {
    if (error instanceof SyncConflict) throw error;
    stats.created = stats.updated = 0;
    stats.failed++;
    stats.errors.unshift(
      error instanceof BangumiError
        ? error.message
        : "写入失败，未提交本次阅览更改。",
    );
    await db.siteConfig.updateMany({ where, data: finish() });
    return {
      summary: stats,
      status: error instanceof BangumiError ? 502 : 503,
    };
  }
}
