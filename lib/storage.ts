import {
  createCipheriv,
  createDecipheriv,
  randomBytes,
  randomUUID,
} from "node:crypto";
import { createReadStream } from "node:fs";
import { audioName, audioTypes, type AudioExt } from "./community";
import { mkdir, readFile, writeFile, rm, stat } from "node:fs/promises";
import path from "node:path";
import { Storage } from "@google-cloud/storage";

const dir = path.join(process.cwd(), "uploads");
const bucketName =
  process.env.GCS_BUCKET_NAME?.trim() || process.env.GCS_BUCKET?.trim();
// Cloud Run uses the attached service account via ADC. Local development
// can point ADC at a file through GOOGLE_APPLICATION_CREDENTIALS.
const bucket = bucketName ? new Storage().bucket(bucketName) : null;
const audioBucketName = process.env.GCS_AUDIO_BUCKET_NAME?.trim();
const audioBucket = audioBucketName ? new Storage().bucket(audioBucketName) : null;
const publicBase = `https://storage.googleapis.com/${bucketName}/haru/`;
const mediaBase = "/media/";
const fileName = /^[a-f0-9-]{36}\.webp$/;
export const mediaName = /^(?:p-)?[a-f0-9-]{36}\.(?:webp|gif|svg)$/;
export type Access = "public" | "protected";

function key() {
  const value = process.env.MEDIA_ENCRYPTION_KEY;
  if (!value || !/^[\da-f]{64}$/i.test(value))
    throw Error("受限图片需要配置 MEDIA_ENCRYPTION_KEY");
  return Buffer.from(value, "hex");
}

// The bucket is listable by anyone. Restricted objects contain only ciphertext.
// Format: 12-byte nonce, 16-byte authentication tag, then encrypted WebP bytes.
function seal(bytes: Buffer, name: string) {
  const nonce = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key(), nonce);
  cipher.setAAD(Buffer.from(name));
  const body = Buffer.concat([cipher.update(bytes), cipher.final()]);
  return Buffer.concat([nonce, cipher.getAuthTag(), body]);
}

function unseal(bytes: Buffer, name: string) {
  const decipher = createDecipheriv(
    "aes-256-gcm",
    key(),
    bytes.subarray(0, 12),
  );
  decipher.setAAD(Buffer.from(name));
  decipher.setAuthTag(bytes.subarray(12, 28));
  return Buffer.concat([decipher.update(bytes.subarray(28)), decipher.final()]);
}

function restrictedObject(name: string) {
  if (!bucket) throw Error("未配置 GCS_BUCKET_NAME 或 GCS_BUCKET");
  return bucket.file("haru/protected/" + name + ".enc");
}

export async function readMedia(name: string) {
  if (!mediaName.test(name)) throw Error("无效图片名");
  if (!name.startsWith("p-")) return readFile(path.join(dir, name));
  const [bytes] = await restrictedObject(name).download();
  return unseal(bytes, name);
}

async function writeImage(data: Buffer, access: Access, ext = "webp") {
  const name = randomUUID() + "." + ext;
  if (!bucket) {
    await mkdir(dir, { recursive: true });
    await writeFile(path.join(dir, name), data, { flag: "wx" });
    return mediaBase + name;
  }
  const restricted = access === "protected";
  const objectName = restricted ? "p-" + name : name;
  const file = restricted
    ? restrictedObject(objectName)
    : bucket.file("haru/" + name);
  await file.save(restricted ? seal(data, objectName) : data, {
    resumable: false,
    validation: "crc32c",
    preconditionOpts: { ifGenerationMatch: 0 },
    metadata: {
      contentType: restricted ? "application/octet-stream" : "image/webp",
      cacheControl: "no-store",
    },
  });
  return restricted ? mediaBase + objectName : publicBase + name;
}

export async function saveImage(file: File, access: Access, portrait = false) {
  if (
    file.size > 5 * 1024 * 1024 ||
    !["image/jpeg", "image/png", "image/webp"].includes(file.type)
  )
    throw Error("图片需为 5 MB 以内的 JPG、PNG 或 WebP。");
  const raw = Buffer.from(await file.arrayBuffer());
  return saveImageBuffer(raw, access, portrait);
}

export async function saveImageBuffer(
  raw: Buffer,
  access: Access,
  portrait = false,
) {
  if (!raw.length || raw.length > 5 * 1024 * 1024)
    throw Error("图片需为 5 MB 以内的 JPG、PNG、WebP 或 AVIF。");
  const { default: sharp } = await import("sharp");
  const photo = sharp(raw, {
    limitInputPixels: 40000000,
  });
  const { format, hasAlpha } = await photo.metadata();
  if (portrait && (!hasAlpha || !["png", "webp"].includes(format)))
    throw Error("透明立绘格式无效");
  if (!format || !["jpeg", "webp", "png", "avif"].includes(format))
    throw Error("图片格式无效。");
  const data = await photo
    .rotate()
    .resize({
      width: 2200,
      height: 2200,
      fit: "inside",
      withoutEnlargement: true,
    })
    .webp({ quality: 88 })
    .toBuffer();
  return writeImage(data, access);
}

