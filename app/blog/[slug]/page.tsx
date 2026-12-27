import { hasAccess } from "@/lib/auth";
import { commentsEnv } from "@/lib/community-repository";
import { TwikooComments } from "@/components/twikoo-comments";
import { posts, type Post } from "@/lib/posts";
import { Back } from "@/components/cards";
import { ArticleImage } from "@/components/interactive";
import { PostMeta, PostTags } from "@/components/post-meta";
import { CodeBlock } from "@/components/code-block";
import { ReadingGuide, type Heading } from "@/components/reading-guide";
import { getSiteConfig } from "@/lib/read-config";
import { notFound } from "next/navigation";
import { evaluate } from "@mdx-js/mdx";
import * as runtime from "react/jsx-runtime";
import highlight from "rehype-highlight";
import slugger from "rehype-slug";
import type { Root } from "hast";
import { toString } from "hast-util-to-string";
import { visit } from "unist-util-visit";
import Link from "next/link";
import { ArrowLeft, ArrowRight } from "lucide-react";
import "./article.css";

export async function generateStaticParams() {
  return (await posts()).map(({ slug }) => ({ slug }));
}
function articleMarkup(headings: Heading[]) {
  return () => (tree: Root) => {
    visit(tree, "element", (node) => {
      if (node.tagName === "h2" || node.tagName === "h3") {
        headings.push({
          id: String(node.properties.id),
          text: toString(node),
          level: Number(node.tagName.slice(1)),
        });
      }
      if (node.tagName === "pre") {
        const code = node.children[0];
        if (code?.type !== "element" || code.tagName !== "code") return;
        const classes = code.properties.className;
        node.properties.dataLanguage = Array.isArray(classes)
          ? String(
              classes.find((c) => String(c).startsWith("language-")) ?? "",
            ).slice(9)
          : "";
        node.properties.dataSource = toString(code).replace(/\n$/, "");
      }
      if (node.tagName === "blockquote") {
        const p = node.children.find(
          (el) => el.type === "element" && el.tagName === "p",
        );
        const first = p?.type === "element" ? p.children[0] : null;
        if (first?.type !== "text") return;
        const marker = first.value.match(/^\[!(NOTE|TIP|WARNING)\](?:\s+|$)/i);
        if (marker) {
          first.value = first.value.slice(marker[0].length);
          node.tagName = "aside";
          node.properties.className = ["admonition", marker[1].toLowerCase()];
          node.children.unshift({
            type: "element",
            tagName: "strong",
            properties: {},
            children: [{ type: "text", value: marker[1].toUpperCase() }],
          });
        }
      }
    });
  };
}
function notice(kind: string) {
  return function Notice({ children }: { children: React.ReactNode }) {
    return (
      <aside className={"admonition " + kind.toLowerCase()}>
        <strong>{kind}</strong>
        {children}
      </aside>
    );
  };
}
function Adjacent({ older, newer }: { older?: Post; newer?: Post }) {
  if (!older && !newer) return null;
  return (
    <div className="adjacent">
      {older && (
        <Link href={"/blog/" + older.slug}>
          <span>
            <ArrowLeft size={15} />
            上一篇
          </span>
          {older.title}
        </Link>
      )}
      {newer && (
        <Link className="next-post" href={"/blog/" + newer.slug}>
          <span>
            下一篇
            <ArrowRight size={15} />
          </span>
          {newer.title}
        </Link>
      )}
    </div>
  );
}
export default async function Article({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const [
    { slug },
    list,
    {
      config: { reading },
    },
  ] = await Promise.all([params, posts(), getSiteConfig()]);
  const index = list.findIndex((p) => p.slug === slug);
  const post = list[index];
  if (!post) notFound();
  const envId = post.draft ? "" : await commentsEnv();
  const headings: Heading[] = [];
  const { default: Content } = await evaluate(post.content, {
    ...runtime,
    rehypePlugins: [slugger, articleMarkup(headings), highlight],
  });
  const components = {
    Note: notice("Note"),
    Tip: notice("Tip"),
    Warning: notice("Warning"),
    img: ArticleImage,
    pre: (
      props: React.ComponentProps<"pre"> & {
        "data-source"?: string;
        "data-language"?: string;
      },
    ) =>
      props["data-source"] === undefined ? (
        <pre {...props} />
      ) : (
        <CodeBlock
          source={props["data-source"]}
          language={props["data-language"] ?? ""}
          threshold={reading.fold ? reading.threshold : null}
        >
          {props.children}
        </CodeBlock>
      ),
  };
  return (
    <div
      className={
        "reader-layout" +
        (reading.toc && headings.length ? " has-contents" : "")
      }
    >
      <article className="reading">
        <Back href="/blog" label="文章" />
        <h1>{post.title}</h1>
        <PostMeta post={post} reading={reading} />
        <PostTags post={post} />
        <div className="markdown prose" id="article-body">
          <Content components={components} />
        </div>
        {reading.adjacent && (
          <Adjacent older={list[index + 1]} newer={list[index - 1]} />
        )}
        {envId && (
          <TwikooComments
            envId={envId}
            path={"/blog/" + post.slug}
            showAdmin={await hasAccess("admin")}
          />
        )}
      </article>
      <ReadingGuide settings={reading} headings={headings} />
    </div>
  );
}
