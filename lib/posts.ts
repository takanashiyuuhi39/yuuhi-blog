import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import matter from "gray-matter";
import { z } from "zod";
import { createProcessor } from "@mdx-js/mdx";
import { visit } from "unist-util-visit";

const directory = path.join(process.cwd(), "content", "posts");
const date = z.coerce
  .date()
  .transform((value) => value.toISOString().slice(0, 10));
const schema = z.object({
  title: z.string(),
  date,
  updated: date.optional(),
  category: z.string().trim().optional(),
  tags: z.array(z.string()),
  summary: z.string(),
  draft: z.boolean().optional(),
});

const parser = createProcessor();
export function readingStats(content: string) {
  let characters = 0,
    words = 0;
  // Count prose only. Ignore code, MDX expressions, URLs and formatting.
  visit(parser.parse(content), "text", (node) => {
    const text = node.value.replace(/^\[!(NOTE|TIP|WARNING)\]/i, "");
    const eastAsian =
      /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/gu;
    characters += text.match(eastAsian)?.length ?? 0;
    words +=
      text
        .replace(eastAsian, " ")
        .match(/[\p{L}\p{N}]+(?:['’-][\p{L}\p{N}]+)*/gu)?.length ?? 0;
  });
  return {
    wordCount: characters + words,
    minutes: Math.max(1, Math.ceil(characters / 350 + words / 220)),
  };
}

export async function posts() {
  const files = (await readdir(directory)).filter((n) => n.endsWith(".mdx"));
  const list = await Promise.all(
    files.map(async (name) => {
      const { data, content } = matter(
        await readFile(path.join(directory, name), "utf8"),
      );
      return {
        ...schema.parse(data),
        slug: name.slice(0, -4),
        content,
        ...readingStats(content),
      };
    }),
  );
  return list
    .filter((post) => !post.draft)
    .sort(
      (a, b) => b.date.localeCompare(a.date) || a.slug.localeCompare(b.slug),
    );
}
export type Post = Awaited<ReturnType<typeof posts>>[number];
