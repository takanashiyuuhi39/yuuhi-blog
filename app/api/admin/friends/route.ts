import { z } from "zod";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { guardWrite, respond } from "@/lib/admin-request";
import { friendSchema } from "@/lib/community";
const identity = z.strictObject({
  id: z.string().min(1).max(100),
  updatedAt: z.iso.datetime(),
});

async function mutate(request: Request) {
  const denied = await guardWrite(request);
  if (denied) return denied;
  const body = await request.json().catch(() => null);
  try {
    if (request.method === "POST") {
      const data = friendSchema.parse(body);
      await db.friendLink.create({ data });
    } else {
      const deleting = request.method === "DELETE";
      const { id, updatedAt } = identity.parse(
        deleting ? body : { id: body?.id, updatedAt: body?.updatedAt },
      );
      const where = { id, updatedAt: new Date(updatedAt) };
      const result = deleting
        ? await db.friendLink.deleteMany({ where })
        : await db.friendLink.updateMany({
            where,
            data: friendSchema.parse(body.fields),
          });
      if (!result.count)
        return respond({ error: "友链已变更，请刷新后再试。" }, 409);
    }
    revalidatePath("/friends");
    return respond({ ok: true });
  } catch (error) {
    if (error instanceof z.ZodError)
      return respond({ error: error.issues[0].message }, 400);
    return respond({ error: "无法保存，请确认友链表已创建。" }, 503);
  }
}
export { mutate as POST, mutate as PUT, mutate as DELETE };
