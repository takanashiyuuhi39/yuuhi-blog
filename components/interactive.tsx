"use client";
import Link from "next/link";
import { createPortal } from "react-dom";
import { usePathname } from "next/navigation";
import { useState, useRef, useEffect, useActionState } from "react";
import {
  Rss,
  Moon,
  Sun,
  Menu,
  X,
  ChevronLeft,
  ChevronRight,
  KeyRound,
  LockKeyholeOpen,
  ArrowRight,
} from "lucide-react";
import { motion, useReducedMotion } from "framer-motion";
import { authenticate, logout } from "@/app/actions";
import { SearchButton } from "./search-modal";

const links = [
  ["/", "首页"],
  ["/moments", "动态"],
  ["/albums", "相册"],
  ["/shelf", "阅览"],
  ["/works", "项目"],
  ["/blog", "文章"],
  ["/about", "关于"],
];
export function RssCopyLink() {
  const [copied, setCopied] = useState(false);
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  return (
    <>
      <a
        href="/rss.xml"
        className="social-chip"
        aria-label="复制 RSS 订阅链接"
        title="复制 RSS 订阅链接"
        onClick={async (event) => {
          event.preventDefault();
          const url = new URL("/rss.xml", window.location.origin).href;
          try {
            await navigator.clipboard.writeText(url);
            window.clearTimeout(timer.current);
            setCopied(true);
            timer.current = window.setTimeout(() => setCopied(false), 2000);
          } catch {
            setCopied(false);
            window.prompt("无法自动复制，请手动复制 RSS 订阅链接：", url);
          }
        }}
      >
        <Rss size={16} aria-hidden />
      </a>
      {copied &&
        createPortal(
          <span className="rss-toast surface-card" role="status">
            已复制 RSS 链接
          </span>,
          document.body,
        )}
    </>
  );
}

