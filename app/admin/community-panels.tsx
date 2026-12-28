"use client";
import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowUp, ArrowDown, Trash2, Upload } from "lucide-react";
import type { FriendLink } from "@prisma/client";
import {
  audioTypes,
  type FriendFields,
  type Interaction,
  type PageQuotes,
  type Playlist,
  type Snapshot,
} from "@/lib/community";
import { defaults, groupLabels } from "@/components/mascot-lines";
import { Fold, useConfirmation, useDraftMarker } from "./shell";
import { AssetUploadButton } from "./settings/controls";
import "./community-panels.css";

async function send(url: string, method: string, body: unknown) {
  const res = await fetch("/api/admin/" + url, {
    method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = await res.json();
  if (!res.ok) throw Error(data.error || "保存失败，请重试。");
  return data;
}

const blank: FriendFields = {
  name: "",
  url: "",
  description: "",
  group: "",
  sortOrder: 0,
  avatarUrl: "",
  isVisible: true,
};
export function FriendPanel({
  ready,
  rows,
}: {
  ready: boolean;
  rows: FriendLink[];
}) {
  const ask = useConfirmation();
  const router = useRouter();
  const [current, edit] = useState<FriendLink | null>(null);
  const [draft, setDraft] = useState(blank);
  const [pending, busy] = useState(false);
  const [error, fail] = useState("");
  const [message, tell] = useState("");
  const dirty = (Object.keys(blank) as (keyof FriendFields)[]).some(
    (k) => draft[k] !== (current || blank)[k],
  );
  useDraftMarker("friends", dirty);
  function reset(row: FriendLink | null) {
    edit(row);
    fail("");
    tell("");
    if (!row) setDraft(blank);
    else {
      const { name, url, avatarUrl, description, group, sortOrder, isVisible } =
        row;
      setDraft({
        name,
        url,
        avatarUrl,
        description,
        group,
        sortOrder,
        isVisible,
      });
    }
  }
  function begin(row: FriendLink | null) {
    const accept = () => {
      reset(row);
      window.scrollTo({ top: 0 });
    };
    if (!dirty) accept();
    else
      ask({
        title: "放弃当前修改？",
        description: "未保存的友链内容会丢失。",
        action: "放弃修改",
        accept,
      });
  }
  async function save(remove?: FriendLink) {
    busy(true);
    fail("");
    tell("");
    const row = remove || current;
    try {
      const identity = row && { id: row.id, updatedAt: row.updatedAt };
      await send(
        "friends",
        remove ? "DELETE" : row ? "PUT" : "POST",
        remove ? identity : row ? { ...identity, fields: draft } : draft,
      );
      if (!remove || remove.id === current?.id) reset(null);
      tell(remove ? "已删除友链。" : "已保存友链。");
      router.refresh();
    } catch (e) {
      fail((e as Error).message);
    } finally {
      busy(false);
    }
  }
  return (
    <div className="community-panel" data-unsaved={dirty}>
      <h1 className="studio-heading">
        友链<small>Friends</small>
      </h1>
      {!ready ? (
        <p role="status">请先应用 FriendLink 迁移，现有内容不受影响。</p>
      ) : (
        <>
          <form
            className="card"
            onSubmit={(e) => {
              e.preventDefault();
              void save();
            }}
          >
            <fieldset disabled={pending} className="stack">
              <h2>{current ? "编辑友链" : "新增友链"}</h2>
              <div className="feature-grid">
                {(
                  [
                    ["name", "站名", 60],
                    ["url", "网址", 1024],
                    ["avatarUrl", "头像地址", 1024],
                    ["group", "分组", 40],
                    ["description", "简介", 240],
                  ] as const
                ).map(([key, label, max]) => (
                  <label key={key}>
                    {label}
                    <input
                      required={key === "name" || key === "url"}
                      maxLength={max}
                      value={draft[key]}
                      onChange={(e) =>
                        setDraft({ ...draft, [key]: e.target.value })
                      }
                    />
                  </label>
                ))}
                <label>
                  排序（小数值优先）
                  <input
                    type="number"
                    step="1"
                    value={draft.sortOrder}
                    onChange={(e) =>
                      setDraft({ ...draft, sortOrder: Number(e.target.value) })
                    }
                  />
                </label>
              </div>
              <label className="feature-check">
                <input
                  type="checkbox"
                  checked={draft.isVisible}
                  onChange={(e) =>
                    setDraft({ ...draft, isVisible: e.target.checked })
                  }
                />
                公开展示
              </label>
              <div className="feature-row">
                <button className="btn primary" disabled={!dirty}>
                  保存友链
                </button>
                <button
                  className="btn"
                  type="button"
                  onClick={() => begin(null)}
                >
                  {current ? "取消编辑" : "清空表单"}
                </button>
              </div>
            </fieldset>
          </form>
          {error && <p role="alert">{error}</p>}
          {message && <p role="status">{message}</p>}
          {rows.map((row) => (
            <div key={row.id} className="feature-row friend-record">
              <div>
                <strong>{row.name}</strong>
                <p>
                  {row.group} · {row.sortOrder} ·{" "}
                  {row.isVisible ? "展示中" : "已隐藏"}
                </p>
              </div>
              <button
                className="btn"
                disabled={pending}
                onClick={() => begin(row)}
              >
                编辑
              </button>
              <button
                className="icon"
                disabled={pending}
                aria-label={"删除友链 " + row.name}
                onClick={() =>
                  ask({
                    title: "删除「" + row.name + "」？",
                    description: "删除后无法恢复这条友链。",
                    action: "删除友链",
                    accept: () => void save(row),
                  })
                }
              >
                <Trash2 />
              </button>
            </div>
          ))}
        </>
      )}
    </div>
  );
}

function useFeature<T>(section: "music" | "interaction", initial: Snapshot<T>) {
  const [saved, setSaved] = useState(initial);
  const [draft, setDraft] = useState(initial.config);
  const [pending, busy] = useState(false);
  const [error, fail] = useState("");
  const [message, tell] = useState("");
  const dirty = JSON.stringify(draft) !== JSON.stringify(saved.config);
  useDraftMarker(section, dirty || pending);
  function update(patch: Partial<T>) {
    setDraft({ ...draft, ...patch });
    tell("");
    fail("");
  }
  async function save() {
    busy(true);
    fail("");
    tell("");
    try {
      const result = await send(
        "features/" + (section === "music" ? "music-playlist" : "interactions"),
        "PUT",
        { config: draft, revision: saved.revision },
      );
      if (section === "interaction" && "BroadcastChannel" in window) {
        const updates = new BroadcastChannel("yuuhi-interactions");
        updates.postMessage("refresh");
        updates.close();
      }
      setSaved(result);
      setDraft(result.config);
      tell("已保存，刷新前台即可查看。");
    } catch (e) {
      fail((e as Error).message);
    } finally {
      busy(false);
    }
  }
  return {
    draft,
    update,
    pending,
    busy,
    fail,
    dirty: dirty || pending,
    actions: (
      <>
        {initial.revision < 0 ? (
          <p role="alert">配置格式异常，已暂停保存。</p>
        ) : (
          <>
            {error && <p role="alert">{error}</p>}
            <div className="feature-row">
              <button
                className="btn primary"
                disabled={!dirty || pending}
                onClick={save}
              >
                保存{section === "music" ? "歌单" : "互动设置"}
              </button>
              <p role="status">
                {pending ? "正在处理…" : dirty ? "更改尚未保存" : message}
              </p>
            </div>
          </>
        )}
      </>
    ),
  };
}

export function InteractionPanel({
  initial,
}: {
  initial: Snapshot<Interaction>;
}) {
  const { draft, update, pending, busy, dirty, actions } = useFeature(
    "interaction",
    initial,
  );
  const [lines, setLines] = useState(initial.config.quotes.join("\n"));
  return (
    <div className="community-panel" data-unsaved={dirty}>
      <h1 className="studio-heading">
        评论与看板娘<small>Interactions</small>
      </h1>
      <fieldset className="surface-card stack" disabled={pending}>
        <h2>Twikoo 评论</h2>
        <label>
          环境 ID 或 HTTPS 地址
          <input
            value={draft.twikooEnvId}
            maxLength={512}
            onChange={(e) => update({ twikooEnvId: e.target.value })}
          />
        </label>
        <p>
          先在 Vercel 或 Cloud Run 部署
          Twikoo，再填写服务地址并启用。留空时不加载评论。
        </p>
        <div className="feature-row">
          <label className="feature-check">
            <input
              type="checkbox"
              checked={draft.commentsEnabled}
              onChange={(e) => update({ commentsEnabled: e.target.checked })}
            />
            启用文章评论
          </label>
          <label className="feature-check">
            <input
              type="checkbox"
              checked={draft.commentsApplyAbout}
              onChange={(e) => update({ commentsApplyAbout: e.target.checked })}
            />
            同时用于关于页
          </label>
        </div>
        <h2>看板娘</h2>
        <label className="feature-check">
          <input
            type="checkbox"
            checked={draft.mascotEnabled}
            onChange={(e) => update({ mascotEnabled: e.target.checked })}
          />
          启用看板娘
        </label>
        <label>
          展示模式
          <select
            value={draft.mascotMode}
            onChange={(e) =>
              update({
                mascotMode: e.target.value as Interaction["mascotMode"],
              })
            }
          >
            <option value="static">静态立绘（桌面）</option>
            <option value="live2d">Live2D（桌面）＋ 静态回退</option>
          </select>
        </label>
        {draft.mascotMode === "live2d" && (
          <>
            <label>
              模型入口
              <input
                value={draft.live2dModelUrl}
                onChange={(e) => update({ live2dModelUrl: e.target.value })}
              />
            </label>
            <div className="feature-grid">
              <label>
                加载时机
                <select
                  value={draft.live2dLoadStrategy}
                  onChange={(e) =>
                    update({
                      live2dLoadStrategy: e.target
                        .value as Interaction["live2dLoadStrategy"],
                    })
                  }
                >
                  <option value="click">点击后加载</option>
                  <option value="idle">页面空闲时加载</option>
                </select>
              </label>
              <label>
                模型大小 · {Math.round(draft.live2dScale * 100)}%
                <input
                  type="range"
                  min=".7"
                  max="1.3"
                  step=".05"
                  value={draft.live2dScale}
                  onChange={(e) =>
                    update({ live2dScale: e.target.valueAsNumber })
                  }
                />
              </label>
            </div>
            <p>
              请自行准备获授权的本地模型和运行库。小屏、减少动态效果或 WebGL
              不可用时显示下方立绘，未上传则隐藏。小屏立绘位于页脚下方。
            </p>
          </>
        )}
        <label>
          署名（可选）
          <input
            value={draft.mascotAttribution}
            maxLength={100}
            onChange={(e) => update({ mascotAttribution: e.target.value })}
          />
        </label>
        <p>请上传有权使用的透明 PNG 或 WebP，最大 5 MiB。</p>
        <div className="feature-row">
          {draft.mascotUrl && (
            <img width={76} src={draft.mascotUrl} alt="立绘预览" />
          )}
          <AssetUploadButton
            portrait
            onBusy={busy}
            label={draft.mascotUrl ? "更换立绘" : "上传立绘"}
            onUploaded={(mascotUrl) => update({ mascotUrl })}
          />
          {draft.mascotUrl && (
            <button className="btn" onClick={() => update({ mascotUrl: "" })}>
              移除立绘
            </button>
          )}
        </div>
        <label>
          通用点击语录（每行一句，最多 30 句，每句 60 字）
          <textarea
            rows={4}
            value={lines}
            onChange={(e) => {
              setLines(e.target.value);
              update({
                quotes: e.target.value
                  .split("\n")
                  .map((s) => s.trim())
                  .filter(Boolean),
              });
            }}
          />
        </label>
        <Fold title="分页面与互动语录">
          <p>
            每行一条，每组最多 20 条，每条最多 60 字。留空即恢复占位文案。
            普通点击会从当前页面和通用语录中随机抽取。
          </p>
          <div className="feature-grid page-quotes">
            {(Object.keys(groupLabels) as (keyof PageQuotes)[]).map((key) => {
              const lines = draft.pageQuotes?.[key] ?? [];
              const invalid =
                lines.length > 20 || lines.some((line) => line.length > 60);
              return (
                <label key={key}>
                  {groupLabels[key]}
                  <textarea
                    rows={4}
                    name={key}
                    aria-invalid={invalid}
                    placeholder={defaults[key].join("\n")}
                    defaultValue={initial.config.pageQuotes?.[key]?.join("\n")}
                    onChange={(event) => {
                      const lines = event.target.value
                        .split("\n")
                        .map((s) => s.trim())
                        .filter(Boolean);
                      update({
                        pageQuotes: { ...draft.pageQuotes, [key]: lines },
                      });
                    }}
                  />
                  {invalid && (
                    <small role="alert">
                      请保留至多 20 条，每条不超过 60 字。
                    </small>
                  )}
                </label>
              );
            })}
          </div>
        </Fold>
        {actions}
      </fieldset>
    </div>
  );
}

type Track = Playlist["tracks"][number];
export function MusicPanel({ initial }: { initial: Snapshot<Playlist> }) {
  const { draft, update, pending, busy, dirty, actions, fail } = useFeature(
    "music",
    initial,
  );
  const ask = useConfirmation();
  const input = useRef<HTMLInputElement>(null);
  const replacement = useRef<string | null>(null);
  const tracks = [...draft.tracks].sort((a, b) => a.sortOrder - b.sortOrder);
  function reorder(rows: Track[]) {
    update({ tracks: rows.map((t, i) => ({ ...t, sortOrder: i })) });
  }
  function patch(id: string, changes: Partial<Track>) {
    reorder(tracks.map((t) => (t.id === id ? { ...t, ...changes } : t)));
  }
  function move(i: number, delta: number) {
    const rows = tracks.slice();
    const [track] = rows.splice(i, 1);
    rows.splice(i + delta, 0, track);
    reorder(rows);
  }
  function choose(id: string | null) {
    replacement.current = id;
    input.current?.click();
  }
  async function upload(file: File) {
    busy(true);
    fail("");
    try {
      if (file.size > 20 * 1048576) throw Error("单曲不能超过 20 MiB。");
      const form = new FormData();
      // Windows may supply video/webm or audio/x-m4a for audio-only files.
      const ext = file.name
        .split(".")
        .at(-1)
        ?.toLowerCase() as keyof typeof audioTypes;
      const alias =
        !file.type ||
        file.type === "application/octet-stream" ||
        (ext === "webm" && file.type === "video/webm") ||
        (ext === "m4a" && file.type === "audio/x-m4a") ||
        (ext === "aac" && file.type === "audio/x-aac") ||
        (ext === "ogg" && file.type === "application/ogg");
      const dataFile =
        alias && Object.hasOwn(audioTypes, ext)
          ? file.slice(0, file.size, audioTypes[ext])
          : file;
      form.append("file", dataFile, file.name);
      const res = await fetch("/api/admin/upload-audio", {
        method: "POST",
        body: form,
      });
      const data = await res.json();
      if (!res.ok) throw Error(data.error || "音频上传失败。");
      if (replacement.current)
        patch(replacement.current, { audioUrl: data.url });
      else
        reorder([
          ...tracks,
          {
            id: crypto.randomUUID(),
            title: file.name.replace(/\.[^.]+$/, "").slice(0, 100),
            artist: "",
            coverUrl: "",
            audioUrl: data.url,
            enabled: true,
            sortOrder: tracks.length,
          },
        ]);
    } catch (e) {
      fail((e as Error).message);
    } finally {
      busy(false);
    }
  }
  return (
    <div className="community-panel" data-unsaved={dirty}>
      <h1 className="studio-heading">
        音乐<small>Playlist</small>
      </h1>
      <fieldset disabled={pending} className="surface-card stack">
        <div className="feature-row">
          <label className="feature-check">
            <input
              type="checkbox"
              checked={draft.enabled}
              onChange={(e) => update({ enabled: e.target.checked })}
            />
            启用播放器
          </label>
          <label className="feature-check">
            <input
              type="checkbox"
              checked={draft.collapsed}
              onChange={(e) => update({ collapsed: e.target.checked })}
            />
            默认收起
          </label>
          <label>
            播放模式
            <select
              value={draft.loop}
              onChange={(e) =>
                update({ loop: e.target.value as Playlist["loop"] })
              }
            >
              <option value="all">列表循环</option>
              <option value="one">单曲循环</option>
              <option value="off">顺序播放</option>
            </select>
          </label>
        </div>
        <p>
          仅上传自有或获授权的轻音乐、白噪音。建议 96–128 kbps MP3 / M4A /
          OGG，也支持 AAC / WebM，单曲不超过 20
          MiB。替换和删除在保存后生效，旧文件保留，需另行清理。
        </p>
        <input
          hidden
          type="file"
          ref={input}
          accept={Object.keys(audioTypes)
            .map((ext) => "." + ext)
            .join(",")}
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) void upload(file);
            e.target.value = "";
          }}
        />
        <div>
          <button
            className="btn"
            disabled={tracks.length >= 100}
            onClick={() => choose(null)}
          >
            <Upload size={15} />
            上传新曲目
          </button>
        </div>
        {tracks.map((t, i) => (
          <div key={t.id} className="track-editor stack">
            <div className="feature-row">
              <strong>{i + 1}</strong>
              <label className="feature-check">
                <input
                  type="checkbox"
                  checked={t.enabled}
                  onChange={(e) => patch(t.id, { enabled: e.target.checked })}
                />
                启用
              </label>
              <button className="btn" onClick={() => choose(t.id)}>
                更换音频
              </button>
              <button
                className="icon"
                aria-label="上移"
                disabled={!i}
                onClick={() => move(i, -1)}
              >
                <ArrowUp />
              </button>
              <button
                className="icon"
                aria-label="下移"
                disabled={i === tracks.length - 1}
                onClick={() => move(i, 1)}
              >
                <ArrowDown />
              </button>
              <button
                className="icon"
                aria-label="删除曲目"
                onClick={() =>
                  ask({
                    title: "从歌单移除「" + t.title + "」？",
                    description: "保存歌单后生效，原音频文件将保留。",
                    action: "移除曲目",
                    accept: () =>
                      reorder(tracks.filter((row) => row.id !== t.id)),
                  })
                }
              >
                <Trash2 />
              </button>
            </div>
            <div className="feature-grid">
              <label>
                歌名
                <input
                  value={t.title}
                  maxLength={100}
                  onChange={(e) => patch(t.id, { title: e.target.value })}
                />
              </label>
              <label>
                歌手
                <input
                  value={t.artist}
                  maxLength={100}
                  onChange={(e) => patch(t.id, { artist: e.target.value })}
                />
              </label>
            </div>
            <label>
              封面地址（可选）
              <input
                value={t.coverUrl}
                maxLength={1024}
                onChange={(e) => patch(t.id, { coverUrl: e.target.value })}
              />
            </label>
            <AssetUploadButton
              label="上传封面"
              onBusy={busy}
              onUploaded={(coverUrl) => patch(t.id, { coverUrl })}
            />
          </div>
        ))}
        {actions}
      </fieldset>
    </div>
  );
}
