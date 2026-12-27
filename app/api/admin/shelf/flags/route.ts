import { revalidatePath } from "next/cache";
import { z } from "zod";
import { hasAccess } from "@/lib/auth";
import { db } from "@/lib/db";
import { shelfMetaReady } from "@/lib/shelf-repository";

const bodySchema = z
  .strictObject({
    id: z.string().trim().min(1).max(128),
    isVisible: z.boolean().optional(),
    isFeatured: z.boolean().optional(),
  })
  .refine(
    (v) => v.isVisible !== undefined || v.isFeatured !== undefined,
    "请指定要更新的开关。",
  );

function respond(data: unknown, status = 200) {
  return Response.json(data, {
    status,
    headers: { "Cache-Control": "private, no-store" },
  });
}

export async function PATCH(request: Request) {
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

  if (Number(request.headers.get("content-length")) > 2048)
    return respond({ error: "请求体过大。" }, 413);

  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success)
    return respond({ error: "请求参数无效。" }, 400);

  if (!(await shelfMetaReady()))
    return respond(
      { error: "当前数据库尚未应用批次 2A 阅览迁移，暂无法切换展示或精选状态。" },
      400,
    );

  const { id, isVisible, isFeatured } = parsed.data;
  try {
    const updated = await db.shelf.updateMany({
      where: { id },
      data: {
        ...(isVisible !== undefined ? { isVisible } : {}),
        ...(isFeatured !== undefined ? { isFeatured } : {}),
      },
    });
    if (!updated.count)
      return respond({ error: "找不到该阅览记录。" }, 404);
    const row = await db.shelf.findUnique({
      where: { id },
      select: { id: true, isVisible: true, isFeatured: true },
    });
    revalidatePath("/");
    revalidatePath("/shelf");
    revalidatePath("/shelf/[id]", "page");
    revalidatePath("/admin");
    return respond(row ?? { id, isVisible, isFeatured });
  } catch {
    return respond({ error: "更新失败，请稍后重试。" }, 503);
  }
}
