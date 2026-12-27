import { z } from "zod";
import type { CSSProperties } from "react";
import { github, profile } from "./site";

export const modules = {
  now: ["此刻", "Now"],
  moments: ["最新动态", "Moments"],
  works: ["精选项目", "Works"],
  shelf: ["阅览", "Library"],
  blog: ["最近文章", "Articles"],
} as const;

export const bannerPresets = [
  { name: "星夜微光", url: "/art/stars.webp" },
  { name: "七里滨夕照", url: "/art/shichirigahama.webp" },
  { name: "海边电车", url: "/art/train.webp" },
  { name: "夏空山丘", url: "/art/hill.webp" },
  { name: "雨巷和伞", url: "/art/rain.webp" },
] as const;

export const wallpaperPresets = [
  { name: "星夜微光", url: "/art/stars.webp" },
  { name: "七里滨夕照", url: "/art/shichirigahama.webp" },
  { name: "海边电车", url: "/art/train.webp" },
  { name: "夏空山丘", url: "/art/hill.webp" },
  { name: "雨巷和伞", url: "/art/rain.webp" },
] as const;

export const avatarPresets = [
  { name: "旅途精灵", url: "/art/elf.webp" },
  { name: "雨巷和伞", url: "/art/rain.webp" },
  { name: "午后咖啡", url: "/art/coffee.webp" },
  { name: "星夜唱片", url: "/art/record.webp" },
] as const;

export type ModuleId = keyof typeof modules;
const ids = Object.keys(modules) as ModuleId[];
export const palettes = [
  {
    name: "薄暮雾水",
    background: "#EDF2F6",
    text: "#243240",
    accent: "#4A80A8",
  },
  {
    name: "夕日砂金",
    background: "#F3EFE8",
    text: "#2A2A28",
    accent: "#9A8052",
  },
  {
    name: "苍灰青",
    background: "#EDF1F2",
    text: "#25333A",
    accent: "#4E787E",
  },
];

const label = (max: number) =>
  z.string().trim().min(1, "请填写必填项").max(max);
