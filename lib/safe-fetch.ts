import { lookup } from "node:dns/promises";
import http from "node:http";
import https from "node:https";
import net from "node:net";
import { saveImageBuffer } from "./storage";

const MAX_BYTES = 5 * 1024 * 1024;
const TIMEOUT_MS = 8000;
const MAX_REDIRECTS = 3;

export class UnsafeUrlError extends Error {}

function isBlockedIpv4(ip: string): boolean {
  const parts = ip.split(".").map(Number);
  if (parts.length !== 4 || parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255))
    return true;
  const [a, b, c] = parts;
  if (a === 0 || a === 10 || a === 127) return true;
  if (a === 100 && b >= 64 && b <= 127) return true;
  if (a === 169 && b === 254) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 0 && (c === 0 || c === 2)) return true;
  if (a === 192 && b === 168) return true;
  if (a === 198 && (b === 18 || b === 19)) return true;
  if (a === 198 && b === 51 && c === 100) return true;
  if (a === 203 && b === 0 && c === 113) return true;
  if (a >= 224) return true; // multicast & reserved
  return false;
}

function parseMappedIpv4(normalized: string): string | null {
  // Dotted-quad form: ::ffff:127.0.0.1
  const dotted = normalized.match(/^(?:0+:){5}ffff:(\d{1,3}(?:\.\d{1,3}){3})$/i);
  if (dotted) return dotted[1];
  const shortDotted = normalized.match(/^::ffff:(\d{1,3}(?:\.\d{1,3}){3})$/i);
  if (shortDotted) return shortDotted[1];
  // Hex form: ::ffff:7f00:1 or ::ffff:7f00:0001
  const hex = normalized.match(/^(?:0*:){0,5}:?ffff:([0-9a-f]{1,4}):([0-9a-f]{1,4})$/i);
  if (hex) {
    const hi = parseInt(hex[1], 16);
    const lo = parseInt(hex[2], 16);
    return `${(hi >> 8) & 255}.${hi & 255}.${(lo >> 8) & 255}.${lo & 255}`;
  }
  return null;
}

export function isBlockedIp(raw: string): boolean {
  const ip = raw.trim().toLowerCase().replace(/^\[|\]$/g, "");
  const zoneIdx = ip.indexOf("%");
  const clean = zoneIdx >= 0 ? ip.slice(0, zoneIdx) : ip;
  const family = net.isIP(clean);
  if (family === 4) return isBlockedIpv4(clean);
  if (family !== 6) return true;

  const mapped = parseMappedIpv4(clean);
  if (mapped) return isBlockedIpv4(mapped);

  if (clean === "::" || clean === "::1") return true;
  if (/^0*:0*:0*:0*:0*:0*:0*:[01]$/.test(clean)) return true;
  const firstGroup = clean.split(":")[0];
  const first = firstGroup ? parseInt(firstGroup, 16) : 0;
  // fc00::/7 (ULA), fe80::/10 (link-local), ff00::/8 (multicast)
  if ((first & 0xfe00) === 0xfc00) return true;
  if ((first & 0xffc0) === 0xfe80) return true;
  if ((first & 0xff00) === 0xff00) return true;
  if (clean.startsWith("2001:db8:") || clean.startsWith("2001:0db8:")) return true;
  return false;
}

export async function validatePublicUrl(
  raw: string,
): Promise<{ url: URL; address: string; family: 4 | 6 }> {
  if (!raw || raw.length > 2048) throw new UnsafeUrlError("图片地址无效。");
  const url = URL.parse(raw.trim());
  if (
    !url ||
    (url.protocol !== "http:" && url.protocol !== "https:") ||
    url.username ||
    url.password
  ) {
    throw new UnsafeUrlError("仅支持无认证信息的 http/https 图片地址。");
  }

  const host = url.hostname.replace(/^\[|\]$/g, "");
  if (!host) throw new UnsafeUrlError("图片地址缺少主机名。");

  if (net.isIP(host)) {
    if (isBlockedIp(host))
      throw new UnsafeUrlError("出于安全限制，不允许访问内网或保留地址。");
    return { url, address: host, family: net.isIP(host) as 4 | 6 };
  }

  const records = await lookup(host, { all: true, verbatim: true }).catch(
    () => [],
  );
  if (!records.length)
    throw new UnsafeUrlError("无法解析图片服务器域名，请稍后重试。");

  for (const rec of records) {
    if (isBlockedIp(rec.address)) {
      throw new UnsafeUrlError("出于安全限制，已拦截指向内网或保留地址的图片。");
    }
  }
  const picked = records[0];
  return {
    url,
    address: picked.address,
    family: (picked.family === 6 ? 6 : 4) as 4 | 6,
  };
}

