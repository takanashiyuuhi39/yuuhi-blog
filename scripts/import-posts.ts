import "dotenv/config";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import matter from "gray-matter";
import { z } from "zod";
import { db } from "../lib/db";

const date = z.preprocess(
  (value) => (value instanceof Date ? value.toISOString().slice(0, 10) : value),
  z.iso.date(),
);
const schema = z.object({
  slug: z.string().regex(/^[a-z0-9-]+$/),
  title: z.string().trim().min(1),
  summary: z.string(),
  content: z.string(),
  date,
  updated: date.optional(),
  category: z.string().trim().default(""),
  tags: z.array(z.string()).default([]),
  draft: z.boolean().default(false),
});

async function main() {
  if (!process.env.DATABASE_URL) throw Error("未配置 DATABASE_URL");
  const dir = path.join(process.cwd(), "content", "posts");
  const names = (await readdir(dir)).filter((name) => name.endsWith(".mdx"));
  const data = await Promise.all(
    names.map(async (name) => {
      const { data, content } = matter(
        await readFile(path.join(dir, name), "utf8"),
      );
      return schema.parse({ ...data, slug: name.slice(0, -4), content });
    }),
  );
  const { count } = await db.post.createMany({ data, skipDuplicates: true });
  console.log(`新增 ${count} 篇，跳过 ${data.length - count} 篇。`);
}

main()
  .catch((error) => {
    console.error(
      "导入失败，请检查数据库连接、迁移状态和 MDX 元数据。",
      error.code ?? error.name,
    );
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
