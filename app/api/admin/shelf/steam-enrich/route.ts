import { revalidatePath } from "next/cache";
import { z } from "zod";
import { hasAccess } from "@/lib/auth";
import { SteamError } from "@/lib/steam";
import { enrichSteamItem } from "@/lib/steam-sync";

const bodySchema = z.strictObject({
  id: z.string().trim().min(1).max(128),
});

function respond(data: unknown, status = 200) {
  return Response.json(data, {
    status,
    headers: { "Cache-Control": "private, no-store" },
  });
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

  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return respond({ error: "请求参数无效。" }, 400);

  try {
    const detail = await enrichSteamItem(parsed.data.id);
    revalidatePath("/");
    revalidatePath("/shelf");
    revalidatePath("/shelf/[id]", "page");
    revalidatePath("/admin");
    return respond({ detail });
  } catch (error) {
    if (error instanceof SteamError)
      return respond({ error: error.message }, 400);
    return respond({ error: "拉取 Steam 中文详情失败，请稍后重试。" }, 502);
  }
}
