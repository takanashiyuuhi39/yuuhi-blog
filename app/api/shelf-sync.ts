import { revalidatePath } from "next/cache";
import { BangumiError } from "@/lib/bangumi";
import { syncBangumi, SyncConflict } from "@/lib/bangumi-sync";

export function respond(data: unknown, status = 200) {
  return Response.json(data, {
    status,
    headers: { "Cache-Control": "private, no-store" },
  });
}
export function syncError(error: unknown) {
  if (error instanceof SyncConflict)
    return respond({ error: error.message }, 409);
  if (error instanceof BangumiError)
    return respond({ error: error.message }, 400);
  return respond({ error: "同步配置暂不可用，请检查数据库后重试。" }, 503);
}
export async function runSync() {
  try {
    const { summary, status } = await syncBangumi();
    if (summary.created || summary.updated) {
      revalidatePath("/");
      revalidatePath("/shelf");
      revalidatePath("/shelf/[id]", "page");
      revalidatePath("/sitemap.xml");
    }
    revalidatePath("/admin");
    return respond({ summary }, status);
  } catch (error) {
    return syncError(error);
  }
}
