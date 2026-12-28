import { workOrder } from "@/lib/work-order";
import { postOrder } from "@/lib/posts";
import { hasAccess } from "@/lib/auth";
import { db } from "@/lib/db";
import { AdminLogin } from "./admin-login";
import { friends, getFeatures } from "@/lib/community-repository";
import Dashboard from "./dashboard";
import { readSyncConfig } from "@/lib/bangumi-sync";
import { readSteamSyncConfig } from "@/lib/steam-sync";
import {
  shelfOrder,
  shelfOrderReady,
  shelfMetaReady,
  shelfPlaytimeReady,
  shelfRows,
} from "@/lib/shelf-repository";
export const metadata = { title: "管理后台", robots: { index: false } };
export default async function Admin() {
  if (!(await hasAccess("admin"))) return <AdminLogin />;
  const [
    moments,
    shelf,
    settings,
    works,
    articles,
    albums,
    syncConfig,
    steamConfig,
    metaReady,
    playtimeReady,
    orderReady,
    friendData,
    features,
  ] = await Promise.all([
    db.moment.findMany({ orderBy: { publishAt: "desc" } }),
    shelfRows({ orderBy: shelfOrder }),
    db.settings.findUniqueOrThrow({ where: { id: 1 } }),
    db.work.findMany({ orderBy: workOrder }),
    db.post.findMany({
      orderBy: [...postOrder],
      select: {
        id: true,
        title: true,
        slug: true,
        date: true,
        draft: true,
        updatedAt: true,
      },
    }),
    db.album.findMany({
      orderBy: [{ sortOrder: "asc" }, { createdAt: "desc" }],
      include: {
        photos: {
          orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }, { id: "asc" }],
        },
      },
    }),
    readSyncConfig(),
    readSteamSyncConfig(),
    shelfMetaReady(),
    shelfPlaytimeReady(),
    shelfOrderReady(),
    friends(true),
    getFeatures(),
  ]);
  return (
    <Dashboard
      friendData={friendData}
      features={features}
      albums={albums}
      moments={moments}
      shelf={shelf}
      syncConfig={syncConfig}
      steamConfig={steamConfig}
      metaReady={metaReady}
      playtimeReady={playtimeReady}
      orderReady={orderReady}
      settings={settings}
      works={works}
      articles={articles}
      time={Date.now()}
    />
  );
}
