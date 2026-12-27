import type { Post as Row } from "@prisma/client";
import { createProcessor } from "@mdx-js/mdx";
import type { Processor } from "unified";
import { visit } from "unist-util-visit";
import { db } from "./db";

const parser = createProcessor();
const markdown = createProcessor({ format: "md" });

// Parse as data only. Plain Markdown can contain unmatched braces or angle brackets.
function parseArticle(content: string) {
  try {
    return parser.parse(content);
  } catch {
    return markdown.parse(content);
  }
}

// react-markdown converts this tree to HTML elements without compiling database
// content to JavaScript. Only the three built-in notices get custom markup.
export function articleParser(this: Processor) {
  this.parser = (content) => {
    const tree = parseArticle(content);
    visit(tree, (node) => {
      if (
        node.type !== "mdxJsxFlowElement" &&
        node.type !== "mdxJsxTextElement"
      )
        return;
      if (!node.name || !["Note", "Tip", "Warning"].includes(node.name)) return;
      node.data = {
        hName: node.type === "mdxJsxFlowElement" ? "aside" : "span",
        hProperties: { dataNotice: node.name },
      };
    });
    return tree;
  };
}

export function readingStats(content: string) {
  let characters = 0,
    words = 0;
  // Count prose only. Ignore code, MDX expressions, URLs and formatting.
  visit(parseArticle(content), "text", (node) => {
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

export const postOrder = [{ date: "desc" }, { slug: "asc" }] as const;
function toPost(row: Row) {
  return {
    ...row,
    updated: row.updated ?? undefined,
    ...readingStats(row.content),
  };
}
export type Post = ReturnType<typeof toPost>;

const published = { where: { draft: false }, orderBy: [...postOrder] };

export function postIndex() {
  return db.post.findMany({ ...published, omit: { content: true } });
}

export function publishedRows() {
  return db.post.findMany(published);
}

export async function posts() {
  return (await publishedRows()).map(toPost);
}

export async function getPostBySlug(slug: string) {
  const row = await db.post.findUnique({ where: { slug, draft: false } });
  return row ? toPost(row) : null;
}

export function postNavigation() {
  return db.post.findMany({
    ...published,
    select: { slug: true, title: true },
  });
}
