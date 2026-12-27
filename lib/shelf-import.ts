import type { Category } from "@prisma/client";
import { db } from "./db";
import { shelfSyncReady } from "./shelf-repository";
import { siteUrl } from "./site-url";

export type ImportProvider =
  | "auto"
  | "bangumi"
  | "tmdb"
  | "bilibili"
  | "link";

export type ImportCandidate = {
  source:
    | "bangumi"
    | "tmdb"
    | "bilibili"
    | "douban_import"
    | "weread"
    | "dllibrary"
    | "kugou"
    | "manual";
  externalId: string | null;
  externalUrl: string;
  title: string;
  originalTitle?: string;
  category: Category;
  year?: number | null;
  creator?: string;
  meta?: string;
  progressTotal?: number | null;
  progressUnit?: string | null;
  cover?: string;
  overview?: string;
  duplicateId?: string | null;
  hint?: string;
};

export type SearchResult = {
  candidates: ImportCandidate[];
  hint?: string;
  detectedExternalUrl?: string;
  suggestedKeyword?: string;
};

export function tmdbConfigured() {
  return Boolean(
    process.env.TMDB_READ_ACCESS_TOKEN?.trim() ||
      process.env.TMDB_API_KEY?.trim(),
  );
}

function safeHttpUrl(raw: string): string {
  const url = URL.parse(raw.trim());
  if (
    !url ||
    (url.protocol !== "http:" && url.protocol !== "https:") ||
    url.username ||
    url.password
  ) {
    return "";
  }
  return url.href;
}

function mapBangumiCategory(type?: number): Category {
  if (type === 1) return "NOVEL";
  if (type === 3) return "MUSIC";
  if (type === 4) return "GAME";
  if (type === 6) return "MOVIE";
  return "ANIME";
}

function safeBgmCover(images: Record<string, unknown> | null | undefined) {
  for (const size of ["common", "medium", "large", "small"]) {
    const src = images?.[size];
    if (typeof src !== "string") continue;
    const url = URL.parse(src);
    if (
      url &&
      url.hostname === "lain.bgm.tv" &&
      /^https?:$/.test(url.protocol) &&
      url.pathname.includes("/pic/cover/")
    ) {
      url.protocol = "https:";
      return url.href;
    }
  }
  return "";
}

function parseBangumiId(input: string): string | null {
  const trimmed = input.trim();
  if (/^\d{1,12}$/.test(trimmed)) return trimmed;
  const match = trimmed.match(/bgm\.tv\/subject\/(\d{1,12})/i) ??
    trimmed.match(/bangumi\.tv\/subject\/(\d{1,12})/i) ??
    trimmed.match(/chii\.in\/subject\/(\d{1,12})/i);
  return match?.[1] ?? null;
}

async function fetchBangumiSubject(id: string): Promise<ImportCandidate[]> {
  const token = process.env.BGM_ACCESS_TOKEN?.trim();
  const res = await fetch(`https://api.bgm.tv/v0/subjects/${id}`, {
    cache: "no-store",
    signal: AbortSignal.timeout(8000),
    headers: {
      "User-Agent": "takanashiyuuhi39/Yuuhi-Shelf/1.0 (" + siteUrl() + ")",
      Accept: "application/json",
      ...(token ? { Authorization: "Bearer " + token } : {}),
    },
  });
  if (!res.ok) {
    throw new Error(`Bangumi 条目读取失败（HTTP ${res.status}）。`);
  }
  const item = (await res.json()) as Record<string, unknown>;
  const category = mapBangumiCategory(
    typeof item.type === "number" ? item.type : undefined,
  );
  const title =
    (typeof item.name_cn === "string" && item.name_cn.trim()) ||
    (typeof item.name === "string" && item.name.trim()) ||
    "";
  if (!title) return [];
  const originalTitle =
    typeof item.name === "string" && item.name.trim() !== title
      ? item.name.trim()
      : undefined;
  const dateStr = typeof item.date === "string" ? item.date : "";
  const year = Number(dateStr.match(/^[1-9]\d{3}/)?.[0]) || null;
  const eps =
    typeof item.eps === "number" && item.eps > 0 ? item.eps : null;
  const volumes =
    typeof item.volumes === "number" && item.volumes > 0 ? item.volumes : null;
  return [
    {
      source: "bangumi",
      externalId: String(id),
      externalUrl: `https://bgm.tv/subject/${id}`,
      title,
      originalTitle,
      category,
      year,
      progressTotal: category === "NOVEL" ? (volumes ?? eps) : eps,
      progressUnit:
        category === "NOVEL"
          ? volumes
            ? "卷"
            : "话"
          : category === "MUSIC"
            ? "首"
            : category === "GAME"
              ? null
              : "集",
      cover: safeBgmCover(
        (item.images as Record<string, unknown> | null) ?? null,
      ),
      overview:
        typeof item.summary === "string"
          ? item.summary.trim().slice(0, 300)
          : undefined,
    },
  ];
}

