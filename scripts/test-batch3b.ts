// Offline regression checks. No database, storage or Twikoo connection.
import assert from "node:assert/strict";
import {
  friendSchema,
  interactionSchema,
  playlistSchema,
  validEnv,
} from "../lib/community";
import { searchClient } from "../lib/search-client";
import { defaults, themeStyle } from "../lib/site-config";

const friend = { name: "夕日", url: "https://example.org/" };
for (const url of ["http://example.org", "/about", "/art/coffee.webp"])
  assert.ok(friendSchema.safeParse({ ...friend, url }).success);
for (const url of [
  "javascript:alert(1)",
  "data:text/html,hello",
  "//example.org",
  "/\\example.org",
  "/\t/example.org",
  "/about/../api/admin",
]) {
  for (const key of ["url", "avatarUrl"])
    assert.ok(!friendSchema.safeParse({ ...friend, [key]: url }).success);
}

const interaction = interactionSchema.parse({});
assert.equal(interaction.commentsEnabled, false);
assert.equal(interaction.twikooEnvId, "");
assert.equal(interaction.commentsApplyAbout, false);
assert.equal(interaction.mascotEnabled, false);
for (const value of ["https://comments.example.org/edge", "space-3b"])
  assert.ok(validEnv(value));
for (const value of [
  "",
  "http://a.b",
  "https://",
  "https://a.b:99999",
  "a/b",
  "a<script>",
])
  assert.ok(!validEnv(value));

assert.deepEqual(playlistSchema.parse({}), {
  enabled: false,
  collapsed: true,
  loop: "all",
  tracks: [],
});
const track = {
  id: "a",
  title: "test",
  audioUrl: "/media/12345678-1234-1234-1234-123456789abc.mp3",
};
assert.ok(playlistSchema.safeParse({ tracks: [track] }).success);
assert.ok(!playlistSchema.safeParse({ tracks: [track, track] }).success);
assert.ok(
  !playlistSchema.safeParse({
    tracks: [{ ...track, audioUrl: "https://example.org/song.mp3" }],
  }).success,
);

const original = process.env.SEARCH_TRUSTED_HOPS;
try {
  delete process.env.SEARCH_TRUSTED_HOPS;
  const get = (values: Record<string, string>) =>
    searchClient(new Headers(values));
  const a = get({});
  assert.equal(a.cookie!.includes("; Secure"), process.env.NODE_ENV === "production");
  assert.notEqual(a.key, get({}).key);
  assert.equal(a.key, get({ cookie: a.cookie!.split(";")[0] }).key);
  const chain = (ip: string) => get({ "x-forwarded-for": ip + ", 10.0.0.1" });
  assert.match(chain("192.0.2.1").key, /^session:/);
  for (const hops of ["", "0", "-1", "1.5", "abc", "9007199254740992", "3"]) {
    process.env.SEARCH_TRUSTED_HOPS = hops;
    assert.match(chain("192.0.2.1").key, /^session:/);
    assert.equal(
      get({
        "x-forwarded-for": "192.0.2.1, 10.0.0.1",
        "x-real-ip": "192.0.2.2:443",
      }).key,
      "ip:192.0.2.2",
    );
  }
  process.env.SEARCH_TRUSTED_HOPS = "2";
  assert.notEqual(chain("192.0.2.1").key, chain("192.0.2.2").key);
  assert.equal(
    get({ "x-real-ip": "192.0.2.1:443" }).key,
    chain("192.0.2.1").key,
  );
  assert.equal(chain("198.51.100.7, 192.0.2.1").key, "ip:192.0.2.1");
  process.env.SEARCH_TRUSTED_HOPS = "1";
  assert.equal(
    get({ "x-forwarded-for": "[2001:db8::1]:443" }).key,
    "ip:[2001:db8::1]",
  );
  assert.match(get({ "x-forwarded-for": "fe80::1%foo" }).key, /^session:/);
} finally {
  if (original === undefined) delete process.env.SEARCH_TRUSTED_HOPS;
  else process.env.SEARCH_TRUSTED_HOPS = original;
}
const before = themeStyle(defaults.theme) as Record<string, string>;
const after = themeStyle({
  ...defaults.theme,
  headingFont: "mashan",
}) as Record<string, string>;
assert.match(after["--font-zh-heading"], /Ma Shan Zheng/);
for (const key of ["--hand", "--mincho", "--font-zh-body"])
  assert.equal(before[key], after[key]);
console.log("Batch 3B offline checks passed.");
