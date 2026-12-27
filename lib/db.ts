import { PrismaClient } from "@prisma/client";
import { PrismaNeon } from "@prisma/adapter-neon";
import { PrismaPg } from "@prisma/adapter-pg";
const connectionString = process.env.DATABASE_URL;
const Adapter =
  connectionString && new URL(connectionString).hostname.endsWith(".neon.tech")
    ? PrismaNeon
    : PrismaPg;
const shared = globalThis as unknown as { db?: PrismaClient };
export const db = (shared.db ??= new PrismaClient({
  adapter: new Adapter({
    connectionString,
    max: 5,
    connectionTimeoutMillis: 20000,
  }),
}));
