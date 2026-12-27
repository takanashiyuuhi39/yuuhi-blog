// Run with SHELF_TEST_URL pointing to a local PostgreSQL server with CREATEDB.
// Never touches DATABASE_URL or Neon or GCS. Cleans up only its temporary DB.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFile, readdir } from "node:fs/promises";
import { Client } from "pg";
import { isBlockedIp, fetchSafeImageBytes } from "../lib/safe-fetch";
import { formatPlaytime, steamCoverUrls } from "../lib/steam";

async function run() {
  // 1. SSRF IP & URL checks
  const blocked = [
    "127.0.0.1",
    "127.255.0.1",
    "10.0.0.1",
    "172.16.0.1",
    "172.31.255.254",
    "192.168.1.1",
    "169.254.169.254",
    "0.0.0.0",
    "224.0.0.1",
    "::1",
    "::",
    "::ffff:127.0.0.1",
    "::ffff:10.0.0.1",
    "::ffff:169.254.169.254",
    "::ffff:7f00:1",
    "fc00::1",
    "fd12:3456::1",
    "fe80::1",
  ];
  for (const ip of blocked) {
    assert.equal(isBlockedIp(ip), true, `Expected ${ip} to be blocked`);
  }
  assert.equal(isBlockedIp("8.8.8.8"), false);
  assert.equal(isBlockedIp("1.1.1.1"), false);
  assert.equal(isBlockedIp("172.32.0.1"), false);
  assert.equal(isBlockedIp("2606:4700:4700::1111"), false);

  await assert.rejects(
    fetchSafeImageBytes("http://127.0.0.1:3000/sunset.svg"),
    /内网|保留/,
  );
  await assert.rejects(
    fetchSafeImageBytes("http://[::ffff:127.0.0.1]/x.png"),
    /内网|保留/,
  );
  await assert.rejects(
    fetchSafeImageBytes("http://169.254.169.254/latest/meta-data/"),
    /内网|保留/,
  );
  await assert.rejects(
    fetchSafeImageBytes("file:///etc/passwd"),
    /http\/https/,
  );
  console.log("PASS: SSRF IP blocklist & URL guard");

  // 2. Steam helper checks
  assert.equal(formatPlaytime(0), "");
  assert.equal(formatPlaytime(45), "45 分钟");
  assert.equal(formatPlaytime(90), "1.5 小时");
  assert.equal(formatPlaytime(120), "2 小时");
  assert.equal(formatPlaytime(6300), "105 小时");
  const covers = steamCoverUrls(1091500);
  assert(covers.primary.endsWith("/1091500/library_600x900.jpg"));
  assert(covers.fallback.endsWith("/1091500/header.jpg"));
  console.log("PASS: Steam playtime formatting & cover fallback URLs");

  // 3. Isolated PostgreSQL migration, legacy compat & Steam sync tests
  const url = new URL(process.env.SHELF_TEST_URL || "");
  assert.equal(url.hostname, "127.0.0.1");
  assert.equal(url.search, "");
  const owner = new Client({ connectionString: url.href });
  const name = "shelf_b2b_" + randomUUID().replaceAll("-", "");
  await owner.connect();
  await owner.query(`CREATE DATABASE "${name}"`);
  await owner.query(`ALTER DATABASE "${name}" SET timezone TO 'UTC'`);
  url.pathname = "/" + name;
  process.env.DATABASE_URL = url.href;
  process.env.STEAM_API_KEY = "test-steam-key";
  process.env.STEAM_ID_64 = "76561198000000001";
  process.env.TMDB_READ_ACCESS_TOKEN = "test-tmdb-token";
  process.env.TMDB_API_KEY = "";
  process.env.GCS_BUCKET = "";
  process.env.GCS_BUCKET_NAME = "";
  process.env.GCS_AUDIO_BUCKET_NAME = "";

  const client = new Client({ connectionString: url.href });
  const { db } = await import("../lib/db");
  const {
    shelfRows,
    shelfPlaytimeReady,
    shelfMetaReady,
    resetShelfSchemaCache,
  } = await import("../lib/shelf-repository");
  const { saveSteamSyncConfig, syncSteam, enrichSteamItem } =
    await import("../lib/steam-sync");
  const {
    detectDecoupledLink,
    resolveBilibili,
    searchTmdb,
    searchBangumi,
  } = await import("../lib/shelf-import");

  try {
    await client.connect();
    const dirs = (await readdir("prisma/migrations"))
      .filter((d) => /^\d/.test(d))
      .sort();
    for (const dir of dirs) {
      if (dir.endsWith("_shelf_batch2b")) {
        resetShelfSchemaCache();
        assert.equal(await shelfMetaReady(), true);
        assert.equal(await shelfPlaytimeReady(), false);
        await client.query(`INSERT INTO "Shelf" (id,title,category,progress,cover,rating,review,"updatedAt")
          VALUES ('pre-2b','旧游戏','GAME','ACTIVE','',4,'旧短评',now())`);
        const rows = await shelfRows({
          orderBy: [{ playtimeMinutes: "desc" }, { updatedAt: "desc" }],
        });
        assert.equal(rows.length, 1);
        assert.equal(rows[0].playtimeMinutes, null);
        assert.equal(rows[0].lastPlayedAt, null);
        console.log("PASS: pre-2B legacy DB compatibility");
      }
      await client.query(
        await readFile("prisma/migrations/" + dir + "/migration.sql", "utf8"),
      );
    }

    resetShelfSchemaCache();
    assert.equal(await shelfPlaytimeReady(), true);

    await saveSteamSyncConfig({
      enabled: true,
      skipZeroPlaytime: true,
      includeFreeGames: false,
      enrichChinese: false,
    });

    let playtime1 = 180;
    let emptyMode = false;
    let failMode = false;
    globalThis.fetch = async (input) => {
      const u = new URL(String(input));
      if (u.hostname === "api.steampowered.com") {
        if (failMode) return new Response("error", { status: 503 });
        if (emptyMode) return Response.json({ response: { games: [] } });
        return Response.json({
          response: {
            game_count: 2,
            games: [
              {
                appid: 1091500,
                name: "Cyberpunk 2077",
                playtime_forever: playtime1,
                rtime_last_played: 1730000000,
              },
              {
                appid: 999000,
                name: "Unplayed Game",
                playtime_forever: 0,
                rtime_last_played: 0,
              },
            ],
          },
        });
      }
      if (u.hostname === "store.steampowered.com") {
        return Response.json({
          "1091500": {
            success: true,
            data: {
              name: "赛博朋克 2077",
              short_description: "夜之城开放世界。",
              developers: ["CD PROJEKT RED"],
              release_date: { date: "2020 年 12 月 10 日" },
              header_image:
                "https://shared.cloudflare.steamstatic.com/store_item_assets/steam/apps/1091500/header.jpg",
            },
          },
        });
      }
      if (u.hostname === "api.themoviedb.org") {
        return Response.json({
          results: [
            {
              id: 372058,
              media_type: "movie",
              title: "你的名字。",
              original_title: "君の名は。",
              release_date: "2016-08-26",
              poster_path: "/abc.jpg",
              overview: "彗星之夜。",
            },
          ],
        });
      }
      if (u.hostname === "api.bgm.tv") {
        return Response.json({
          id: 400602,
          type: 2,
          name: "葬送のフリーレン",
          name_cn: "葬送的芙莉莲",
          date: "2023-09-29",
          eps: 28,
          summary: "旅途。",
          images: { common: "https://lain.bgm.tv/pic/cover/c/400602.jpg" },
        });
      }
      if (u.hostname === "api.bilibili.com") {
        return new Response("blocked", { status: 412 });
      }
      throw new Error("Unexpected host in test: " + u.hostname);
    };

    // First Steam sync: Plan C default hidden + skips 0-minute game
    const first = (await syncSteam()).summary;
    assert.equal(first.created, 1);
    assert.equal(first.skipped, 1);
    const game = await db.shelf.findUniqueOrThrow({
      where: { source_externalId: { source: "steam", externalId: "1091500" } },
    });
    assert.equal(game.isVisible, false);
    assert.equal(game.isFeatured, false);
    assert.equal(game.category, "GAME");
    assert.equal(game.playtimeMinutes, 180);

    // Enrich Chinese details
    const enriched = await enrichSteamItem(game.id);
    assert.equal(enriched.title, "赛博朋克 2077");
    assert.equal(enriched.year, 2020);
    assert.equal(enriched.creator, "CD PROJEKT RED");

    // Locally curate game
    const curated = await db.shelf.update({
      where: { id: game.id },
      data: {
        isVisible: true,
        isFeatured: true,
        review: "我的手写短评",
        rating: 5,
      },
    });
    const prevUpdatedAt = curated.updatedAt.getTime();
    await new Promise((r) => setTimeout(r, 40));

    // Identical second sync must NOT write or bump updatedAt
    const same = (await syncSteam()).summary;
    assert.equal(same.updated, 0);
    assert.equal(same.skipped, 2);
    const afterSame = await db.shelf.findUniqueOrThrow({
      where: { id: game.id },
    });
    assert.equal(afterSame.updatedAt.getTime(), prevUpdatedAt);
    assert.equal(afterSame.title, "赛博朋克 2077");

    // Changed playtime updates playtimeMinutes ONLY, never overwrites curation/title/review
    playtime1 = 240;
    const changed = (await syncSteam()).summary;
    assert.equal(changed.updated, 1);
    const afterChanged = await db.shelf.findUniqueOrThrow({
      where: { id: game.id },
    });
    assert.equal(afterChanged.playtimeMinutes, 240);
    assert.equal(afterChanged.isVisible, true);
    assert.equal(afterChanged.isFeatured, true);
    assert.equal(afterChanged.title, "赛博朋克 2077");
    assert.equal(afterChanged.review, "我的手写短评");
    assert.equal(afterChanged.rating, 5);

    // Empty library & API failure MUST NOT delete local records
    emptyMode = true;
    const emptyRes = await syncSteam();
    assert.equal(emptyRes.status, 502);
    assert.match(emptyRes.summary.errors[0], /公开/);
    assert.equal(await db.shelf.count(), 2);

    emptyMode = false;
    failMode = true;
    const failRes = await syncSteam();
    assert.equal(failRes.status, 502);
    assert.equal(await db.shelf.count(), 2);
    console.log(
      "PASS: Steam sync Plan C, zero-playtime skip, enrich, non-overwrite, updatedAt, empty/error safety",
    );

    // Multi-source single-item import adapter checks
    const tmdb = await searchTmdb("你的名字");
    assert.equal(tmdb.candidates.length, 1);
    assert.equal(tmdb.candidates[0].source, "tmdb");
    assert.equal(tmdb.candidates[0].title, "你的名字。");
    assert.equal(tmdb.candidates[0].cover, "https://image.tmdb.org/t/p/w500/abc.jpg");

    const bgm = await searchBangumi("https://bgm.tv/subject/400602");
    assert.equal(bgm.candidates.length, 1);
    assert.equal(bgm.candidates[0].title, "葬送的芙莉莲");
    assert.equal(bgm.candidates[0].duplicateId, null);

    const bili = await resolveBilibili("https://www.bilibili.com/bangumi/play/ss45678");
    assert.equal(bili.candidates.length, 0);
    assert.equal(bili.detectedExternalUrl, "https://www.bilibili.com/bangumi/play/ss45678");
    assert.match(bili.hint || "", /Bangumi|TMDB/);

    const douban = detectDecoupledLink("https://movie.douban.com/subject/26683290/");
    assert.equal(douban?.detectedExternalUrl, "https://movie.douban.com/subject/26683290/");
    const weread = detectDecoupledLink("https://weread.qq.com/web/bookDetail/123");
    assert(weread?.hint?.includes("微信读书"));
    const mirror = detectDecoupledLink("https://dllibrary.example/book/123");
    assert.equal(mirror?.detectedExternalUrl, "");
    console.log("PASS: TMDB, Bangumi, Bilibili fallback, and decoupled links");
  } finally {
    await db.$disconnect();
    await client.end();
    await owner.query(`DROP DATABASE "${name}"`);
    await owner.end();
  }
}

run().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
