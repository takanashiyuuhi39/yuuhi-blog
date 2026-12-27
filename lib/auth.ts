import { cookies, headers } from "next/headers";
import { createHmac, timingSafeEqual } from "node:crypto";
import type { Prisma } from "@prisma/client";
import { db } from "./db";

type Role = "admin" | "friend";
function sign(value: string) {
  const secret = process.env.SESSION_SECRET;
  if (!secret || secret.length < 32) throw Error("SESSION_SECRET 至少 32 位");
  return createHmac("sha256", secret).update(value).digest("hex");
}
function equal(a: string, b: string) {
  return timingSafeEqual(Buffer.from(sign(a)), Buffer.from(sign(b)));
}
async function credential(role: Role) {
  return role === "admin"
    ? process.env.ADMIN_PASSWORD
    : (
        await db.settings.findUniqueOrThrow({
          where: { id: 1 },
          select: { passcode: true },
        })
      ).passcode;
}
function token(role: Role, expiration: number, key: string) {
  return expiration + "." + sign(JSON.stringify([role, expiration, key]));
}
export async function hasAccess(role: Role) {
  const value = (await cookies()).get("haru-" + role)?.value;
  if (!value) return false;
  const until = Number(value.split(".")[0]);
  if (!Number.isFinite(until) || Date.now() >= until) return false;
  const key = await credential(role);
  return !!key && equal(value, token(role, until, key));
}
export async function login(role: Role, input: string) {
  const addr =
    (await headers()).get("x-forwarded-for")?.split(",").at(-1)?.trim() ||
    "local";
  const key = sign(role + "-" + addr);
  const now = new Date();
  await db.loginLimit.deleteMany({ where: { until: { lte: now } } });
  const limit = await db.loginLimit.upsert({
    where: { key },
    update: { attempts: { increment: 1 } },
    create: { key, until: new Date(+now + 5 * 60000) },
  });
  if (limit.attempts > 10) return "尝试次数过多，请稍后再试。";
  const password = await credential(role);
  if (!password || !equal(input, password))
    return role === "admin" ? "管理员密码不正确。" : "暗号不正确，请再试一次。";
  await db.loginLimit.deleteMany({ where: { key } });
  const maxAge = role === "admin" ? 43200 : 2592000;
  (await cookies()).set(
    "haru-" + role,
    token(role, Date.now() + maxAge * 1000, password),
    {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge,
    },
  );
  return "";
}
export async function visible(
  publicOnly = false,
): Promise<Prisma.MomentWhereInput> {
  const now = new Date();
  const visibility: Prisma.MomentWhereInput["visibility"] = publicOnly
    ? "PUBLIC"
    : (await hasAccess("admin"))
      ? undefined
      : (await hasAccess("friend"))
        ? { in: ["PUBLIC", "FRIENDS"] }
        : "PUBLIC";
  return {
    visibility,
    publishAt: { lte: now },
    OR: [{ expireAt: null }, { expireAt: { gt: now } }],
  };
}
