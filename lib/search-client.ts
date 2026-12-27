import { isIP } from "node:net";
import { randomUUID } from "node:crypto";

function address(value: string) {
  const host = value
    .trim()
    .replace(/^\[([0-9a-f:]+)\](?::\d+)?$/i, "$1")
    .replace(/^(\d+\.\d+\.\d+\.\d+):\d+$/, "$1")
    .replace(/^::ffff:(?=\d+\.)/i, "");
  if (host.includes("%")) return "";
  const family = isIP(host);
  return family === 6
    ? new URL("http://[" + host + "]").hostname
    : family === 4
      ? host
      : "";
}

export function searchClient(headers: Headers) {
  // Use a sanitized edge header. With a known proxy topology count trusted
  // entries from the right so a client-supplied prefix cannot move the boundary.
  const chain = (headers.get("x-forwarded-for") || "").split(",").map(address);
  const hops = Number(process.env.SEARCH_TRUSTED_HOPS);
  const forwarded =
    Number.isSafeInteger(hops) && hops > 0 ? chain.at(-hops) : undefined;
  const ip =
    forwarded && forwarded !== "127.0.0.1" && forwarded !== "[::1]"
      ? forwarded
      : address(headers.get("x-real-ip") || "");
  if (ip && ip !== "127.0.0.1" && ip !== "[::1]") return { key: "ip:" + ip };
  // Some direct/local proxies expose no usable address. Keep those sessions apart.
  const existing = headers
    .get("cookie")
    ?.match(/(?:^|;\s*)yuhi-search=([a-f0-9-]{36})(?:;|$)/)?.[1];
  const id = existing || randomUUID();
  return {
    key: "session:" + id,
    cookie: existing
      ? undefined
      : "yuhi-search=" +
        id +
        "; Path=/api/search; Max-Age=600; SameSite=Lax; HttpOnly" +
        (process.env.NODE_ENV === "production" ? "; Secure" : ""),
  };
}
