"use server";
import { moveWork } from "@/lib/work-order";
import { db } from "@/lib/db";
import { login, hasAccess } from "@/lib/auth";
import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { changeAccess, discard, saveImage, type Access } from "@/lib/storage";
import { state, legacy, states, type State } from "@/lib/shelf";
import {
  createShelf,
  moveShelf,
  shelfOrderReady,
  shelfById,
  shelfMetaReady,
  shelfSyncReady,
} from "@/lib/shelf-repository";
import { parseNeteaseSongInput } from "@/lib/shelf-embed";
import { access, categories, dateText } from "@/lib/labels";

export type Result = { error?: string; ok?: number };
export async function authenticate(
  role: "admin" | "friend",
  _: Result,
  form: FormData,
): Promise<Result> {
  if (role !== "admin" && role !== "friend") return { error: "无效操作" };
  const error = await login(role, String(form.get("password") || ""));
  if (error) return { error };
  revalidatePath("/", "layout");
  return { ok: Date.now() };
}
export async function logout(role: "admin" | "friend") {
  if (role === "admin" || role === "friend")
    (await cookies()).delete("haru-" + role);
  revalidatePath("/", "layout");
}

const required = (limit: number) => z.string().trim().min(1).max(limit);
const optional = z.string().trim().max(50);
const momentSchema = z.object({
  body: z.string().trim().max(5000).default(""),
  place: optional,
  mood: optional,
  tags: z.string().max(200),
  visibility: z.enum(Object.keys(access) as (keyof typeof access)[]),
  publishAt: z.string(),
  expireAt: z.string(),
});

const numberField = (min: number, max = 999999) =>
  z.preprocess(
    (v) => (v === "" ? null : v),
    z.coerce.number().int().min(min).max(max).nullable(),
  );
