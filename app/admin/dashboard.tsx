"use client";
import { useState, useTransition, useEffect } from "react";
import PostEditor, { type ArticleRow } from "./post-editor";
import type { Moment, Shelf, Settings, Work } from "@prisma/client";
import {
  ArrowUp,
  ArrowDown,
  Trash2,
  PenLine,
  Plus,
  Save,
  X,
  LockKeyhole,
  LockKeyholeOpen,
  Eye,
  EyeOff,
  Sparkles,
  Languages,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { ShelfSource } from "@/components/shelf-source";
import { ShelfCover } from "@/components/shelf-cover";
import { ShelfSync } from "./shelf-sync";
import { SteamSync } from "./steam-sync";
import { ShelfImport } from "./shelf-import";
import type { SyncConfig } from "@/lib/bangumi-sync";
import type { SteamSyncConfig } from "@/lib/steam-sync";
import { formatPlaytime, steamCoverUrls } from "@/lib/steam-helpers";
import { access, categories, dateText } from "@/lib/labels";
import { labels, hints, state, amount } from "@/lib/shelf";
import { momentText } from "@/lib/moment-text";
import { manage } from "@/app/actions";
import {
  useConfirmation,
  useDraftMarker,
  sections,
  type Section,
  Fold,
  useSection,
} from "./shell";

import AlbumEditor, { type Collection } from "./album-editor";
import type { friends, getFeatures } from "@/lib/community-repository";
import { FriendPanel, MusicPanel, InteractionPanel } from "./community-panels";
type Props = {
  friendData: Awaited<ReturnType<typeof friends>>;
  features: Awaited<ReturnType<typeof getFeatures>>;
  albums: Collection[];
  moments: Moment[];
  shelf: Shelf[];
  syncConfig: SyncConfig;
  steamConfig: SteamSyncConfig;
  metaReady: boolean;
  playtimeReady: boolean;
  orderReady: boolean;
  settings: Settings;
  works: Work[];
  articles: ArticleRow[];
  time: number;
};
type Row = Moment | Shelf | Work;

function options(labels: Record<string, string>) {
  return Object.entries(labels).map(([value, name]) => (
    <option key={value} value={value}>
      {name}
    </option>
  ));
}
function Images({
  optional = false,
  existing = [],
  fallback,
  multi = false,
}: {
  optional?: boolean;
  existing?: string[];
  fallback?: string;
  multi?: boolean;
}) {
  const [urls, set] = useState<string[]>([]);
  useEffect(
    () => () => urls.forEach((url) => URL.revokeObjectURL(url)),
    [urls],
  );
  return (
    <div>
      <label>
        {multi
          ? "配图（最多 4 张）"
          : existing.length
            ? "替换图片"
            : "上传图片"}
        <input
          type="file"
          name="file"
          required={!optional && !multi && !existing.length}
          accept="image/jpeg,image/png,image/webp"
          multiple={multi}
          onChange={(e) => {
            const files = Array.from(e.target.files ?? []);
            const invalid =
              files.length > 4 || files.some((f) => f.size > 5242880);
            e.target.setCustomValidity(
              invalid ? "最多 4 张，每张不超过 5 MiB" : "",
            );
            if (invalid) e.target.reportValidity();
            set(invalid ? [] : files.map((f) => URL.createObjectURL(f)));
          }}
        />
      </label>
      <small>JPG、PNG 或 WebP，每张最多 5 MiB</small>
      <div className="thumbnails">
        {existing.map((url) => (
          <label key={url}>
            {optional && !multi ? (
              <ShelfCover src={url} fallbackSrc={fallback} title="原图" />
            ) : (
              <img src={url} alt="原图" />
            )}
            {multi && (
              <>
                <input type="checkbox" name="keep" value={url} defaultChecked />{" "}
                保留
              </>
            )}
          </label>
        ))}
        {urls.map((url) => (
          <img key={url} src={url} alt="新图预览" />
        ))}
      </div>
    </div>
  );
}
function MomentFields({ m }: { m?: Moment }) {
  return (
    <>
      <label>
        动态内容
        <textarea
          maxLength={5000}
          rows={4}
          name="body"
          placeholder="可只上传图片，文字支持基础 Markdown"
          defaultValue={m?.body}
        />
      </label>
      <Images multi existing={m?.images} />
      <div className="fields">
        <label>
          可见范围
          <select name="visibility" defaultValue={m?.visibility}>
            {options(access)}
          </select>
        </label>
        <label>
          心情
          <input name="mood" maxLength={50} defaultValue={m?.mood} />
        </label>
        <label>
          地点
          <input name="place" maxLength={50} defaultValue={m?.place} />
        </label>
        <label>
          标签
          <input
            name="tags"
            maxLength={200}
            placeholder="用逗号或空格分隔"
            defaultValue={m?.tags.join(" ")}
          />
        </label>
      </div>
      <Fold title="发布与过期时间" initial={!!m}>
        <div className="fields">
          <label>
            发布时间
            <input
              type="datetime-local"
              name="publishAt"
              defaultValue={m ? dateText(m.publishAt).replace(" ", "T") : ""}
            />
          </label>
          <label>
            过期时间
            <input
              type="datetime-local"
              name="expireAt"
              defaultValue={
                m?.expireAt ? dateText(m.expireAt).replace(" ", "T") : ""
              }
            />
          </label>
        </div>
        <small>北京时间（UTC+8）。留空表示立即发布、永不过期。</small>
      </Fold>
    </>
  );
}
function ShelfFields({
  s,
  metaReady,
  orderReady,
}: {
  s?: Shelf;
  metaReady: boolean;
  orderReady: boolean;
}) {
  const [category, setCategory] = useState<Shelf["category"]>(
    s?.category ?? "ANIME",
  );
  const [unit, change] = useState(s?.progressUnit || "");
  const [fallback, creator, meta] = hints[category];
  const synced = !!s && s.source !== "manual";
  return (
    <>
      <div className="flex flex-wrap gap-4 items-center">
        {orderReady && (
          <label>
            排序值（越小越靠前）
            <input
              name="sortOrder"
              type="number"
              required
              step="1"
              min="-2147483648"
              max="2147483647"
              defaultValue={s?.sortOrder ?? 0}
            />
          </label>
        )}
        {s ? <ShelfSource s={s} /> : <span className="shelf-source">手动</span>}
        {synced && (
          <label className="sync-lock">
            <input
              name="syncLocked"
              type="checkbox"
              defaultChecked={s.syncLocked}
            />
            锁定不参与同步
          </label>
        )}
        {metaReady && (
          <>
            <input type="hidden" name="metaPresent" value="1" />
            <label className="sync-lock">
              <input
                name="isVisible"
                type="checkbox"
                defaultChecked={s ? s.isVisible : true}
              />
              前台展示
            </label>
            <label className="sync-lock">
              <input
                name="isFeatured"
                type="checkbox"
                defaultChecked={s?.isFeatured ?? false}
              />
              精选
            </label>
          </>
        )}
      </div>
      <label>
        作品名称
        <input name="title" required maxLength={100} defaultValue={s?.title} />
      </label>
      <Images
        optional
        existing={s?.cover ? [s.cover] : []}
        fallback={
          s?.source === "steam" && s.externalId
            ? steamCoverUrls(s.externalId).fallback
            : undefined
        }
      />
      <div className="fields">
        <label>
          分类
          <select
            name="category"
            value={category}
            onChange={(e) => setCategory(e.target.value as Shelf["category"])}
          >
            {options(categories)}
          </select>
        </label>
        <label>
          状态
          <select name="status" defaultValue={s ? state(s) : "watching"}>
            {options(labels(category))}
          </select>
        </label>
      </div>
      <div className="fields">
        <label>
          当前{unit || fallback}数
          <input
            type="number"
            name="progressCurrent"
            min="0"
            max="999999"
            defaultValue={s?.progressCurrent ?? ""}
          />
        </label>
        <label>
          总{unit || fallback}数
          <input
            type="number"
            name="progressTotal"
            min="1"
            max="999999"
            defaultValue={s?.progressTotal ?? ""}
          />
        </label>
        <label>
          进度单位
          <input
            name="progressUnit"
            value={unit}
            onChange={(e) => change(e.target.value)}
            placeholder={fallback}
            maxLength={10}
          />
        </label>
        <label>
          年份
          <input
            name="year"
            type="number"
            min="1000"
            max="9999"
            defaultValue={s?.year ?? ""}
          />
        </label>
        <label>
          {creator}
          <input
            name="creator"
            maxLength={100}
            defaultValue={s?.creator ?? ""}
          />
        </label>
        <label>
          补充规格
          <input
            name="meta"
            placeholder={meta}
            maxLength={100}
            defaultValue={s?.meta ?? ""}
          />
        </label>
        <label>
          完成日期
          <input
            name="completedAt"
            type="date"
            defaultValue={s?.completedAt?.toISOString().slice(0, 10)}
          />
        </label>
        <label>
          评分
          <select name="rating" defaultValue={s?.rating ?? 0}>
            {[0, 1, 2, 3, 4, 5].map((n) => (
              <option key={n} value={n}>
                {n ? "★".repeat(n) : "暂未评分"}
              </option>
            ))}
          </select>
        </label>
      </div>
      <label>
        短评
        <textarea
          required={!synced}
          maxLength={500}
          rows={3}
          name="review"
          defaultValue={s?.review}
        />
        {synced && (
          <small>
            本地手写短评在下次同步时不会被覆盖。已选评分会保留，暂未评分时才从外站补全。
          </small>
        )}
      </label>
      <label>
        网易云单曲链接 / ID（可选）
        <input
          name="neteaseInput"
          maxLength={512}
          disabled={!metaReady}
          placeholder="music.163.com/song?id=数字 或纯数字歌曲 ID"
          defaultValue={
            s?.embedProvider === "netease_song" ? (s.embedId ?? "") : ""
          }
        />
        <small>
          {metaReady
            ? "支持完整单曲链接或纯数字 ID；不支持直接粘贴 iframe。163cn.tv 短链请先在浏览器展开后再粘贴。"
            : "需先应用批次 2A 阅览迁移后才可保存试听单曲。"}
        </small>
      </label>
    </>
  );
}
function WorkFields({ w }: { w?: Work }) {
  return (
    <>
      <label>
        项目名称
        <input name="title" required maxLength={100} defaultValue={w?.title} />
      </label>
      <label>
        排序值（越小越靠前）
        <input
          name="sortOrder"
          type="number"
          required
          step="1"
          min="-2147483648"
          max="2147483647"
          defaultValue={w?.sortOrder ?? 0}
        />
      </label>
      <Images existing={w ? [w.preview] : []} />
      <label>
        简介
        <textarea
          name="summary"
          required
          maxLength={500}
          defaultValue={w?.summary}
        />
      </label>
      <label>
        技术栈
        <input
          name="stack"
          required
          maxLength={160}
          placeholder="用逗号或空格分隔"
          defaultValue={w?.stack.join(" ")}
        />
      </label>
      <label>
        预览或下载地址
        <input name="url" type="url" required defaultValue={w?.url} />
      </label>
      <label>
        GitHub 地址
        <input name="github" type="url" required defaultValue={w?.github} />
      </label>
    </>
  );
}
function description(row: Row, time: number) {
  if ("visibility" in row) {
    const status =
      +row.publishAt > time
        ? "待发布"
        : row.expireAt && +row.expireAt <= time
          ? "已过期"
          : "已发布";
    return [access[row.visibility], status, dateText(row.publishAt)].join(
      " · ",
    );
  }
  if ("category" in row) {
    const playtime = formatPlaytime(row.playtimeMinutes);
    return [
      categories[row.category],
      labels(row.category)[state(row)],
      ...(playtime ? [`游玩 ${playtime}`] : []),
      ...(amount(row) ? [amount(row)] : []),
      row.rating ? row.rating + " 星" : "未评分",
    ].join(" · ");
  }
  return row.stack.join(" / ");
}

export default function Dashboard(props: Props) {
  const active = useSection();
  const [visited, setVisited] = useState<Section[]>([active]);
  if (!visited.includes(active)) setVisited([...visited, active]);
  return (
    <div className="admin">
      {visited.map((tab) => (
        <div className="studio-panel" key={tab} hidden={active !== tab}>
          {tab === "post" ? (
            <PostEditor articles={props.articles} />
          ) : tab === "friends" ? (
            <FriendPanel {...props.friendData} />
          ) : tab === "music" ? (
            <MusicPanel initial={props.features.music} />
          ) : tab === "interaction" ? (
            <InteractionPanel initial={props.features.interaction} />
          ) : (
            <Panel {...props} tab={tab} />
          )}
        </div>
      ))}
    </div>
  );
}
function Panel({
  tab,
  albums,
  moments,
  shelf,
  syncConfig,
  steamConfig,
  metaReady,
  playtimeReady,
  orderReady,
  settings,
  works,
  time,
}: Props & {
  tab: Exclude<Section, "post" | "friends" | "music" | "interaction">;
}) {
  const router = useRouter();
  const ask = useConfirmation();
  const [dirty, setDirty] = useState(false);
  const [syncDirty, setSyncDirty] = useState(false);
  const [steamDirty, setSteamDirty] = useState(false);
  const [importDirty, setImportDirty] = useState(false);
  const [syncBusy, setSyncBusy] = useState(false);
  const [enrichingId, setEnrichingId] = useState<string | null>(null);
  const [shelfFilter, setShelfFilter] = useState<
    "all" | "visible" | "hidden" | "featured"
  >("all");
  const [sourceFilter, setSourceFilter] = useState<
    "all" | "manual" | "bangumi" | "steam" | "other"
  >("all");
  const [sortBy, setSortBy] = useState<
    "manual" | "updated" | "playtime" | "rating"
  >(orderReady ? "manual" : "updated");
  const [flagBusyId, setFlagBusyId] = useState<string | null>(null);
  useDraftMarker(tab, dirty || syncDirty || steamDirty || importDirty);
  const [edit, setEdit] = useState<Row | null>(null);
  const [open, setOpen] = useState(
    tab === "moment" || tab === "now" || tab === "code",
  );
  const [pending, start] = useTransition();
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const filteredShelf =
    tab === "shelf"
      ? shelf
          .filter((item) => {
            if (shelfFilter === "visible" && !item.isVisible) return false;
            if (shelfFilter === "hidden" && item.isVisible) return false;
            if (shelfFilter === "featured" && !item.isFeatured) return false;
            if (sourceFilter === "manual" && item.source !== "manual")
              return false;
            if (sourceFilter === "bangumi" && item.source !== "bangumi")
              return false;
            if (sourceFilter === "steam" && item.source !== "steam")
              return false;
            if (
              sourceFilter === "other" &&
              ["manual", "bangumi", "steam"].includes(item.source)
            )
              return false;
            return true;
          })
          .slice()
          .sort((a, b) => {
            if (sortBy === "manual") return 0;
            if (sortBy === "playtime") {
              return (
                (b.playtimeMinutes ?? -1) - (a.playtimeMinutes ?? -1) ||
                +b.updatedAt - +a.updatedAt
              );
            }
            if (sortBy === "rating") {
              return b.rating - a.rating || +b.updatedAt - +a.updatedAt;
            }
            return +b.updatedAt - +a.updatedAt;
          })
      : [];
  async function enrichSteam(item: Shelf) {
    if (enrichingId || pending || open || syncBusy || !playtimeReady) return;
    setEnrichingId(item.id);
    setError("");
    setMessage("");
    try {
      const response = await fetch("/api/admin/shelf/steam-enrich", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: item.id }),
      });
      const result: { detail?: { title: string }; error?: string } =
        await response.json();
      if (!response.ok) {
        setError(result.error || "拉取中文详情失败。");
        return;
      }
      setMessage(`已更新「${result.detail?.title ?? item.title}」的中文详情。`);
      start(() => router.refresh());
    } catch {
      setError("请求失败，请检查网络后重试。");
    } finally {
      setEnrichingId(null);
    }
  }
  const rows: Row[] =
    tab === "moment"
      ? moments
      : tab === "shelf"
        ? filteredShelf
        : tab === "work"
          ? works
          : [];
  const config = tab === "now" || tab === "code";
  async function toggleFlag(
    item: Shelf,
    patch: { isVisible?: boolean; isFeatured?: boolean },
  ) {
    if (flagBusyId || pending || open || syncBusy || !metaReady) return;
    setFlagBusyId(item.id);
    setError("");
    setMessage("");
    try {
      const response = await fetch("/api/admin/shelf/flags", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: item.id, ...patch }),
      });
      const result: { error?: string } = await response.json();
      if (!response.ok) {
        setError(result.error || "更新失败，请重试。");
        return;
      }
      setMessage(
        patch.isVisible !== undefined
          ? patch.isVisible
            ? "已设为前台展示。"
            : "已隐藏，前台阅览与首页不再显示。"
          : patch.isFeatured
            ? "已标记为精选。"
            : "已取消精选标记。",
      );
      start(() => router.refresh());
    } catch {
      setError("更新失败，请检查网络后重试。");
    } finally {
      setFlagBusyId(null);
    }
  }
  function reset(item: Row | null = null, show = true, force = false) {
    if (!force && dirty && !confirm("放弃尚未保存的更改？")) return;
    setDirty(false);
    setEdit(item);
    setOpen(show);
    setError("");
    setMessage("");
    if (!force) window.scrollTo({ top: 0, behavior: "instant" });
  }
  function submit(form: FormData, remove = false) {
    start(async () => {
      setError("");
      setMessage("");
      try {
        const state = await manage(form);
        if (state.error) {
          setError(state.error);
          return;
        }
        if (form.get("op") === "moveWork" || form.get("op") === "moveShelf") {
          setMessage(sections[tab] + "顺序已更新。");
          return;
        }
        if (form.get("op") === "lockShelf") {
          setMessage(
            form.get("syncLocked") === "on"
              ? "已锁定，后续同步会跳过该条目。"
              : "已解除锁定。",
          );
          return;
        }
        if (form.get("op") === "advanceShelf") {
          setMessage("进度已更新");
          return;
        }
        if (!remove || edit?.id === form.get("id")) reset(null, config, true);
        setMessage(remove ? "已删除" : sections[tab] + "已保存");
      } catch {
        setError("提交失败，请检查网络和文件大小。");
      }
    });
  }
  function remove(row: Row) {
    const data = new FormData();
    data.set(
      "op",
      tab === "moment"
        ? "removeMoment"
        : tab === "shelf"
          ? "removeShelf"
          : "removeWork",
    );
    data.set("id", row.id);
    submit(data, true);
  }
  return (
    <div data-unsaved={dirty || syncDirty}>
      {tab === "shelf" && (
        <>
          <ShelfImport
            metaReady={metaReady}
            onDirty={setImportDirty}
            onEditExisting={(id) => {
              const found = shelf.find((item) => item.id === id);
              if (found) reset(found);
            }}
          />
          <ShelfSync
            initial={syncConfig}
            metaReady={metaReady}
            blocked={pending || open}
            onDirty={setSyncDirty}
            onBusy={setSyncBusy}
          />
          <SteamSync
            initial={steamConfig}
            blocked={pending || open}
            onDirty={setSteamDirty}
            onBusy={setSyncBusy}
          />
        </>
      )}
      {tab === "album" && (
        <h1 className="studio-heading">
          相册<small>Albums</small>
        </h1>
      )}
      {message && <p role="status">{message}</p>}
      {!open && error && <p role="alert">{error}</p>}
      {tab === "album" ? (
        <AlbumEditor albums={albums} />
      ) : open ? (
        <form
          onChange={() => setDirty(true)}
          key={tab + (edit?.id || "")}
          className="card"
          onSubmit={(e) => {
            e.preventDefault();
            const data = new FormData(e.currentTarget);
            if (tab === "moment") {
              if (
                !String(data.get("body") ?? "").trim() &&
                !data.has("keep") &&
                !data
                  .getAll("file")
                  .some((file) => file instanceof File && file.size > 0)
              ) {
                setError("请填写文字或添加至少一张图片。");
                return;
              }
              for (const key of ["publishAt", "expireAt"]) {
                const date = data.get(key);
                if (date) data.set(key, date + "+08:00");
              }
            }
            submit(data);
          }}
        >
          <fieldset className="stack" disabled={pending}>
            <input type="hidden" name="op" value={tab} />
            <input type="hidden" name="id" value={edit?.id || ""} />
            <div className="flex justify-between items-center">
              <h2>
                {config
                  ? "更新"
                  : edit
                    ? "编辑"
                    : tab === "moment"
                      ? "发布"
                      : "新增"}
                {sections[tab]}
              </h2>
              {!config && (
                <button
                  className="icon"
                  aria-label="收起"
                  type="button"
                  onClick={() => reset(null, false)}
                >
                  <X />
                </button>
              )}
            </div>
            {tab === "moment" && (
              <MomentFields m={(edit as Moment) || undefined} />
            )}
            {tab === "shelf" && (
              <ShelfFields
                s={(edit as Shelf) || undefined}
                orderReady={orderReady}
                metaReady={metaReady}
              />
            )}
            {tab === "work" && <WorkFields w={(edit as Work) || undefined} />}
            {tab === "now" && (
              <label>
                首页此刻状态
                <textarea
                  name="now"
                  maxLength={90}
                  rows={3}
                  required
                  defaultValue={settings.now}
                />
              </label>
            )}
            {tab === "code" && (
              <label>
                当前访客暗号
                <input
                  name="passcode"
                  type="password"
                  autoComplete="off"
                  minLength={4}
                  maxLength={64}
                  required
                  defaultValue={settings.passcode}
                />
                <small>更换后，朋友需要输入新暗号。</small>
              </label>
            )}
            {error && <div role="alert">{error}</div>}
            <button
              className="btn primary justify-self-start"
              disabled={pending}
            >
              <Save size={16} />
              {pending
                ? "保存中…"
                : edit || config
                  ? "保存修改"
                  : tab === "moment"
                    ? "发布动态"
                    : "保存" + sections[tab]}
            </button>
          </fieldset>
        </form>
      ) : (
        <button
          className="btn primary"
          disabled={syncBusy}
          onClick={() => reset()}
        >
          <Plus size={16} />
          新增{sections[tab]}
        </button>
      )}
      {!config && tab !== "album" && (
        <div className="mt-10 stack">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2>
              {sections[tab]}记录 <small>{rows.length}</small>
            </h2>
            {tab === "shelf" && (
              <div className="admin-shelf-toolbar">
                <div
                  className="admin-shelf-filters"
                  role="group"
                  aria-label="筛选阅览状态"
                >
                  {(
                    [
                      ["all", "全部", shelf.length],
                      [
                        "visible",
                        "前台展示",
                        shelf.filter((s) => s.isVisible).length,
                      ],
                      [
                        "hidden",
                        "已隐藏",
                        shelf.filter((s) => !s.isVisible).length,
                      ],
                      [
                        "featured",
                        "精选",
                        shelf.filter((s) => s.isFeatured).length,
                      ],
                    ] as const
                  ).map(([key, label, count]) => (
                    <button
                      key={key}
                      type="button"
                      aria-pressed={shelfFilter === key}
                      onClick={() => setShelfFilter(key)}
                    >
                      {label} <small>{count}</small>
                    </button>
                  ))}
                </div>
                <div className="admin-shelf-controls">
                  <select
                    aria-label="按来源筛选"
                    value={sourceFilter}
                    onChange={(e) =>
                      setSourceFilter(e.target.value as typeof sourceFilter)
                    }
                  >
                    <option value="all">全部来源</option>
                    <option value="manual">手动</option>
                    <option value="bangumi">Bangumi</option>
                    <option value="steam">Steam</option>
                    <option value="other">其他导入</option>
                  </select>
                  <select
                    aria-label="排序方式"
                    value={sortBy}
                    onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
                  >
                    {orderReady && <option value="manual">自定义顺序</option>}
                    <option value="updated">最近更新</option>
                    <option value="playtime">游玩时长从高到低</option>
                    <option value="rating">评分从高到低</option>
                  </select>
                </div>
              </div>
            )}
          </div>
          {!rows.length && tab === "shelf" && (
            <p className="compact-empty">当前筛选下没有阅览记录。</p>
          )}
          {rows.map((row, index) => (
            <div className="card record" key={row.id}>
              <div className="min-w-0 grow">
                <p>
                  {"body" in row
                    ? momentText(row) ||
                      "图片动态 · " + row.images.length + " 张"
                    : row.title}
                </p>
                <div className="flex flex-wrap gap-x-2 gap-y-1 items-center">
                  {"category" in row && <ShelfSource s={row} />}
                  {"category" in row && !row.isVisible && (
                    <span className="admin-badge hidden">已隐藏</span>
                  )}
                  {"category" in row && row.isFeatured && (
                    <span className="admin-badge featured">精选</span>
                  )}
                  {"category" in row &&
                    row.embedProvider === "netease_song" &&
                    row.embedId && (
                      <span className="admin-badge audio">试听</span>
                    )}
                  {("preview" in row || ("category" in row && orderReady)) && (
                    <small>排序 {row.sortOrder}</small>
                  )}
                  <small>{description(row, time)}</small>
                </div>
              </div>
              {(tab === "work" ||
                (tab === "shelf" && orderReady && sortBy === "manual")) &&
                (["up", "down"] as const).map((direction) => {
                  const up = direction === "up";
                  const label = up ? "上移" : "下移";
                  return (
                    <button
                      key={direction}
                      className="icon flag-toggle"
                      disabled={
                        pending ||
                        open ||
                        syncBusy ||
                        !!flagBusyId ||
                        !!enrichingId ||
                        (up ? index === 0 : index === rows.length - 1)
                      }
                      title={label}
                      aria-label={label}
                      onClick={() => {
                        const form = new FormData();
                        form.set(
                          "op",
                          tab === "work" ? "moveWork" : "moveShelf",
                        );
                        if (tab === "shelf")
                          form.set("target", rows[index + (up ? -1 : 1)].id);
                        form.set("id", row.id);
                        form.set("direction", direction);
                        submit(form);
                      }}
                    >
                      {up ? <ArrowUp size={17} /> : <ArrowDown size={17} />}
                    </button>
                  );
                })}
              {"category" in row && (
                <>
                  <button
                    className="icon flag-toggle"
                    disabled={
                      pending ||
                      open ||
                      syncBusy ||
                      !metaReady ||
                      flagBusyId === row.id
                    }
                    aria-label={row.isVisible ? "隐藏" : "展示"}
                    aria-pressed={row.isVisible}
                    title={
                      !metaReady
                        ? "请先应用批次 2A 迁移"
                        : row.isVisible
                          ? "前台展示中，点击隐藏"
                          : "已隐藏，点击展示到前台"
                    }
                    onClick={() =>
                      void toggleFlag(row, { isVisible: !row.isVisible })
                    }
                  >
                    {row.isVisible ? <Eye size={16} /> : <EyeOff size={16} />}
                  </button>
                  <button
                    className="icon flag-toggle featured"
                    disabled={
                      pending ||
                      open ||
                      syncBusy ||
                      !metaReady ||
                      flagBusyId === row.id
                    }
                    aria-label={row.isFeatured ? "取消精选" : "设为精选"}
                    aria-pressed={row.isFeatured}
                    title={
                      !metaReady
                        ? "请先应用批次 2A 迁移"
                        : row.isFeatured
                          ? "已精选，点击取消"
                          : "标记为精选"
                    }
                    onClick={() =>
                      void toggleFlag(row, { isFeatured: !row.isFeatured })
                    }
                  >
                    <Sparkles size={16} />
                  </button>
                </>
              )}
              {"category" in row && row.source === "steam" && (
                <button
                  className="icon"
                  disabled={
                    pending ||
                    open ||
                    syncBusy ||
                    !playtimeReady ||
                    enrichingId === row.id
                  }
                  aria-label="拉取中文详情"
                  title="拉取 Steam 中文标题与简介"
                  onClick={() => void enrichSteam(row)}
                >
                  <Languages size={16} />
                </button>
              )}
              {"category" in row && row.source !== "manual" && (
                <button
                  className="icon sync-toggle"
                  disabled={pending || open || syncBusy}
                  aria-label="锁定不参与同步"
                  aria-pressed={row.syncLocked}
                  title={
                    row.syncLocked ? "已锁定，点击恢复同步" : "锁定不参与同步"
                  }
                  onClick={() => {
                    const f = new FormData();
                    f.set("op", "lockShelf");
                    f.set("id", row.id);
                    f.set("syncLocked", row.syncLocked ? "off" : "on");
                    submit(f);
                  }}
                >
                  {row.syncLocked ? (
                    <LockKeyhole size={16} />
                  ) : (
                    <LockKeyholeOpen size={16} />
                  )}
                </button>
              )}
              {"category" in row &&
                state(row) === "watching" &&
                amount(row) && (
                  <button
                    className="icon shelf-plus"
                    disabled={pending || open || syncBusy}
                    title={open ? "请先关闭编辑表单" : "进度 +1"}
                    onClick={() => {
                      const f = new FormData();
                      f.set("op", "advanceShelf");
                      f.set("id", row.id);
                      submit(f);
                    }}
                  >
                    +1
                  </button>
                )}
              <button
                className="icon"
                disabled={pending || syncBusy}
                aria-label="编辑"
                onClick={() => reset(row)}
              >
                <PenLine size={17} />
              </button>
              <button
                className="icon danger"
                disabled={pending || syncBusy}
                aria-label="删除"
                onClick={() =>
                  ask({
                    title: "删除" + sections[tab] + "记录？",
                    description: "删除后无法恢复。",
                    action: "确认删除",
                    accept: () => remove(row),
                  })
                }
              >
                <Trash2 size={17} />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
