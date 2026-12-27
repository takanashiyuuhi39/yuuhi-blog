import type { Reading } from "@/lib/site-config";
import type { Post } from "@/lib/posts";
import Link from "next/link";

export function PostMeta({ post, reading }: { post: Post; reading: Reading }) {
  return (
    <div className="post-info">
      <time dateTime={post.date}>{post.date}</time>
      {post.updated && (
        <span>
          更新于 <time dateTime={post.updated}>{post.updated}</time>
        </span>
      )}
      {reading.wordCount && (
        <span>{post.wordCount.toLocaleString("zh-CN")} 字</span>
      )}
      {reading.duration && <span>{post.minutes} 分钟阅读</span>}
    </div>
  );
}

export function PostTags({ post }: { post: Post }) {
  return (
    <div className="tags">
      {post.category && (
        <Link
          className="tag"
          href={{ pathname: "/archive", query: { category: post.category } }}
        >
          {post.category}
        </Link>
      )}
      {post.tags.map((tag) => (
        <Link
          className="tag"
          key={tag}
          href={{ pathname: "/archive", query: { tag } }}
        >
          {tag}
        </Link>
      ))}
    </div>
  );
}
