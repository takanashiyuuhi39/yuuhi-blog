import { hasAccess } from "@/lib/auth";
import { preferences } from "@/lib/bangumi";
import { saveSyncConfig } from "@/lib/bangumi-sync";
import { respond, runSync, syncError } from "@/app/api/shelf-sync";

async function authorize(request: Request) {
  if (!(await hasAccess("admin")))
    return respond({ error: "请先登录管理后台。" }, 401);
  const origin = request.headers.get("origin");
  if (
    (origin && URL.parse(origin)?.host !== request.headers.get("host")) ||
    request.headers.get("sec-fetch-site") === "cross-site"
  )
    return respond({ error: "请求来源无效。" }, 403);
}
export async function POST(request: Request) {
  return (await authorize(request)) ?? runSync();
}
export async function PUT(request: Request) {
  const denied = await authorize(request);
  if (denied) return denied;
  if (request.headers.get("content-type")?.split(";")[0] !== "application/json")
    return respond({ error: "请提交 JSON 配置。" }, 415);
  if (Number(request.headers.get("content-length")) > 4096)
    return respond({ error: "配置过大。" }, 413);
  const input = preferences.safeParse(await request.json().catch(() => null));
  if (!input.success)
    return respond(
      { error: "请填写有效的 Bangumi 用户名或 UID，并至少选择一个类别。" },
      400,
    );
  try {
    return respond({ config: await saveSyncConfig(input.data) });
  } catch (error) {
    return syncError(error);
  }
}
