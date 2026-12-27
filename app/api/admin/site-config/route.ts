import { revalidatePath } from "next/cache";
import { hasAccess } from "@/lib/auth";
import { db } from "@/lib/db";
import { configId, readSiteConfig } from "@/lib/config-repository";
import { payloadSchema } from "@/lib/site-config";

function respond(data: unknown, status = 200) {
  return Response.json(data, {
    status,
    headers: { "Cache-Control": "private, no-store" },
  });
}
function denied() {
  return respond({ error: "请先登录管理后台。" }, 401);
}

export async function GET() {
  if (!(await hasAccess("admin"))) return denied();
  const result = await readSiteConfig();
  return result.revision
    ? respond(result)
    : respond({ error: "配置暂时无法读取，请稍后重试。" }, 503);
}

export async function PUT(request: Request) {
  if (!(await hasAccess("admin"))) return denied();
  const origin = request.headers.get("origin");
  if (
    (origin && URL.parse(origin)?.host !== request.headers.get("host")) ||
    request.headers.get("sec-fetch-site") === "cross-site"
  )
    return respond({ error: "请求来源无效。" }, 403);
  if (request.headers.get("content-type")?.split(";")[0] !== "application/json")
    return respond({ error: "请提交 JSON 配置。" }, 415);
  if (Number(request.headers.get("content-length")) > 128000)
    return respond({ error: "配置过大。" }, 413);
  const parsed = payloadSchema.safeParse(
    await request.json().catch(() => null),
  );
  if (!parsed.success)
    return respond(
      {
        error: "请检查输入内容。",
        fields: parsed.error.issues.map((i) => i.path.join(".")),
      },
      400,
    );
  const { config, revision } = parsed.data;
  try {
    const result = await db.siteConfig.updateMany({
      where: { id: configId, revision },
      data: { ...config, revision: { increment: 1 } },
    });
    if (!result.count)
      return respond({ error: "其他窗口已修改设置，请刷新后重新编辑。" }, 409);
  } catch {
    return respond({ error: "保存失败，请检查数据库连接后重试。" }, 503);
  }
  revalidatePath("/", "layout");
  return respond({ config, revision: revision + 1 });
}
