import { z } from "zod";
import { setTimeout as delay } from "node:timers/promises";
import { steamCoverUrls, formatPlaytime } from "./steam-helpers";

export { steamCoverUrls, formatPlaytime };

export class SteamError extends Error {}

export const steamPreferences = z.object({
  enabled: z.boolean().default(false),
  skipZeroPlaytime: z.boolean().default(true),
  includeFreeGames: z.boolean().default(false),
  enrichChinese: z.boolean().default(false),
});
export type SteamPreferences = z.infer<typeof steamPreferences>;

const ownedGameSchema = z.object({
  appid: z.int().positive(),
  name: z.string().trim().catch(""),
  playtime_forever: z.int().min(0).catch(0),
  rtime_last_played: z.int().min(0).catch(0),
});

const ownedResponseSchema = z.object({
  response: z
    .object({
      game_count: z.int().min(0).optional(),
      games: z.array(z.unknown()).optional(),
    })
    .optional(),
});

export function steamConfigured() {
  const key = process.env.STEAM_API_KEY?.trim() ?? "";
  const id = process.env.STEAM_ID_64?.trim() ?? "";
  return key.length > 0 && /^\d{17}$/.test(id);
}

export type SteamGameEntry = {
  externalId: string;
  externalUrl: string;
  title: string;
  cover: string;
  playtimeMinutes: number;
  lastPlayedAt: string | null;
};

export async function fetchOwnedGames(
  prefs: Pick<SteamPreferences, "skipZeroPlaytime" | "includeFreeGames">,
): Promise<{ games: SteamGameEntry[]; fetched: number; skipped: number }> {
  const key = process.env.STEAM_API_KEY?.trim();
  const steamId = process.env.STEAM_ID_64?.trim();
  if (!key || !steamId || !/^\d{17}$/.test(steamId)) {
    throw new SteamError("服务端尚未配置有效的 STEAM_API_KEY 或 STEAM_ID_64。");
  }

  const url = new URL(
    "https://api.steampowered.com/IPlayerService/GetOwnedGames/v0001/",
  );
  url.search = new URLSearchParams({
    key,
    steamid: steamId,
    include_appinfo: "1",
    include_played_free_games: prefs.includeFreeGames ? "1" : "0",
    format: "json",
  }).toString();

  for (let attempt = 0; ; attempt++) {
    const signal = AbortSignal.timeout(10000);
    try {
      const response = await fetch(url, {
        cache: "no-store",
        redirect: "error",
        signal,
        headers: { Accept: "application/json" },
      });
      if (response.ok) {
        const parsed = ownedResponseSchema.safeParse(await response.json());
        const rawGames = parsed.data?.response?.games;
        if (!rawGames || rawGames.length === 0) {
          throw new SteamError(
            "Steam 返回空游戏库，请确认个人资料中的「游戏详情」已设为公开，或检查免费游戏过滤设置。",
          );
        }
        const map = new Map<string, SteamGameEntry>();
        let skipped = 0;
        for (const raw of rawGames) {
          const g = ownedGameSchema.safeParse(raw).data;
          if (!g || !g.name) {
            skipped++;
            continue;
          }
          if (prefs.skipZeroPlaytime && g.playtime_forever <= 0) {
            skipped++;
            continue;
          }
          const externalId = String(g.appid);
          if (map.has(externalId)) {
            skipped++;
            continue;
          }
          map.set(externalId, {
            externalId,
            externalUrl: `https://store.steampowered.com/app/${externalId}`,
            title: g.name.slice(0, 100),
            cover: steamCoverUrls(externalId).primary,
            playtimeMinutes: g.playtime_forever,
            lastPlayedAt:
              g.rtime_last_played > 0
                ? new Date(g.rtime_last_played * 1000).toISOString()
                : null,
          });
        }
        return {
          games: [...map.values()],
          fetched: rawGames.length,
          skipped,
        };
      }
      await response.body?.cancel();
      if (response.status === 401 || response.status === 403) {
        throw new SteamError("Steam API 密钥无效或被拒绝访问。");
      }
      if (attempt || (response.status < 500 && response.status !== 408)) {
        throw new SteamError(
          `Steam 请求失败（HTTP ${response.status}），请稍后重试。`,
        );
      }
    } catch (error) {
      if (error instanceof SteamError) throw error;
      if (attempt) {
        throw new SteamError(
          signal.aborted
            ? "Steam 请求超时，请稍后重试。"
            : "无法连接 Steam 接口，请检查网络后重试。",
        );
      }
    }
    await delay(800);
  }
}

export type SteamAppDetail = {
  title: string;
  year: number | null;
  creator: string;
  cover: string;
  summary: string;
};

export async function fetchSteamAppDetails(
  appid: string,
): Promise<{ detail: SteamAppDetail | null; rateLimited?: boolean }> {
  if (!/^\d{1,12}$/.test(appid)) {
    throw new SteamError("Steam AppID 无效。");
  }
  const url = new URL("https://store.steampowered.com/api/appdetails");
  url.search = new URLSearchParams({
    appids: appid,
    l: "schinese",
  }).toString();

  const signal = AbortSignal.timeout(8000);
  const response = await fetch(url, {
    cache: "no-store",
    redirect: "error",
    signal,
    headers: { Accept: "application/json" },
  });
  if (response.status === 429) {
    return { detail: null, rateLimited: true };
  }
  if (!response.ok) {
    throw new SteamError(`Steam 商店详情请求失败（HTTP ${response.status}）。`);
  }
  const json = (await response.json()) as Record<
    string,
    { success?: boolean; data?: Record<string, unknown> }
  >;
  const entry = json?.[appid];
  if (!entry?.success || !entry.data) return { detail: null };
  const data = entry.data;
  const title =
    typeof data.name === "string" ? data.name.trim().slice(0, 100) : "";
  const summary =
    typeof data.short_description === "string"
      ? data.short_description.trim().slice(0, 300)
      : "";
  const devs = Array.isArray(data.developers)
    ? data.developers.filter((x): x is string => typeof x === "string")
    : [];
  const creator = devs.join(" / ").slice(0, 100);
  const release =
    data.release_date && typeof data.release_date === "object"
      ? (data.release_date as { date?: unknown }).date
      : "";
  const yearMatch =
    typeof release === "string" ? release.match(/\b(19|20)\d{2}\b/) : null;
  const year = yearMatch ? Number(yearMatch[0]) : null;
  const headerRaw =
    typeof data.header_image === "string" ? data.header_image.trim() : "";
  const safeHeader =
    headerRaw &&
    /^https:\/\/(?:shared\.(?:cloudflare|akamai)\.steamstatic\.com|cdn\.cloudflare\.steamstatic\.com|cdn\.akamai\.steamstatic\.com)\//.test(
      headerRaw,
    )
      ? headerRaw
      : steamCoverUrls(appid).fallback;
  return {
    detail: {
      title,
      year,
      creator,
      cover: safeHeader,
      summary,
    },
  };
}
