import type { NextConfig } from "next";

function twikooOrigin(value = "") {
  const raw = value.trim();
  if (!/^https:\/\/[^/\\?#@\s;,%]+\/?$/i.test(raw) || /:\/?$/.test(raw))
    return "";
  const url = URL.parse(raw);
  if (!url || url.protocol !== "https:") return "";
  const host = url.hostname;
  const validHost =
    host.startsWith("[") ||
    (host.length <= 253 &&
      host.split(".").every((label) => /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/i.test(label)));
  return validHost ? url.origin : "";
}

const reportOnlyCsp = [
  "default-src 'self'",
  // Recompute from the exact inline theme script in app/layout.tsx after edits.
  "script-src 'self' 'sha256-Hq//1/RzXOklbAydaMFgVXevjr5+CYqfn7TjtLcR/Ec=' https://cdn.jsdelivr.net",
  "style-src 'self' 'unsafe-inline'",
  "font-src 'self' data:",
  [
    "img-src 'self' data: blob:",
    "https://storage.googleapis.com",
    "https://lain.bgm.tv",
    "https://image.tmdb.org",
    "https://shared.cloudflare.steamstatic.com",
    "https://shared.akamai.steamstatic.com",
    "https://cdn.cloudflare.steamstatic.com",
    "https://cdn.akamai.steamstatic.com",
  ].join(" "),
  "frame-src 'self' https://music.163.com",
  ["connect-src 'self'", twikooOrigin(process.env.TWIKOO_ORIGIN)]
    .filter(Boolean)
    .join(" "),
  "media-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "frame-ancestors 'self'",
].join("; ");

const config: NextConfig = {
  output: "standalone",
  devIndicators: false,
  async headers() {
    const mascotHeaders = ["/mascot/noir-v1/:path*", "/mascot/runtime/:path*"].map(
      (source) => ({
        source,
        headers: [
          { key: "Cache-Control", value: "public, max-age=604800, immutable" },
        ],
      }),
    );
    return [
      {
        source: "/:path*",
        headers: [
          { key: "Content-Security-Policy-Report-Only", value: reportOnlyCsp },
        ],
      },
      ...mascotHeaders,
    ];
  },
  outputFileTracingIncludes: {
    "/*": ["./content/posts/*.mdx"],
    // Next's Windows trace finds the Sharp binding but misses its libvips DLLs.
    "/api/admin/upload-asset": ["./node_modules/@img/sharp-win32-*/lib/*.dll"],
  },
  outputFileTracingExcludes: { "/*": ["./uploads/**/*"] },
  experimental: {
    proxyClientMaxBodySize: "22mb",
    serverActions: { bodySizeLimit: "22mb" },
  },
  serverExternalPackages: ["@google-cloud/storage", "sharp"],
};
export default config;
