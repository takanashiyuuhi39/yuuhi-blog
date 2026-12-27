import { once } from "node:events";
import { Readable } from "node:stream";
import { hasAccess } from "./auth";
import { getFeatures } from "./community-repository";
import { audioTypes, type AudioExt } from "./community";
import { audioErrorCode, openAudio } from "./storage";

export async function serveAudio(request: Request, name: string) {
  const headers = new Headers({
    "Cache-Control": "private, no-store",
    "Accept-Ranges": "bytes",
    "X-Content-Type-Options": "nosniff",
  });
  const missing = () => new Response(null, { status: 404, headers });
  if (!(await hasAccess("admin"))) {
    const {
      music: { config },
    } = await getFeatures();
    if (
      !config.enabled ||
      !config.tracks.some(
        (track) => track.enabled && track.audioUrl === "/media/" + name,
      )
    )
      return missing();
  }
  function storageFailure(error: unknown) {
    const code = audioErrorCode(error);
    if (code === "404" || code === "ENOENT") return missing();
    console.error("音频读取失败", { code });
    return new Response(null, { status: 503, headers });
  }
  let file;
  try {
    file = await openAudio(name);
  } catch (error) {
    return storageFailure(error);
  }
  if (file.size === 0) return missing();
  const { size } = file;
  let start = 0,
    end = size - 1;
  const range = request.headers.get("range");
  if (range !== null) {
    const match = /^bytes=(\d*)-(\d*)$/i.exec(range.trim());
    const invalid = () => {
      headers.set("Content-Range", "bytes */" + size);
      return new Response(null, { status: 416, headers });
    };
    if (!match || (!match[1] && !match[2])) return invalid();
    if (!match[1]) start = Math.max(0, size - Number(match[2]));
    else {
      start = Number(match[1]);
      if (match[2]) end = Math.min(end, Number(match[2]));
    }
    if (start > end || start >= size) return invalid();
  }
  let body: ReadableStream<Uint8Array> | null = null;
  if (request.method !== "HEAD") {
    try {
      const stream = file.stream(start, end);
      // GCS can reject the data request even after metadata succeeded.
      // Wait for the first bytes before committing 200/206 and range headers.
      await once(stream, "readable");
      if (!stream.readableLength) throw Error("音频流提前结束");
      stream.on("error", (error: unknown) => {
        console.error("音频流中断", { code: audioErrorCode(error) });
      });
      body = Readable.toWeb(stream) as ReadableStream<Uint8Array>;
    } catch (error) {
      return storageFailure(error);
    }
  }
  if (range !== null)
    headers.set("Content-Range", "bytes " + start + "-" + end + "/" + size);
  headers.set("Content-Length", String(end - start + 1));
  headers.set("Content-Type", audioTypes[name.split(".").at(-1) as AudioExt]);
  return new Response(body, { headers, status: range === null ? 200 : 206 });
}