function audioFile(name: string) {
  if (!audioName.test(name)) throw Error("无效音频名");
  if (audioBucket) return audioBucket.file("haru/audio/" + name);
  if (process.env.NODE_ENV === "production") {
    throw Object.assign(Error("未配置私有音频桶"), { code: "AUDIO_BUCKET_MISSING" });
  }
  return null;
}

export function audioErrorCode(error: unknown) {
  const code = (error as { code?: unknown } | null)?.code;
  if (typeof code !== "number" && typeof code !== "string") return "UNKNOWN";
  const value = String(code);
  // A missing local credential file is not a missing GCS object.
  if (value === "ENOENT" && audioBucket) return "GCS_ENOENT";
  return /^(?:[45]\d\d|AUDIO_BUCKET_MISSING|ENOENT|EACCES|EPERM|ENOTFOUND|ECONNRESET|ECONNREFUSED|ETIMEDOUT|EAI_AGAIN)$/.test(value)
    ? value
    : "UNKNOWN";
}

export async function saveAudio(data: Buffer, ext: AudioExt) {
  const name = randomUUID() + "." + ext;
  const file = audioFile(name);
  if (file) {
    await file.save(data, {
      resumable: false,
      validation: "crc32c",
      preconditionOpts: { ifGenerationMatch: 0 },
      metadata: {
        contentType: audioTypes[ext],
        cacheControl: "private, no-store",
      },
    });
  } else {
    await mkdir(dir, { recursive: true });
    await writeFile(path.join(dir, name), data, { flag: "wx" });
  }
  return mediaBase + name;
}

export async function openAudio(name: string) {
  const file = audioFile(name);
  if (file) {
    const [meta] = await file.getMetadata();
    const size = Number(meta.size);
    if (!Number.isSafeInteger(size) || !/^\d+$/.test(String(meta.size)))
      throw Error("音频元数据无效");
    return {
      size,
      stream: (start: number, end: number) =>
        file.createReadStream({ start, end, validation: false }),
    };
  }
  const local = path.join(dir, name);
  const { size } = await stat(local);
  return {
    size,
    stream: (start: number, end: number) =>
      createReadStream(local, { start, end }),
  };
}

export async function discardAudio(urls: string[]) {
  for (const url of new Set(urls)) {
    if (!url.startsWith(mediaBase)) continue;
    const name = url.slice(mediaBase.length);
    if (!audioName.test(name)) continue;
    try {
      const file = audioFile(name);
      if (file) await file.delete({ ignoreNotFound: true });
      else await rm(path.join(dir, name), { force: true });
    } catch (error) {
      console.warn("音频清理失败", { code: audioErrorCode(error) });
    }
  }
}

function publicObject(url: string) {
  if (!bucket || !url.startsWith(publicBase)) return null;
  const name = url.slice(publicBase.length);
  return fileName.test(name) ? bucket.file("haru/" + name) : null;
}

// Changing visibility must also replace the underlying object and URL.
export async function changeAccess(url: string, access: Access) {
  if (!bucket) return url;
  const object = publicObject(url);
  if (object && access === "protected") {
    const [data] = await object.download();
    return writeImage(data, access);
  }
  if (url.startsWith(mediaBase)) {
    const name = url.slice(mediaBase.length);
    if (mediaName.test(name) && (access === "public" || !name.startsWith("p-")))
      return writeImage(await readMedia(name), access);
  }
  return url;
}

export async function discard(urls: string[]) {
  let complete = true;
  for (const url of urls) {
    try {
      const object = publicObject(url);
      if (object) await object.delete({ ignoreNotFound: true });
      else if (url.startsWith(mediaBase)) {
        const name = url.slice(mediaBase.length);
        if (!mediaName.test(name)) continue;
        if (name.startsWith("p-"))
          await restrictedObject(name).delete({ ignoreNotFound: true });
        else await rm(path.join(dir, name), { force: true });
      }
    } catch {
      complete = false;
      console.error("图片清理失败", url);
    }
  }
  return complete;
}

// Keep even public albums behind /media so visibility changes take effect immediately.
export async function savePhoto(file: File) {
  if (!file.size || file.size > 16 * 1024 * 1024) throw Error("size");
  const bytes = Buffer.from(await file.arrayBuffer());
  const { default: sharp } = await import("sharp");
  const image = sharp(bytes, { limitInputPixels: 48000000 });
  const { format, width, height } = await image.metadata();
  if (format === "gif" || format === "svg") {
    const url = await writeImage(bytes, "protected", format);
    return { url, thumbUrl: url, width, height };
  }
  if (!["jpeg", "webp", "png", "avif", "heif"].includes(format))
    throw Error("format");
  const original = await image
    .rotate()
    .webp({ quality: 94 })
    .toBuffer({ resolveWithObject: true });
  const small = await image
    .clone()
    .rotate()
    .resize(960, 960, { fit: "inside", withoutEnlargement: true })
    .webp({ quality: 82 })
    .toBuffer();
  const url = await writeImage(original.data, "protected");
  try {
    return {
      url,
      thumbUrl: await writeImage(small, "protected"),
      width: original.info.width,
      height: original.info.height,
    };
  } catch (error) {
    await discard([url]);
    throw error;
  }
}
