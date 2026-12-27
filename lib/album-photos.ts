import { z } from "zod";
import { db } from "./db";

export const ALBUM_PAGE_SIZE = 24;

const cursorSchema = z.strictObject({
  s: z.number().int(),
  t: z.string().datetime(),
  id: z.string().min(1).max(128),
});

export type PhotoCursor = z.infer<typeof cursorSchema>;

export type AlbumPhotoItem = {
  id: string;
  url: string;
  thumbUrl: string;
  width: number | null;
  height: number | null;
  caption: string | null;
  shotInfo: string | null;
  sortOrder: number;
  createdAt: string;
};

export function encodePhotoCursor(photo: {
  sortOrder: number;
  createdAt: Date | string;
  id: string;
}) {
  const payload: PhotoCursor = {
    s: photo.sortOrder,
    t:
      typeof photo.createdAt === "string"
        ? photo.createdAt
        : photo.createdAt.toISOString(),
    id: photo.id,
  };
  return Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
}

export function decodePhotoCursor(raw: string): PhotoCursor | null {
  if (!raw || raw.length > 512) return null;
  try {
    const parsed = JSON.parse(Buffer.from(raw, "base64url").toString("utf8"));
    const result = cursorSchema.safeParse(parsed);
    return result.success ? result.data : null;
  } catch {
    return null;
  }
}

export async function loadAlbumPhotosPage(
  albumId: string,
  cursor: PhotoCursor | null,
  limit = ALBUM_PAGE_SIZE,
): Promise<{ photos: AlbumPhotoItem[]; nextCursor: string | null }> {
  const take = Math.max(1, Math.min(48, limit));
  const cursorDate = cursor ? new Date(cursor.t) : null;
  const rows = await db.photo.findMany({
    where: cursorDate
      ? {
          albumId,
          OR: [
            { sortOrder: { gt: cursor!.s } },
            { sortOrder: cursor!.s, createdAt: { gt: cursorDate } },
            {
              sortOrder: cursor!.s,
              createdAt: cursorDate,
              id: { gt: cursor!.id },
            },
          ],
        }
      : { albumId },
    orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }, { id: "asc" }],
    take: take + 1,
    select: {
      id: true,
      url: true,
      thumbUrl: true,
      width: true,
      height: true,
      caption: true,
      shotInfo: true,
      sortOrder: true,
      createdAt: true,
    },
  });

  const hasMore = rows.length > take;
  const slice = hasMore ? rows.slice(0, take) : rows;
  const photos: AlbumPhotoItem[] = slice.map((p) => ({
    ...p,
    createdAt: p.createdAt.toISOString(),
  }));
  const nextCursor =
    hasMore && slice.length > 0
      ? encodePhotoCursor(slice[slice.length - 1])
      : null;

  return { photos, nextCursor };
}
