import { hasAccess } from "./auth";

export function respond(data: unknown, status = 200) {
  return Response.json(data, {
    status,
    headers: { "Cache-Control": "private, no-store" },
  });
}
export async function guardWrite(request: Request, json = true) {
  if (!(await hasAccess("admin")))
    return respond({ error: "请先登录管理后台。" }, 401);
  const origin = request.headers.get("origin");
  if (
    (origin && URL.parse(origin)?.host !== request.headers.get("host")) ||
    request.headers.get("sec-fetch-site") === "cross-site"
  )
    return respond({ error: "请求来源无效。" }, 403);
  if (json) {
    if (
      request.headers.get("content-type")?.split(";")[0] !== "application/json"
    )
      return respond({ error: "请提交 JSON。" }, 415);
    if (Number(request.headers.get("content-length")) > 256000)
      return respond({ error: "配置过大。" }, 413);
  }
}