export async function searchBangumi(query: string): Promise<SearchResult> {
  const id = parseBangumiId(query);
  if (id) {
    const candidates = await fetchBangumiSubject(id);
    return { candidates: await markDuplicates(candidates) };
  }
  const token = process.env.BGM_ACCESS_TOKEN?.trim();
  const res = await fetch(
    "https://api.bgm.tv/v0/search/subjects?limit=8&offset=0",
    {
      method: "POST",
      cache: "no-store",
      signal: AbortSignal.timeout(8000),
      headers: {
        "User-Agent": "takanashiyuuhi39/Yuuhi-Shelf/1.0 (" + siteUrl() + ")",
        "Content-Type": "application/json",
        Accept: "application/json",
        ...(token ? { Authorization: "Bearer " + token } : {}),
      },
      body: JSON.stringify({
        keyword: query.trim(),
        sort: "match",
      }),
    },
  );
  if (!res.ok) {
    throw new Error(`Bangumi 搜索失败（HTTP ${res.status}）。`);
  }
  const data = (await res.json()) as { data?: Array<Record<string, unknown>> };
  const rows = Array.isArray(data.data) ? data.data : [];
  const candidates: ImportCandidate[] = rows
    .map((item): ImportCandidate | null => {
      const sid = typeof item.id === "number" ? String(item.id) : "";
      const title =
        (typeof item.name_cn === "string" && item.name_cn.trim()) ||
        (typeof item.name === "string" && item.name.trim()) ||
        "";
      if (!sid || !title) return null;
      const category = mapBangumiCategory(
        typeof item.type === "number" ? item.type : undefined,
      );
      const dateStr = typeof item.date === "string" ? item.date : "";
      const year = Number(dateStr.match(/^[1-9]\d{3}/)?.[0]) || null;
      const eps =
        typeof item.eps === "number" && item.eps > 0 ? item.eps : null;
      const volumes =
        typeof item.volumes === "number" && item.volumes > 0
          ? item.volumes
          : null;
      return {
        source: "bangumi",
        externalId: sid,
        externalUrl: `https://bgm.tv/subject/${sid}`,
        title,
        originalTitle:
          typeof item.name === "string" && item.name.trim() !== title
            ? item.name.trim()
            : undefined,
        category,
        year,
        progressTotal: category === "NOVEL" ? (volumes ?? eps) : eps,
        progressUnit:
          category === "NOVEL"
            ? volumes
              ? "卷"
              : "话"
            : category === "MUSIC"
              ? "首"
              : category === "GAME"
                ? null
                : "集",
        cover: safeBgmCover(
          (item.images as Record<string, unknown> | null) ?? null,
        ),
        overview:
          typeof item.summary === "string"
            ? item.summary.trim().slice(0, 260)
            : undefined,
      };
    })
    .filter((x): x is ImportCandidate => x !== null);
  return { candidates: await markDuplicates(candidates) };
}

