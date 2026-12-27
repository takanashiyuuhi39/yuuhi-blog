import { revalidatePath } from "next/cache";
import { hasAccess } from "@/lib/auth";
import { SteamError, steamPreferences } from "@/lib/steam";
import {
  SteamSyncConflict,
  saveSteamSyncConfig,
  syncSteam,
} from "@/lib/steam-sync";

function respond(data: unknown, status = 200) {
  return Response.json(data, {
    status,
    headers: { "Cache-Control": "private, no-store" },
  });
}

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

function handleError(error: unknown) {
  if (error instanceof SteamSyncConflict)
    return respond({ error: error.message }, 409);
  if (error instanceof SteamError)
    return respond({ error: error.message }, 400);
  return respond({ error: "Steam 同步暂不可用，请检查数据库后重试。" }, 503);
}

export async function PUT(request: Request) {
  const denied = await authorize(request);
  if (denied) return denied;
  if (request.headers.get("content-type")?.split(";")[0] !== "application/json")
    return respond({ error: "请提交 JSON 配置。" }, 415);
  if (Number(request.headers.get("content-length")) > 4096)
    return respond({ error: "配置过大。" }, 413);
  const parsed = steamPreferences.safeParse(
    await request.json().catch(() => null),
  );
  if (!parsed.success) return respond({ error: "Steam 配置参数无效。" }, 400);
  try {
    return respond({ config: await saveSteamSyncConfig(parsed.data) });
  } catch (error) {
    return handleError(error);
  }
}

export async function POST(request: Request) {
  const denied = await authorize(request);
  if (denied) return denied;
  try {
    const { summary, status } = await syncSteam();
    if (summary.created || summary.updated || summary.enriched) {
      revalidatePath("/");
      revalidatePath("/shelf");
      revalidatePath("/shelf/[id]", "page");
      revalidatePath("/sitemap.xml");
    }
    revalidatePath("/admin");
    return respond({ summary }, status);
  } catch (error) {
    return handleError(error);
  }
}
