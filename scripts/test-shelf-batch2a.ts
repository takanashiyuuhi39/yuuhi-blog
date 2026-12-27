// Run with SHELF_TEST_URL pointing to a local PostgreSQL server with CREATEDB.
// Never falls back to DATABASE_URL. Cleans up only the temporary DB it creates.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFile, readdir } from "node:fs/promises";
import { Client } from "pg";
import {
  parseNeteaseSongInput,
  neteaseEmbedUrl,
  neteaseSongUrl,
} from "../lib/shelf-embed";

async function run() {
  // 1. NetEase input parsing & template safety
  assert.deepEqual(parseNeteaseSongInput(""), {
    ok: true,
    embedProvider: null,
    embedId: null,
  });
  assert.deepEqual(parseNeteaseSongInput("186016"), {
    ok: true,
    embedProvider: "netease_song",
    embedId: "186016",
  });
  assert.deepEqual(
    parseNeteaseSongInput("https://music.163.com/song?id=186016&userid=99"),
    { ok: true, embedProvider: "netease_song", embedId: "186016" },
  );
  assert.deepEqual(
    parseNeteaseSongInput("https://music.163.com/#/song?id=441120089"),
    { ok: true, embedProvider: "netease_song", embedId: "441120089" },
  );
  assert.equal(parseNeteaseSongInput("https://163cn.tv/abc123").ok, false);
  assert.equal(
    parseNeteaseSongInput('<iframe src="https://music.163.com/outchain/player?type=2&id=1"></iframe>').ok,
    false,
  );
  assert.equal(parseNeteaseSongInput("<script>alert(1)</script>").ok, false);
  assert.equal(
    parseNeteaseSongInput("https://evil.com/song?id=186016").ok,
    false,
  );
  assert.equal(
    parseNeteaseSongInput("https://music.163.com/playlist?id=186016").ok,
    false,
  );
  assert.equal(parseNeteaseSongInput("186016abc").ok, false);
  assert.equal(parseNeteaseSongInput("1234567890123456").ok, false);
  assert.equal(
    neteaseEmbedUrl("netease_song", "186016"),
    "https://music.163.com/outchain/player?type=2&id=186016&auto=0&height=66",
  );
  assert.equal(neteaseEmbedUrl("other", "186016"), null);
  assert.equal(neteaseEmbedUrl("netease_song", "186016&auto=1"), null);
  assert.equal(
    neteaseSongUrl("netease_song", "186016"),
    "https://music.163.com/song?id=186016",
  );
  console.log("PASS: NetEase URL validation and embed template");

  // 2. Temporary isolated PostgreSQL database
  const url = new URL(process.env.SHELF_TEST_URL || "");
  assert.equal(url.hostname, "127.0.0.1");
  assert.equal(url.search, "");
  const owner = new Client({ connectionString: url.href });
  const name = "shelf_b2a_" + randomUUID().replaceAll("-", "");
  await owner.connect();
  await owner.query(`CREATE DATABASE "${name}"`);
  await owner.query(`ALTER DATABASE "${name}" SET timezone TO 'UTC'`);
  url.pathname = "/" + name;
  process.env.DATABASE_URL = url.href;
  process.env.BGM_ACCESS_TOKEN = "";

  const client = new Client({ connectionString: url.href });
  const { db } = await import("../lib/db");
  const {
    shelfRows,
    shelfVisibleCount,
    shelfMetaReady,
    shelfSyncReady,
    resetShelfSchemaCache,
  } = await import("../lib/shelf-repository");
  const { syncBangumi, saveSyncConfig, readSyncConfig } =
    await import("../lib/bangumi-sync");

  try {
    await client.connect();
    const dirs = (await readdir("prisma/migrations"))
      .filter((d) => /^\d/.test(d))
      .sort();

    for (const dir of dirs) {
      if (dir.endsWith("_shelf_batch2a")) {
        // Test pre-2A legacy compatibility (after shelf_sync, before shelf_batch2a)
        resetShelfSchemaCache();
        assert.equal(await shelfSyncReady(), true);
        assert.equal(await shelfMetaReady(), false);
        await client.query(`INSERT INTO "Shelf" (id,title,category,progress,cover,rating,review,"updatedAt")
          VALUES ('legacy-1','旧库作品','ANIME','ACTIVE','',4,'旧短评',now())`);
        const legacyRows = await shelfRows({ where: { isVisible: true } });
        assert.equal(legacyRows.length, 1);
        assert.equal(legacyRows[0].isVisible, true);
        assert.equal(legacyRows[0].isFeatured, false);
        assert.equal(legacyRows[0].embedProvider, null);
        assert.equal(legacyRows[0].embedId, null);
        assert.equal((await shelfRows({ where: { isFeatured: true } })).length, 0);
        assert.equal((await shelfRows({ where: { isVisible: false } })).length, 0);
        assert.equal(await shelfVisibleCount(), 1);
        console.log("PASS: pre-2A legacy DB fallback");
      }
      await client.query(
        await readFile("prisma/migrations/" + dir + "/migration.sql", "utf8"),
      );
    }

    resetShelfSchemaCache();
    assert.equal(await shelfMetaReady(), true);

    const legacyAfter = await db.shelf.findUniqueOrThrow({
      where: { id: "legacy-1" },
    });
    assert.equal(legacyAfter.isVisible, true);
    assert.equal(legacyAfter.isFeatured, false);
    assert.equal(legacyAfter.embedProvider, null);
    assert.equal(legacyAfter.embedId, null);

    // Save sync config with defaultVisible = false
    await saveSyncConfig({
      username: "demo",
      types: ["ANIME", "GAME"],
      defaultVisible: false,
    });
    assert.equal((await readSyncConfig()).defaultVisible, false);

    let pass = 1;
    const makeItem = (id: number, subjectType: number) => ({
      subject_id: id,
      subject_type: subjectType,
      type: 3,
      rate: 8,
      private: false,
      ep_status: 3,
      vol_status: 0,
      updated_at: "2026-12-01T08:00:00+08:00",
      subject: {
        id,
        type: subjectType,
        name_cn: `作品${id}`,
        name: `Work ${id}`,
        eps: 12,
        volumes: 0,
        date: "2025-04-01",
        images: null,
      },
    });

    globalThis.fetch = async (input) => {
      const u = new URL(String(input));
      const cat = Number(u.searchParams.get("subject_type"));
      const data =
        cat === 2
          ? pass === 1
            ? [makeItem(101, 2)]
            : [makeItem(101, 2), makeItem(102, 2)]
          : [makeItem(201, 4)];
      return Response.json({
        limit: 50,
        offset: 0,
        total: data.length,
        data,
      });
    };

    const first = (await syncBangumi()).summary;
    assert.equal(first.created, 2);

    const a101 = await db.shelf.findUniqueOrThrow({
      where: { source_externalId: { source: "bangumi", externalId: "101" } },
    });
    const g201 = await db.shelf.findUniqueOrThrow({
      where: { source_externalId: { source: "bangumi", externalId: "201" } },
    });
    assert.equal(a101.isVisible, false);
    assert.equal(g201.isVisible, false);
    assert.equal(g201.category, "GAME");
    assert.equal(await shelfVisibleCount(), 1); // only legacy-1 is visible

    // Curate 101 locally
    const curated = await db.shelf.update({
      where: { id: a101.id },
      data: {
        isVisible: true,
        isFeatured: true,
        embedProvider: "netease_song",
        embedId: "186016",
      },
    });
    const beforeUpdatedAt = curated.updatedAt.getTime();
    assert.equal(await shelfVisibleCount(), 2);

    // Wait slightly so a mistaken updatedAt refresh would be distinguishable
    await new Promise((r) => setTimeout(r, 40));

    // Switch defaultVisible = true and add a brand-new item (102)
    await saveSyncConfig({
      username: "demo",
      types: ["ANIME", "GAME"],
      defaultVisible: true,
    });
    pass = 2;
    const second = (await syncBangumi()).summary;
    assert.equal(second.created, 1);
    assert.equal(second.updated, 2);

    const a101After = await db.shelf.findUniqueOrThrow({
      where: { id: a101.id },
    });
    assert.equal(a101After.isVisible, true);
    assert.equal(a101After.isFeatured, true);
    assert.equal(a101After.embedProvider, "netease_song");
    assert.equal(a101After.embedId, "186016");
    assert.equal(
      a101After.updatedAt.getTime(),
      beforeUpdatedAt,
      "identical repeat sync must not refresh updatedAt",
    );

    const a102 = await db.shelf.findUniqueOrThrow({
      where: { source_externalId: { source: "bangumi", externalId: "102" } },
    });
    assert.equal(a102.isVisible, true);

    const g201After = await db.shelf.findUniqueOrThrow({
      where: { id: g201.id },
    });
    assert.equal(
      g201After.isVisible,
      false,
      "existing hidden item must remain hidden after defaultVisible flipped to true",
    );

    console.log(
      "PASS: Batch 2A migration, defaultVisible policy, non-overwrite, updatedAt preservation",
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
