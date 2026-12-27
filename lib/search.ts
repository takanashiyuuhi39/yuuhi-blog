import { workOrder } from "./work-order";
import { db } from "./db";
import { publishedRows } from "./posts";
import { momentText } from "./moment-text";
import { albumPath } from "./album-path";
import { shelfRows, shelfSyncReady } from "./shelf-repository";
import { categories, dateText } from "./labels";

export type SearchResultType = "post" | "moment" | "shelf" | "album" | "work";

export type SearchResultItem = {
  id: string;
  type: SearchResultType;
  title: string;
  snippet: string;
  meta: string;
  href: string;
};

export type SearchResultGroup = {
  type: SearchResultType;
  label: string;
  items: SearchResultItem[];
};

const PER_GROUP_LIMIT = 6;

function normalize(text: string) {
  return text.toLowerCase();
}

function makeSnippet(text: string, queryLower: string, maxLen = 96) {
  const cleaned = text.replace(/\s+/g, " ").trim();
  if (!cleaned) return "";
  if (cleaned.length <= maxLen) return cleaned;
  const idx = cleaned.toLowerCase().indexOf(queryLower);
  if (idx === -1) return cleaned.slice(0, maxLen) + "…";
  const start = Math.max(0, idx - 26);
  const end = Math.min(cleaned.length, start + maxLen);
  return (start > 0 ? "…" : "") + cleaned.slice(start, end) + (end < cleaned.length ? "…" : "");
}

