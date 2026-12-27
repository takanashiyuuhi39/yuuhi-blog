// Run with SHELF_TEST_URL pointing to a local PostgreSQL server with CREATEDB.
// Each run owns a fresh temporary database. Never fall back to DATABASE_URL.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFile, readdir } from "node:fs/promises";
import { Client } from "pg";
import { preferences } from "../lib/bangumi";

async function run() {
  const url = new URL(process.env.SHELF_TEST_URL || "");
  assert.equal(url.hostname, "127.0.0.1");
  assert.equal(url.search, "");
  const owner = new Client({ connectionString: url.href });
  const name = "shelf_test_" + randomUUID().replaceAll("-", "");
  await owner.connect();
  await owner.query(`CREATE DATABASE "${name}"`);
  // Match Neon's UTC sessions. adapter-pg normalizes timestamptz as UTC.
  await owner.query(`ALTER DATABASE "${name}" SET timezone TO 'UTC'`);
  url.pathname = "/" + name;
  process.env.DATABASE_URL = url.href;
  process.env.BGM_ACCESS_TOKEN = "";
  const client = new Client({ connectionString: url.href });
  const { db } = await import("../lib/db");
  const { shelfRows, shelfSyncReady } = await import("../lib/shelf-repository");
  const { syncBangumi, saveSyncConfig, SyncConflict, readSyncConfig } =
    await import("../lib/bangumi-sync");
  try {
    await client.connect();
    for (const dir of (await readdir("prisma/migrations"))
      .filter((name) => /^\d/.test(name))
      .sort()) {
      if (dir.endsWith("_shelf_sync")) {
        await client.query(`INSERT INTO "Shelf" (id,title,category,progress,cover,rating,review,"updatedAt")
          SELECT n::text,'原记录','ANIME','ACTIVE','',4,'本地短评',now() FROM generate_series(1,2) n`);
        assert.equal(await shelfSyncReady(), false);
        assert.equal((await shelfRows({})).length, 2);
        assert.equal((await readSyncConfig()).migrationRequired, true);
      }
      await client.query(
        await readFile("prisma/migrations/" + dir + "/migration.sql", "utf8"),
      );
    }
    const all = () => db.shelf.findMany({ orderBy: { id: "asc" } });
    const before = await all();
    assert.equal(before.length, 2);
    assert(
      before.every(
        (s) =>
          s.source === "manual" &&
          !s.syncLocked &&
          s.externalId === null &&
          s.review === "本地短评",
      ),
    );
    const old = await db.siteConfig.create({
      data: {
        id: "default",
        profile: { avatar: "local" },
        theme: { banner: "local", font: "wenkai" },
        about: {},
        homeModules: [],
      },
    });
    await assert.rejects(syncBangumi(), /请先保存/);
    assert(
      !preferences.safeParse({ username: "  ", types: ["ANIME"] }).success,
    );
    const cfg = preferences.parse({
      username: "123",
      types: ["ANIME", "NOVEL", "GAME", "MUSIC"],
    });
    await saveSyncConfig(cfg);
    let pass = 1,
      failure = 0,
      retries = 0;
    const item = (id: number, category: number, type: number) => ({
      subject_id: id,
      subject_type: category,
      type,
      rate: pass === 1 ? 8 : 10,
      private: false,
      ep_status: pass,
      vol_status: category === 1 ? 2 : 0,
      comment: "外站评论",
      tags: ["外站标签"],
      subject: {
        name_cn: "中文标题" + id,
        name: "原题",
        eps: 12,
        volumes: 5,
        date: "2024-05-01",
        images:
          id === 1 ? { common: "https://lain.bgm.tv/pic/cover/c/1.jpg" } : null,
      },
    });
    globalThis.fetch = async (input, init) => {
      const url = new URL(String(input));
      assert.equal(
        url.href.split("?")[0],
        "https://api.bgm.tv/v0/users/123/collections",
      );
      const headers = new Headers(init?.headers);
      assert.match(headers.get("user-agent") || "", /Yuuhi/);
      assert.equal(
        headers.get("authorization"),
        pass === 1 ? null : "Bearer test-only",
      );
      const category = Number(url.searchParams.get("subject_type"));
      const offset = Number(url.searchParams.get("offset"));
      if (failure && offset) {
        retries++;
        return new Response("private upstream details", { status: failure });
      }
      const data =
        category === 2
          ? [
              item(1, 2, 3),
              item(2, 2, 5),
              item(1, 2, 3),
              { private: true },
              { private: false },
            ]
          : [
              item(
                category + 10,
                category,
                category === 1 ? 2 : category === 4 ? 4 : 1,
              ),
            ];
      return Response.json({
        limit: 3,
        offset,
        total: data.length,
        data: data.slice(offset, offset + 3),
      });
    };
    const runs = await Promise.allSettled([syncBangumi(), syncBangumi()]);
    const first = runs.find((r) => r.status === "fulfilled");
    assert(
      first &&
        runs.some(
          (r) => r.status === "rejected" && r.reason instanceof SyncConflict,
        ),
    );
    const s = first.value.summary;
    console.log("initial", s);
    assert.deepEqual([s.fetched, s.created, s.skipped, s.failed], [8, 5, 2, 1]);
    const find = (externalId: string) =>
      db.shelf.findUniqueOrThrow({
        where: { source_externalId: { source: "bangumi", externalId } },
      });
    const anime = await find("1");
    assert(
      anime.syncedAt &&
        Math.abs(+anime.syncedAt - Date.parse(s.syncedAt)) < 10000,
    );
    assert.equal(anime.title, "中文标题1");
    assert.equal(anime.rating, 4);
    assert.equal(anime.review, "");
    assert.equal(anime.progressCurrent, 1);
    assert.equal(anime.progressTotal, 12);
    assert.equal(anime.externalUrl, "https://bgm.tv/subject/1");
    assert.equal((await find("11")).progressUnit, "卷");
    assert.equal((await find("14")).category, "GAME");
    assert.equal((await find("13")).status, "planned");
    assert.equal((await find("2")).status, "dropped");
    const locked = await db.shelf.update({
      where: { id: (await find("2")).id },
      data: { syncLocked: true },
    });
    await db.shelf.update({
      where: { id: anime.id },
      data: {
        review: "手写短评",
        rating: 2,
        meta: "备注",
        creator: "作者",
        cover: "/local.png",
      },
    });
    await db.shelf.update({
      where: { id: (await find("11")).id },
      data: { rating: 0 },
    });
    pass = 2;
    process.env.BGM_ACCESS_TOKEN = "test-only";
    const second = (await syncBangumi()).summary;
    console.log("repeat", second);
    assert.deepEqual(
      [second.created, second.updated, second.skipped],
      [0, 4, 3],
    );
    assert.deepEqual(await find("2"), locked);
    const a = await find("1");
    assert.deepEqual(
      [a.review, a.rating, a.meta, a.creator, a.cover, a.progressCurrent],
      ["手写短评", 2, "备注", "作者", "/local.png", 2],
    );
    assert.equal((await find("11")).rating, 5);
    const snapshot = await all();
    assert.equal(snapshot.length, 7);
    assert.deepEqual(
      snapshot.filter((s) => s.source === "manual"),
      before,
    );
    pass = 3;
    for (failure of [404, 503]) {
      retries = 0;
      const result = await syncBangumi();
      assert.equal(result.status, 502);
      assert.equal(retries, failure === 404 ? 1 : 2);
      assert.deepEqual(await all(), snapshot);
      assert.deepEqual(
        (await readSyncConfig()).lastSyncSummary,
        result.summary,
      );
      assert.doesNotMatch(
        JSON.stringify(result),
        /private upstream details|test-only/,
      );
    }
    assert.deepEqual(
      await db.siteConfig.findUnique({ where: { id: "default" } }),
      old,
    );
    console.log(
      "PASS: migration, locking, mapping, pagination, deduplication, local edits, credentials, rollback, settings",
    );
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
