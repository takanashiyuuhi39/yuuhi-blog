"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { hasAccess } from "@/lib/auth";
import { db } from "@/lib/db";

const fields = z.object({
  title: z.string().trim().min(1).max(200),
  slug: z
    .string()
    .max(160)
    .regex(/^[a-z0-9-]+$/),
  date: z.iso.date(),
  updated: z.union([z.iso.date(), z.literal("")]).transform((v) => v || null),
  category: z.string().trim().max(80),
  tags: z
    .string()
    .max(500)
    .transform((s) => [
      ...new Set(
        s
          .split(/[,，]/)
          .map((v) => v.trim())
          .filter(Boolean),
      ),
    ]),
  summary: z.string().trim().max(1000),
  content: z.string().max(500000),
  draft: z
    .literal("on")
    .optional()
    .transform((v) => v === "on"),
});

export async function loadPost(id: string) {
  if (!(await hasAccess("admin")) || typeof id !== "string") return null;
  return db.post.findUnique({ where: { id } });
}

export async function managePost(form: FormData): Promise<{ error?: string }> {
  if (!(await hasAccess("admin"))) return { error: "登录已过期，请重新登录。" };
  const op = form.get("op");
  const id = form.get("id");
  const version = form.get("version");
  if (
    typeof id !== "string" ||
    (op !== "create" && (!id || !z.iso.datetime().safeParse(version).success))
  )
    return { error: "缺少文章信息，请刷新重试。" };

  const where = { id, updatedAt: new Date(String(version)) };
  try {
    if (op === "create" || op === "edit") {
      const result = fields.safeParse(Object.fromEntries(form));
      if (!result.success)
        return {
          error:
            "请检查标题、日期和字段长度。slug 仅允许小写字母、数字和连字符。",
        };
      const data = result.data;
      if (!data.draft && !data.content.trim())
        return { error: "请先填写正文再发布。" };
      if (op === "create") await db.post.create({ data });
      else await db.post.update({ where, data });
    } else if (op === "publish" || op === "unpublish") {
      if (op === "publish") {
        const post = await db.post.findUnique({
          where,
          select: { content: true },
        });
        if (post && !post.content.trim())
          return { error: "请先填写正文再发布。" };
      }
      await db.post.update({ where, data: { draft: op === "unpublish" } });
    } else if (op === "delete") {
      await db.post.delete({ where });
    } else return { error: "未知操作。" };
  } catch (error) {
    if (error instanceof Error && "code" in error) {
      if (error.code === "P2002")
        return { error: "这个 slug 已被使用，请换一个。" };
      if (error.code === "P2025")
        return { error: "文章已变更或删除，请先复制未保存的内容再刷新。" };
    }
    return { error: "操作失败，请稍后重试。" };
  }

  for (const path of [
    "/admin",
    "/",
    "/blog",
    "/archive",
    "/rss.xml",
    "/sitemap.xml",
    "/api/search",
  ])
    revalidatePath(path);
  revalidatePath("/blog/[slug]", "page");
  revalidatePath("/posts/[slug]", "page");
  return {};
}
