"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { RefreshCw, Save } from "lucide-react";
import type { SteamSyncConfig, SteamSyncSummary } from "@/lib/steam-sync";
import { dateText } from "@/lib/labels";
import { Fold, useConfirmation } from "./shell";

export function SteamSync({
  initial,
  blocked,
  onDirty,
  onBusy,
}: {
  initial: SteamSyncConfig;
  blocked: boolean;
  onDirty: (dirty: boolean) => void;
  onBusy: (busy: boolean) => void;
}) {
  const [saved, setSaved] = useState(initial);
  const [enabled, setEnabled] = useState(initial.enabled);
  const [skipZero, setSkipZero] = useState(initial.skipZeroPlaytime);
  const [includeFree, setIncludeFree] = useState(initial.includeFreeGames);
  const [enrichChinese, setEnrichChinese] = useState(initial.enrichChinese);
  const [operation, setOperation] = useState<"PUT" | "POST" | null>(null);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [refreshing, refresh] = useTransition();
  const ask = useConfirmation();
  const router = useRouter();
  const busy = !!operation || refreshing;

  function checkDirty(
    nextEnabled: boolean,
    nextSkipZero: boolean,
    nextIncludeFree: boolean,
    nextEnrich: boolean,
  ) {
    return (
      nextEnabled !== saved.enabled ||
      nextSkipZero !== saved.skipZeroPlaytime ||
      nextIncludeFree !== saved.includeFreeGames ||
      nextEnrich !== saved.enrichChinese
    );
  }
  const dirty = checkDirty(enabled, skipZero, includeFree, enrichChinese);
  const summary = saved.lastSyncSummary;

  function changed(patch: Partial<SteamSyncConfig>) {
    const nEnabled = patch.enabled ?? enabled;
    const nSkipZero = patch.skipZeroPlaytime ?? skipZero;
    const nIncludeFree = patch.includeFreeGames ?? includeFree;
    const nEnrich = patch.enrichChinese ?? enrichChinese;
    setEnabled(nEnabled);
    setSkipZero(nSkipZero);
    setIncludeFree(nIncludeFree);
    setEnrichChinese(nEnrich);
    setError("");
    setMessage("");
    onDirty(checkDirty(nEnabled, nSkipZero, nIncludeFree, nEnrich));
  }

  async function submit(method: "PUT" | "POST") {
    if (busy) return;
    setOperation(method);
    onBusy(true);
    setError("");
    setMessage("");
    try {
      const response = await fetch("/api/admin/shelf/steam-sync", {
        method,
        headers: { "Content-Type": "application/json" },
        body:
          method === "PUT"
            ? JSON.stringify({
                enabled,
                skipZeroPlaytime: skipZero,
                includeFreeGames: includeFree,
                enrichChinese,
              })
            : undefined,
      });
      const result: {
        config?: SteamSyncConfig;
        summary?: SteamSyncSummary;
        error?: string;
      } = await response.json();
      if (result.summary) {
        setSaved({ ...saved, lastSyncSummary: result.summary });
        if (response.ok) refresh(() => router.refresh());
      } else if (response.ok && result.config) {
        setSaved(result.config);
        setEnabled(result.config.enabled);
        setSkipZero(result.config.skipZeroPlaytime);
        setIncludeFree(result.config.includeFreeGames);
        setEnrichChinese(result.config.enrichChinese);
        onDirty(false);
        setMessage("Steam 同步配置已保存。");
      } else {
        setError(result.error || "请求失败，请稍后重试。");
      }
    } catch {
      setError("连接中断，请刷新查看上次同步结果。");
    } finally {
      setOperation(null);
      onBusy(false);
    }
  }

  return (
    <form
      className="card shelf-sync"
      onSubmit={(e) => {
        e.preventDefault();
        if (dirty) void submit("PUT");
      }}
    >
      <Fold title="外站同步 · Steam（方案 C：默认隐藏）">
        {initial.migrationRequired && (
          <p role="alert">
            当前数据库尚未应用批次 2B 阅览迁移（游玩时长字段），迁移后即可启用
            Steam 同步。
          </p>
        )}
        {!initial.configured && !initial.migrationRequired && (
          <p role="alert">
            服务端尚未配置 STEAM_API_KEY 或 STEAM_ID_64，请先在环境变量中配置。
          </p>
        )}
        <fieldset
          disabled={busy || initial.migrationRequired || !initial.configured}
        >
          <div className="sync-types">
            <label>
              <input
                type="checkbox"
                checked={skipZero}
                onChange={(e) => changed({ skipZeroPlaytime: e.target.checked })}
              />
              跳过 0 分钟未游玩条目
            </label>
            <label>
              <input
                type="checkbox"
                checked={includeFree}
                onChange={(e) => changed({ includeFreeGames: e.target.checked })}
              />
              包含免费游戏
            </label>
            <label>
              <input
                type="checkbox"
                checked={enrichChinese}
                onChange={(e) => changed({ enrichChinese: e.target.checked })}
              />
              同步时顺便补全前 5 条新增游戏中文名
            </label>
            <label>
              <input
                type="checkbox"
                checked={enabled}
                onChange={(e) => changed({ enabled: e.target.checked })}
              />
              纳入定时同步任务
            </label>
          </div>
          <small>
            方案 C：所有新同步入库的 Steam 游戏<strong>强制默认隐藏</strong>
            （不出现在前台），请在下方按游玩时长排序后手动开启「展示 /
            精选」。二次同步绝不覆盖已有的展示、精选、中文名、短评和评分。
          </small>
          <div className="flex flex-wrap gap-3">
            <button className="btn secondary" disabled={!dirty}>
              <Save size={16} />
              {operation === "PUT" ? "保存中…" : "保存配置"}
            </button>
            <button
              className="btn primary"
              type="button"
              disabled={blocked || dirty}
              onClick={() =>
                ask({
                  title: "同步 Steam 游戏库？",
                  description:
                    "将读取公开的 Steam 游戏库。新条目默认隐藏，已有条目仅在游玩时长变化时更新，不会删除本地记录。",
                  action: "确认同步",
                  accept: () => void submit("POST"),
                })
              }
            >
              <RefreshCw
                size={16}
                className={operation === "POST" ? "animate-spin" : ""}
              />
              {operation === "POST" || refreshing ? "同步中…" : "立即同步"}
            </button>
          </div>
          {(dirty || blocked) && (
            <small>
              {dirty ? "保存配置后即可同步。" : "请先结束条目编辑再同步。"}
            </small>
          )}
        </fieldset>
        {error && <p role="alert">{error}</p>}
        <div role="status" className="sync-result">
          {message && <p>{message}</p>}
          {summary ? (
            <>
              <small>
                上次同步 · {dateText(new Date(summary.syncedAt))}（北京时间）{" "}
                <span className="whitespace-nowrap">
                  耗时 {(summary.elapsedMs / 1000).toFixed(2)} 秒
                </span>
              </small>
              <p>
                <span>获取 {summary.fetched}</span>
                <span>新增 {summary.created}</span>
                <span>更新 {summary.updated}</span>
                <span>跳过 {summary.skipped}</span>
                {summary.enriched > 0 && (
                  <span>补中文 {summary.enriched}</span>
                )}
                <span>失败 {summary.failed}</span>
              </p>
              {summary.errors.map((e) => (
                <p key={e} role="alert">
                  {e}
                </p>
              ))}
            </>
          ) : (
            <small>尚未同步 Steam</small>
          )}
        </div>
      </Fold>
    </form>
  );
}
