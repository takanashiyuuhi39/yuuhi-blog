import { albumPath } from "@/lib/album-path";
import type { MetadataRoute } from "next";
import { db } from "@/lib/db";
import { postIndex } from "@/lib/posts";
import { shelfRows } from "@/lib/shelf-repository";
import { siteUrl } from "@/lib/site-url";

export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = siteUrl();
  const list = await postIndex();
  const latestPostDate = list.length
    ? new Date(list[0].updated ?? list[0].date)
    : undefined;

  const staticRoutes: MetadataRoute.Sitemap = [
    {
      url: `${base}/`,
      changeFrequency: "weekly",
      priority: 1,
    },
    {
      url: `${base}/about`,
      changeFrequency: "monthly",
      priority: 0.7,
    },
    {
      url: `${base}/archive`,
      lastModified: latestPostDate,
      changeFrequency: "weekly",
      priority: 0.7,
    },
    {
      url: `${base}/blog`,
      lastModified: latestPostDate,
      changeFrequency: "weekly",
      priority: 0.8,
    },
    {
      url: `${base}/moments`,
      changeFrequency: "weekly",
      priority: 0.8,
    },
    {
      url: `${base}/shelf`,
      changeFrequency: "weekly",
      priority: 0.8,
    },
    {
      url: `${base}/works`,
      changeFrequency: "monthly",
      priority: 0.7,
    },
  ];

  const postRoutes: MetadataRoute.Sitemap = list.map((post) => ({
    url: `${base}/blog/${encodeURIComponent(post.slug)}`,
    lastModified: new Date(post.updated ?? post.date),
    changeFrequency: "monthly",
    priority: 0.6,
  }));

  const [albums, shelfItems] = await Promise.all([
    db.album.findMany({
      where: { visibility: "PUBLIC" },
      select: { slug: true, updatedAt: true },
    }),
    shelfRows({
      where: { isVisible: true },
      orderBy: { updatedAt: "desc" },
    }).catch(() => []),
  ]);
  return [
    ...staticRoutes,
    ...postRoutes,
    { url: base + "/albums" },
    { url: base + "/friends" },
    ...albums.map((a) => ({
      url: base + albumPath(a.slug),
      lastModified: a.updatedAt,
    })),
    ...shelfItems.map((s) => ({
      url: `${base}/shelf/${encodeURIComponent(s.id)}`,
      lastModified: s.updatedAt,
      changeFrequency: "monthly" as const,
      priority: 0.5,
    })),
  ];
}
