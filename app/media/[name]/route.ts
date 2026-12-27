import { audioName } from "@/lib/community";
import { serveAudio } from "@/lib/audio-response";
import { friendTableReady, publicFeatures } from "@/lib/community-repository";
import { db } from "@/lib/db";
import { hasAccess, visible } from "@/lib/auth";
import { mediaName, readMedia } from "@/lib/storage";

async function sharedImage(url: string) {
  if (url.startsWith("/media/p-") || !url.endsWith(".webp")) return false;
  const { music, mascot } = await publicFeatures();
  if (
    mascot?.mascotUrl === url ||
    music?.tracks.some((t) => t.coverUrl === url)
  )
    return true;
  return (
    (await friendTableReady()) &&
    !!(await db.friendLink.findFirst({
      where: { isVisible: true, avatarUrl: url },
      select: { id: true },
    }))
  );
}

export async function GET(
  request: Request,
  { params }: { params: Promise<{ name: string }> },
) {
  const { name } = await params;
  const missing = () =>
    new Response(null, {
      status: 404,
      headers: { "Cache-Control": "private, no-store" },
    });
  if (audioName.test(name)) return serveAudio(request, name);
  if (!mediaName.test(name)) return missing();
  const url = "/media/" + name;
  if (
    !(await hasAccess("admin")) &&
    !(await db.photo.findFirst({
      where: {
        OR: [{ url }, { thumbUrl: url }],
        album: {
          visibility: (await hasAccess("friend"))
            ? { in: ["PUBLIC", "FRIENDS"] }
            : "PUBLIC",
        },
      },
      select: { id: true },
    })) &&
    !(await db.work.findFirst({ where: { preview: url } })) &&
    !(await db.shelf.findFirst({
      where: { cover: url },
      select: { id: true },
    })) &&
    !(await db.moment.findFirst({
      where: { images: { has: url }, ...(await visible()) },
    })) &&
    !(await sharedImage(url))
  )
    return missing();
  const data = await readMedia(name).catch(() => null);
  return data
    ? new Response(new Uint8Array(data), {
        headers: {
          "Content-Type": name.endsWith(".svg")
            ? "image/svg+xml"
            : name.endsWith(".gif")
              ? "image/gif"
              : "image/webp",
          "Content-Security-Policy":
            "default-src 'none'; style-src 'unsafe-inline'; sandbox",
          "Cache-Control": "private, no-store",
          "X-Content-Type-Options": "nosniff",
        },
      })
    : missing();
}
