import { z } from "zod";
import { setTimeout as delay } from "node:timers/promises";
import { legacy, type State } from "./shelf";
import { siteUrl } from "./site-url";

export const subjectTypes = { ANIME: 2, NOVEL: 1, GAME: 4, MUSIC: 3 } as const;
type Kind = keyof typeof subjectTypes;
const statuses: Record<number, State> = {
  1: "planned",
  2: "completed",
  3: "watching",
  4: "paused",
  5: "dropped",
};
export const preferences = z.object({
  username: z
    .string()
    .trim()
    .min(1)
    .max(64)
    .regex(/^[a-zA-Z0-9_-]+$/),
  types: z
    .array(z.enum(Object.keys(subjectTypes) as Kind[]))
    .min(1)
    .max(4)
    .refine((types) => new Set(types).size === types.length),
  defaultVisible: z.boolean().default(true),
});
export type Preferences = z.infer<typeof preferences>;
export class BangumiError extends Error {}

const pageSchema = z.object({
  data: z.array(z.unknown()),
  total: z.int().nonnegative(),
  limit: z.int().positive(),
  offset: z.int().nonnegative(),
});
const count = z.int().min(0).max(999999).nullish().catch(null);
const text = z.string().trim().catch("");
const collection = z.object({
  subject_id: z.int().positive(),
  subject_type: z.int(),
  type: z.int(),
  ep_status: count,
  vol_status: count,
  rate: z.int().min(0).max(10).catch(0),
  updated_at: z.iso.datetime({ offset: true }).catch(""),
  subject: z.object({
    id: z.int().optional(),
    type: z.int().optional(),
    name_cn: text,
    name: text,
    date: text,
    eps: count,
    volumes: count,
    images: z.record(z.string(), z.unknown()).nullish().catch(null),
  }),
});

function coverUrl(images: Record<string, unknown> | null | undefined) {
  for (const size of ["common", "medium", "large", "small", "grid"]) {
    const src = images?.[size];
    if (typeof src !== "string") continue;
    const url = URL.parse(src);
    if (
      url &&
      url.hostname === "lain.bgm.tv" &&
      !url.port &&
      !url.username &&
      !url.password &&
      /^https?:$/.test(url.protocol) &&
      url.pathname.includes("/pic/cover/")
    ) {
      url.protocol = "https:";
      return url.href;
    }
  }
  return "";
}

// A token can expose non-public collections. Only publish explicitly public rows.
export function parseCollection(raw: unknown, category: Kind) {
  if (!raw || typeof raw !== "object" || !("private" in raw)) return null;
  if (raw.private === true) return "private";
  if (raw.private !== false) return null;
  const item = collection.safeParse(raw).data;
  if (!item || item.subject_type !== subjectTypes[category]) return null;
  const { subject, subject_id: id } = item;
  const status = statuses[item.type];
  const title = subject.name_cn || subject.name;
  if (
    !title ||
    !status ||
    (subject.id != null && subject.id !== id) ||
    (subject.type != null && subject.type !== item.subject_type)
  )
    return null;
  const book = category === "NOVEL";
  const volumes =
    book && (item.vol_status || (!item.ep_status && subject.volumes));
  const track = category !== "GAME";
  const declaredTotal = track
    ? (volumes ? subject.volumes : subject.eps) || null
    : null;
  const recorded = track
    ? ((volumes ? item.vol_status : item.ep_status) ?? null)
    : null;
  const total =
    recorded && declaredTotal && recorded > declaredTotal
      ? null
      : declaredTotal;
  const current = !total && !recorded ? null : recorded;
  const year = Number(subject.date.match(/^[1-9]\d{3}/)?.[0]) || null;
  return {
    externalId: String(id),
    externalUrl: "https://bgm.tv/subject/" + id,
    title,
    category,
    status,
    progress: legacy[status],
    year,
    cover: coverUrl(subject.images),
    rating: Math.round(item.rate / 2),
    progressUnit: !track
      ? null
      : volumes
        ? "卷"
        : book
          ? "话"
          : category === "MUSIC"
            ? "首"
            : "集",
    progressCurrent: status === "completed" && total ? total : current,
    progressTotal: total,
    updatedAt: item.updated_at || null,
  };
}
export type Entry = Exclude<
  ReturnType<typeof parseCollection>,
  null | "private"
>;

const errors: Record<number, string> = {
  400: "请检查 Bangumi 用户名或 UID。",
  401: "Bangumi 令牌无效或已过期。",
  403: "Bangumi 拒绝访问，请检查收藏可见性和令牌权限。",
  404: "找不到该 Bangumi 用户，请核对用户名或 UID。",
  429: "Bangumi 请求过于频繁，请稍后重试。",
};
export async function fetchPage(
  username: string,
  category: Kind,
  offset: number,
  limit = 50,
) {
  const url = new URL(
    "https://api.bgm.tv/v0/users/" +
      encodeURIComponent(username) +
      "/collections",
  );
  url.search = new URLSearchParams({
    subject_type: String(subjectTypes[category]),
    limit: String(limit),
    offset: String(offset),
  }).toString();
  const token = process.env.BGM_ACCESS_TOKEN?.trim();
  for (let attempt = 0; ; attempt++) {
    const signal = AbortSignal.timeout(10000);
    try {
      const response = await fetch(url, {
        cache: "no-store",
        redirect: "error",
        signal,
        headers: {
          "User-Agent": "takanashiyuuhi39/Yuuhi-Shelf/1.0 (" + siteUrl() + ")",
          Accept: "application/json",
          ...(token ? { Authorization: "Bearer " + token } : {}),
        },
      });
      if (response.ok) {
        const page = pageSchema.safeParse(await response.json()).data;
        if (
          !page ||
          page.offset !== offset ||
          (!page.data.length && offset < page.total)
        )
          throw new BangumiError("Bangumi 返回的分页数据不完整，请稍后重试。");
        return page;
      }
      await response.body?.cancel();
      if (attempt || (response.status < 500 && response.status !== 408))
        throw new BangumiError(
          errors[response.status] ??
            `Bangumi 请求失败（HTTP ${response.status}），请稍后重试。`,
        );
    } catch (error) {
      if (error instanceof BangumiError) throw error;
      if (attempt)
        throw new BangumiError(
          signal.aborted
            ? "Bangumi 请求超时，请稍后重试。"
            : "无法读取 Bangumi 数据，请检查网络后重试。",
        );
    }
    await delay(800);
  }
}

export async function collect(
  config: Preferences,
  stats: { fetched: number; skipped: number; failed: number; errors: string[] },
) {
  const entries = new Map<string, Entry>();
  const deadline = Date.now() + 120000;
  for (const category of config.types) {
    let offset = 0;
    while (true) {
      if (Date.now() >= deadline)
        throw new BangumiError("同步时间过长，请分批选择类别后重试。");
      if (stats.fetched) await delay(350);
      const page = await fetchPage(config.username, category, offset);
      stats.fetched += page.data.length;
      for (const raw of page.data) {
        const item = parseCollection(raw, category);
        if (!item) {
          stats.failed++;
          if (!stats.errors.length)
            stats.errors.push(
              "部分收藏缺少有效的公开标记、条目或状态，已保留本地记录。",
            );
        } else if (item === "private" || entries.has(item.externalId))
          stats.skipped++;
        else entries.set(item.externalId, item);
      }
      offset += page.data.length;
      if (offset >= page.total) break;
    }
  }
  return [...entries.values()];
}
