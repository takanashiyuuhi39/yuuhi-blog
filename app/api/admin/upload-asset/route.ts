import { guardWrite, respond } from "@/lib/admin-request";
import { saveImage } from "@/lib/storage";
import { readUpload } from "@/lib/upload";

export async function POST(request: Request) {
  const denied = await guardWrite(request, false);
  if (denied) return denied;
  const file = await readUpload(request, 5 * 1048576, 6 * 1048576);
  if (file instanceof Response) return file;
  const portrait = new URL(request.url).searchParams.get("kind") === "mascot";
  if (portrait && !["image/png", "image/webp"].includes(file.type))
    return respond({ error: "立绘仅支持 PNG 或 WebP。" }, 400);
  try {
    const url = await saveImage(file, "public", portrait);
    return respond({ url });
  } catch {
    return respond(
      {
        error: portrait
          ? "请上传有效的透明 PNG 或 WebP。"
          : "无法保存图片，请使用 5 MiB 以内的 JPG、PNG 或 WebP。",
      },
      400,
    );
  }
}