export function ThemeButton() {
  function theme() {
    const html = document.documentElement;
    html.dataset.theme = html.dataset.theme === "dark" ? "light" : "dark";
    try {
      localStorage.theme = html.dataset.theme;
    } catch {}
  }
  return (
    <button
      type="button"
      className="icon"
      onClick={theme}
      aria-label="切换明暗模式"
    >
      <Moon className="moon" />
      <Sun className="sun" />
    </button>
  );
}
export function Header(props: { name: string; logoUrl?: string }) {
  const path = usePathname();
  return path === "/admin" || path.startsWith("/admin/") ? null : (
    <PublicHeader {...props} />
  );
}
function MoreLinks({ active }: { active: boolean }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    function outside(e: Event) {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    }
    function escape(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setOpen(false);
        ref.current?.querySelector("button")?.focus();
      }
    }
    document.addEventListener("pointerdown", outside);
    document.addEventListener("focusin", outside);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("focusin", outside);
      document.removeEventListener("keydown", escape);
    };
  }, [open]);
  return (
    <div className="nav-more" ref={ref}>
      <button
        type="button"
        aria-expanded={open}
        data-active={active}
        onClick={() => setOpen(!open)}
      >
        更多 ▾
      </button>
      {open && (
        <div className="surface-card">
          <Link
            href="/friends"
            aria-current={active ? "page" : undefined}
            onClick={() => setOpen(false)}
          >
            友链
          </Link>
        </div>
      )}
    </div>
  );
}
function PublicHeader({
  name,
  logoUrl = "",
}: {
  name: string;
  logoUrl?: string;
}) {
  const path = usePathname();
  const [open, set] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    set(false);
  }, [path]);
  useEffect(() => {
    const onScroll = () => {
      const banner = document.querySelector<HTMLElement>(".home-banner");
      const threshold = banner ? Math.max(80, banner.offsetHeight - 92) : 12;
      setScrolled(window.scrollY > threshold);
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
  }, [path]);
  return (
    <header className={scrolled ? "scrolled" : undefined}>
      <div className="nav-shell">
        <Link className="brand" href="/" title={name}>
          {logoUrl ? <img className="brand-logo" src={logoUrl} alt="" /> : null}
          <span>{name}</span>
        </Link>
        <nav className={open ? "open" : ""}>
          {links.map(([href, label]) => (
            <Link
              key={href}
              href={href}
              onClick={() => set(false)}
              aria-current={
                path === href ||
                path.startsWith(href + "/") ||
                (href === "/blog" && path === "/archive")
                  ? "page"
                  : undefined
              }
            >
              {label}
            </Link>
          ))}
          <MoreLinks key={path} active={path === "/friends"} />
          <Link
            className="mobile-friends"
            href="/friends"
            aria-current={path === "/friends" ? "page" : undefined}
            onClick={() => set(false)}
          >
            友链
          </Link>
        </nav>
        <div className="flex items-center gap-1 header-actions">
          <span id="reading-tools" className="contents" />
          <SearchButton />
          <ThemeButton />
          <button
            className="icon toggle"
            aria-expanded={open}
            onClick={() => set(!open)}
            aria-label="导航菜单"
          >
            {open ? <X /> : <Menu />}
          </button>
        </div>
      </div>
      {open && (
        <button
          className="veil"
          aria-label="收起导航"
          onClick={() => set(false)}
        />
      )}
    </header>
  );
}
export function Reveal({
  children,
  className = "",
  delay = 0,
}: {
  children: React.ReactNode;
  className?: string;
  delay?: number;
}) {
  const reduced = useReducedMotion();
  return (
    <motion.div
      className={
        className + " motion-reduce:opacity-100! motion-reduce:transform-none!"
      }
      initial={{ opacity: 0, y: 9 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: "some" }}
      transition={{
        duration: reduced ? 0 : 0.34,
        delay: reduced ? 0 : delay,
        ease: [0.22, 1, 0.36, 1],
      }}
    >
      {children}
    </motion.div>
  );
}
export function Login({
  admin = false,
  album = false,
}: {
  admin?: boolean;
  album?: boolean;
}) {
  const [state, action, pending] = useActionState(
    authenticate.bind(null, admin ? "admin" : "friend"),
    {},
  );
  return (
    <form action={action} className="stack">
      <label>
        {admin ? "管理员密码" : "访客暗号"}
        <input
          autoFocus
          name="password"
          type="password"
          required
          autoComplete={admin ? "current-password" : "off"}
          placeholder={admin ? "输入管理员密码" : "输入朋友间的暗号"}
        />
      </label>
      {state.error && <div role="alert">{state.error}</div>}
      <button className="btn primary" disabled={pending}>
        {pending
          ? "正在验证…"
          : admin
            ? "登录"
            : album
              ? "解锁相册"
              : "解锁动态"}
        <ArrowRight size={16} />
      </button>
    </form>
  );
}
export function Unlock({ friend, admin }: { friend: boolean; admin: boolean }) {
  const ref = useRef<HTMLDialogElement>(null);
  if (admin) return null;
  if (friend)
    return (
      <form action={logout.bind(null, "friend")}>
        <button className="btn secondary">
          <LockKeyholeOpen size={16} />
          重新上锁
        </button>
      </form>
    );
  return (
    <>
      <button
        onClick={() => ref.current?.showModal()}
        className="btn secondary"
      >
        <KeyRound size={16} />
        输入暗号
      </button>
      <dialog ref={ref}>
        <div className="flex justify-between items-center mb-5">
          <h2>朋友的动态</h2>
          <button
            className="icon"
            aria-label="关闭"
            onClick={() => ref.current?.close()}
          >
            <X />
          </button>
        </div>
        <Login />
      </dialog>
    </>
  );
}
export function Gallery({ images }: { images: string[] }) {
  const [index, set] = useState<number | null>(null);
  return (
    <>
      <div className={"gallery count" + images.length}>
        {images.map((src, i) => (
          <button key={i} onClick={() => set(i)}>
            <img loading="lazy" src={src} alt={"查看动态配图 " + (i + 1)} />
          </button>
        ))}
      </div>
      {index !== null && (
        <Lightbox images={images} start={index} close={() => set(null)} />
      )}
    </>
  );
}

export function ArticleImage({
  src,
  alt = "",
  ...props
}: React.ComponentPropsWithoutRef<"img">) {
  const [open, setOpen] = useState(false);
  if (typeof src !== "string") return <img {...props} src={src} alt={alt} />;
  return (
    <>
      <button
        className="article-image"
        aria-label={"放大查看 " + alt}
        onClick={() => setOpen(true)}
      >
        <img {...props} src={src} alt={alt} />
      </button>
      {open && (
        <Lightbox
          images={[src]}
          start={0}
          alt={alt}
          close={() => setOpen(false)}
        />
      )}
    </>
  );
}