export async function searchTmdb(query: string): Promise<SearchResult> {
  const token = process.env.TMDB_READ_ACCESS_TOKEN?.trim();
  const apiKey = process.env.TMDB_API_KEY?.trim();
  if (!token && !apiKey) {
    return {
      candidates: [],
      hint: "尚未配置 TMDB_READ_ACCESS_TOKEN 或 TMDB_API_KEY，请在环境变量中配置后使用影视搜索。",
    };
  }
  const url = new URL("https://api.themoviedb.org/3/search/multi");
  url.searchParams.set("query", query.trim());
  url.searchParams.set("language", "zh-CN");
  url.searchParams.set("include_adult", "false");
  const headers: Record<string, string> = { Accept: "application/json" };
  if (token) headers.Authorization = `Bearer ${token}`;
  else url.searchParams.set("api_key", apiKey!);

  const res = await fetch(url, {
    cache: "no-store",
    signal: AbortSignal.timeout(8000),
    headers,
  });
  if (res.status === 401 || res.status === 403) {
    return {
      candidates: [],
      hint: "TMDB 凭据无效或无权限，请检查环境变量配置。",
    };
  }
  if (!res.ok) {
    throw new Error(`TMDB 搜索失败（HTTP ${res.status}）。`);
  }
  const data = (await res.json()) as {
    results?: Array<Record<string, unknown>>;
  };
  const items = Array.isArray(data.results) ? data.results : [];
  const candidates: ImportCandidate[] = items
    .filter((x) => x.media_type === "movie" || x.media_type === "tv")
    .slice(0, 8)
    .map((item): ImportCandidate | null => {
      const id = typeof item.id === "number" ? item.id : 0;
      const isTv = item.media_type === "tv";
      const title =
        (isTv
          ? (item.name as string) || (item.original_name as string)
          : (item.title as string) || (item.original_title as string))?.trim() ??
        "";
      if (!id || !title) return null;
      const original = (
        isTv ? (item.original_name as string) : (item.original_title as string)
      )?.trim();
      const dateStr =
        (isTv
          ? (item.first_air_date as string)
          : (item.release_date as string)) ?? "";
      const year = Number(dateStr.match(/^[1-9]\d{3}/)?.[0]) || null;
      const posterPath =
        typeof item.poster_path === "string" &&
        item.poster_path.startsWith("/")
          ? item.poster_path
          : "";
      return {
        source: "tmdb",
        externalId: `${item.media_type}:${id}`,
        externalUrl: `https://www.themoviedb.org/${item.media_type}/${id}`,
        title,
        originalTitle: original && original !== title ? original : undefined,
        category: "MOVIE",
        year,
        meta: isTv ? "剧集" : "电影",
        progressTotal: isTv ? null : 1,
        progressUnit: isTv ? "集" : "部",
        cover: posterPath
          ? `https://image.tmdb.org/t/p/w500${posterPath}`
          : "",
        overview:
          typeof item.overview === "string"
            ? item.overview.trim().slice(0, 260)
            : undefined,
      };
    })
    .filter((x): x is ImportCandidate => x !== null);

  return {
    candidates: await markDuplicates(candidates),
    hint: candidates.length ? undefined : "未找到匹配的 TMDB 影视条目。",
  };
}

function parseBilibiliInput(raw: string): {
  kind: "ss" | "ep" | "md" | "bv";
  id: string;
  externalUrl: string;
} | null {
  const s = raw.trim();
  const bv = s.match(/\b(BV[0-9A-Za-z]{10})\b/);
  if (bv) {
    return {
      kind: "bv",
      id: bv[1],
      externalUrl: `https://www.bilibili.com/video/${bv[1]}`,
    };
  }
  const ss = s.match(/\bss(\d{1,12})\b/i);
  if (ss) {
    return {
      kind: "ss",
      id: ss[1],
      externalUrl: `https://www.bilibili.com/bangumi/play/ss${ss[1]}`,
    };
  }
  const ep = s.match(/\bep(\d{1,12})\b/i);
  if (ep) {
    return {
      kind: "ep",
      id: ep[1],
      externalUrl: `https://www.bilibili.com/bangumi/play/ep${ep[1]}`,
    };
  }
  const md = s.match(/\bmd(\d{1,12})\b/i);
  if (md) {
    return {
      kind: "md",
      id: md[1],
      externalUrl: `https://www.bilibili.com/bangumi/media/md${md[1]}`,
    };
  }
  return null;
}

