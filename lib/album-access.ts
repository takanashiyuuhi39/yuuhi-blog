import type { Visibility } from "@prisma/client";
import { hasAccess } from "./auth";

export async function albumVisibilities(): Promise<Visibility[]> {
  if (await hasAccess("admin")) return ["PUBLIC", "FRIENDS", "PRIVATE"];
  return (await hasAccess("friend")) ? ["PUBLIC", "FRIENDS"] : ["PUBLIC"];
}
