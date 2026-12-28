import { z } from "zod";

export function safeLink(value: string) {
  if (/[\s\\\x00-\x1f\x7f]/.test(value)) return false;
  if (/^\/(?!\/)/.test(value)) {
    const url = URL.parse(value, "https://local.invalid");
    return (
      !!url &&
      !/^\/(?:\/|api(?:\/|$)|admin(?:\/|$)|_next(?:\/|$))/.test(url.pathname)
    );
  }
  const url = URL.parse(value);
  return (
    /^https?:\/\/[^/]/i.test(value) && !!url && !url.username && !url.password
  );
}
const link = z
  .string()
  .trim()
  .max(1024)
  .refine(safeLink, "请使用 http、https 或站内公开路径。");
const asset = z.union([z.literal(""), link]);
export const friendSchema = z.strictObject({
  name: z.string().trim().min(1).max(60),
  url: link,
  avatarUrl: asset.default(""),
  description: z.string().trim().max(240).default(""),
  group: z.string().trim().max(40).default(""),
  sortOrder: z.int32().default(0),
  isVisible: z.boolean().default(true),
});
export type FriendFields = z.infer<typeof friendSchema>;

export function validEnv(value: string) {
  if (/^[a-z\d][a-z\d_-]{0,99}$/i.test(value)) return true;
  if (!/^https:\/\/[a-z0-9.-]+(?::\d{1,5})?(?:\/[a-z0-9._~/-]*)?$/i.test(value))
    return false;
  const url = URL.parse(value);
  return (
    !!url &&
    url.hostname
      .split(".")
      .every((label) => /^[a-z\d](?:[a-z\d-]{0,61}[a-z\d])?$/i.test(label))
  );
}
const quoteGroup = z
  .array(
    z
      .string()
      .trim()
      .min(1, "语录不能为空。")
      .max(60, "每条语录最多 60 字。")
      .regex(/^[^\r\n]+$/, "请将每条语录单独放在一行。"),
  )
  .max(20, "每组最多 20 条语录。")
  .optional();

const pageQuotesSchema = z.strictObject({
  home: quoteGroup,
  blog: quoteGroup,
  shelf: quoteGroup,
  albums: quoteGroup,
  works: quoteGroup,
  moments: quoteGroup,
  about: quoteGroup,
  night: quoteGroup,
  rapidTap: quoteGroup,
});
export type PageQuotes = z.infer<typeof pageQuotesSchema>;

export const interactionSchema = z.strictObject({
  commentsEnabled: z.boolean().default(false),
  twikooEnvId: z
    .string()
    .trim()
    .max(512)
    .refine((v) => !v || validEnv(v), "请填写有效的 HTTPS 地址或环境 ID。")
    .default(""),
  commentsApplyAbout: z.boolean().default(false),
  mascotEnabled: z.boolean().default(false),
  mascotMode: z.enum(["static", "live2d"]).default("static"),
  live2dModelUrl: z
    .string()
    .trim()
    .max(240)
    .regex(
      /^\/mascot\/(?:[a-zA-Z0-9_-]+\/)+[a-zA-Z0-9_-]+\.model3\.json$/,
      "请填写 /mascot/ 下的本地 model3.json 路径。",
    )
    .default("/mascot/example/model.model3.json"),
  live2dLoadStrategy: z.enum(["click", "idle"]).default("click"),
  live2dScale: z.number().min(0.7).max(1.3).default(1),
  mascotAttribution: z.string().trim().max(100).default(""),
  mascotUrl: asset.default(""),
  pageQuotes: pageQuotesSchema.optional(),
  quotes: z.array(z.string().trim().min(1).max(60)).max(30).default([]),
});
export type Interaction = z.infer<typeof interactionSchema>;
export type Portrait = Omit<
  Interaction,
  "commentsEnabled" | "commentsApplyAbout" | "twikooEnvId" | "mascotEnabled"
>;
export const audioTypes = {
  mp3: "audio/mpeg",
  m4a: "audio/mp4",
  aac: "audio/aac",
  ogg: "audio/ogg",
  webm: "audio/webm",
} as const;
export type AudioExt = keyof typeof audioTypes;
export const audioName = /^[a-f0-9-]{36}\.(?:mp3|m4a|aac|ogg|webm)$/;
const trackSchema = z.strictObject({
  id: z.string().trim().min(1).max(80),
  title: z.string().trim().min(1, "请填写歌名。").max(100),
  artist: z.string().trim().max(100).default(""),
  audioUrl: z
    .string()
    .refine(
      (url) => url.startsWith("/media/") && audioName.test(url.slice(7)),
      "请先上传音频。",
    ),
  coverUrl: asset.default(""),
  sortOrder: z.int32().default(0),
  enabled: z.boolean().default(true),
});
export const playlistSchema = z.strictObject({
  enabled: z.boolean().default(false),
  collapsed: z.boolean().default(true),
  loop: z.enum(["all", "one", "off"]).default("all"),
  tracks: z
    .array(trackSchema)
    .max(100)
    .refine(
      (rows) => new Set(rows.map((r) => r.id)).size === rows.length,
      "曲目编号重复。",
    )
    .default([]),
});
export type Playlist = z.infer<typeof playlistSchema>;
export type Snapshot<T> = { config: T; revision: number };
