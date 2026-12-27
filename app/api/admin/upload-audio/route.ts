import { guardWrite, respond } from "@/lib/admin-request";
import { audioTypes, type AudioExt } from "@/lib/community";
import { saveAudio } from "@/lib/storage";
import { readUpload } from "@/lib/upload";

function matches(data: Buffer, ext: AudioExt) {
  if (data.length < 12) return false;
  const tag = (offset: number, length: number) =>
    data.toString("latin1", offset, offset + length);
  switch (ext) {
    case "mp3":
      return (
        (tag(0, 3) === "ID3" && data[3] >= 2 && data[3] <= 4) ||
        (data[0] === 255 &&
          (data[1] & 0xe6) === 0xe2 &&
          (data[1] & 0x18) !== 8 &&
          (data[2] & 0xf0) !== 0xf0)
      );
    case "aac":
      return (
        data[0] === 255 &&
        (data[1] & 0xf6) === 0xf0 &&
        (data[2] & 0x3c) !== 0x3c
      );
    case "m4a":
      return (
        tag(4, 4) === "ftyp" && /^(M4A |mp4[12]|isom|iso[2-9])$/.test(tag(8, 4))
      );
    case "ogg":
      return tag(0, 4) === "OggS" && data[4] === 0;
    case "webm":
      return (
        data.readUInt32BE() === 0x1a45dfa3 &&
        data.subarray(4, 4096).includes("webm")
      );
  }
}
export async function POST(request: Request) {
  const denied = await guardWrite(request, false);
  if (denied) return denied;
  const file = await readUpload(request, 20 * 1048576);
  if (file instanceof Response) return file;
  const ext = file.name
    .slice(file.name.lastIndexOf(".") + 1)
    .toLowerCase() as AudioExt;
  if (
    file.name.lastIndexOf(".") < 1 ||
    !Object.hasOwn(audioTypes, ext) ||
    file.type !== audioTypes[ext]
  )
    return respond({ error: "文件名与音频类型不匹配。" }, 400);
  const data = Buffer.from(await file.arrayBuffer());
  if (!matches(data, ext)) return respond({ error: "音频文件头无效。" }, 400);
  try {
    return respond({ url: await saveAudio(data, ext) });
  } catch {
    return respond({ error: "音频存储失败。" }, 503);
  }
}