const hex = z.string().regex(/^#[a-fA-F0-9]{6}$/, "请输入六位十六进制颜色");
const font = z.enum(["serif", "sans", "wenkai", "mashan"]);
const unique = (list: string[]) => new Set(list).size === list.length;

function isOptionalAssetUrl(value: string) {
  if (!value) return true;
  if (value.startsWith("/") && !value.startsWith("//")) return true;
  try {
    const parsed = new URL(value);
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
}

const optionalAssetUrl = (fallback = "") =>
  z
    .string()
    .trim()
    .max(1024)
    .default(fallback)
    .refine(isOptionalAssetUrl, "请填写有效的图片地址（http/https 或 / 开头）");

export const readingSchema = z.strictObject({
  progress: z.boolean().default(true),
  toc: z.boolean().default(true),
  numbering: z.enum(["none", "number", "kana"]).default("number"),
  fold: z.boolean().default(true),
  threshold: z.number().int().min(10).max(1000).default(20),
  wordCount: z.boolean().default(true),
  duration: z.boolean().default(true),
  adjacent: z.boolean().default(true),
  groupMomentsByMonth: z.boolean().default(true),
  relativeMomentTime: z.boolean().default(true),
});
export type Reading = z.infer<typeof readingSchema>;

export const configSchema = z.strictObject({
  reading: readingSchema.prefault({}),
  profile: z.strictObject({
    name: label(40),
    roman: z.string().trim().max(50),
    quote: z.string().trim().max(500),
    furigana: z.boolean(),
    copyright: z.string().trim().max(180),
    logoUrl: optionalAssetUrl(""),
    avatarUrl: optionalAssetUrl(avatarPresets[0].url),
  }),
  about: z.strictObject({
    intro: z.string().trim().max(2000),
    tags: z.array(label(32)).max(30).refine(unique, "兴趣标签不能重复"),
    links: z
      .array(
        z.strictObject({
          name: label(40),
          url: z
            .string()
            .trim()
            .max(1024)
            .pipe(
              z.url({
                protocol: /^https?$/,
                error: "请填写完整的 http 或 https 链接",
              }),
            ),
        }),
      )
      .max(20),
    uses: z
      .array(
        z.strictObject({
          category: label(40),
          name: label(100),
          description: z.string().trim().max(300),
        }),
      )
      .max(40),
  }),
  theme: z.strictObject({
    background: hex,
    text: hex,
    accent: hex,
    headingFont: font,
    bodyFont: font,
    density: z.enum(["standard", "relaxed"]),
    bannerEnabled: z.boolean().default(true),
    bannerUrl: optionalAssetUrl(bannerPresets[0].url),
    bannerUrlDay: optionalAssetUrl(""),
    bannerUrlNight: optionalAssetUrl(""),
    wallpaperEnabled: z.boolean().default(false),
    wallpaperUrl: optionalAssetUrl(""),
    wallpaperBlur: z.number().int().min(0).max(24).default(12),
    wallpaperOpacity: z.number().min(0.05).max(0.35).default(0.15),
  }),
  homeModules: z
    .array(z.strictObject({ id: z.enum(ids), visible: z.boolean() }))
    .length(ids.length)
    .refine((list) => unique(list.map((m) => m.id)), "首页模块不能重复"),
});
export type SiteSettings = z.infer<typeof configSchema>;
export type Theme = SiteSettings["theme"];
export const payloadSchema = z.strictObject({
  config: configSchema,
  revision: z.number().int().positive().max(2147483646),
});
export const defaults: SiteSettings = {
  reading: readingSchema.parse({}),
  profile: {
    name: profile.nickname,
    roman: "YŪHI",
    quote: profile.bio,
    furigana: false,
    copyright: "© {year}　{name}",
    logoUrl: "",
    avatarUrl: avatarPresets[0].url,
  },
  about: {
    intro: "",
    tags: ["日语阅读", "独立开发", "街头摄影", "音乐", "咖啡"],
    links: [{ name: "GitHub", url: github }],
    uses: [
      { category: "开发", name: "MacBook Air", description: "VS Code" },
      { category: "设计", name: "Figma", description: "Procreate" },
      { category: "摄影", name: "Fujifilm X-T30 II", description: "35mm" },
    ],
  },
  theme: {
    background: palettes[0].background,
    text: palettes[0].text,
    accent: palettes[0].accent,
    headingFont: "serif",
    bodyFont: "serif",
    density: "standard",
    bannerEnabled: true,
    bannerUrl: bannerPresets[0].url,
    bannerUrlDay: "",
    bannerUrlNight: "",
    wallpaperEnabled: false,
    wallpaperUrl: "",
    wallpaperBlur: 12,
    wallpaperOpacity: 0.15,
  },
  homeModules: ids.map((id) => ({ id, visible: true })),
};

export function footerText(p: SiteSettings["profile"]) {
  return p.copyright.replace(/\{year\}|\{name\}/g, (k) =>
    k === "{year}" ? String(new Date().getFullYear()) : p.name,
  );
}

export function resolveBanners(
  theme: Pick<
    Theme,
    "bannerEnabled" | "bannerUrl" | "bannerUrlDay" | "bannerUrlNight"
  >,
) {
  if (!theme.bannerEnabled) return { day: "", night: "" };
  return {
    day: theme.bannerUrlDay || theme.bannerUrl || "",
    night: theme.bannerUrlNight || theme.bannerUrl || "",
  };
}

export function isStarryBanner(url: string) {
  return url === "/art/stars.webp";
}

export function cssUrl(raw: string) {
  if (!raw) return "none";
  const safe = raw
    .replace(/\\/g, "\\\\")
    .replace(/"/g, '\\"')
    .replace(/[\r\n]/g, "");
  return `url("${safe}")`;
}

export function themeStyle(theme: Theme): CSSProperties {
  const chinese = {
    serif: '"Noto Serif SC", "Songti SC", serif',
    sans: '"Noto Sans SC", "Inter Variable", sans-serif',
    mashan: '"Ma Shan Zheng", "LXGW WenKai", "KaiTi", serif',
    wenkai: '"LXGW WenKai", "Noto Serif SC", "KaiTi", serif',
  };
  const bunkoMincho =
    'var(--font-shippori-mincho), "Shippori Mincho", "Noto Serif JP", "Noto Serif SC", "Yu Mincho", serif';
  const hand =
    'var(--font-zen-kurenaido), "Zen Kurenaido", var(--font-shippori-mincho), "Noto Serif JP", "Noto Serif SC", serif';

  const bgUpper = theme.background.toUpperCase();
  const txtUpper = theme.text.toUpperCase();
  const accUpper = theme.accent.toUpperCase();
  const isMist =
    bgUpper === palettes[0].background &&
    txtUpper === palettes[0].text &&
    accUpper === palettes[0].accent;
  const isSand =
    bgUpper === palettes[1].background &&
    txtUpper === palettes[1].text &&
    accUpper === palettes[1].accent;
  const isSlate =
    bgUpper === palettes[2].background &&
    txtUpper === palettes[2].text &&
    accUpper === palettes[2].accent;

  const tone = (percent: number) =>
    `color-mix(in srgb, ${theme.text} ${percent}%, ${theme.background})`;

  const lightSurface = isMist
    ? "rgba(250, 252, 255, 0.74)"
    : isSand
      ? "rgba(253, 251, 247, 0.78)"
      : isSlate
        ? "rgba(249, 252, 252, 0.75)"
        : `color-mix(in srgb, ${theme.background} 34%, rgba(255, 255, 255, 0.78))`;

  const lightPaper = isMist
    ? "#F9FBFC"
    : isSand
      ? "#FCFBF7"
      : isSlate
        ? "#F8FAFB"
        : `color-mix(in srgb, ${theme.background} 22%, white)`;

  const lightMuted = isMist
    ? "#607386"
    : isSand
      ? "#6A655D"
      : isSlate
        ? "#5E6E74"
        : tone(68);

  const lightCaption = isMist
    ? "#506275"
    : isSand
      ? "#57534C"
      : isSlate
        ? "#4C5E66"
        : tone(78);

  const lightLink = isMist
    ? "#36688E"
    : isSand
      ? "#7A623C"
      : isSlate
        ? "#3B6268"
        : `color-mix(in srgb, ${theme.accent} 78%, ${theme.text})`;

  const lightGold = isMist ? "#A39172" : isSand ? "#9A8052" : "#9E9077";

  const lightAmbient = isMist
    ? "radial-gradient(62% 48% at 8% 0%, rgba(120, 168, 206, 0.22), transparent 72%), radial-gradient(52% 44% at 96% 88%, rgba(138, 162, 186, 0.17), transparent 74%)"
    : isSand
      ? "radial-gradient(58% 44% at 10% 0%, rgba(196, 174, 134, 0.16), transparent 72%), radial-gradient(48% 40% at 94% 92%, rgba(162, 148, 128, 0.12), transparent 74%)"
      : isSlate
        ? "radial-gradient(60% 46% at 10% 0%, rgba(122, 164, 170, 0.18), transparent 72%), radial-gradient(50% 42% at 94% 90%, rgba(140, 158, 164, 0.14), transparent 74%)"
        : `radial-gradient(58% 46% at 10% 0%, color-mix(in srgb, ${theme.accent} 16%, transparent), transparent 72%)`;

  return {
    "--light-bg": theme.background,
    "--light-bg-ambient": lightAmbient,
    "--light-surface": lightSurface,
    "--light-surface-border": "rgba(255, 255, 255, 0.78)",
    "--light-paper": lightPaper,
    "--light-subtle": isMist ? "#E5ECF2" : tone(6),
    "--light-rule": isMist ? "rgba(36, 50, 64, 0.10)" : tone(12),
    "--light-ink": theme.text,
    "--light-muted": lightMuted,
    "--light-caption": lightCaption,
    "--light-accent": theme.accent,
    "--light-link": lightLink,
    "--light-gold": lightGold,
    "--light-tint-hover": isMist
      ? "rgba(74, 128, 168, 0.10)"
      : `color-mix(in srgb, ${theme.accent} 11%, transparent)`,
    "--light-tint-active": isMist
      ? "rgba(74, 128, 168, 0.15)"
      : `color-mix(in srgb, ${theme.accent} 16%, transparent)`,
    "--font-zh-body": chinese[theme.bodyFont],
    "--font-zh-heading": chinese[theme.headingFont],
    "--font-body": "var(--font-zh-body)",
    "--serif": "var(--font-zh-heading)",
    "--mincho": bunkoMincho,
    "--hand": hand,
    "--latin":
      theme.headingFont === "sans"
        ? '"Inter Variable",sans-serif'
        : 'Georgia, "Times New Roman", serif',
    "--extra-space": theme.density === "relaxed" ? "16px" : "0px",
  } as CSSProperties;
}
