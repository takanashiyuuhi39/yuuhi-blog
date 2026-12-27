import { db } from "@/lib/db";
import { cache } from "react";
import { albumVisibilities } from "@/lib/album-access";
import { decodeAlbumSlug } from "@/lib/album-path";
import { ALBUM_PAGE_SIZE, loadAlbumPhotosPage } from "@/lib/album-photos";
import { Back, Title } from "@/components/cards";
import { Login } from "@/components/interactive";
import { notFound } from "next/navigation";
import Photos from "../photos";
import "../albums.css";
export const dynamic = "force-dynamic";
type Props = { params: Promise<{ slug: string }> };
const loadAlbum = cache(async (segment: string) => {
  const slug = decodeAlbumSlug(segment);
  if (!slug) notFound();
  const visible = await albumVisibilities();
  const a = await db.album.findFirst({
    where: {
      slug,
      visibility: { in: visible },
    },
    select: {
      id: true,
      slug: true,
      title: true,
      description: true,
      visibility: true,
      takenAt: true,
      location: true,
      _count: { select: { photos: true } },
    },
  });
  const locked =
    !a && !visible.includes("FRIENDS")
      ? await db.album.findFirst({
          where: { slug, visibility: "FRIENDS" },
          select: { title: true },
        })
      : null;
  if (!a && !locked) notFound();
  const firstPage = a
    ? await loadAlbumPhotosPage(a.id, null, ALBUM_PAGE_SIZE)
    : null;
  return { a, firstPage, title: a?.title ?? locked!.title };
});
export async function generateMetadata({ params }: Props) {
  const { a, title } = await loadAlbum((await params).slug);
  return {
    title,
    ...(a?.visibility === "PUBLIC"
      ? {}
      : { robots: { index: false, follow: false } }),
  };
}
export default async function Album({ params }: Props) {
  const { a, firstPage, title } = await loadAlbum((await params).slug);
  return (
    <div className="albums">
      <Back href="/albums" label="相册" />
      <Title title={title} en="Photography" />
      {a && firstPage ? (
        <>
          <p className="album-data">
            {[
              a.visibility === "PRIVATE" ? "仅管理员" : null,
              a.takenAt,
              a.location,
              a._count.photos + " 张",
            ]
              .filter(Boolean)
              .join("　·　")}
          </p>
          <p className="album-description">{a.description}</p>
          <Photos
            slug={a.slug}
            initialPhotos={firstPage.photos}
            initialCursor={firstPage.nextCursor}
            total={a._count.photos}
          />
        </>
      ) : (
        <div className="album-lock">
          <Login album />
        </div>
      )}
    </div>
  );
}
