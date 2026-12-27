import { z } from "zod";
import { hasAccess } from "@/lib/auth";
import { searchImportSource } from "@/lib/shelf-import";

const bodySchema = z.strictObject({
  provider: z
    .enum(["auto", "bangumi", "tmdb", "bilibili", "link"])
    .default("auto"),
  query: z.string().trim().min(1).max(500),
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
  if (!parsed.success) return respond({ error: "请输入有效的链接或关键词。" }, 400);

  try {
    const result = await searchImportSource(
      parsed.data.provider,
      parsed.data.query,
    );
    return respond(result);
  } catch (error) {
    return respond(
      {
        error:
          error instanceof Error
            ? error.message
            : "解析或搜索失败，请稍后重试。",
      },
      502,
    );
  }
}