export function Lightbox({
  details,
  images,
  start,
  alt = "动态大图",
  close,
  total,
  hasMore = false,
  loadingMore = false,
  onLoadMore,
}: {
  details?: { caption: string | null; shotInfo: string | null }[];
  images: string[];
  start: number;
  alt?: string;
  close: () => void;
  total?: number;
  hasMore?: boolean;
  loadingMore?: boolean;
  onLoadMore?: () => Promise<number>;
}) {
  const [index, set] = useState(start);
  const [waitingNext, setWaitingNext] = useState(false);
  const [endNote, setEndNote] = useState("");
  const ref = useRef<HTMLDialogElement>(null);
  const swipe = useRef<{ x: number; y: number } | null>(null);
  const swiped = useRef(false);
  const advancingRef = useRef(false);
  const paginated = Boolean(onLoadMore);
  const displayTotal = total ?? images.length;

  useEffect(() => {
    ref.current?.showModal();
  }, []);

  useEffect(() => {
    if (!paginated || !hasMore || !onLoadMore) return;
    if (index === images.length - 1 && !loadingMore) {
      void onLoadMore();
    }
  }, [paginated, hasMore, onLoadMore, index, images.length, loadingMore]);

  useEffect(() => {
    if (waitingNext && images.length > index + 1) {
      set(index + 1);
      setWaitingNext(false);
      setEndNote("");
      advancingRef.current = false;
    }
  }, [waitingNext, images.length, index]);

  async function move(n: number) {
    if (n < 0) {
      setEndNote("");
      if (paginated) {
        if (index === 0) {
          setEndNote("已是第一张");
          return;
        }
        set(index - 1);
      } else {
        set((current) => (current + n + images.length) % images.length);
      }
      return;
    }

    if (!paginated) {
      set((current) => (current + n + images.length) % images.length);
      return;
    }

    if (index + 1 < images.length) {
      setEndNote("");
      set(index + 1);
      return;
    }

    if (hasMore && onLoadMore) {
      if (advancingRef.current) return;
      advancingRef.current = true;
      setWaitingNext(true);
      setEndNote("正在加载下一页…");
      const added = await onLoadMore();
      if (added > 0) {
        // State update triggers the effect above to advance seamlessly.
        setEndNote("");
      } else if (added === 0) {
        setWaitingNext(false);
        advancingRef.current = false;
        setEndNote("已是最后一张");
      } else {
        setWaitingNext(false);
        advancingRef.current = false;
        setEndNote("加载下一页失败，请重试");
      }
      return;
    }

    setEndNote("已是最后一张");
  }

  const canSwipe = images.length > 1 || hasMore;
  const currentDetail = details?.[index];
  const atStart = paginated && index === 0;
  const atEnd = paginated && index >= images.length - 1 && !hasMore;

  return createPortal(
    <dialog
      aria-label="图片预览"
      onClose={close}
      className={canSwipe ? "lightbox swipeable" : "lightbox"}
      ref={ref}
      onPointerDown={(e) => {
        swiped.current = false;
        swipe.current = null;
        if (
          !canSwipe ||
          !e.isPrimary ||
          (e.target as Element).closest("button")
        )
          return;
        swipe.current = { x: e.clientX, y: e.clientY };
      }}
      onPointerCancel={() => {
        swipe.current = null;
      }}
      onPointerUp={(e) => {
        if (!swipe.current) return;
        const dx = e.clientX - swipe.current.x;
        const dy = e.clientY - swipe.current.y;
        swipe.current = null;
        if (Math.abs(dx) < 42 || Math.abs(dx) < Math.abs(dy) * 1.4) return;
        swiped.current = true;
        void move(dx < 0 ? 1 : -1);
      }}
      onClick={(e) => {
        if (!swiped.current && e.target === ref.current) ref.current.close();
      }}
      onKeyDown={(e) => {
        if (e.key === "ArrowRight") void move(1);
        if (e.key === "ArrowLeft") void move(-1);
      }}
    >
      <img
        src={images[index]}
        alt={currentDetail?.caption || alt}
        style={details ? { maxHeight: "68dvh" } : undefined}
        draggable={false}
      />
      <button
        className="icon close"
        aria-label="关闭"
        onClick={() => ref.current?.close()}
      >
        <X />
      </button>
      {details && (
        <p className="photo-note">
          {currentDetail?.caption}
          <small>{currentDetail?.shotInfo}</small>
        </p>
      )}
      {endNote && (
        <p className="lightbox-hint" role="status" aria-live="polite">
          {endNote}
        </p>
      )}
      {(images.length > 1 || details) && (
        <div>
          {(images.length > 1 || hasMore) && (
            <button
              className="icon"
              aria-label="上一张"
              disabled={atStart}
              onClick={() => void move(-1)}
            >
              <ChevronLeft />
            </button>
          )}
          <span aria-live="polite">
            {String(index + 1).padStart(details ? 2 : 1, "0")} /{" "}
            {String(displayTotal).padStart(details ? 2 : 1, "0")}
          </span>
          {(images.length > 1 || hasMore) && (
            <button
              className="icon"
              aria-label={waitingNext ? "加载中" : "下一张"}
              disabled={atEnd || waitingNext}
              onClick={() => void move(1)}
            >
              <ChevronRight />
            </button>
          )}
        </div>
      )}
    </dialog>,
    document.body,
  );
}
