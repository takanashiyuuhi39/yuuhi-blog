"use client";

import {
  createContext,
  useContext,
  useCallback,
  useEffect,
  useState,
  useRef,
  useId,
  useLayoutEffect,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { motion, LayoutGroup, useReducedMotion } from "framer-motion";
import {
  Menu,
  X,
  ChevronDown,
  ArrowUpRight,
  LogOut,
  Feather,
  FileText,
  Link2,
  Music2,
  MessagesSquare,
  Images,
  Library,
  Folder,
  Clock3,
  SlidersHorizontal,
  KeyRound,
} from "lucide-react";
import { ThemeButton } from "@/components/interactive";
import { logout } from "@/app/actions";

export const sections = {
  moment: "动态",
  post: "文章",
  album: "相册",
  shelf: "阅览",
  work: "项目",
  friends: "友链",
  music: "音乐",
  interaction: "评论与看板娘",
  now: "此刻",
  code: "暗号",
};
export type Section = keyof typeof sections;
const labels = { ...sections, code: "访客暗号", settings: "外观与设置" };
const icons = {
  moment: Feather,
  post: FileText,
  album: Images,
  shelf: Library,
  work: Folder,
  friends: Link2,
  music: Music2,
  interaction: MessagesSquare,
  now: Clock3,
  code: KeyRound,
  settings: SlidersHorizontal,
};
const groups = [
  {
    title: "内容管理",
    items: ["moment", "post", "album", "shelf", "work", "friends"],
  },
  {
    title: "站点配置",
    items: ["now", "settings", "music", "interaction", "code"],
  },
] as const;
type Prompt = {
  title: string;
  description: string;
  action: string;
  accept: () => void;
};
const ConfirmContext = createContext<(prompt: Prompt) => void>(() => {});
export const useConfirmation = () => useContext(ConfirmContext);
const SectionContext = createContext<Section>("moment");
export const useSection = () => useContext(SectionContext);

export function Fold({
  title,
  children,
  initial = false,
}: {
  title: string;
  children: ReactNode;
  initial?: boolean;
}) {
  const [expanded, toggle] = useState(initial);
  const id = useId();
  return (
    <div className="studio-fold">
      <button
        type="button"
        aria-expanded={expanded}
        aria-controls={id}
        onClick={() => toggle(!expanded)}
      >
        {title}
        <ChevronDown size={16} />
      </button>
      <div id={id} className="studio-collapse" inert={!expanded}>
        <div>
          <div className="stack">{children}</div>
        </div>
      </div>
    </div>
  );
}

const menuKey = "yuhi.admin.groups.v1";
type MenuKey = keyof typeof labels;
const DraftContext = createContext<(key: MenuKey, dirty: boolean) => void>(
  () => {},
);
export function useDraftMarker(key: MenuKey, dirty: boolean) {
  const report = useContext(DraftContext);
  useEffect(() => {
    if (!dirty) return;
    report(key, true);
    return () => report(key, false);
  }, [report, key, dirty]);
}

function trapTab(e: KeyboardEvent<HTMLDialogElement>) {
  if (e.key !== "Tab") return;
  const items = Array.from(
    e.currentTarget.querySelectorAll<HTMLElement>("button:enabled,a[href]"),
  ).filter((el) => !el.closest("[inert]") && el.getClientRects().length);
  const first = items[0],
    last = items.at(-1);
  if (first && last && document.activeElement === (e.shiftKey ? first : last)) {
    e.preventDefault();
    (e.shiftKey ? last : first).focus();
  }
}

function dirty() {
  return document.querySelector('.studio [data-unsaved="true"]') !== null;
}
function canLeave() {
  return (
    !dirty() || window.confirm("还有未保存的更改，确定离开并放弃这些更改吗？")
  );
}

export function AdminShell({
  children,
  authenticated,
}: {
  children: ReactNode;
  authenticated: boolean;
}) {
  const path = usePathname();
  const settings = path === "/admin/settings";
  const [section, setSection] = useState<Section>("moment");
  const active = settings ? "settings" : section;
  const group = Number(
    active === "settings" ||
      active === "now" ||
      active === "code" ||
      active === "music" ||
      active === "interaction",
  );
  const [expanded, setExpanded] = useState([true, true]);
  const [ready, setReady] = useState(false);
  const [drafts, setDrafts] = useState<Partial<Record<MenuKey, boolean>>>({});
  const report = useCallback(
    (key: MenuKey, value: boolean) =>
      setDrafts((prev) => ({ ...prev, [key]: value })),
    [],
  );
  useLayoutEffect(() => {
    try {
      const stored: unknown = JSON.parse(
        localStorage.getItem(menuKey) || "null",
      );
      if (
        Array.isArray(stored) &&
        stored.length === groups.length &&
        stored.every((v) => typeof v === "boolean")
      )
        setExpanded(stored);
    } catch {}
    setReady(true);
  }, []);
  function toggleGroup(index: number) {
    const next = expanded.map((v, i) => (i === index ? !v : v));
    setExpanded(next);
    try {
      localStorage.setItem(menuKey, JSON.stringify(next));
    } catch {}
  }
  const previous = useRef(active);
  const [prompt, ask] = useState<Prompt | null>(null);
  const confirmation = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (prompt) confirmation.current?.showModal();
  }, [prompt]);
  const drawer = useRef<HTMLDialogElement>(null);
  const reduced = useReducedMotion();
  const [closing, setClosing] = useState(false);
  function close() {
    if (!drawer.current?.open) return;
    if (reduced) drawer.current.close();
    else setClosing(true);
  }
  useEffect(() => {
    const media = window.matchMedia("(min-width: 901px)");
    function resize() {
      if (media.matches) drawer.current?.close();
    }
    media.addEventListener("change", resize);
    function warn(e: BeforeUnloadEvent) {
      if (dirty()) {
        e.preventDefault();
        e.returnValue = true;
      }
    }
    window.addEventListener("beforeunload", warn);
    return () => {
      media.removeEventListener("change", resize);
      window.removeEventListener("beforeunload", warn);
    };
  }, []);
  useEffect(() => {
    if (!closing) return;
    const id = setTimeout(() => drawer.current?.close(), 220);
    return () => clearTimeout(id);
  }, [closing]);
  useEffect(() => {
    if (previous.current === active) return;
    previous.current = active;
    setExpanded((prev) => prev.map((v, i) => i === group || v));
    if (drawer.current?.open) close();
  }, [active, group]);
  function choose(key: Section) {
    setSection(key);
    close();
    if (!settings && key !== section)
      window.scrollTo({ top: 0, behavior: "instant" });
  }
  function menu(id: string) {
    return (
      <LayoutGroup id={id}>
        {groups.map(({ title, items }, index) => (
          <div className="studio-group" key={title}>
            <button
              type="button"
              aria-expanded={expanded[index]}
              aria-controls={id + index}
              onClick={() => toggleGroup(index)}
            >
              {title}
              <ChevronDown size={16} />
            </button>
            <div
              className="studio-collapse"
              id={id + index}
              inert={!expanded[index]}
            >
              <div>
                <div className="studio-items">
                  {items.map((key) => {
                    const Icon = icons[key];
                    const current = key === active;
                    const content = (
                      <>
                        {current && (
                          <motion.span
                            className="studio-mark"
                            layoutId="selected"
                            transition={{
                              duration: reduced ? 0 : 0.26,
                              ease: [0.25, 0.46, 0.45, 0.94],
                            }}
                          />
                        )}
                        <Icon size={17} />
                        <span>
                          {labels[key]}
                          {drafts[key] && (
                            <i
                              className="draft-dot"
                              role="img"
                              aria-label="未保存"
                            />
                          )}
                        </span>
                      </>
                    );
                    if ((key === "settings") !== settings)
                      return (
                        <Link
                          key={key}
                          href={settings ? "/admin" : "/admin/settings"}
                          onNavigate={(e) => {
                            if (!canLeave()) {
                              e.preventDefault();
                              return;
                            }
                            if (key !== "settings") choose(key);
                            else close();
                          }}
                        >
                          {content}
                        </Link>
                      );
                    return (
                      <button
                        key={key}
                        aria-current={current ? "page" : undefined}
                        onClick={() =>
                          key === "settings" ? close() : choose(key)
                        }
                      >
                        {content}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        ))}
      </LayoutGroup>
    );
  }
  const tools = (
    <div className="studio-tools">
      <Link href="/" className="studio-return" target="_blank" rel="noreferrer">
        返回主站 <ArrowUpRight size={15} />
      </Link>
      <ThemeButton />
      {authenticated && (
        <form
          action={logout.bind(null, "admin")}
          onSubmit={(e) => {
            if (!canLeave()) e.preventDefault();
          }}
        >
          <button className="icon" aria-label="退出登录" title="退出登录">
            <LogOut />
          </button>
        </form>
      )}
    </div>
  );
  if (!authenticated)
    return (
      <div className="studio studio-login">
        {tools}
        {children}
      </div>
    );
  return (
    <DraftContext.Provider value={report}>
      <ConfirmContext.Provider value={ask}>
        <SectionContext.Provider value={section}>
          <div className="studio">
            <div className="studio-bar" role="banner">
              <button
                className="icon studio-menu"
                aria-label="打开管理菜单"
                aria-haspopup="dialog"
                onClick={() => {
                  setClosing(false);
                  drawer.current?.showModal();
                }}
              >
                <Menu />
              </button>
              <strong>夕日 · 管理后台</strong>
              <span className="studio-crumb">
                <span>{groups[group].title}</span>
                {labels[active]}
              </span>
              {tools}
            </div>
            {prompt && (
              <dialog
                ref={confirmation}
                onKeyDown={trapTab}
                aria-labelledby="confirm-title"
                className="studio-confirm"
                onClose={() => ask(null)}
              >
                <h2 id="confirm-title">{prompt.title}</h2>
                <p>{prompt.description}</p>
                <div className="flex justify-end gap-3">
                  <button
                    autoFocus
                    className="btn"
                    onClick={() => confirmation.current?.close()}
                  >
                    取消
                  </button>
                  <button
                    className="btn primary"
                    onClick={() => {
                      confirmation.current?.close();
                      prompt.accept();
                    }}
                  >
                    {prompt.action}
                  </button>
                </div>
              </dialog>
            )}
            <div className="studio-grid">
              <aside
                className="studio-side"
                data-ready={ready}
                aria-label="管理菜单"
              >
                {menu("desktop")}
              </aside>
              <dialog
                aria-label="管理菜单"
                className="studio-drawer"
                data-closing={closing}
                ref={drawer}
                onKeyDown={trapTab}
                onClose={() => setClosing(false)}
                onCancel={(e) => {
                  e.preventDefault();
                  close();
                }}
                onClick={(e) => {
                  if (
                    e.target === e.currentTarget &&
                    e.clientX > e.currentTarget.getBoundingClientRect().right
                  )
                    close();
                }}
              >
                <div className="studio-drawer-title">
                  管理菜单
                  <button
                    className="icon"
                    aria-label="关闭管理菜单"
                    onClick={close}
                  >
                    <X />
                  </button>
                </div>
                {menu("drawer")}
              </dialog>
              <div className="studio-content" key={path}>
                {children}
              </div>
            </div>
          </div>
        </SectionContext.Provider>
      </ConfirmContext.Provider>
    </DraftContext.Provider>
  );
}
