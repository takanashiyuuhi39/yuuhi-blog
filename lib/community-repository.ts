import { cache } from "react";
import { db } from "./db";
import { interactionSchema, playlistSchema, safeLink } from "./community";

export async function friendTableReady() {
  const [schema] = await db.$queryRaw<
    { ready: boolean }[]
  >`SELECT to_regclass('"FriendLink"') IS NOT NULL AS ready`;
  return schema.ready;
}

export async function friends(admin = false) {
  if (!(await friendTableReady())) return { ready: false, rows: [] };
  const rows = await db.friendLink.findMany({
    where: admin ? {} : { isVisible: true },
    orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }, { id: "asc" }],
  });
  return {
    ready: true,
    rows: admin
      ? rows
      : rows
          .filter((row) => safeLink(row.url))
          .map((row) => ({
            ...row,
            avatarUrl: safeLink(row.avatarUrl) ? row.avatarUrl : "",
          })),
  };
}

export const featureSchemas = {
  "music-playlist": playlistSchema,
  interactions: interactionSchema,
};
export const getFeatures = cache(async () => {
  const records = await db.siteConfig.findMany({
    where: { id: { in: Object.keys(featureSchemas) } },
    select: { id: true, profile: true, revision: true },
  });
  function read<T>(id: string, schema: { parse: (data: unknown) => T }) {
    const row = records.find((r) => r.id === id);
    try {
      return {
        config: schema.parse(row ? row.profile : {}),
        revision: row?.revision ?? 0,
      };
    } catch {
      return { config: schema.parse({}), revision: -1 };
    }
  }
  return {
    music: read("music-playlist", playlistSchema),
    interaction: read("interactions", interactionSchema),
  };
});
export async function publicFeatures() {
  const { music, interaction } = await getFeatures();
  const playlist = music.config;
  const {
    mascotEnabled,
    commentsApplyAbout,
    commentsEnabled,
    twikooEnvId,
    ...portrait
  } = interaction.config;
  return {
    music: playlist.enabled
      ? {
          ...playlist,
          tracks: playlist.tracks
            .filter((t) => t.enabled)
            .sort((a, b) => a.sortOrder - b.sortOrder),
        }
      : null,
    mascot:
      mascotEnabled && (portrait.mascotMode === "live2d" || portrait.mascotUrl)
        ? portrait
        : null,
  };
}
export async function commentsEnv(about = false) {
  const {
    interaction: { config: c },
  } = await getFeatures();
  return c.commentsEnabled && (!about || c.commentsApplyAbout)
    ? c.twikooEnvId
    : "";
}
