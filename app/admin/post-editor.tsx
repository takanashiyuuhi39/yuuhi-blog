"use client";

import type { Post } from "@prisma/client";
import { useState, useTransition } from "react";
import { PenLine, Plus, Save, Trash2, X } from "lucide-react";
import { useConfirmation, useDraftMarker } from "./shell";
import { loadPost, managePost } from "./post-actions";

export type ArticleRow = Pick<
  Post,
  "id" | "title" | "slug" | "date" | "draft" | "updatedAt"
>;

export default function PostEditor({ articles }: { articles: ArticleRow[] }) {
  const ask = useConfirmation();
  const [editing, setEditing] = useState<Post | "new" | null>(null);
  const [dirty, setDirty] = useState(false);
  const [draft, setDraft] = useState(true);
  const [pending, start] = useTransition();
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  useDraftMarker("post", dirty);
  const post = editing === "new" ? null : editing;

  function open(item: Post | "new" | null) {
    if (dirty && !confirm("放弃尚未保存的文章修改？")) return;
    setEditing(item);
    setDraft(!item || item === "new" || item.draft);
    setDirty(false);
    setError("");
    setMessage("");
    window.scrollTo({ top: 0, behavior: "instant" });
  }

  function edit(id: string) {
    start(async () => {
      try {
        const article = await loadPost(id);
        if (article) open(article);
        else setError("文章不存在或登录已过期，请刷新页面。");
      } catch {
        setError("读取失败，请稍后重试。");
      }
    });
  }

  function submit(
    op: "create" | "edit" | "publish" | "unpublish" | "delete",
    item: ArticleRow | null,
    form = new FormData(),
  ) {
    form.set("op", op);
    form.set("id", item?.id ?? "");
    form.set("version", item?.updatedAt.toISOString() ?? "");
    setError("");
    setMessage("");
    start(async () => {
      try {
        const result = await managePost(form);
        if (result.error) return setError(result.error);
        setEditing(null);
        setDirty(false);
        setMessage(
          op === "delete"
            ? "文章已删除。"
            : op === "unpublish" || form.has("draft")
              ? "已保存为草稿。"
              : "文章已发布。",
        );
        window.scrollTo({ top: 0, behavior: "instant" });
      } catch {
        setError("提交失败，请检查网络和正文大小。");
      }
    });
  }

  return (
    <div data-unsaved={dirty}>
      {message && <p role="status">{message}</p>}
      {!editing && error && <p role="alert">{error}</p>}
      {editing ? (
        <form
          className="card post-editor"
          onChange={() => setDirty(true)}
          onSubmit={(e) => {
            e.preventDefault();
            submit(
              post ? "edit" : "create",
              post,
              new FormData(e.currentTarget),
            );
          }}
        >
          <fieldset className="stack" disabled={pending}>
            <div className="flex justify-between items-center">
              <h2>{post ? "编辑文章" : "新建文章"}</h2>
              <button
                type="button"
                className="icon"
                aria-label="收起"
                onClick={() => open(null)}
              >
                <X />
              </button>
            </div>
            <label>
              标题
              <input
                name="title"
                required
                maxLength={200}
                defaultValue={post?.title}
              />
            </label>
            <label>
              文章路径（slug）
              <input
                name="slug"
                required
                pattern="[a-z0-9\-]+"
                maxLength={160}
                autoCapitalize="none"
                spellCheck={false}
                placeholder="my-first-post"
                defaultValue={post?.slug}
              />
              <small>
                仅限小写字母、数字和连字符。修改后，原链接和评论路径会改变。
              </small>
            </label>
            <div className="post-dates">
              <label>
                发布日期
                <input
                  type="date"
                  name="date"
                  required
                  defaultValue={
                    post?.date ??
                    new Date().toLocaleDateString("sv-SE", {
                      timeZone: "Asia/Shanghai",
                    })
                  }
                />
              </label>
              <label>
                更新日期（选填）
                <input
                  type="date"
                  name="updated"
                  defaultValue={post?.updated ?? ""}
                />
              </label>
            </div>
            <label>
              分类
              <input
                name="category"
                maxLength={80}
                defaultValue={post?.category}
              />
            </label>
            <label>
              标签（用逗号分隔）
              <input
                name="tags"
                maxLength={500}
                defaultValue={post?.tags.join(", ")}
              />
            </label>
            <label>
              摘要
              <textarea
                name="summary"
                rows={3}
                maxLength={1000}
                defaultValue={post?.summary}
              />
            </label>
            <label>
              正文（Markdown）
              <textarea
                className="post-content"
                name="content"
                rows={20}
                maxLength={500000}
                required={!draft}
                spellCheck={false}
                defaultValue={post?.content}
              />
              <small>
                支持标题、图片、代码块和 Note、Tip、Warning 提示框。正文中的
                JavaScript 不会执行。
              </small>
            </label>
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                name="draft"
                checked={draft}
                onChange={(e) => setDraft(e.target.checked)}
              />
              草稿（仅后台可见）
            </label>
            {error && <p role="alert">{error}</p>}
            <button className="btn primary justify-self-start">
              <Save size={16} />
              {pending ? "保存中…" : draft ? "保存草稿" : "保存并发布"}
            </button>
          </fieldset>
        </form>
      ) : (
        <button
          className="btn primary"
          disabled={pending}
          onClick={() => open("new")}
        >
          <Plus size={16} />
          新建文章
        </button>
      )}
      <div className="mt-10 stack">
        <h2>
          文章记录 <small>{articles.length}</small>
        </h2>
        {articles.map((row) => (
          <div key={row.id} className="card record post-record">
            <div className="min-w-0 grow">
              <p>{row.title}</p>
              <small>
                {row.draft ? "草稿" : "已发布"} · {row.date} · {row.slug}
              </small>
            </div>
            <button
              className="btn"
              disabled={pending || !!editing}
              onClick={() => submit(row.draft ? "publish" : "unpublish", row)}
            >
              {row.draft ? "发布" : "转草稿"}
            </button>
            <button
              className="icon"
              aria-label="编辑"
              disabled={pending || !!editing}
              onClick={() => edit(row.id)}
            >
              <PenLine size={17} />
            </button>
            <button
              className="icon danger"
              aria-label="删除"
              disabled={pending || !!editing}
              onClick={() =>
                ask({
                  title: "删除文章？",
                  description: "《" + row.title + "》删除后无法恢复。",
                  action: "确认删除",
                  accept: () => submit("delete", row),
                })
              }
            >
              <Trash2 size={17} />
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
