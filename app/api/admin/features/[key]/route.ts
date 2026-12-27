import { revalidatePath } from "next/cache";
import { guardWrite, respond } from "@/lib/admin-request";
import { featureSchemas } from "@/lib/community-repository";
import { db } from "@/lib/db";
import { discardAudio } from "@/lib/storage";
import { z } from "zod";

export async function PUT(
  request: Request,
  { params }: { params: Promise<{ key: string }> },
) {
  const denied = await guardWrite(request);
  if (denied) return denied;
  const { key: id } = await params;
  if (id !== "music-playlist" && id !== "interactions")
    return respond({ error: "未知配置。" }, 404);
  const parsed = z
    .strictObject({
      revision: z.int32().nonnegative(),
      config: featureSchemas[id],
    })
    .safeParse(await request.json().catch(() => null));
  if (!parsed.success)
    return respond({ error: parsed.error.issues[0].message }, 400);
  const { revision, config } = parsed.data;
  try {
    const previous =
      id === "music-playlist" && revision > 0
        ? await db.siteConfig.findFirst({
            where: { id, revision },
            select: { profile: true },
          })
        : null;
    const result =
      revision === 0
        ? await db.siteConfig.createMany({
            data: [
              { id, profile: config, theme: {}, about: {}, homeModules: [] },
            ],
            skipDuplicates: true,
          })
        : await db.siteConfig.updateMany({
            where: { id, revision },
            data: { profile: config, revision: { increment: 1 } },
          });
    if (!result.count)
      return respond({ error: "其他窗口已保存，请刷新后重试。" }, 409);
    if (previous && "tracks" in config) {
      try {
        const old = featureSchemas["music-playlist"].safeParse(previous.profile);
        if (old.success) {
          // Disabled tracks still own their files, including shared URLs.
          const retained = new Set(config.tracks.map((track) => track.audioUrl));
          const removed = new Set(old.data.tracks.map((track) => track.audioUrl));
          for (const url of retained) removed.delete(url);
          if (removed.size) await discardAudio([...removed]);
        }
      } catch {
        console.warn("播放列表已保存，孤儿音频清理失败");
      }
    }
    revalidatePath("/", "layout");
    return respond({ revision: revision + 1, config });
  } catch {
    return respond({ error: "保存失败，请稍后重试。" }, 503);
  }
}