function stripMarkdown(md: string) {
  return md
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/!\[[^\]]*\]\([^)]*\)/g, " ")
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/[#>*_~|]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

async function searchPosts(queryLower: string): Promise<SearchResultItem[]> {
  const list = await publishedRows();
  const matched: SearchResultItem[] = [];
  for (const p of list) {
    const plainContent = stripMarkdown(p.content);
    const hitTitle = normalize(p.title).includes(queryLower);
    const hitSummary = normalize(p.summary).includes(queryLower);
    const hitTag = p.tags.some((t) => normalize(t).includes(queryLower));
    const hitCategory = p.category
      ? normalize(p.category).includes(queryLower)
      : false;
    const hitBody = normalize(plainContent).includes(queryLower);
    if (!hitTitle && !hitSummary && !hitTag && !hitCategory && !hitBody) continue;

    const snippet = hitSummary
      ? p.summary
      : hitBody
        ? makeSnippet(plainContent, queryLower)
        : p.summary;

    matched.push({
      id: "post:" + p.slug,
      type: "post",
      title: p.title,
      snippet: makeSnippet(snippet, queryLower),
      meta: [p.date.replaceAll("-", "."), p.category, p.tags.slice(0, 2).map((t) => `#${t}`).join(" ")]
        .filter(Boolean)
        .join(" · "),
      href: "/blog/" + p.slug,
    });
    if (matched.length >= PER_GROUP_LIMIT) break;
  }
  return matched;
}

async function searchMoments(queryLower: string): Promise<SearchResultItem[]> {
  const now = new Date();
  // Strictly PUBLIC, published, and non-expired moments only.
  const rows = await db.moment.findMany({
    where: {
      visibility: "PUBLIC",
      publishAt: { lte: now },
      OR: [{ expireAt: null }, { expireAt: { gt: now } }],
    },
    orderBy: { publishAt: "desc" },
    take: 120,
    select: {
      id: true,
      body: true,
      images: true,
      place: true,
      mood: true,
      tags: true,
      publishAt: true,
    },
  });

  const matched: SearchResultItem[] = [];
  for (const m of rows) {
    const text = stripMarkdown(momentText(m));
    const hitText = Boolean(text && normalize(text).includes(queryLower));
    const hitPlace = normalize(m.place).includes(queryLower);
    const hitMood = normalize(m.mood).includes(queryLower);
    const hitTag = m.tags.some((t) => normalize(t).includes(queryLower));
    if (!hitText && !hitPlace && !hitMood && !hitTag) continue;

    const title = text
      ? makeSnippet(text, queryLower, 48)
      : m.images.length
        ? m.place
          ? `纯图动态 · ${m.place}`
          : "纯图动态"
        : "动态";

    const snippet = text
      ? makeSnippet(text, queryLower, 96)
      : [
          m.images.length ? `${m.images.length} 张配图` : "",
          m.mood,
          m.place,
          m.tags.map((t) => `#${t}`).join(" "),
        ]
          .filter(Boolean)
          .join(" · ");

    matched.push({
      id: "moment:" + m.id,
      type: "moment",
      title,
      snippet,
      meta: [dateText(m.publishAt).slice(0, 10).replaceAll("-", "."), m.place, m.mood]
        .filter(Boolean)
        .join(" · "),
      href: "/moments#" + m.id,
    });
    if (matched.length >= PER_GROUP_LIMIT) break;
  }
  return matched;
}

async function searchShelf(
  query: string,
  queryLower: string,
): Promise<SearchResultItem[]> {
  const hasSync = await shelfSyncReady();
  const orConditions = [
    { title: { contains: query, mode: "insensitive" as const } },
    { review: { contains: query, mode: "insensitive" as const } },
    { creator: { contains: query, mode: "insensitive" as const } },
    { meta: { contains: query, mode: "insensitive" as const } },
    ...(hasSync
      ? [
          { source: { contains: query, mode: "insensitive" as const } },
          { externalUrl: { contains: query, mode: "insensitive" as const } },
        ]
      : []),
  ];

  // Reuse legacy-compatible repository; explicitly enforce isVisible = true.
  const rows = await shelfRows({
    where: {
      isVisible: true,
      OR: orConditions,
    },
    orderBy: { updatedAt: "desc" },
    take: PER_GROUP_LIMIT,
  });

  return rows.map((s) => ({
    id: "shelf:" + s.id,
    type: "shelf",
    title: s.title,
    snippet: makeSnippet(s.review || s.meta || s.creator || "", queryLower),
    meta: [
      categories[s.category],
      s.creator,
      s.year ? String(s.year) : "",
      s.source && s.source !== "manual" ? s.source : "",
    ]
      .filter(Boolean)
      .join(" · "),
    href: "/shelf/" + s.id,
  }));
}

async function searchAlbums(
  query: string,
  queryLower: string,
): Promise<SearchResultItem[]> {
  // Strictly PUBLIC albums only — never leak FRIENDS or PRIVATE titles/slugs.
  const rows = await db.album.findMany({
    where: {
      visibility: "PUBLIC",
      OR: [
        { title: { contains: query, mode: "insensitive" } },
        { description: { contains: query, mode: "insensitive" } },
        { location: { contains: query, mode: "insensitive" } },
        { category: { contains: query, mode: "insensitive" } },
      ],
    },
    orderBy: [{ sortOrder: "asc" }, { createdAt: "desc" }],
    take: PER_GROUP_LIMIT,
    select: {
      id: true,
      slug: true,
      title: true,
      description: true,
      location: true,
      takenAt: true,
      category: true,
      _count: { select: { photos: true } },
    },
  });

  return rows.map((a) => ({
    id: "album:" + a.id,
    type: "album",
    title: a.title,
    snippet: makeSnippet(a.description || "", queryLower),
    meta: [a.category, a.takenAt, a.location, `${a._count.photos} 张`]
      .filter(Boolean)
      .join(" · "),
    href: albumPath(a.slug),
  }));
}

async function searchWorks(queryLower: string): Promise<SearchResultItem[]> {
  const rows = await db.work.findMany({
    orderBy: workOrder,
    take: 60,
    select: {
      id: true,
      title: true,
      summary: true,
      stack: true,
    },
  });

  const matched: SearchResultItem[] = [];
  for (const w of rows) {
    const hitTitle = normalize(w.title).includes(queryLower);
    const hitSummary = normalize(w.summary).includes(queryLower);
    const hitStack = w.stack.some((s) => normalize(s).includes(queryLower));
    if (!hitTitle && !hitSummary && !hitStack) continue;

    matched.push({
      id: "work:" + w.id,
      type: "work",
      title: w.title,
      snippet: makeSnippet(w.summary, queryLower),
      meta: w.stack.slice(0, 4).join(" · "),
      href: "/works/" + w.id,
    });
    if (matched.length >= PER_GROUP_LIMIT) break;
  }
  return matched;
}

export async function runSiteSearch(rawQuery: string): Promise<SearchResultGroup[]> {
  const query = rawQuery.replace(/\s+/g, " ").trim();
  if (!query) return [];
  const queryLower = normalize(query);

  const [postItems, momentItems, shelfItems, albumItems, workItems] =
    await Promise.all([
      searchPosts(queryLower).catch(() => []),
      searchMoments(queryLower).catch(() => []),
      searchShelf(query, queryLower).catch(() => []),
      searchAlbums(query, queryLower).catch(() => []),
      searchWorks(queryLower).catch(() => []),
    ]);

  const groups: SearchResultGroup[] = [
    { type: "post", label: "文章", items: postItems },
    { type: "moment", label: "动态", items: momentItems },
    { type: "shelf", label: "阅览", items: shelfItems },
    { type: "album", label: "相册", items: albumItems },
    { type: "work", label: "项目", items: workItems },
  ];

  return groups.filter((g) => g.items.length > 0);
}
