"use client";
import { albumPath, albumSlug } from "@/lib/album-path";
import { Fold, useConfirmation, useDraftMarker } from "./shell";
import { useState } from "react";
import type { Album, Photo } from "@prisma/client";
import { access } from "@/lib/labels";
import { albumAction } from "./album-actions";

export type Collection = Album & { photos: Photo[] };
export default function AlbumEditor({ albums }: { albums: Collection[] }) {
  const ask = useConfirmation();
  const [selected, select] = useState("");
  const album = albums.find((a) => a.id === selected);
  const [changed, mark] = useState<string[]>([]);
  function touch(key: string) {
    mark((list) => (list.includes(key) ? list : [...list, key]));
  }
  const [busy, setBusy] = useState(false);
  useDraftMarker("album", changed.length > 0);
  const [message, setMessage] = useState("");
  async function send(op: string, data = new FormData(), photo = "") {
    if (busy) return;
    data.set("id", selected);
    data.set("op", op);
    data.set("photo", photo);
    setBusy(true);
    try {
      const result = await albumAction(data);
      if (result.id !== undefined) {
        select(result.id);
        if (op === "deleteAlbum") mark([]);
        else if (["save", "link", "edit", "remove"].includes(op))
          mark((prev) => prev.filter((k) => k !== (photo || op)));
      }
      setMessage(result.error || "已保存");
    } catch {
      setMessage("请求失败，请刷新核对。");
    } finally {
      setBusy(false);
    }
  }
  async function upload(files: File[]) {
    if (busy || !files.length) return;
    setBusy(true);
    let done = 0;
    try {
      for (const file of files) {
        setMessage("上传中　" + done + " / " + files.length + "　" + file.name);
        if (file.size > 16 * 1024 * 1024)
          throw Error(file.name + " 超过 16 MiB");
        const data = new FormData();
        data.set("op", "upload");
        data.set("file", file);
        data.set("id", selected);
        const result = await albumAction(data);
        if (result.error) throw Error(file.name + " " + result.error);
        done++;
      }
      setMessage("上传完成　" + done + " / " + files.length);
    } catch (e) {
      setMessage(
        "已上传 " +
          done +
          " 张，已暂停。" +
          (e instanceof Error ? e.message : "请刷新检查"),
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <fieldset
      data-unsaved={changed.length > 0 || busy}
      disabled={busy}
      className="stack album-edit"
    >
      <label>
        管理相册
        <select
          value={selected}
          onChange={(e) => {
            if (changed.length && !confirm("放弃尚未保存的相册更改？")) return;
            mark([]);
            select(e.target.value);
            setMessage("");
          }}
        >
          <option value="">新建相册</option>
          {albums.map((a) => (
            <option key={a.id} value={a.id}>
              {a.title} · {access[a.visibility]} · {a.photos.length} 张
            </option>
          ))}
        </select>
      </label>
      <form
        key={selected}
        onChange={() => touch("save")}
        className="card stack"
        onSubmit={(e) => {
          e.preventDefault();
          send("save", new FormData(e.currentTarget));
        }}
      >
        <div className="fields">
          {(
            [
              ["title", "标题"],
              ["slug", "路径标识"],
              ["category", "分类"],
              ["location", "地点"],
              ["takenAt", "拍摄日期或范围"],
              ["sortOrder", "排序值（小的在前）"],
            ] as const
          ).map(([key, label]) => (
            <label key={key}>
              {label}
              <input
                name={key}
                maxLength={key === "slug" ? 100 : undefined}
                onChange={
                  key === "slug"
                    ? (e) => {
                        const el = e.currentTarget;
                        el.setCustomValidity(
                          !el.value || albumSlug.test(el.value)
                            ? ""
                            : "路径仅允许文字、数字、下划线和连字符。",
                        );
                      }
                    : undefined
                }
                required={key === "title"}
                type={key === "sortOrder" ? "number" : "text"}
                placeholder={key === "slug" ? "留空按标题生成" : undefined}
                defaultValue={album?.[key] ?? (key === "sortOrder" ? 0 : "")}
              />
            </label>
          ))}
        </div>
        <label>
          描述
          <textarea
            name="description"
            defaultValue={album?.description || ""}
          />
        </label>
        <label>
          可见性
          <select
            name="visibility"
            defaultValue={album?.visibility || "PUBLIC"}
          >
            {Object.entries(access).map(([v, l]) => (
              <option key={v} value={v}>
                {l}
              </option>
            ))}
          </select>
        </label>
        <div className="flex flex-wrap gap-3">
          <button className="btn primary">
            {album ? "保存相册" : "创建相册"}
          </button>
          {album && (
            <button
              type="button"
              className="btn"
              onClick={() =>
                ask({
                  title: "删除相册？",
                  description:
                    "「" +
                    album.title +
                    "」和其中的全部照片将被删除，无法恢复。",
                  action: "删除相册",
                  accept: () => send("deleteAlbum"),
                })
              }
            >
              删除相册
            </button>
          )}
        </div>
      </form>
      {album && (
        <>
          <a
            className="more"
            target="_blank"
            rel="noreferrer"
            href={albumPath(album.slug)}
          >
            {album.visibility === "PRIVATE" ? "私密预览" : "查看相册"} ↗
          </a>
          <label
            className="album-drop"
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              upload(Array.from(e.dataTransfer.files));
            }}
          >
            拖入或选择多张照片 · 每张最多 16 MiB
            <input
              type="file"
              multiple
              accept="image/jpeg,image/png,image/webp,image/gif,image/svg+xml"
              onChange={(e) => {
                upload(Array.from(e.target.files || []));
                e.target.value = "";
              }}
            />
          </label>
          <form
            onChange={() => touch("link")}
            className="stack"
            onSubmit={(e) => {
              e.preventDefault();
              send("link", new FormData(e.currentTarget));
            }}
          >
            <label>
              外链图片（原站链接仍可公开访问）
              <input type="url" name="url" required placeholder="https://" />
            </label>
            <button className="btn">添加外链</button>
          </form>
          {album.coverUrl && (
            <button className="btn" onClick={() => send("resetCover")}>
              恢复首图封面
            </button>
          )}
        </>
      )}
      <p role="status" aria-live="polite">
        {message}
      </p>
      {album?.photos.map((p, i) => (
        <form
          key={p.id}
          onChange={() => touch(p.id)}
          className="card stack"
          onSubmit={(e) => {
            e.preventDefault();
            send("edit", new FormData(e.currentTarget), p.id);
          }}
        >
          <img
            src={p.thumbUrl}
            alt={"照片 " + (i + 1)}
            loading="lazy"
            className="max-h-48 rounded-xl"
          />
          <Fold title={"照片 " + (i + 1) + " · " + (p.caption || "编辑照片")}>
            <div className="fields">
              <label>
                图注
                <input name="caption" defaultValue={p.caption || ""} />
              </label>
              <label>
                拍摄参数
                <input name="shotInfo" defaultValue={p.shotInfo || ""} />
              </label>
            </div>
            <div className="flex flex-wrap gap-2">
              <button className="btn primary">保存照片</button>
              {Object.entries({
                cover: (
                  album.coverUrl ? album.coverUrl === p.thumbUrl : i === 0
                )
                  ? "当前封面"
                  : "设为封面",
                up: "上移",
                down: "下移",
                remove: "删除照片",
              }).map(([op, label]) => (
                <button
                  key={op}
                  type="button"
                  className="btn"
                  disabled={
                    label === "当前封面" ||
                    (op === "up" && !i) ||
                    (op === "down" && i === album.photos.length - 1)
                  }
                  onClick={() =>
                    op === "remove"
                      ? ask({
                          title: "删除照片？",
                          description:
                            "第 " + (i + 1) + " 张照片将被删除，无法恢复。",
                          action: "删除照片",
                          accept: () => send(op, undefined, p.id),
                        })
                      : send(op, undefined, p.id)
                  }
                >
                  {label}
                </button>
              ))}
            </div>
          </Fold>
        </form>
      ))}
    </fieldset>
  );
}
