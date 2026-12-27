"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { RefreshCw, Save } from "lucide-react";
import type { SyncConfig, SyncSummary } from "@/lib/bangumi-sync";
import { categories, dateText } from "@/lib/labels";
import { Fold, useConfirmation } from "./shell";

export function ShelfSync({
  initial,
  metaReady,
  blocked,
  onDirty,
  onBusy,
}: {
  initial: SyncConfig;
  metaReady: boolean;
  blocked: boolean;
  onDirty: (dirty: boolean) => void;
  onBusy: (busy: boolean) => void;
}) {
  const [saved, setSaved] = useState(initial);
  const [name, setName] = useState(initial.username);
  const [types, setTypes] = useState(initial.types);
  const [defaultVisible, setDefaultVisible] = useState(initial.defaultVisible);
  const [operation, setOperation] = useState<"PUT" | "POST" | null>(null);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [refreshing, refresh] = useTransition();
  const ask = useConfirmation();
  const router = useRouter();
  const busy = !!operation || refreshing;
  function isDirty(
    value: string,
    selected: SyncConfig["types"],
    visible: boolean,
  ) {
    return (
      value.trim() !== saved.username ||
      visible !== saved.defaultVisible ||
      selected.length !== saved.types.length ||
      selected.some((t) => !saved.types.includes(t))
    );
  }
  const dirty = isDirty(name, types, defaultVisible);
  const summary = saved.lastSyncSummary;
  function changed(
    nextName: string,
    nextTypes: SyncConfig["types"],
    nextVisible = defaultVisible,
  ) {
    setName(nextName);
    setTypes(nextTypes);
    setDefaultVisible(nextVisible);
    setError("");
    setMessage("");
    onDirty(isDirty(nextName, nextTypes, nextVisible));
  }
  async function submit(method: "PUT" | "POST") {
    if (busy) return;
    setOperation(method);
    onBusy(true);
    setError("");
    setMessage("");
    try {
      const response = await fetch("/api/admin/shelf/sync", {
        method,
        headers: { "Content-Type": "application/json" },
        body:
          method === "PUT"
            ? JSON.stringify({ username: name, types, defaultVisible })
            : undefined,
      });
      const result: {
        config?: SyncConfig;
        summary?: SyncSummary;
        error?: string;
      } = await response.json();
      if (result.summary) {
        setSaved({ ...saved, lastSyncSummary: result.summary });
        if (response.ok) refresh(() => router.refresh());
      } else if (response.ok && result.config) {
        setSaved(result.config);
        setName(result.config.username);
        setDefaultVisible(result.config.defaultVisible);
        onDirty(false);
        setMessage("同步配置已保存。");
      } else setError(result.error || "请求失败，请稍后重试。");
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
      onSubmit={(event) => {
        event.preventDefault();
        if (dirty && types.length) void submit("PUT");
      }}
    >
      <Fold title="外站同步 · Bangumi">
        {initial.migrationRequired && (
          <p role="alert">
            当前数据库尚未应用阅览同步迁移。手动记录可照常使用，迁移后刷新即可启用同步。
          </p>
        )}
        <fieldset disabled={busy || initial.migrationRequired}>
          <label>
            Bangumi 用户名 / UID
            <input
              required
              maxLength={64}
              value={name}
              placeholder="个人主页 /user/ 后的用户名或数字"
              onChange={(e) => changed(e.target.value, types)}
            />
          </label>
          <div className="sync-types">
            {(["ANIME", "NOVEL", "GAME", "MUSIC"] as const).map((type) => (
              <label key={type}>
                <input
                  type="checkbox"
                  checked={types.includes(type)}
                  onChange={(e) =>
                    changed(
                      name,
                      e.target.checked
                        ? [...types, type]
                        : types.filter((t) => t !== type),
                    )
                  }
                />
                {categories[type]}
              </label>
            ))}
          </div>
          <label className="sync-lock">
            <input
              type="checkbox"
              checked={defaultVisible}
              disabled={!metaReady}
              onChange={(e) => changed(name, types, e.target.checked)}
            />
            新同步条目默认展示到前台
          </label>
          {!metaReady && (
            <small>
              尚未应用批次 2A 阅览迁移，展示开关与精选功能将在迁移后启用。
            </small>
          )}
          <small>
            只导入公开收藏。保留手写短评、已有评分、展示/精选状态及试听配置，未评分时按
            Bangumi 个人评分折算为五星。锁定后整条跳过。
          </small>
          <div className="flex flex-wrap gap-3">
            <button
              className="btn secondary"
              disabled={!dirty || !types.length || !name.trim()}
            >
              <Save size={16} />
              {operation === "PUT" ? "保存中…" : "保存配置"}
            </button>
            <button
              className="btn primary"
              type="button"
              disabled={blocked || dirty || !saved.username}
              onClick={() =>
                ask({
                  title: "同步 Bangumi 公开收藏？",
                  description: `将 ${saved.username} 的${saved.types.map((t) => categories[t]).join("、")}导入阅览列表。${saved.defaultVisible ? "新条目将默认展示到前台。" : "新条目将默认隐藏，可在列表中手动开启展示。"}已同步条目的名称、状态和进度会更新，不会覆盖展示/精选状态或删除本地记录。`,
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
          {(!types.length || dirty || blocked) && (
            <small>
              {!types.length
                ? "请至少选择一个类别。"
                : dirty
                  ? "保存配置后即可同步。"
                  : "请先结束条目编辑再同步。"}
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
                <span>失败 {summary.failed}</span>
              </p>
              {summary.errors.map((e) => (
                <p key={e} role="alert">
                  {e}
                </p>
              ))}
            </>
          ) : (
            <small>尚未同步</small>
          )}
        </div>
      </Fold>
    </form>
  );
}
