"use server";
import { db } from "@/lib/db";
import { hasAccess } from "@/lib/auth";
import { savePhoto, discard } from "@/lib/storage";
import { revalidatePath } from "next/cache";
import { albumSlug } from "@/lib/album-path";
import { z } from "zod";
import { randomUUID } from "node:crypto";
const optional = (n: number) =>
  z
    .string()
    .trim()
    .max(n)
    .transform((s) => s || null);
const schema = z.object({
  title: z.string().trim().min(1).max(90),
  slug: z.union([z.literal(""), z.string().max(100).regex(albumSlug)]),
  description: optional(2000),
  category: optional(40),
  location: optional(100),
  takenAt: optional(60),
  visibility: z.enum(["PUBLIC", "FRIENDS", "PRIVATE"]),
  sortOrder: z.coerce.number().int().min(-99999).max(99999),
});
export async function albumAction(form: FormData) {
  if (!(await hasAccess("admin"))) return { error: "请重新登录" };
  const fields = Object.fromEntries(form);
  const id = String(fields.id || "");
  const op = fields.op;
  if (op === "upload") {
    const file = fields.file;
    if (
      form.getAll("file").length !== 1 ||
      !(file instanceof File) ||
      !file.size
    )
      return { error: "每次请求需包含一张有效照片。" };
    if (file.size > 16 * 1024 * 1024)
      return { error: "每张照片不能超过 16 MiB。" };
  }
  let added: string[] = [],
    removed: string[] = [];
  let saved = id;
  try {
    if (op === "save") {
      const input = schema.parse(fields);
      const slug =
        input.slug ||
        input.title
          .toLowerCase()
          .replace(/[^\p{L}\p{N}]+/gu, "-")
          .replace(/^-|-$/g, "") ||
        randomUUID();
      const data = { ...input, slug };
      saved = (
        id
          ? await db.album.update({ where: { id }, data })
          : await db.album.create({ data })
      ).id;
    } else {
      const file = fields.file;
      const upload =
        op === "upload" && file instanceof File ? await savePhoto(file) : null;
      if (upload) added = [upload.url, upload.thumbUrl];
      await db.$transaction(async (tx) => {
        const album = await tx.album.update({
          where: { id },
          data: { updatedAt: new Date() },
          include: {
            photos: {
              orderBy: [
                { sortOrder: "asc" },
                { createdAt: "asc" },
                { id: "asc" },
              ],
            },
          },
        });
        const photos = album.photos;
        const index = photos.findIndex((p) => p.id === fields.photo);
        const photo = photos[index];
        if (op === "deleteAlbum") {
          await tx.album.delete({ where: { id } });
          removed = photos.flatMap((p) => [p.url, p.thumbUrl]);
          saved = "";
        } else if (op === "upload" || op === "link") {
          const url = upload
            ? ""
            : z.url({ protocol: /^https$/ }).parse(fields.url);
          await tx.photo.create({
            data: {
              albumId: id,
              sortOrder: (photos.at(-1)?.sortOrder ?? 0) + 1,
              ...(upload || { url, thumbUrl: url }),
            },
          });
        } else if (op === "resetCover") {
          await tx.album.update({ where: { id }, data: { coverUrl: null } });
        } else if (!photo) throw Error();
        else if (op === "cover")
          await tx.album.update({
            where: { id },
            data: { coverUrl: photo.thumbUrl },
          });
        else if (op === "remove") {
          if (album.coverUrl === photo.thumbUrl)
            await tx.album.update({ where: { id }, data: { coverUrl: null } });
          await tx.photo.delete({ where: { id: photo.id } });
          removed = [photo.url, photo.thumbUrl];
        } else if (op === "edit")
          await tx.photo.update({
            where: { id: photo.id },
            data: {
              caption: optional(500).parse(fields.caption),
              shotInfo: optional(200).parse(fields.shotInfo),
            },
          });
        else if (op === "up" || op === "down") {
          const next = index + (op === "up" ? -1 : 1);
          if (!photos[next]) throw Error();
          photos.splice(index, 1);
          photos.splice(next, 0, photo);
          for (const [i, p] of photos.entries())
            if (p.sortOrder !== i + 1)
              await tx.photo.update({
                where: { id: p.id },
                data: { sortOrder: i + 1 },
              });
        } else throw Error();
      });
    }
  } catch (e) {
    await discard([...new Set(added)]);
    return {
      error:
        e instanceof z.ZodError
          ? "请检查字段长度、链接或路径格式。"
          : op === "upload"
            ? "上传失败，请检查图片格式与存储配置。HEIC / HEIF 无法解码时请先转为 JPEG 或 WebP。"
            : "保存失败，请检查路径是否重复或刷新重试。",
    };
  }
  const ok = await discard([
    ...new Set(removed.filter((x) => x.startsWith("/media/"))),
  ]);
  revalidatePath("/albums", "layout");
  revalidatePath("/albums/[slug]", "page");
  revalidatePath("/sitemap.xml");
  revalidatePath("/admin");
  return { id: saved, error: ok ? "" : "记录已删除，但存储文件清理失败。" };
}
