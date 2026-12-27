import { revalidatePath } from "next/cache";
import { z } from "zod";
import { hasAccess } from "@/lib/auth";
import { db } from "@/lib/db";
import { categories } from "@/lib/labels";
import { transferRemoteCover } from "@/lib/safe-fetch";
import { parseNeteaseSongInput } from "@/lib/shelf-embed";
import { legacy, states, type State } from "@/lib/shelf";
import {
  shelfMetaReady,
  shelfSyncReady,
} from "@/lib/shelf-repository";

const ALLOWED_SOURCES = [
  "manual",
  "bangumi",
  "tmdb",
  "bilibili",
  "steam",
  "douban_import",
  "weread",
  "dllibrary",
  "kugou",
] as const;

const commitSchema = z.strictObject({
  source: z.enum(ALLOWED_SOURCES).default("manual"),
  externalId: z.string().trim().max(128).nullable().optional(),
  externalUrl: z.string().trim().max(1024).optional().default(""),
  title: z.string().trim().min(1, "请填写作品名称。").max(100),
  category: z.enum(Object.keys(categories) as (keyof typeof categories)[]),
  status: z.enum(Object.keys(states) as State[]).default("planned"),
  progressCurrent: z.number().int().min(0).max(999999).nullable().optional(),
  progressTotal: z.number().int().min(1).max(999999).nullable().optional(),
  progressUnit: z.string().trim().max(10).optional().default(""),
  year: z.number().int().min(1000).max(9999).nullable().optional(),
  creator: z.string().trim().max(100).optional().default(""),
  meta: z.string().trim().max(100).optional().default(""),
  rating: z.number().int().min(0).max(5).default(0),
  review: z.string().trim().max(500).optional().default(""),
  coverUrl: z.string().trim().max(2048).optional().default(""),
  transferCover: z.boolean().default(true),
  isVisible: z.boolean().default(true),
  isFeatured: z.boolean().default(false),
  neteaseInput: z.string().trim().max(512).optional().default(""),
});

function respond(data: unknown, status = 200) {
  return Response.json(data, {
    status,
    headers: { "Cache-Control": "private, no-store" },
  });
}

function safeExternalUrl(raw: string): string | null {
  const value = raw.trim();
  if (!value) return null;
  const parsed = URL.parse(value);
  if (
    !parsed ||
    (parsed.protocol !== "http:" && parsed.protocol !== "https:") ||
    parsed.username ||
    parsed.password
  ) {
    return null;
  }
  return parsed.href;
}

export async function POST(request: Request) {
  if (!(await hasAccess("admin")))
    return respond({ error: "请先登录管理后台。" }, 401);
  const origin = request.headers.get("origin");
  if (
    (origin && URL.parse(origin)?.host !== request.headers.get("host")) ||
    request.headers.get("sec-fetch-site") === "cross-site"
  )
    return respond({ error: "请求来源无效。" }, 403);
  if (request.headers.get("content-type")?.split(";")[0] !== "application/json")
    return respond({ error: "请提交 JSON 请求。" }, 415);

  const parsed = commitSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return respond(
      { error: parsed.error.issues[0]?.message || "请检查导入表单字段。" },
      400,
    );
  }

  const input = parsed.data;
  const embed = parseNeteaseSongInput(input.neteaseInput);
  if (!embed.ok) return respond({ error: embed.error }, 400);

  if (
    input.progressTotal &&
    (input.progressCurrent ?? 0) > input.progressTotal
  ) {
    return respond({ error: "当前进度不能超过总进度。" }, 400);
  }

  const [hasSync, hasMeta] = await Promise.all([
    shelfSyncReady(),
    shelfMetaReady(),
  ]);
  if (input.category === "GAME" && !hasSync) {
    return respond({ error: "请先应用阅览同步迁移再导入游戏条目。" }, 400);
  }

  const extId = input.externalId?.trim() || null;
  const extUrl = safeExternalUrl(input.externalUrl);

  if (hasSync && extId) {
    const existing = await db.shelf.findUnique({
      where: {
        source_externalId: { source: input.source, externalId: extId },
      },
      select: { id: true, title: true },
    });
    if (existing) {
      return respond(
        {
          error: `该条目已存在（${existing.title}），请直接编辑原条目避免重复。`,
          duplicateId: existing.id,
        },
        409,
      );
    }
  }

  let finalCover = safeExternalUrl(input.coverUrl) ?? "";
  let coverWarning: string | undefined;
  if (input.transferCover && finalCover) {
    try {
      finalCover = await transferRemoteCover(finalCover);
    } catch (error) {
      coverWarning =
        (error instanceof Error ? error.message : "封面转存失败") +
        "，已保留原始封面地址。";
    }
  }

  const created = await db.shelf.create({
    data: {
      title: input.title,
      cover: finalCover,
      category: input.category,
      status: input.status,
      progress: legacy[input.status],
      progressCurrent:
        input.status === "completed" && input.progressTotal
          ? input.progressTotal
          : (input.progressCurrent ?? null),
      progressTotal: input.progressTotal ?? null,
      progressUnit: input.progressUnit || null,
      year: input.year ?? null,
      creator: input.creator || null,
      meta: input.meta || null,
      rating: input.rating,
      review: input.review,
      ...(hasSync
        ? {
            source: input.source,
            externalId: extId,
            externalUrl: extUrl,
            syncedAt: new Date(),
          }
        : {}),
      ...(hasMeta
        ? {
            isVisible: input.isVisible,
            isFeatured: input.isFeatured,
            embedProvider: embed.embedProvider,
            embedId: embed.embedId,
          }
        : {}),
    },
    select: { id: true, title: true, cover: true },
  });

  revalidatePath("/");
  revalidatePath("/shelf");
  revalidatePath("/shelf/[id]", "page");
  revalidatePath("/sitemap.xml");
  revalidatePath("/admin");

  return respond({ created, warning: coverWarning }, 201);
}
