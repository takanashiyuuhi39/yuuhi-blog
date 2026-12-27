import type { Prisma, Shelf } from "@prisma/client";
import { db } from "./db";

// Some pre-migration installations were created with db push or only applied
// earlier migrations. Keep ordinary reads and manual edits working gracefully
// until each additive migration is applied.
let syncReady = false;
let metaReady = false;
let playtimeReady = false;

export async function shelfSyncReady() {
  if (!syncReady) {
    const [columns] = await db.$queryRaw<{ ready: boolean }[]>`
      SELECT count(*)=5 AS ready FROM pg_attribute
      WHERE attrelid='"Shelf"'::regclass AND NOT attisdropped
      AND attname IN ('source','externalId','externalUrl','syncLocked','syncedAt')`;
    syncReady = Boolean(columns?.ready);
  }
  return syncReady;
}

export async function shelfMetaReady() {
  if (!metaReady) {
    const [columns] = await db.$queryRaw<{ ready: boolean }[]>`
      SELECT count(*)=4 AS ready FROM pg_attribute
      WHERE attrelid='"Shelf"'::regclass AND NOT attisdropped
      AND attname IN ('isVisible','isFeatured','embedProvider','embedId')`;
    metaReady = Boolean(columns?.ready);
  }
  return metaReady;
}

export async function shelfPlaytimeReady() {
  if (!playtimeReady) {
    const [columns] = await db.$queryRaw<{ ready: boolean }[]>`
      SELECT count(*)=2 AS ready FROM pg_attribute
      WHERE attrelid='"Shelf"'::regclass AND NOT attisdropped
      AND attname IN ('playtimeMinutes','lastPlayedAt')`;
    playtimeReady = Boolean(columns?.ready);
  }
  return playtimeReady;
}

// Test hook for isolated migration verification inside a single process.
export function resetShelfSchemaCache() {
  syncReady = false;
  metaReady = false;
  playtimeReady = false;
}

type ListOptions = Pick<Prisma.ShelfFindManyArgs, "where" | "take" | "orderBy">;

export async function shelfRows(args: ListOptions): Promise<Shelf[]> {
  const [hasSync, hasMeta, hasPlaytime] = await Promise.all([
    shelfSyncReady(),
    shelfMetaReady(),
    shelfPlaytimeReady(),
  ]);
  if (hasSync && hasMeta && hasPlaytime) return db.shelf.findMany(args);
  if (!hasSync && args.where?.category === "GAME") return [];

  let where = args.where;
  if (!hasMeta && where) {
    // Legacy rows default to isVisible = true and isFeatured = false.
    if (where.isVisible === false || where.isFeatured === true) return [];
    const { isVisible: _v, isFeatured: _f, ...rest } = where;
    where = rest;
  }

  let orderBy = args.orderBy;
  if (!hasPlaytime && orderBy) {
    const list = Array.isArray(orderBy) ? orderBy : [orderBy];
    orderBy = list.filter(
      (item) =>
        !("playtimeMinutes" in item) && !("lastPlayedAt" in item),
    );
  }

  const baseSelect = {
    id: true,
    title: true,
    cover: true,
    category: true,
    progress: true,
    status: true,
    progressCurrent: true,
    progressTotal: true,
    progressUnit: true,
    year: true,
    creator: true,
    meta: true,
    completedAt: true,
    rating: true,
    review: true,
    updatedAt: true,
  } as const;

  const rows = await db.shelf.findMany({
    ...args,
    where,
    orderBy,
    select: {
      ...baseSelect,
      ...(hasSync
        ? {
            source: true,
            syncLocked: true,
            externalId: true,
            externalUrl: true,
            syncedAt: true,
          }
        : {}),
      ...(hasMeta
        ? {
            isVisible: true,
            isFeatured: true,
            embedProvider: true,
            embedId: true,
          }
        : {}),
      ...(hasPlaytime
        ? {
            playtimeMinutes: true,
            lastPlayedAt: true,
          }
        : {}),
    },
  });

  return rows.map((row) => ({
    ...row,
    source: "source" in row ? (row.source as string) : "manual",
    syncLocked: "syncLocked" in row ? Boolean(row.syncLocked) : false,
    externalId: "externalId" in row ? (row.externalId as string | null) : null,
    externalUrl:
      "externalUrl" in row ? (row.externalUrl as string | null) : null,
    syncedAt: "syncedAt" in row ? (row.syncedAt as Date | null) : null,
    isVisible: "isVisible" in row ? Boolean(row.isVisible) : true,
    isFeatured: "isFeatured" in row ? Boolean(row.isFeatured) : false,
    embedProvider:
      "embedProvider" in row ? (row.embedProvider as string | null) : null,
    embedId: "embedId" in row ? (row.embedId as string | null) : null,
    playtimeMinutes:
      "playtimeMinutes" in row ? (row.playtimeMinutes as number | null) : null,
    lastPlayedAt:
      "lastPlayedAt" in row ? (row.lastPlayedAt as Date | null) : null,
  }));
}

export async function shelfById(id: string) {
  return (await shelfRows({ where: { id }, take: 1 }))[0] ?? null;
}

export async function shelfVisibleCount() {
  if (await shelfMetaReady()) {
    return db.shelf.count({ where: { isVisible: true } });
  }
  return db.shelf.count();
}