function downloadOnce(
  target: { url: URL; address: string; family: 4 | 6 },
): Promise<{ status: number; location?: string; buffer?: Buffer }> {
  return new Promise((resolve, reject) => {
    const mod = target.url.protocol === "https:" ? https : http;
    const req = mod.request(
      target.url,
      {
        method: "GET",
        timeout: TIMEOUT_MS,
        ...(target.url.protocol === "https:"
          ? { servername: target.url.hostname }
          : {}),
        headers: {
          "User-Agent": "takanashiyuuhi39/Yuuhi-Shelf/1.0",
          Accept: "image/avif,image/webp,image/png,image/jpeg,*/*;q=0.5",
        },
        // Pin DNS resolution to the pre-validated IP to prevent DNS rebinding.
        // Support Node 20+/26+ Happy Eyeballs which calls lookup with { all: true }.
        lookup: (_hostname, opts, callback) => {
          if (opts?.all) {
            (
              callback as unknown as (
                err: NodeJS.ErrnoException | null,
                addresses: { address: string; family: number }[],
              ) => void
            )(null, [{ address: target.address, family: target.family }]);
          } else {
            callback(null, target.address, target.family);
          }
        },
      },
      (res) => {
        const status = res.statusCode ?? 0;
        if (status >= 300 && status < 400) {
          res.resume();
          const location =
            typeof res.headers.location === "string"
              ? res.headers.location
              : undefined;
          resolve({ status, location });
          return;
        }
        if (status < 200 || status >= 300) {
          res.resume();
          reject(new UnsafeUrlError(`封面下载失败（HTTP ${status}）。`));
          return;
        }
        const declared = Number(res.headers["content-length"]);
        if (Number.isFinite(declared) && declared > MAX_BYTES) {
          req.destroy();
          reject(new UnsafeUrlError("封面文件超过 5 MiB 上限。"));
          return;
        }
        const chunks: Buffer[] = [];
        let total = 0;
        res.on("data", (chunk: Buffer) => {
          total += chunk.length;
          if (total > MAX_BYTES) {
            req.destroy();
            reject(new UnsafeUrlError("封面文件超过 5 MiB 上限。"));
            return;
          }
          chunks.push(chunk);
        });
        res.on("end", () => {
          resolve({ status, buffer: Buffer.concat(chunks) });
        });
        res.on("error", reject);
      },
    );
    req.on("timeout", () => {
      req.destroy(new UnsafeUrlError("封面下载超时。"));
    });
    req.on("error", (err) => reject(err));
    req.end();
  });
}

export async function fetchSafeImageBytes(rawUrl: string): Promise<Buffer> {
  let current = rawUrl;
  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    const validated = await validatePublicUrl(current);
    const res = await downloadOnce(validated);
    if (res.status >= 300 && res.status < 400) {
      if (!res.location) throw new UnsafeUrlError("重定向响应缺少目标地址。");
      if (hop === MAX_REDIRECTS)
        throw new UnsafeUrlError("封面链接重定向次数过多。");
      current = new URL(res.location, validated.url).href;
      continue;
    }
    if (!res.buffer || !res.buffer.length)
      throw new UnsafeUrlError("封面响应为空。");
    return res.buffer;
  }
  throw new UnsafeUrlError("封面链接重定向次数过多。");
}

export async function transferRemoteCover(rawUrl: string): Promise<string> {
  const bytes = await fetchSafeImageBytes(rawUrl);
  return saveImageBuffer(bytes, "public");
}
