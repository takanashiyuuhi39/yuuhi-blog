"use client";
import { useState } from "react";
import { useConfirmation, useDraftMarker } from "../shell";
import { motion, useReducedMotion } from "framer-motion";
import { useRouter } from "next/navigation";

import { RotateCcw, Check } from "lucide-react";
import { configSchema, defaults, type SiteSettings } from "@/lib/site-config";
import { ProfilePanel, HomePanel } from "./controls";
import Appearance from "./appearance";
import ReadingPanel, { MomentPanel } from "./reading-panel";
const tabs = ["关于页与资料", "配色与字体", "首页模块", "阅读体验", "动态展示"];
const compactTabs = ["资料", "配色", "首页", "阅读", "动态"];
export default function SettingsEditor({
  initial,
  revision,
}: {
  initial: SiteSettings;
  revision: number;
}) {
  const ask = useConfirmation();
  const reduced = useReducedMotion();
  const router = useRouter();
  const [saved, setSaved] = useState({ config: initial, revision });
  const [draft, setDraft] = useState(initial);
  const [tab, setTab] = useState(0);
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [tag, setTag] = useState("");
  const differs = (a: unknown, b: unknown) =>
    JSON.stringify(a) !== JSON.stringify(b);
  const split = ({
    groupMomentsByMonth,
    relativeMomentTime,
    ...article
  }: SiteSettings["reading"]) => [
    article,
    { groupMomentsByMonth, relativeMomentTime },
  ];
  const changed = [
    !!tag.trim() ||
      differs(draft.profile, saved.config.profile) ||
      differs(draft.about, saved.config.about),
    differs(draft.theme, saved.config.theme),
    differs(draft.homeModules, saved.config.homeModules),
    ...split(draft.reading).map((v, i) =>
      differs(v, split(saved.config.reading)[i]),
    ),
  ];
  const dirty = changed.some(Boolean);
  useDraftMarker("settings", dirty);
  const withPendingTag = tag.trim()
    ? {
        ...draft,
        about: { ...draft.about, tags: [...draft.about.tags, tag.trim()] },
      }
    : draft;

  function update(changes: Partial<SiteSettings>) {
    setDraft({ ...draft, ...changes });
    setError("");
    setMessage("");
  }
  function updateReading(values: Partial<SiteSettings["reading"]>) {
    update({ reading: { ...draft.reading, ...values } });
  }
  function reset() {
    update({ theme: defaults.theme });
    setTab(1);
    setMessage("已恢复默认样式，保存后生效");
  }
  async function save() {
    const data = configSchema.safeParse(withPendingTag);
    if (!data.success) {
      const { path, message } = data.error.issues[0];
      setTab(
        path[0] === "reading"
          ? 3
          : path[0] === "theme"
            ? 1
            : path[0] === "homeModules"
              ? 2
              : 0,
      );
      const index = typeof path[2] === "number" ? path[2] + 1 : 1;
      const reason =
        path[0] === "reading"
          ? "请将折叠阈值设为 10 至 1000 之间的整数。"
          : path[1] === "links"
            ? "请检查第 " + index + " 个社交链接的名称及网址（http 或 https）。"
            : path[1] === "uses"
              ? "请填写第 " + index + " 件装备的分类和名称。"
              : path[1] === "tags"
                ? "兴趣标签不能为空或重复。"
                : path[1] === "name"
                  ? "请填写站点名称。"
                  : path[1] === "logoUrl"
                    ? "请填写有效的站点标识图标地址（http/https 或 / 开头）。"
                    : path[1] === "avatarUrl"
                      ? "请填写有效的侧边栏头像地址（http/https 或 / 开头）。"
                    : path[1] === "bannerUrl" ||
                        path[1] === "bannerUrlDay" ||
                        path[1] === "bannerUrlNight"
                      ? "请填写有效的横幅图片地址（http/https 或 / 开头）。"
                      : path[1] === "wallpaperUrl"
                        ? "请填写有效的壁纸图片地址（http/https 或 / 开头）。"
                        : path[1] === "wallpaperBlur"
                          ? "壁纸模糊半径请设为 0 至 24 的整数。"
                          : path[1] === "wallpaperOpacity"
                            ? "壁纸不透明度请设为 0.05 至 0.35 之间。"
                            : message;
      setError(reason);
      return;
    }
    setPending(true);
    setError("");
    setMessage("");
    try {
      const res = await fetch("/api/admin/site-config", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ config: data.data, revision: saved.revision }),
      });
      const result = await res.json();
      if (!res.ok) {
        setError(result.error || "保存失败，请重试。");
        return;
      }
      setSaved(result);
      setDraft(result.config);
      setTag("");
      setMessage("已保存，全站已更新");
      router.refresh();
    } catch {
      setError("无法确认保存结果，请检查网络并刷新页面。");
    } finally {
      setPending(false);
    }
  }
  return (
    <div className="settings-page" data-unsaved={dirty}>
      <div className="page-title">
        <h1>
          外观与设置<small>Appearance</small>
        </h1>
      </div>
      <div className="segments" role="group" aria-label="站点设置">
        {tabs.map((title, i) => (
          <button
            key={title}
            aria-label={title}
            data-draft={changed[i]}
            aria-description={changed[i] ? "尚未保存" : undefined}
            aria-current={i === tab ? "page" : undefined}
            onClick={() => setTab(i)}
          >
            <span>{title}</span>
            {tab === i && (
              <motion.i
                aria-hidden="true"
                layoutId="settings-tab"
                transition={{
                  duration: reduced ? 0 : 0.26,
                  ease: [0.25, 0.46, 0.45, 0.94],
                }}
              />
            )}
            <span className="compact-tab">{compactTabs[i]}</span>
          </button>
        ))}
      </div>
      <fieldset key={tab} disabled={pending} className="settings-content">
        {tab === 0 ? (
          <ProfilePanel
            profile={draft.profile}
            about={draft.about}
            tag={tag}
            setTag={(v) => {
              setTag(v);
              setError("");
              setMessage("");
            }}
            setProfile={(p) => update({ profile: { ...draft.profile, ...p } })}
            setAbout={(a) => update({ about: { ...draft.about, ...a } })}
          />
        ) : tab === 1 ? (
          <Appearance
            config={withPendingTag}
            set={(t) => update({ theme: { ...draft.theme, ...t } })}
          />
        ) : tab === 3 ? (
          <ReadingPanel reading={draft.reading} change={updateReading} />
        ) : tab === 4 ? (
          <MomentPanel reading={draft.reading} change={updateReading} />
        ) : (
          <HomePanel
            list={draft.homeModules}
            set={(homeModules) => update({ homeModules })}
          />
        )}
      </fieldset>
      <div className="settings-actions">
        <button
          className="more"
          disabled={pending}
          onClick={() =>
            ask({
              title: "恢复默认样式？",
              description:
                "恢复配色、字体和留白。个人资料与首页模块保持不变，保存设置后生效。",
              action: "恢复样式",
              accept: reset,
            })
          }
        >
          <RotateCcw size={15} />
          恢复默认样式
        </button>
        <p role={error ? "alert" : "status"}>
          {error || message || (dirty ? "更改尚未保存" : "")}
        </p>
        <button className="btn primary" onClick={save} disabled={pending}>
          <Check size={16} />
          {pending ? "保存中…" : "保存设置"}
        </button>
      </div>
    </div>
  );
}