export async function resolveBilibili(raw: string): Promise<SearchResult> {
  const parsed = parseBilibiliInput(raw);
  if (!parsed) {
    return {
      candidates: [],
      hint: "请输入 B站 md / ss / ep 番剧链接或 BV 视频链接。",
    };
  }
  const fallbackHint =
    "B站接口可能受风控限制，未能自动读取详情。已保留你的 B站链接，可改用 Bangumi / TMDB 搜索作品名补全资料，或手动填写。";
  try {
    let apiUrl = "";
    if (parsed.kind === "ss") {
      apiUrl = `https://api.bilibili.com/pgc/view/web/season?season_id=${parsed.id}`;
    } else if (parsed.kind === "ep") {
      apiUrl = `https://api.bilibili.com/pgc/view/web/season?ep_id=${parsed.id}`;
    } else if (parsed.kind === "bv") {
      apiUrl = `https://api.bilibili.com/x/web-interface/view?bvid=${parsed.id}`;
    } else {
      return {
        candidates: [],
        detectedExternalUrl: parsed.externalUrl,
        hint: "已识别 B站 md 番剧链接，请改用 Bangumi 搜索片名补全资料（外链会自动保留为该 B站地址）。",
      };
    }
    const res = await fetch(apiUrl, {
      cache: "no-store",
      signal: AbortSignal.timeout(6000),
      headers: {
        "User-Agent":
          "Mozilla/5.0 (compatible; Yuuhi-Shelf/1.0; +" + siteUrl() + ")",
        Accept: "application/json",
      },
    });
    if (!res.ok) {
      return {
        candidates: [],
        detectedExternalUrl: parsed.externalUrl,
        hint: fallbackHint,
      };
    }
    const json = (await res.json()) as {
      code?: number;
      result?: Record<string, unknown>;
      data?: Record<string, unknown>;
    };
    if (json.code !== 0) {
      return {
        candidates: [],
        detectedExternalUrl: parsed.externalUrl,
        hint: fallbackHint,
      };
    }
    if (parsed.kind === "bv" && json.data) {
      const d = json.data;
      const title = typeof d.title === "string" ? d.title.trim() : "";
      const pic = typeof d.pic === "string" ? safeHttpUrl(d.pic) : "";
      const owner =
        d.owner && typeof d.owner === "object"
          ? ((d.owner as { name?: string }).name ?? "")
          : "";
      const pubdate =
        typeof d.pubdate === "number" && d.pubdate > 0
          ? new Date(d.pubdate * 1000).getUTCFullYear()
          : null;
      if (!title) {
        return {
          candidates: [],
          detectedExternalUrl: parsed.externalUrl,
          hint: fallbackHint,
        };
      }
      return {
        candidates: await markDuplicates([
          {
            source: "bilibili",
            externalId: parsed.id,
            externalUrl: parsed.externalUrl,
            title,
            category: "MOVIE",
            year: pubdate,
            creator: owner,
            meta: "B站视频",
            cover: pic,
          },
        ]),
        detectedExternalUrl: parsed.externalUrl,
      };
    }
    if (json.result) {
      const r = json.result;
      const title = typeof r.title === "string" ? r.title.trim() : "";
      const cover = typeof r.cover === "string" ? safeHttpUrl(r.cover) : "";
      const total =
        typeof r.total === "number" && r.total > 0 ? r.total : null;
      const seasonId =
        typeof r.season_id === "number" ? String(r.season_id) : parsed.id;
      if (!title) {
        return {
          candidates: [],
          detectedExternalUrl: parsed.externalUrl,
          hint: fallbackHint,
        };
      }
      return {
        candidates: await markDuplicates([
          {
            source: "bilibili",
            externalId: `ss${seasonId}`,
            externalUrl: parsed.externalUrl,
            title,
            category: "ANIME",
            progressTotal: total,
            progressUnit: "集",
            cover,
          },
        ]),
        detectedExternalUrl: parsed.externalUrl,
      };
    }
    return {
      candidates: [],
      detectedExternalUrl: parsed.externalUrl,
      hint: fallbackHint,
    };
  } catch {
    return {
      candidates: [],
      detectedExternalUrl: parsed.externalUrl,
      hint: fallbackHint,
    };
  }
}

