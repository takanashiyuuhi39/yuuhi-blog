"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Search, Plus, ArrowLeft } from "lucide-react";
import type { Category } from "@prisma/client";
import type { ImportCandidate, ImportProvider } from "@/lib/shelf-import";
import { categories } from "@/lib/labels";
import { labels, states, type State } from "@/lib/shelf";
import { Fold } from "./shell";

const providerLabels: Record<ImportProvider, string> = {
  auto: "自动识别",
  bangumi: "Bangumi",
  tmdb: "TMDB 影视",
  bilibili: "B站",
  link: "仅保留外链",
};

const sourceNames: Record<string, string> = {
  manual: "手动",
  bangumi: "Bangumi",
  tmdb: "TMDB",
  bilibili: "哔哩哔哩",
  douban_import: "豆瓣",
  weread: "微信读书",
  dllibrary: "DLlibrary",
  kugou: "酷狗",
};

export function ShelfImport({
  metaReady,
  onEditExisting,
  onDirty,
}: {
  metaReady: boolean;
  onEditExisting: (id: string) => void;
  onDirty: (dirty: boolean) => void;
}) {
  const router = useRouter();
  const [provider, setProvider] = useState<ImportProvider>("auto");
  const [query, setQuery] = useState("");
  const [searching, setSearching] = useState(false);
  const [saving, setSaving] = useState(false);
  const [hint, setHint] = useState("");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [candidates, setCandidates] = useState<ImportCandidate[]>([]);
  const [retainedExternalUrl, setRetainedExternalUrl] = useState("");
  const [selected, setSelected] = useState<ImportCandidate | null>(null);
  const [, start] = useTransition();

  // Confirm form fields
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState<Category>("ANIME");
  const [status, setStatus] = useState<State>("planned");
  const [progressCurrent, setProgressCurrent] = useState("");
  const [progressTotal, setProgressTotal] = useState("");
  const [progressUnit, setProgressUnit] = useState("");
  const [year, setYear] = useState("");
  const [creator, setCreator] = useState("");
  const [meta, setMeta] = useState("");
  const [rating, setRating] = useState(0);
  const [review, setReview] = useState("");
  const [externalUrl, setExternalUrl] = useState("");
  const [coverUrl, setCoverUrl] = useState("");
  const [transferCover, setTransferCover] = useState(true);
  const [isVisible, setIsVisible] = useState(true);
  const [isFeatured, setIsFeatured] = useState(false);
  const [neteaseInput, setNeteaseInput] = useState("");

  function openConfirm(item: ImportCandidate) {
    setSelected(item);
    setTitle(item.title);
    setCategory(item.category);
    setStatus("planned");
    setProgressCurrent("");
    setProgressTotal(item.progressTotal ? String(item.progressTotal) : "");
    setProgressUnit(item.progressUnit ?? "");
    setYear(item.year ? String(item.year) : "");
    setCreator(item.creator ?? "");
    setMeta(item.meta ?? "");
    setRating(0);
    setReview("");
    setExternalUrl(retainedExternalUrl || item.externalUrl || "");
    setCoverUrl(item.cover ?? "");
    setTransferCover(Boolean(item.cover));
    setIsVisible(true);
    setIsFeatured(false);
    setNeteaseInput("");
    setError("");
    setMessage("");
    onDirty(true);
  }

  function closeConfirm() {
    setSelected(null);
    onDirty(false);
  }

  async function runSearch(e?: React.FormEvent, overrideProvider?: ImportProvider) {
    e?.preventDefault();
    const q = query.trim();
    if (!q || searching) return;
    setSearching(true);
    setError("");
    setMessage("");
    setHint("");
    setSelected(null);
    onDirty(false);
    try {
      const res = await fetch("/api/admin/shelf/import/search", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ provider: overrideProvider ?? provider, query: q }),
      });
      const data: {
        candidates?: ImportCandidate[];
        hint?: string;
        detectedExternalUrl?: string;
        error?: string;
      } = await res.json();
      if (!res.ok) {
        setError(data.error || "解析失败，请稍后重试。");
        setCandidates([]);
        return;
      }
      setCandidates(data.candidates ?? []);
      if (data.detectedExternalUrl !== undefined) {
        setRetainedExternalUrl(data.detectedExternalUrl);
      }
      if (data.hint) setHint(data.hint);
      if (!data.candidates?.length && !data.hint) {
        setHint("未找到匹配条目，可尝试切换来源或缩短关键词。");
      }
    } catch {
      setError("请求失败，请检查网络后重试。");
    } finally {
      setSearching(false);
    }
  }

  async function commitImport(e: React.FormEvent) {
    e.preventDefault();
    if (!selected || saving) return;
    setSaving(true);
    setError("");
    setMessage("");
    try {
      const res = await fetch("/api/admin/shelf/import/commit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          source: selected.source,
          externalId: selected.externalId,
          externalUrl,
          title,
          category,
          status,
          progressCurrent: progressCurrent === "" ? null : Number(progressCurrent),
          progressTotal: progressTotal === "" ? null : Number(progressTotal),
          progressUnit,
          year: year === "" ? null : Number(year),
          creator,
          meta,
          rating,
          review,
          coverUrl,
          transferCover,
          isVisible,
          isFeatured,
          neteaseInput,
        }),
      });
      const data: {
        created?: { id: string; title: string };
        warning?: string;
        duplicateId?: string;
        error?: string;
      } = await res.json();
      if (!res.ok) {
        setError(data.error || "导入失败，请检查输入。");
        if (data.duplicateId) {
          setSelected({ ...selected, duplicateId: data.duplicateId });
        }
        return;
      }
      setSelected(null);
      setCandidates([]);
      setQuery("");
      setRetainedExternalUrl("");
      onDirty(false);
      setMessage(
        `已导入「${data.created?.title ?? title}」${data.warning ? `（${data.warning}）` : ""}`,
      );
      start(() => router.refresh());
    } catch {
      setError("提交失败，请检查网络后重试。");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="card shelf-sync">
      <Fold title="单条导入（粘贴链接 / 搜索作品名）">
        <div className="stack">
          <div className="admin-shelf-filters" role="group" aria-label="导入来源">
            {(Object.keys(providerLabels) as ImportProvider[]).map((key) => (
              <button
                key={key}
                type="button"
                aria-pressed={provider === key}
                onClick={() => setProvider(key)}
              >
                {providerLabels[key]}
              </button>
            ))}
          </div>
          <form className="import-search-row" onSubmit={(e) => void runSearch(e)}>
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              maxLength={500}
              placeholder="粘贴 Bangumi / B站 / 豆瓣 / 微信读书链接，或输入作品名搜索"
            />
            <button
              className="btn secondary"
              disabled={searching || !query.trim()}
            >
              <Search size={15} />
              {searching ? "检索中…" : "解析 / 搜索"}
            </button>
          </form>
          {retainedExternalUrl && !selected && (
            <small>
              已保留外链：{retainedExternalUrl}{" "}
              <button
                type="button"
                className="link-inline"
                onClick={() => {
                  setRetainedExternalUrl("");
                }}
              >
                清除
              </button>
            </small>
          )}
          {hint && (
            <div className="import-hint">
              <p>{hint}</p>
              <div className="flex flex-wrap gap-2 mt-2">
                <button
                  type="button"
                  className="btn secondary"
                  onClick={() => {
                    setProvider("tmdb");
                    void runSearch(undefined, "tmdb");
                  }}
                >
                  用 TMDB 搜索
                </button>
                <button
                  type="button"
                  className="btn secondary"
                  onClick={() => {
                    setProvider("bangumi");
                    void runSearch(undefined, "bangumi");
                  }}
                >
                  用 Bangumi 搜索
                </button>
              </div>
            </div>
          )}
          {error && <p role="alert">{error}</p>}
          {message && <p role="status">{message}</p>}

          {!selected && candidates.length > 0 && (
            <div className="import-results">
              {candidates.map((item) => (
                <div
                  key={`${item.source}:${item.externalId ?? item.title}`}
                  className="import-candidate"
                >
                  {item.cover ? (
                    <img
                      src={item.cover}
                      alt={item.title}
                      referrerPolicy="no-referrer"
                    />
                  ) : (
                    <span className="import-no-cover">无图</span>
                  )}
                  <div className="min-w-0 grow">
                    <strong>{item.title}</strong>
                    <div className="flex flex-wrap gap-2 items-center mt-1">
                      <span className="admin-badge audio">
                        {sourceNames[item.source] ?? item.source}
                      </span>
                      <small>
                        {[
                          categories[item.category],
                          item.year,
                          item.meta,
                          item.progressTotal
                            ? `${item.progressTotal}${item.progressUnit ?? ""}`
                            : "",
                        ]
                          .filter(Boolean)
                          .join(" · ")}
                      </small>
                    </div>
                    {item.originalTitle && (
                      <small className="block opacity-75">
                        {item.originalTitle}
                      </small>
                    )}
                    {item.overview && (
                      <p className="import-overview">{item.overview}</p>
                    )}
                  </div>
                  {item.duplicateId ? (
                    <button
                      type="button"
                      className="btn secondary"
                      onClick={() => onEditExisting(item.duplicateId!)}
                    >
                      已存在 · 编辑
                    </button>
                  ) : (
                    <button
                      type="button"
                      className="btn primary"
                      onClick={() => openConfirm(item)}
                    >
                      <Plus size={15} />
                      选择导入
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}

          {selected && (
            <form className="import-confirm stack" onSubmit={(e) => void commitImport(e)}>
              <div className="flex items-center justify-between gap-2">
                <h3>确认导入：{selected.title}</h3>
                <button
                  type="button"
                  className="more"
                  onClick={closeConfirm}
                >
                  <ArrowLeft size={14} />
                  返回候选
                </button>
              </div>
              {selected.duplicateId && (
                <p role="alert">
                  该条目已存在于阅览库中。{" "}
                  <button
                    type="button"
                    className="link-inline"
                    onClick={() => {
                      const id = selected.duplicateId!;
                      closeConfirm();
                      onEditExisting(id);
                    }}
                  >
                    直接编辑原条目
                  </button>
                </p>
              )}
              <div className="fields">
                <label>
                  作品名称
                  <input
                    required
                    maxLength={100}
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                  />
                </label>
                <label>
                  分类
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value as Category)}
                  >
                    {Object.entries(categories).map(([v, n]) => (
                      <option key={v} value={v}>
                        {n}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  状态
                  <select
                    value={status}
                    onChange={(e) => setStatus(e.target.value as State)}
                  >
                    {Object.entries(labels(category)).map(([v, n]) => (
                      <option key={v} value={v}>
                        {n}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  评分
                  <select
                    value={rating}
                    onChange={(e) => setRating(Number(e.target.value))}
                  >
                    {[0, 1, 2, 3, 4, 5].map((n) => (
                      <option key={n} value={n}>
                        {n ? "★".repeat(n) : "暂未评分"}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  当前进度
                  <input
                    type="number"
                    min="0"
                    max="999999"
                    value={progressCurrent}
                    onChange={(e) => setProgressCurrent(e.target.value)}
                  />
                </label>
                <label>
                  总进度
                  <input
                    type="number"
                    min="1"
                    max="999999"
                    value={progressTotal}
                    onChange={(e) => setProgressTotal(e.target.value)}
                  />
                </label>
                <label>
                  进度单位
                  <input
                    maxLength={10}
                    value={progressUnit}
                    onChange={(e) => setProgressUnit(e.target.value)}
                  />
                </label>
                <label>
                  年份
                  <input
                    type="number"
                    min="1000"
                    max="9999"
                    value={year}
                    onChange={(e) => setYear(e.target.value)}
                  />
                </label>
                <label>
                  作者 / 导演 / 制作方
                  <input
                    maxLength={100}
                    value={creator}
                    onChange={(e) => setCreator(e.target.value)}
                  />
                </label>
                <label>
                  补充规格
                  <input
                    maxLength={100}
                    value={meta}
                    onChange={(e) => setMeta(e.target.value)}
                  />
                </label>
              </div>
              <label>
                外部链接（可留空）
                <input
                  maxLength={1024}
                  value={externalUrl}
                  onChange={(e) => setExternalUrl(e.target.value)}
                />
              </label>
              <label>
                封面 URL（可留空）
                <input
                  maxLength={2048}
                  value={coverUrl}
                  onChange={(e) => setCoverUrl(e.target.value)}
                />
              </label>
              <div className="sync-types">
                <label>
                  <input
                    type="checkbox"
                    checked={transferCover}
                    disabled={!coverUrl.trim()}
                    onChange={(e) => setTransferCover(e.target.checked)}
                  />
                  转存单张封面到本地 / GCS（防 SSRF + WebP 压缩）
                </label>
                {metaReady && (
                  <>
                    <label>
                      <input
                        type="checkbox"
                        checked={isVisible}
                        onChange={(e) => setIsVisible(e.target.checked)}
                      />
                      前台展示
                    </label>
                    <label>
                      <input
                        type="checkbox"
                        checked={isFeatured}
                        onChange={(e) => setIsFeatured(e.target.checked)}
                      />
                      精选
                    </label>
                  </>
                )}
              </div>
              <label>
                短评（可选）
                <textarea
                  rows={2}
                  maxLength={500}
                  value={review}
                  onChange={(e) => setReview(e.target.value)}
                />
              </label>
              {metaReady && (
                <label>
                  网易云单曲链接 / ID（可选）
                  <input
                    maxLength={512}
                    value={neteaseInput}
                    placeholder="music.163.com/song?id=数字 或纯数字 ID"
                    onChange={(e) => setNeteaseInput(e.target.value)}
                  />
                </label>
              )}
              <div className="flex flex-wrap gap-3">
                <button className="btn primary" disabled={saving}>
                  <Plus size={15} />
                  {saving ? "导入中…" : "确认入库"}
                </button>
                <button
                  type="button"
                  className="btn secondary"
                  disabled={saving}
                  onClick={closeConfirm}
                >
                  取消
                </button>
              </div>
            </form>
          )}
        </div>
      </Fold>
    </div>
  );
}