const shelfSchema = z.object({
  sortOrder: z.coerce.number().int().min(-2147483648).max(2147483647).optional(),
  title: required(100),
  category: z.enum(Object.keys(categories) as (keyof typeof categories)[]),
  status: z.enum(Object.keys(states) as State[]).default("watching"),
  progressCurrent: numberField(0),
  progressTotal: numberField(1),
  progressUnit: z.string().trim().max(10),
  year: numberField(1000, 9999),
  creator: z.string().trim().max(100),
  meta: z.string().trim().max(100),
  completedAt: z
    .union([z.iso.date(), z.literal("")])
    .transform((v) => (v ? new Date(v) : null)),
  rating: z.coerce.number().int().min(0).max(5),
  review: z.string().trim().max(500),
  syncLocked: z
    .enum(["on", "off"])
    .optional()
    .transform((v) => v === "on"),
  isVisible: z
    .enum(["on", "off"])
    .optional()
    .transform((v) => (v === undefined ? undefined : v === "on")),
  isFeatured: z
    .enum(["on", "off"])
    .optional()
    .transform((v) => (v === undefined ? undefined : v === "on")),
  neteaseInput: z.string().trim().max(512).optional().default(""),
});
class FormError extends Error {}
export async function manage(form: FormData): Promise<Result> {
  if (!(await hasAccess("admin")))
    return { error: "登录已过期，请刷新后重新登录。" };
  const data = Object.fromEntries(form);
  const id = String(data.id || "");
  const uploaded: string[] = [];
  const removed: string[] = [];
  const files = form
    .getAll("file")
    .filter((f): f is File => f instanceof File && f.size > 0);
  async function upload(file: File, access: Access) {
    try {
      const url = await saveImage(file, access);
      uploaded.push(url);
      return url;
    } catch {
      throw new FormError(
        "无法保存图片。请检查存储配置，并使用 5 MiB 以内的 JPG、PNG 或 WebP。",
      );
    }
  }
  try {
    switch (data.op) {
      case "now":
        await db.settings.update({
          where: { id: 1 },
          data: { now: required(90).parse(data.now), nowUpdated: new Date() },
        });
        break;
      case "code":
        await db.settings.update({
          where: { id: 1 },
          data: { passcode: required(64).min(4).parse(data.passcode) },
        });
        break;
      case "removeMoment":
        removed.push(...(await db.moment.delete({ where: { id } })).images);
        break;
      case "removeShelf":
        removed.push(
          (await db.shelf.delete({ where: { id }, select: { cover: true } }))
            .cover,
        );
        break;
      case "moveShelf": {
        const direction = z.enum(["up", "down"]).parse(data.direction);
        const target = z.string().min(1).parse(data.target);
        if (!(await moveShelf(id, target, direction)))
          throw new FormError("当前无法调整阅览顺序，请检查迁移状态并刷新。");
        break;
      }
      case "moveWork": {
        const direction = z.enum(["up", "down"]).parse(data.direction);
        const moved = await db.$transaction(
          (tx) => moveWork(tx, id, direction),
          { isolationLevel: "Serializable" },
        );
        if (!moved) return { error: "项目位置已变化，请刷新后重试。" };
        break;
      }
      case "removeWork":
        removed.push((await db.work.delete({ where: { id } })).preview);
        break;
      case "work": {
        const parsed = z
          .object({
            title: required(100),
            summary: required(500),
            stack: required(160),
            sortOrder: z.coerce.number().int().min(-2147483648).max(2147483647),
            url: z.url({ protocol: /^https?$/ }),
            github: z.url({ protocol: /^https?$/ }),
          })
          .parse(data);
        const old = id
          ? await db.work.findUniqueOrThrow({ where: { id } })
          : null;
        const preview = files[0]
          ? await upload(files[0], "public")
          : old?.preview;
        if (!preview) throw new FormError("请上传项目预览图。");
        if (old && old.preview !== preview) removed.push(old.preview);
        const record = {
          ...parsed,
          preview,
          stack: [...new Set(parsed.stack.split(/[，,\s]+/).filter(Boolean))],
        };
        if (id) await db.work.update({ where: { id }, data: record });
        else await db.work.create({ data: record });
        break;
      }
      case "moment": {
        const parsed = momentSchema.parse(data);
        const old = id
          ? await db.moment.findUniqueOrThrow({ where: { id } })
          : null;
        const publishAt = parsed.publishAt
          ? z.coerce.date().parse(parsed.publishAt)
          : new Date();
        const expireAt = parsed.expireAt
          ? z.coerce.date().parse(parsed.expireAt)
          : null;
        if (expireAt && expireAt <= publishAt)
          throw new FormError("过期时间需晚于发布时间。");
        const images =
          old?.images.filter((url) => form.getAll("keep").includes(url)) ?? [];
        if (files.some((file) => file.size > 5 * 1024 * 1024))
          throw new FormError("每张配图不能超过 5 MiB。");
        if (!parsed.body && !images.length && !files.length)
          throw new FormError("请填写文字或添加至少一张图片。");
        if (images.length + files.length > 4)
          throw new FormError("最多保留 4 张图片。");
        removed.push(
          ...(old?.images.filter((url) => !images.includes(url)) ?? []),
        );
        const access: Access =
          parsed.visibility === "PUBLIC" &&
          publishAt.getTime() <= Date.now() &&
          !expireAt
            ? "public"
            : "protected";
        for (const [index, url] of images.entries()) {
          const next = await changeAccess(url, access);
          if (next !== url) {
            images[index] = next;
            uploaded.push(next);
            removed.push(url);
          }
        }
        for (const file of files) images.push(await upload(file, access));
        const record = {
          ...parsed,
          images,
          publishAt,
          expireAt,
          tags: [...new Set(parsed.tags.split(/[，,\s#]+/).filter(Boolean))],
        };
        if (id) await db.moment.update({ where: { id }, data: record });
        else await db.moment.create({ data: record });
        break;
      }
      case "lockShelf": {
        const locked = z.enum(["on", "off"]).parse(data.syncLocked) === "on";
        const result = await db.shelf.updateMany({
          where: { id, source: { not: "manual" }, syncLocked: !locked },
          data: { syncLocked: locked },
        });
        if (!result.count)
          throw new FormError("锁定状态已变化，请刷新后重试。");
        break;
      }
      case "toggleShelfVisibility": {
        if (!(await shelfMetaReady()))
          throw new FormError("请先应用批次 2A 阅览迁移。");
        const nextVisible = z.enum(["on", "off"]).parse(data.isVisible) === "on";
        const result = await db.shelf.updateMany({
          where: { id },
          data: { isVisible: nextVisible },
        });
        if (!result.count) throw new FormError("找不到该阅览记录。");
        break;
      }
      case "toggleShelfFeatured": {
        if (!(await shelfMetaReady()))
          throw new FormError("请先应用批次 2A 阅览迁移。");
        const nextFeatured =
          z.enum(["on", "off"]).parse(data.isFeatured) === "on";
        const result = await db.shelf.updateMany({
          where: { id },
          data: { isFeatured: nextFeatured },
        });
        if (!result.count) throw new FormError("找不到该阅览记录。");
        break;
      }
      case "advanceShelf": {
        const row = await shelfById(id);
        if (!row) throw new FormError("找不到该阅览记录。");
        if (
          state(row) !== "watching" ||
          (row.progressCurrent == null && !row.progressTotal)
        )
          throw new FormError("当前状态无法增加进度。");
        const current = (row.progressCurrent ?? 0) + 1;
        if (
          current > 999999 ||
          (row.progressTotal && current > row.progressTotal)
        )
          throw new FormError("已达到进度上限。");
        const done = current === row.progressTotal;
        const result = await db.shelf.updateMany({
          where: {
            id,
            updatedAt: row.updatedAt,
            progressCurrent: row.progressCurrent,
          },
          data: {
            progressCurrent: current,
            ...(done
              ? {
                  status: "completed",
                  progress: "DONE",
                  completedAt: new Date(dateText(new Date()).slice(0, 10)),
                }
              : {}),
          },
        });
        if (!result.count) throw new FormError("记录已更新，请刷新后重试。");
        break;
      }
      case "shelf": {
        const parsed = shelfSchema.parse(data);
        const embed = parseNeteaseSongInput(parsed.neteaseInput);
        if (!embed.ok) throw new FormError(embed.error);
        if (parsed.progressTotal) {
          if ((parsed.progressCurrent ?? 0) > parsed.progressTotal)
            throw new FormError("当前进度不能超过总进度。");
          if (parsed.status === "completed")
            parsed.progressCurrent = parsed.progressTotal;
          if (
            parsed.status === "watching" &&
            parsed.progressCurrent === parsed.progressTotal
          ) {
            parsed.status = "completed";
            parsed.completedAt ??= new Date(dateText(new Date()).slice(0, 10));
          }
        }
        const [old, hasSync, hasMeta, hasOrder] = await Promise.all([
          id ? shelfById(id) : Promise.resolve(null),
          shelfSyncReady(),
          shelfMetaReady(),
          shelfOrderReady(),
        ]);
        if (id && !old) throw new FormError("找不到该阅览记录。");
        if (parsed.category === "GAME" && !hasSync)
          throw new FormError("请先应用阅览同步迁移，再保存游戏条目。");
        if (
          !hasMeta &&
          (embed.embedProvider !== null ||
            parsed.isVisible === false ||
            parsed.isFeatured === true)
        ) {
          throw new FormError(
            "当前数据库尚未应用批次 2A 阅览迁移，暂不支持隐藏、精选或试听嵌入。",
          );
        }
        if (!old || old.source === "manual") {
          if (!parsed.review) throw new FormError("请填写短评。");
        }
        if (files.length > 1) throw new FormError("请仅选择一张封面。");
        const cover = files[0]
          ? await upload(files[0], "public")
          : old?.cover || "";
        if (old && old.cover !== cover) removed.push(old.cover);
        const {
          sortOrder,
          neteaseInput: _neteaseInput,
          isVisible: _isVisible,
          isFeatured: _isFeatured,
          ...baseFields
        } = parsed;
        const record = {
          ...baseFields,
          ...(hasOrder && sortOrder !== undefined ? { sortOrder } : {}),
          progress: legacy[parsed.status],
          cover,
          syncLocked:
            old && old.source !== "manual" ? parsed.syncLocked : undefined,
          ...(hasMeta
            ? {
                isVisible:
                  parsed.isVisible ?? (form.has("metaPresent") ? false : old?.isVisible ?? true),
                isFeatured:
                  parsed.isFeatured ?? (form.has("metaPresent") ? false : old?.isFeatured ?? false),
                embedProvider: embed.embedProvider,
                embedId: embed.embedId,
              }
            : {}),
        };
        if (id)
          await db.shelf.update({
            where: { id },
            data: record,
            select: { id: true },
          });
        else await createShelf(record);
        break;
      }
      default:
        return { error: "未知操作" };
    }
  } catch (e) {
    await discard(uploaded);
    if (e instanceof FormError) return { error: e.message };
    if (e instanceof z.ZodError)
      return { error: "请检查必填项、格式和字数限制。" };
    console.error("更新失败", e instanceof Error ? e.name : "UnknownError");
    return { error: "保存失败，请刷新后重试。" };
  }
  const cleaned = await discard(removed.filter(Boolean));
  if (["work", "moveWork", "removeWork"].includes(String(data.op))) {
    revalidatePath("/works");
    revalidatePath("/admin");
    revalidatePath("/");
    revalidatePath("/works/[id]", "page");
  } else if (["shelf", "moveShelf", "removeShelf"].includes(String(data.op))) {
    revalidatePath("/");
    revalidatePath("/shelf");
    revalidatePath("/shelf/[id]", "page");
    revalidatePath("/admin");
    revalidatePath("/sitemap.xml");
  } else revalidatePath("/", "layout");
  if (!cleaned)
    return {
      error:
        "记录已更新，但部分旧图片未删除，原链接可能仍可访问。请检查存储权限及服务器日志。",
    };
  return { ok: Date.now() };
}
