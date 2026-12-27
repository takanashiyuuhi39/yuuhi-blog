import { useRef, useState } from "react";
import { ArrowDown, ArrowUp, X, Plus, Upload, RotateCcw } from "lucide-react";
import type { SiteSettings } from "@/lib/site-config";
import { avatarPresets, modules } from "@/lib/site-config";

export function AssetUploadButton({
  label,
  onUploaded,
  portrait = false,
  onBusy,
}: {
  portrait?: boolean;
  onBusy?: (busy: boolean) => void;
  label: string;
  onUploaded: (url: string) => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  async function handleFile(file: File | undefined) {
    if (!file) return;
    setBusy(true);
    onBusy?.(true);
    setErr("");
    try {
      const form = new FormData();
      form.append("file", file);
      const res = await fetch(
        "/api/admin/upload-asset" + (portrait ? "?kind=mascot" : ""),
        {
          method: "POST",
          body: form,
        },
      );
      const data = await res.json();
      if (!res.ok || !data.url) {
        setErr(data.error || "上传失败，请重试。");
        return;
      }
      onUploaded(data.url);
    } catch {
      setErr("上传失败，请检查网络。");
    } finally {
      setBusy(false);
      onBusy?.(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  }

  return (
    <span className="asset-upload">
      <input
        ref={inputRef}
        type="file"
        accept={
          portrait ? "image/png,image/webp" : "image/jpeg,image/png,image/webp"
        }
        hidden
        onChange={(e) => handleFile(e.target.files?.[0])}
      />
      <button
        type="button"
        className="btn asset-upload-btn"
        disabled={busy}
        onClick={() => inputRef.current?.click()}
      >
        <Upload size={14} />
        {busy ? "上传中…" : label}
      </button>
      {err && <small role="alert">{err}</small>}
    </span>
  );
}

export function Toggle({
  label,
  on,
  change,
}: {
  label: string;
  on: boolean;
  change: (on: boolean) => void;
}) {
  return (
    <button
      className="config-switch"
      role="switch"
      aria-label={label}
      aria-checked={on}
      onClick={() => change(!on)}
    >
      <span />
    </button>
  );
}
function Order<T>({
  list,
  index,
  label,
  set,
}: {
  list: T[];
  index: number;
  label: string;
  set: (next: T[]) => void;
}) {
  function move(delta: number) {
    const next = list.slice();
    next.splice(index + delta, 0, ...next.splice(index, 1));
    set(next);
  }
  return (
    <div className="order-buttons">
      <button
        aria-label={"上移" + label}
        disabled={!index}
        onClick={() => move(-1)}
      >
        <ArrowUp size={17} />
      </button>
      <button
        aria-label={"下移" + label}
        disabled={index === list.length - 1}
        onClick={() => move(1)}
      >
        <ArrowDown size={17} />
      </button>
    </div>
  );
}
function Remove({ label, remove }: { label: string; remove: () => void }) {
  return (
    <button className="remove" aria-label={"删除" + label} onClick={remove}>
      <X size={16} />
    </button>
  );
}

export function HomePanel({
  list,
  set,
}: {
  list: SiteSettings["homeModules"];
  set: (items: SiteSettings["homeModules"]) => void;
}) {
  return (
    <section className="module-editor">
      <div className="part-title">
        <h2>
          首页顺序<small>Layout</small>
        </h2>
        <small>
          已显示 {list.filter((m) => m.visible).length} / {list.length}
        </small>
      </div>
      <p className="guide">
        按从左到右、从上到下的顺序排列。隐藏模块后，原页面和内容仍会保留。
      </p>
      {list.map(({ id, visible }, i) => {
        const [name, en] = modules[id];
        return (
          <div key={id} data-visible={visible} className="module-row">
            <span className="ordinal">0{i + 1}</span>
            <div className="module-title">
              {name}
              <small>{en}</small>
            </div>
            <Order list={list} index={i} label={name} set={set} />
            <Toggle
              label={name}
              on={visible}
              change={(v) => set(list.with(i, { id, visible: v }))}
            />
          </div>
        );
      })}
    </section>
  );
}

type About = SiteSettings["about"];
type Profile = SiteSettings["profile"];

export function ProfilePanel({
  profile,
  about,
  setProfile,
  setAbout,
  tag,
  setTag,
}: {
  profile: Profile;
  about: About;
  setProfile: (p: Partial<Profile>) => void;
  setAbout: (a: Partial<About>) => void;
  tag: string;
  setTag: (t: string) => void;
}) {
  const { tags, links, uses } = about;
  function append() {
    if (!tag.trim() || tags.length >= 30) return;
    setAbout({ tags: [...tags, tag.trim()] });
    setTag("");
  }
  return (
    <>
      <div className="profile-grid">
        <section className="config-fields">
          <h2>
            站点资料<small>Profile</small>
          </h2>
          <div className="name-fields">
            <label>
              站点名称
              <input
                maxLength={40}
                value={profile.name}
                onChange={(e) => setProfile({ name: e.target.value })}
              />
            </label>
            <label>
              罗马字副标题
              <input
                maxLength={50}
                placeholder="留空隐藏"
                value={profile.roman}
                onChange={(e) => setProfile({ roman: e.target.value })}
              />
            </label>
          </div>
          <div>
            <div className="part-title">
              <label htmlFor="site-logo-url">站点标识图标 URL</label>
              <AssetUploadButton
                label="上传图标"
                onUploaded={(url) => setProfile({ logoUrl: url })}
              />
            </div>
            <div className="asset-url-row">
              {profile.logoUrl && (
                <img
                  className="asset-logo-preview"
                  src={profile.logoUrl}
                  alt="站点图标预览"
                />
              )}
              <input
                id="site-logo-url"
                maxLength={1024}
                placeholder="留空即纯文字显示，可填写 https:// 或 / 开头图片地址"
                value={profile.logoUrl}
                onChange={(e) => setProfile({ logoUrl: e.target.value })}
              />
              {profile.logoUrl && (
                <Remove
                  label="站点图标"
                  remove={() => setProfile({ logoUrl: "" })}
                />
              )}
            </div>
            <p className="guide">
              默认不在顶栏显示落日图标；填写或上传图片后将以小圆角图标显示在站点名称旁。
            </p>
          </div>
          <div>
            <div className="part-title">
              <label htmlFor="site-avatar-url">侧边栏头像 URL</label>
              <AssetUploadButton
                label="上传头像"
                onUploaded={(url) => setProfile({ avatarUrl: url })}
              />
            </div>
            <div className="asset-url-row">
              {profile.avatarUrl && (
                <img
                  className="asset-avatar-preview"
                  src={profile.avatarUrl}
                  alt="侧边栏头像预览"
                />
              )}
              <input
                id="site-avatar-url"
                maxLength={1024}
                placeholder="/art/elf.webp 或 https://..."
                value={profile.avatarUrl}
                onChange={(e) => setProfile({ avatarUrl: e.target.value })}
              />
              {profile.avatarUrl !== avatarPresets[0].url && (
                <button
                  type="button"
                  className="remove"
                  aria-label="还原默认头像"
                  title="还原默认头像"
                  onClick={() =>
                    setProfile({ avatarUrl: avatarPresets[0].url })
                  }
                >
                  <RotateCcw size={15} />
                </button>
              )}
            </div>
            <div className="banner-presets" role="group" aria-label="内置头像">
              {avatarPresets.map((preset) => (
                <button
                  key={preset.url}
                  type="button"
                  aria-pressed={profile.avatarUrl === preset.url}
                  onClick={() => setProfile({ avatarUrl: preset.url })}
                >
                  {preset.name}
                </button>
              ))}
            </div>
          </div>
          <div>
            <label>
              日文引言
              <textarea
                rows={4}
                maxLength={500}
                lang="ja"
                value={profile.quote}
                onChange={(e) => setProfile({ quote: e.target.value })}
              />
            </label>
            <div className="ruby-line">
              显示注音
              <Toggle
                label="显示注音"
                on={profile.furigana}
                change={(v) => setProfile({ furigana: v })}
              />
            </div>
          </div>
          <div>
            <label>
              页脚版权
              <input
                maxLength={180}
                value={profile.copyright}
                onChange={(e) => setProfile({ copyright: e.target.value })}
              />
            </label>
            <p className="guide">
              {"{year} 和 {name} 会自动替换为当前年份和站点名称。"}
            </p>
          </div>
        </section>
        <section className="config-fields">
          <h2>
            关于我<small>About</small>
          </h2>
          <label>
            个人简介
            <textarea
              rows={3}
              maxLength={2000}
              placeholder="写几句自我介绍，留空时只显示引言。"
              value={about.intro}
              onChange={(e) => setAbout({ intro: e.target.value })}
            />
          </label>
          <div>
            <div className="part-title">
              兴趣标签<small>点击标签可编辑</small>
            </div>
            <div className="tag-box">
              {tags.map((t, i) => (
                <div key={i}>
                  <input
                    aria-label={"兴趣标签 " + (i + 1)}
                    maxLength={32}
                    value={t}
                    style={{
                      width:
                        Math.max(
                          2,
                          Array.from(t).reduce(
                            (n, c) => n + (c.charCodeAt(0) > 255 ? 1 : 0.7),
                            0.3,
                          ),
                        ) + "em",
                    }}
                    onChange={(e) =>
                      setAbout({ tags: tags.with(i, e.target.value) })
                    }
                  />
                  <Remove
                    label={"标签" + t}
                    remove={() =>
                      setAbout({ tags: tags.filter((_, j) => i !== j) })
                    }
                  />
                </div>
              ))}
              {tags.length < 30 && (
                <div className="tag-new">
                  <input
                    maxLength={32}
                    aria-label="新标签"
                    placeholder="新标签"
                    value={tag}
                    onChange={(e) => setTag(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && !e.nativeEvent.isComposing) {
                        e.preventDefault();
                        append();
                      }
                    }}
                  />
                  <button aria-label="添加标签" onClick={append}>
                    <Plus size={16} />
                  </button>
                </div>
              )}
            </div>
          </div>
          <div>
            <div className="part-title">
              社交链接
              <button
                className="add-item"
                disabled={links.length >= 20}
                onClick={() =>
                  setAbout({ links: [...links, { name: "", url: "" }] })
                }
              >
                <Plus size={15} />
                添加链接
              </button>
            </div>
            {links.map((link, i) => (
              <div className="social-edit" key={i}>
                <input
                  aria-label={"链接名称 " + (i + 1)}
                  placeholder="名称"
                  maxLength={40}
                  value={link.name}
                  onChange={(e) =>
                    setAbout({
                      links: links.with(i, { ...link, name: e.target.value }),
                    })
                  }
                />
                <input
                  aria-label={"链接地址 " + (i + 1)}
                  placeholder="https://"
                  type="url"
                  maxLength={1024}
                  value={link.url}
                  onChange={(e) =>
                    setAbout({
                      links: links.with(i, { ...link, url: e.target.value }),
                    })
                  }
                />
                <Remove
                  label={"链接" + (i + 1)}
                  remove={() =>
                    setAbout({ links: links.filter((_, j) => j !== i) })
                  }
                />
              </div>
            ))}
          </div>
        </section>
      </div>
      <section className="uses-editor">
        <div className="part-title">
          <h2>
            日常装备<small>Uses</small>
          </h2>
          <button
            className="add-item"
            disabled={uses.length >= 40}
            onClick={() =>
              setAbout({
                uses: [...uses, { category: "", name: "", description: "" }],
              })
            }
          >
            <Plus size={16} />
            添加装备
          </button>
        </div>
        {uses.map((item, i) => (
          <div className="uses-edit" key={i}>
            <label>
              分类
              <input
                placeholder="分类"
                maxLength={40}
                value={item.category}
                onChange={(e) =>
                  setAbout({
                    uses: uses.with(i, { ...item, category: e.target.value }),
                  })
                }
              />
            </label>
            <label>
              名称
              <input
                placeholder="名称"
                maxLength={100}
                value={item.name}
                onChange={(e) =>
                  setAbout({
                    uses: uses.with(i, { ...item, name: e.target.value }),
                  })
                }
              />
            </label>
            <label>
              描述
              <input
                placeholder="可选"
                maxLength={300}
                value={item.description}
                onChange={(e) =>
                  setAbout({
                    uses: uses.with(i, {
                      ...item,
                      description: e.target.value,
                    }),
                  })
                }
              />
            </label>
            <div className="uses-tools">
              <Order
                list={uses}
                index={i}
                label={"装备" + (i + 1)}
                set={(next) => setAbout({ uses: next })}
              />
              <Remove
                label={"装备" + (i + 1)}
                remove={() =>
                  setAbout({ uses: uses.filter((_, j) => i !== j) })
                }
              />
            </div>
          </div>
        ))}
      </section>
    </>
  );
}