export function detectDecoupledLink(raw: string): SearchResult | null {
  const safe = safeHttpUrl(raw);
  if (!safe) return null;
  const host = URL.parse(safe)?.hostname.toLowerCase() ?? "";
  if (host.includes("douban.com")) {
    return {
      candidates: [],
      detectedExternalUrl: safe,
      hint: "已保留豆瓣链接作为外链。为避免触发反爬，不直接抓取豆瓣网页；请在下方输入片名/书名，一键通过 TMDB 或 Bangumi 补全资料。",
    };
  }
  if (host.includes("weread.qq.com")) {
    return {
      candidates: [],
      detectedExternalUrl: safe,
      hint: "已识别微信读书链接，请用书名搜索 Bangumi 书籍补全资料（外链可按需保留或留空）。",
    };
  }
  if (host.includes("kugou.com")) {
    return {
      candidates: [],
      detectedExternalUrl: safe,
      hint: "已识别酷狗链接，可手动填写曲目信息并上传封面（如有网易云同曲可顺便填入试听 ID）。",
    };
  }
  if (/dllibrary|z-?lib|annas-archive/i.test(host)) {
    return {
      candidates: [],
      detectedExternalUrl: "",
      hint: "检测到电子书镜像站链接，为避免不稳定地址公开到前台，默认不写入外链；请用书名搜索 Bangumi 补全资料。",
    };
  }
  return null;
}

async function markDuplicates(
  candidates: ImportCandidate[],
): Promise<ImportCandidate[]> {
  if (!(await shelfSyncReady())) return candidates;
  const pairs = candidates.filter((c) => c.externalId);
  if (!pairs.length) return candidates;
  const existing = await db.shelf.findMany({
    where: {
      OR: pairs.map((p) => ({
        source: p.source,
        externalId: p.externalId!,
      })),
    },
    select: { id: true, source: true, externalId: true },
  });
  const map = new Map(
    existing.map((e) => [`${e.source}:${e.externalId}`, e.id]),
  );
  return candidates.map((c) => ({
    ...c,
    duplicateId: c.externalId
      ? (map.get(`${c.source}:${c.externalId}`) ?? null)
      : null,
  }));
}

export async function searchImportSource(
  provider: ImportProvider,
  rawQuery: string,
): Promise<SearchResult> {
  const query = rawQuery.trim();
  if (!query) return { candidates: [], hint: "请输入作品链接或关键词。" };

  if (provider === "bangumi") return searchBangumi(query);
  if (provider === "tmdb") return searchTmdb(query);
  if (provider === "bilibili") return resolveBilibili(query);
  if (provider === "link") {
    const decoupled = detectDecoupledLink(query);
    if (decoupled) return decoupled;
    const safe = safeHttpUrl(query);
    return {
      candidates: [],
      detectedExternalUrl: safe,
      hint: safe
        ? "已保留该外链，可输入作品名继续搜索 Bangumi / TMDB 补全资料，或直接手动填写。"
        : "请输入有效的 http/https 链接。",
    };
  }

  // auto-detect
  if (parseBangumiId(query)) return searchBangumi(query);
  if (parseBilibiliInput(query)) return resolveBilibili(query);
  const decoupled = detectDecoupledLink(query);
  if (decoupled) return decoupled;
  if (tmdbConfigured()) {
    const [bgm, tmdb] = await Promise.allSettled([
      searchBangumi(query),
      searchTmdb(query),
    ]);
    const list: ImportCandidate[] = [];
    if (bgm.status === "fulfilled") list.push(...bgm.value.candidates.slice(0, 4));
    if (tmdb.status === "fulfilled") list.push(...tmdb.value.candidates.slice(0, 4));
    return {
      candidates: list,
      hint: list.length ? undefined : "未找到匹配条目，请尝试换用更短的关键词。",
    };
  }
  return searchBangumi(query);
}
