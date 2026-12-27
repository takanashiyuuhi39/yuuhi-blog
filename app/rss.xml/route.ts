import { posts } from "@/lib/posts";
import { getSiteConfig } from "@/lib/read-config";
import { siteUrl } from "@/lib/site-url";
import { plainQuote } from "@/components/introduction";

export const dynamic = "force-dynamic";

function escapeXml(value: string) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;");
}

function toRssDate(date: string) {
  const parsed = new Date(`${date}T00:00:00+08:00`);
  return Number.isNaN(parsed.getTime())
    ? new Date(date).toUTCString()
    : parsed.toUTCString();
}

export async function GET() {
  const [list, { config }] = await Promise.all([posts(), getSiteConfig()]);
  const base = siteUrl();
  const title = config.profile.name;
  const description = plainQuote(config.profile.quote) || title;
  const feedUrl = `${base}/rss.xml`;
  const lastBuild = list.length
    ? toRssDate(list[0].updated ?? list[0].date)
    : new Date().toUTCString();

  const items = list
    .map((post) => {
      const link = `${base}/blog/${encodeURIComponent(post.slug)}`;
      const categories = [
        ...(post.category ? [post.category] : []),
        ...post.tags,
      ]
        .filter(Boolean)
        .map((c) => `      <category>${escapeXml(c)}</category>`)
        .join("\n");

      return [
        "    <item>",
        `      <title>${escapeXml(post.title)}</title>`,
        `      <link>${escapeXml(link)}</link>`,
        `      <guid isPermaLink="true">${escapeXml(link)}</guid>`,
        `      <pubDate>${escapeXml(toRssDate(post.date))}</pubDate>`,
        `      <description>${escapeXml(post.summary)}</description>`,
        categories,
        "    </item>",
      ]
        .filter(Boolean)
        .join("\n");
    })
    .join("\n");

  const xml = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">',
    "  <channel>",
    `    <title>${escapeXml(title)}</title>`,
    `    <link>${escapeXml(base)}</link>`,
    `    <description>${escapeXml(description)}</description>`,
    "    <language>zh-CN</language>",
    `    <lastBuildDate>${escapeXml(lastBuild)}</lastBuildDate>`,
    `    <atom:link href="${escapeXml(feedUrl)}" rel="self" type="application/rss+xml" />`,
    items,
    "  </channel>",
    "</rss>",
  ]
    .filter(Boolean)
    .join("\n");

  return new Response(xml, {
    headers: {
      "Content-Type": "application/rss+xml; charset=utf-8",
      "Cache-Control": "public, max-age=0, s-maxage=3600, stale-while-revalidate=86400",
    },
  });
}
