import { db } from "./db";
import { configSchema, defaults, readingSchema } from "./site-config";

export const configId = "default";

// Only create a missing row. Never reseed or update the original Settings record.
export async function ensureSiteConfig() {
  const where = { id: configId };
  const current = await db.siteConfig.findUnique({ where });
  if (current) return current;
  const legacy = await db.settings.findUnique({
    where: { id: 1 },
    select: { nickname: true, bio: true },
  });
  const initial = configSchema.parse({
    ...defaults,
    profile: {
      ...defaults.profile,
      name: legacy?.nickname || defaults.profile.name,
      quote: legacy?.bio || defaults.profile.quote,
    },
  });
  return db.siteConfig.upsert({
    where,
    update: {},
    create: { id: configId, ...initial },
  });
}

export async function readSiteConfig() {
  try {
    const { profile, about, theme, homeModules, reading, revision } =
      await ensureSiteConfig();
    return {
      config: configSchema.parse({
        profile,
        about,
        theme,
        homeModules,
        reading: readingSchema.safeParse(reading).data ?? defaults.reading,
      }),
      revision,
    };
  } catch {
    console.error("站点配置暂不可用，已使用内置样式。");
    return { config: defaults, revision: 0 };
  }
}
