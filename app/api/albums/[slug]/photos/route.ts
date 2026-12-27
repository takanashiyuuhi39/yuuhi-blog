import { db } from "@/lib/db";
import { albumVisibilities } from "@/lib/album-access";
import { decodeAlbumSlug } from "@/lib/album-path";
import {
  ALBUM_PAGE_SIZE,
  decodePhotoCursor,
  loadAlbumPhotosPage,
} from "@/lib/album-photos";

function respond(data: unknown, status = 200) {
  return Response.json(data, {
    status,
    headers: { "Cache-Control": "private, no-store" },
  });
}

export async function GET(
  request: Request,
  { params }: { params: Promise<{ slug: string }> },
) {
  const slug = decodeAlbumSlug((await params).slug);
  if (!slug) return respond({ error: "相册地址无效。" }, 404);

  const url = new URL(request.url);
  const rawCursor = url.searchParams.get("cursor");
  let cursor = null;
  if (rawCursor !== null && rawCursor !== "") {
    cursor = decodePhotoCursor(rawCursor);
    if (!cursor) return respond({ error: "分页游标无效。" }, 400);
  }

  const visible = await albumVisibilities();
  const album = await db.album.findFirst({
    where: { slug },
    select: {
      id: true,
      visibility: true,
      _count: { select: { photos: true } },
    },
  });

  if (!album) return respond({ error: "相册不存在。" }, 404);

  if (!visible.includes(album.visibility)) {
    // Match page semantics: FRIENDS albums indicate lock state (403);
    // PRIVATE albums do not reveal existence to non-admins (404).
    if (album.visibility === "FRIENDS") {
      return respond({ error: "请先输入暗号解锁该相册。" }, 403);
    }
    return respond({ error: "相册不存在。" }, 404);
  }

  const { photos, nextCursor } = await loadAlbumPhotosPage(
    album.id,
    cursor,
    ALBUM_PAGE_SIZE,
  );

  return respond({
    photos,
    nextCursor,
    total: album._count.photos,
  });
}
