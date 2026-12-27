import { z } from "zod";

export const EMBED_PROVIDER_NETEASE_SONG = "netease_song" as const;
const SONG_ID_RE = /^\d{1,15}$/;

export const embedProviderSchema = z
  .literal(EMBED_PROVIDER_NETEASE_SONG)
  .nullable();
export const embedIdSchema = z.string().regex(SONG_ID_RE).nullable();

export type ParsedNeteaseInput =
  | {
      ok: true;
      embedProvider: typeof EMBED_PROVIDER_NETEASE_SONG | null;
      embedId: string | null;
    }
  | { ok: false; error: string };

export function parseNeteaseSongInput(raw: string): ParsedNeteaseInput {
  const value = raw.trim();
  if (!value) return { ok: true, embedProvider: null, embedId: null };

  if (/[<>]|<\/?iframe|<\/?script/i.test(value)) {
    return {
      ok: false,
      error: "不支持直接粘贴 HTML 或 iframe 标签，请填写网易云单曲链接或纯数字 ID。",
    };
  }

  if (/(^|\/\/|\.)163cn\.tv(\/|$|\?)/i.test(value)) {
    return {
      ok: false,
      error: "暂不支持 163cn.tv 短链，请先在浏览器展开后复制完整歌曲链接。",
    };
  }

  if (SONG_ID_RE.test(value)) {
    return {
      ok: true,
      embedProvider: EMBED_PROVIDER_NETEASE_SONG,
      embedId: value,
    };
  }

  const parsed = URL.parse(value);
  if (
    !parsed ||
    (parsed.protocol !== "http:" && parsed.protocol !== "https:") ||
    parsed.username ||
    parsed.password ||
    parsed.port ||
    parsed.hostname.toLowerCase() !== "music.163.com"
  ) {
    return {
      ok: false,
      error: "请填写有效的网易云单曲链接（music.163.com/song?id=数字）或纯数字 ID。",
    };
  }

  let candidate: string | null = null;
  if (parsed.pathname === "/song") {
    candidate = parsed.searchParams.get("id");
  } else if (parsed.hash.startsWith("#/song?")) {
    const hashParams = new URLSearchParams(parsed.hash.slice("#/song?".length));
    candidate = hashParams.get("id");
  } else if (parsed.hash.startsWith("#/m/song?")) {
    const hashParams = new URLSearchParams(parsed.hash.slice("#/m/song?".length));
    candidate = hashParams.get("id");
  } else if (parsed.pathname === "/m/song") {
    candidate = parsed.searchParams.get("id");
  }

  if (candidate && SONG_ID_RE.test(candidate.trim())) {
    return {
      ok: true,
      embedProvider: EMBED_PROVIDER_NETEASE_SONG,
      embedId: candidate.trim(),
    };
  }

  return {
    ok: false,
    error: "未能从链接中识别到单曲 ID，请确认格式为 music.163.com/song?id=数字。",
  };
}

export function isValidNeteaseEmbed(
  provider?: string | null,
  id?: string | null,
): id is string {
  return (
    provider === EMBED_PROVIDER_NETEASE_SONG &&
    typeof id === "string" &&
    SONG_ID_RE.test(id)
  );
}

export function neteaseEmbedUrl(
  provider?: string | null,
  id?: string | null,
): string | null {
  if (!isValidNeteaseEmbed(provider, id)) return null;
  return `https://music.163.com/outchain/player?type=2&id=${id}&auto=0&height=66`;
}

export function neteaseSongUrl(
  provider?: string | null,
  id?: string | null,
): string | null {
  if (!isValidNeteaseEmbed(provider, id)) return null;
  return `https://music.163.com/song?id=${id}`;
}
