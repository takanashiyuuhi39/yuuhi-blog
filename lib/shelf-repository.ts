import { randomUUID } from "node:crypto";
import { Prisma, type Shelf } from "@prisma/client";
import { db } from "./db";

// Some pre-migration installations were created with db push or only applied
// earlier migrations. Keep ordinary reads and manual edits working gracefully
// until each additive migration is applied.
let syncReady = false;
let metaReady = false;
let playtimeReady = false;
let orderReady = false;

export const shelfOrder: Prisma.ShelfOrderByWithRelationInput[] = [
  { sortOrder: "asc" },
  { updatedAt: "desc" },
  { id: "asc" },
];

export async function shelfOrderReady() {
  if (!orderReady) {
    const [columns] = await db.$queryRaw<{ ready: boolean }[]>`
      SELECT EXISTS (SELECT 1 FROM pg_attribute
        WHERE attrelid='"Shelf"'::regclass AND NOT attisdropped
        AND attname = 'sortOrder') AS ready`;
    orderReady = Boolean(columns?.ready);
  }
  return orderReady;
}

// Prisma expands @default values in INSERT even with a narrow RETURNING
// clause. Before migration, only name columns present in the legacy table.
export async function createShelf(data: Prisma.ShelfCreateInput) {
  const [order, sync, meta] = await Promise.all([
    shelfOrderReady(),
    shelfSyncReady(),
    shelfMetaReady(),
  ]);
  if (order && sync && meta) {
    return db.shelf.create({
      data,
      select: { id: true, title: true, cover: true },
    });
  }
  const [row] = await db.$queryRaw<Pick<Shelf, "id" | "title" | "cover">[]>`
    INSERT INTO "Shelf" (
      id, title, cover, category, progress, status, "progressCurrent",
      "progressTotal", "progressUnit", year, creator, meta, "completedAt",
      rating, review, "updatedAt"
      ${sync ? Prisma.sql`, source, "externalId", "externalUrl", "syncedAt", "syncLocked"` : Prisma.empty}
      ${meta ? Prisma.sql`, "isVisible", "isFeatured", "embedProvider", "embedId"` : Prisma.empty}
    ) VALUES (
      ${data.id ?? randomUUID()}, ${data.title}, ${data.cover},
      ${data.category}::"Category", ${data.progress}::"Progress", ${data.status ?? null},
      ${data.progressCurrent ?? null}, ${data.progressTotal ?? null}, ${data.progressUnit ?? null},
      ${data.year ?? null}, ${data.creator ?? null}, ${data.meta ?? null},
      ${data.completedAt ?? null}::date, ${data.rating}, ${data.review}, CURRENT_TIMESTAMP
      ${sync ? Prisma.sql`, ${data.source ?? "manual"}, ${data.externalId ?? null}, ${data.externalUrl ?? null}, ${data.syncedAt ?? null}, ${data.syncLocked ?? false}` : Prisma.empty}
      ${meta ? Prisma.sql`, ${data.isVisible ?? true}, ${data.isFeatured ?? false}, ${data.embedProvider ?? null}, ${data.embedId ?? null}` : Prisma.empty}
    ) RETURNING id, title, cover`;
  return row;
}

// The target is the adjacent row in the current filter. Swap its global slot
// without shifting filtered-out items or changing content update timestamps.
export async function moveShelf(
  id: string,
  target: string,
  direction: "up" | "down",
) {
  if (!(await shelfOrderReady())) return false;
  return db.$transaction(
    async (tx) => {
      const rows = await tx.shelf.findMany({
        orderBy: shelfOrder,
        select: { id: true },
      });
      const from = rows.findIndex((row) => row.id === id);
      const to = rows.findIndex((row) => row.id === target);
      if (from < 0 || to < 0 || (direction === "up" ? to >= from : to <= from))
        return false;
      [rows[from], rows[to]] = [rows[to], rows[from]];
      const ids = rows.map((row) => row.id);
      await tx.$executeRaw`
      UPDATE "Shelf" AS s SET "sortOrder" = (r.pos - 1)::int
      FROM unnest(${ids}::text[]) WITH ORDINALITY AS r(id, pos)
      WHERE s.id = r.id AND s."sortOrder" <> r.pos - 1`;
      return true;
    },
    { isolationLevel: "Serializable" },
  );
}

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
  orderReady = false;
}

type ListOptions = Pick<Prisma.ShelfFindManyArgs, "where" | "take" | "orderBy">;

export async function shelfRows(args: ListOptions): Promise<Shelf[]> {
  const [hasSync, hasMeta, hasPlaytime, hasOrder] = await Promise.all([
    shelfSyncReady(),
    shelfMetaReady(),
    shelfPlaytimeReady(),
    shelfOrderReady(),
  ]);
  if (hasSync && hasMeta && hasPlaytime && hasOrder)
    return db.shelf.findMany(args);
  if (!hasSync && args.where?.category === "GAME") return [];

  let where = args.where;
  if (!hasMeta && where) {
    // Legacy rows default to isVisible = true and isFeatured = false.
    if (where.isVisible === false || where.isFeatured === true) return [];
    const { isVisible: _v, isFeatured: _f, ...rest } = where;
    where = rest;
  }

  let orderBy = args.orderBy;
  if ((!hasPlaytime || !hasOrder) && orderBy) {
    const list = Array.isArray(orderBy) ? orderBy : [orderBy];
    orderBy = list.filter(
      (item) =>
        (hasOrder || !("sortOrder" in item)) &&
        (hasPlaytime ||
          (!("playtimeMinutes" in item) && !("lastPlayedAt" in item))),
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
      ...(hasOrder ? { sortOrder: true } : {}),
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
    sortOrder: row.sortOrder ?? 0,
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
