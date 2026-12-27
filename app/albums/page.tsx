import Link from "next/link";
import { LockKeyhole } from "lucide-react";
import { db } from "@/lib/db";
import { albumPath } from "@/lib/album-path";
import { albumVisibilities } from "@/lib/album-access";
import { Title } from "@/components/cards";
import "./albums.css";
export const metadata = { title: "相册" };
export default async function Albums({
  searchParams,
}: {
  searchParams: Promise<{ category?: string }>;
}) {
  const { category } = await searchParams;
  const visible = await albumVisibilities();
  const orderBy = [{ sortOrder: "asc" }, { createdAt: "desc" }] as const;
  const albums = await db.album.findMany({
    where: { visibility: { in: visible } },
    orderBy: [...orderBy],
    include: {
      photos: {
        take: 1,
        orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }, { id: "asc" }],
        select: { thumbUrl: true },
      },
      _count: { select: { photos: true } },
    },
  });
  const locked =
    visible.includes("FRIENDS") || category
      ? []
      : await db.album.findMany({
          where: { visibility: "FRIENDS" },
          select: { title: true, slug: true, sortOrder: true, createdAt: true },
        });
  const list: Array<(typeof albums)[number] | (typeof locked)[number]> = [
    ...albums.filter((a) => !category || a.category === category),
    ...locked,
  ].sort((a, b) => a.sortOrder - b.sortOrder || +b.createdAt - +a.createdAt);
  return (
    <div className="albums">
      <Title title="相册" en="Photography" />
      <div className="album-filter">
        {["", ...new Set(albums.map((a) => a.category).filter(Boolean))].map(
          (c) => (
            <Link
              key={c}
              href={
                c ? { pathname: "/albums", query: { category: c } } : "/albums"
              }
              aria-current={(category || "") === c ? "page" : undefined}
            >
              {c || "全部"}
            </Link>
          ),
        )}
      </div>
      <div className="album-grid">
        {list.map((a) => {
          const info = "photos" in a ? a : null;
          const src = info?.coverUrl || info?.photos[0]?.thumbUrl;
          return (
            <Link key={a.slug} href={albumPath(a.slug)} className="album-tile">
              <div className="album-art">
                {src ? (
                  <img src={src} loading="lazy" decoding="async" alt="" />
                ) : info ? (
                  "Photo Journal"
                ) : (
                  <LockKeyhole aria-label="需要暗号" />
                )}
              </div>
              <h2>{a.title}</h2>
              {info && (
                <p>
                  {[
                    info.visibility === "PRIVATE" ? "仅管理员" : null,
                    info.takenAt,
                    info.location,
                    info._count.photos + " 张",
                  ]
                    .filter(Boolean)
                    .join("　·　")}
                </p>
              )}
            </Link>
          );
        })}
      </div>
      {!list.length && <p className="album-empty">这里暂时没有相册。</p>}
    </div>
  );
}
