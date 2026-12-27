import { useState, type CSSProperties } from "react";
import { Check, X } from "lucide-react";
import {
  bannerPresets,
  wallpaperPresets,
  palettes,
  resolveBanners,
  cssUrl,
  themeStyle,
  type Theme,
  type SiteSettings,
} from "@/lib/site-config";
import { Introduction } from "@/components/introduction";
import { AssetUploadButton, Toggle } from "./controls";

const colors = [
  ["background", "背景色"],
  ["text", "主文字色"],
  ["accent", "强调色"],
] as const;
const fonts = [
  ["serif", "思源宋体"],
  ["wenkai", "霞鹜文楷"],
  ["sans", "无衬线"],
  ["mashan", "马善政楷书"],
] as const;
const options = [
  ["headingFont", "标题字体", fonts],
  ["bodyFont", "正文字体", fonts],
  [
    "density",
    "排版密度",
    [
      ["standard", "标准"],
      ["relaxed", "宽松"],
    ],
  ],
] as const;

export default function Appearance({
  config,
  set,
}: {
  config: SiteSettings;
  set: (theme: Partial<Theme>) => void;
}) {
  const { theme, profile, about } = config;
  const [previewMode, setPreviewMode] = useState<"light" | "dark">("light");
  const banners = resolveBanners(theme);
  const previewBanner =
    previewMode === "dark" ? banners.night : banners.day;
  const showWallpaper = Boolean(theme.wallpaperEnabled && theme.wallpaperUrl);

  return (
    <div className="appearance-grid">
      <section className="config-fields">
        <h2>
          浅色配色<small>Palette</small>
        </h2>
        <div className="palette-grid">
          {palettes.map(({ name, ...palette }) => {
            const active = colors.every(
              ([k]) => palette[k] === theme[k].toUpperCase(),
            );
            return (
              <button
                key={name}
                aria-pressed={active}
                style={{ background: palette.background, color: palette.text }}
                onClick={() => set(palette)}
              >
                <span style={{ color: palette.accent }}>
                  {active ? <Check size={16} /> : null}
                </span>
                <b aria-hidden="true">
                  あ<span style={{ color: palette.accent }}>。</span>
                </b>
                {name}
                <code>{palette.background}</code>
              </button>
            );
          })}
        </div>
        <div className="palette-grid">
          {colors.map(([k, label]) => (
            <label key={k}>
              {label}
              <span className="color-edit">
                <input
                  type="color"
                  aria-label={label}
                  value={theme[k]}
                  onChange={(e) => set({ [k]: e.target.value.toUpperCase() })}
                />
                <code>{theme[k]}</code>
              </span>
            </label>
          ))}
        </div>
        <p className="guide">
          点击预设可一键切换低饱和色相，不会覆盖已自定义的横幅、壁纸、头像或图标。深色模式自动切换至「雨窗星夜」。
        </p>

        <h2 className="type-heading">
          字体与留白<small>Typography</small>
        </h2>
        {options.map(([key, title, choices]) => (
          <fieldset key={key} className="type-options">
            <legend>{title}</legend>
            {choices.map(([v, label]) => (
              <label key={v}>
                <input
                  type="radio"
                  name={key}
                  checked={theme[key] === v}
                  value={v}
                  onChange={() => set({ [key]: v })}
                />
                {label}
              </label>
            ))}
          </fieldset>
        ))}

        <p className="guide">马善政楷书手写感较强，更推荐用于小标题、引言或签名。</p>
        <h2 className="type-heading">
          首页横幅<small>Banner</small>
        </h2>
        <div className="ruby-line">
          显示柔和插画横幅
          <Toggle
            label="显示柔和插画横幅"
            on={theme.bannerEnabled}
            change={(bannerEnabled) => set({ bannerEnabled })}
          />
        </div>

        <div className="banner-slot">
          <div className="part-title">
            <label htmlFor="banner-url-day">薄暮雾水（日间）横幅</label>
            <AssetUploadButton
              label="上传日间"
              onUploaded={(bannerUrlDay) =>
                set({ bannerUrlDay, bannerEnabled: true })
              }
            />
          </div>
          <div className="asset-url-row">
            <input
              id="banner-url-day"
              maxLength={1024}
              placeholder="留空时回退至默认横幅"
              value={theme.bannerUrlDay}
              onChange={(e) => set({ bannerUrlDay: e.target.value })}
            />
            {theme.bannerUrlDay && (
              <button
                type="button"
                className="remove"
                aria-label="清空日间横幅"
                title="清空（回退默认）"
                onClick={() => set({ bannerUrlDay: "" })}
              >
                <X size={16} />
              </button>
            )}
          </div>
          <div
            className="banner-presets"
            role="group"
            aria-label="日间横幅预设"
          >
            {bannerPresets.map((preset) => (
              <button
                key={"day-" + preset.url}
                type="button"
                aria-pressed={theme.bannerUrlDay === preset.url}
                onClick={() =>
                  set({ bannerUrlDay: preset.url, bannerEnabled: true })
                }
              >
                {preset.name}
              </button>
            ))}
          </div>
        </div>

        <div className="banner-slot">
          <div className="part-title">
            <label htmlFor="banner-url-night">雨窗星夜（夜间）横幅</label>
            <AssetUploadButton
              label="上传夜间"
              onUploaded={(bannerUrlNight) =>
                set({ bannerUrlNight, bannerEnabled: true })
              }
            />
          </div>
          <div className="asset-url-row">
            <input
              id="banner-url-night"
              maxLength={1024}
              placeholder="留空时回退至默认横幅"
              value={theme.bannerUrlNight}
              onChange={(e) => set({ bannerUrlNight: e.target.value })}
            />
            {theme.bannerUrlNight && (
              <button
                type="button"
                className="remove"
                aria-label="清空夜间横幅"
                title="清空（回退默认）"
                onClick={() => set({ bannerUrlNight: "" })}
              >
                <X size={16} />
              </button>
            )}
          </div>
          <div
            className="banner-presets"
            role="group"
            aria-label="夜间横幅预设"
          >
            {bannerPresets.map((preset) => (
              <button
                key={"night-" + preset.url}
                type="button"
                aria-pressed={theme.bannerUrlNight === preset.url}
                onClick={() =>
                  set({ bannerUrlNight: preset.url, bannerEnabled: true })
                }
              >
                {preset.name}
              </button>
            ))}
          </div>
        </div>

        <div className="banner-slot">
          <div className="part-title">
            <label htmlFor="banner-url">默认横幅（回退）</label>
            <AssetUploadButton
              label="上传默认"
              onUploaded={(bannerUrl) =>
                set({ bannerUrl, bannerEnabled: true })
              }
            />
          </div>
          <input
            id="banner-url"
            maxLength={1024}
            placeholder="/art/stars.webp 或 https://..."
            value={theme.bannerUrl}
            onChange={(e) => set({ bannerUrl: e.target.value })}
          />
          <div
            className="banner-presets"
            role="group"
            aria-label="默认横幅预设"
          >
            {bannerPresets.map((preset) => (
              <button
                key={preset.url}
                type="button"
                aria-pressed={theme.bannerUrl === preset.url}
                onClick={() =>
                  set({ bannerUrl: preset.url, bannerEnabled: true })
                }
              >
                {preset.name}
              </button>
            ))}
          </div>
          <p className="guide">
            日/夜任一留空时自动回退至此默认横幅，保证旧配置完全兼容。
          </p>
        </div>

        <h2 className="type-heading">
          全屏壁纸<small>Wallpaper</small>
        </h2>
        <div className="ruby-line">
          启用低存在感模糊壁纸（默认关闭）
          <Toggle
            label="启用全屏模糊壁纸"
            on={theme.wallpaperEnabled}
            change={(wallpaperEnabled) => set({ wallpaperEnabled })}
          />
        </div>
        <div className="banner-slot">
          <div className="part-title">
            <label htmlFor="wallpaper-url">壁纸图片 URL</label>
            <AssetUploadButton
              label="上传壁纸"
              onUploaded={(wallpaperUrl) =>
                set({ wallpaperUrl, wallpaperEnabled: true })
              }
            />
          </div>
          <div className="asset-url-row">
            <input
              id="wallpaper-url"
              maxLength={1024}
              placeholder="选择下方预设、上传图片或填写图片地址"
              value={theme.wallpaperUrl}
              onChange={(e) => set({ wallpaperUrl: e.target.value })}
            />
            {theme.wallpaperUrl && (
              <button
                type="button"
                className="remove"
                aria-label="清空壁纸"
                title="清空壁纸"
                onClick={() =>
                  set({ wallpaperUrl: "", wallpaperEnabled: false })
                }
              >
                <X size={16} />
              </button>
            )}
          </div>
          <div className="banner-presets" role="group" aria-label="内置壁纸">
            {wallpaperPresets.map((preset) => (
              <button
                key={"wp-" + preset.url}
                type="button"
                aria-pressed={theme.wallpaperUrl === preset.url}
                onClick={() =>
                  set({ wallpaperUrl: preset.url, wallpaperEnabled: true })
                }
              >
                {preset.name}
              </button>
            ))}
          </div>
        </div>
        <div className="wallpaper-sliders">
          <label className="slider-field">
            <span className="part-title">
              <span>模糊半径</span>
              <code>{theme.wallpaperBlur}px</code>
            </span>
            <input
              type="range"
              min={0}
              max={24}
              step={1}
              value={theme.wallpaperBlur}
              onChange={(e) =>
                set({ wallpaperBlur: Number(e.target.value) })
              }
            />
          </label>
          <label className="slider-field">
            <span className="part-title">
              <span>不透明度</span>
              <code>{Math.round(theme.wallpaperOpacity * 100)}%</code>
            </span>
            <input
              type="range"
              min={0.05}
              max={0.35}
              step={0.01}
              value={theme.wallpaperOpacity}
              onChange={(e) =>
                set({
                  wallpaperOpacity: Number(Number(e.target.value).toFixed(2)),
                })
              }
            />
          </label>
        </div>
        <p className="guide">
          关闭时不渲染任何节点或请求图片。开启后仅对底层固定壁纸容器应用模糊，保持正文高可读性与移动端流畅滚动。
        </p>
      </section>

      <section className="proof-area">
        <div className="part-title">
          <h2>
            实时预览<small>Preview</small>
          </h2>
          <div className="preview-mode-toggle" role="group" aria-label="预览模式">
            <button
              type="button"
              aria-pressed={previewMode === "light"}
              onClick={() => setPreviewMode("light")}
            >
              日间
            </button>
            <button
              type="button"
              aria-pressed={previewMode === "dark"}
              onClick={() => setPreviewMode("dark")}
            >
              夜间
            </button>
          </div>
        </div>
        <div
          className={
            previewMode === "dark" ? "theme-proof is-dark" : "theme-proof"
          }
          style={themeStyle(theme)}
        >
          {showWallpaper && (
            <div
              className="proof-wallpaper"
              aria-hidden="true"
              style={
                {
                  backgroundImage: cssUrl(theme.wallpaperUrl),
                  filter: `blur(${theme.wallpaperBlur}px)`,
                  opacity:
                    previewMode === "dark"
                      ? Math.min(theme.wallpaperOpacity, 0.28)
                      : theme.wallpaperOpacity,
                } as CSSProperties
              }
            />
          )}
          <div className="proof-layer">
            <div
              className={
                "proof-hero" + (previewBanner ? " has-banner" : "")
              }
            >
              {previewBanner && (
                <>
                  <img
                    className="proof-banner-img"
                    src={previewBanner}
                    alt=""
                  />
                  <div className="proof-banner-veil" aria-hidden="true" />
                </>
              )}
              <div className="proof-hero-inner">
                <h3>{profile.name || "站点名称"}</h3>
                {profile.roman && <div className="roman">{profile.roman}</div>}
                <Introduction bio={profile.quote} furigana={profile.furigana} />
              </div>
            </div>
            <div className="sample-body" lang="zh-CN">
              <h4>日常随笔</h4>
              <p>{about.intro || "记录日常、阅读与创作。"}</p>
              <div className="tags">
                {(about.tags.length ? about.tags : ["兴趣标签"]).map((t, i) => (
                  <span key={i} className="tag">
                    {t}
                  </span>
                ))}
              </div>
              <span className="btn primary">关于我 ↗</span>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
