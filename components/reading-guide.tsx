"use client";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { List, X } from "lucide-react";
import type { Reading } from "@/lib/site-config";

export type Heading = { id: string; text: string; level: number };
const kana =
  "あいうえおかきくけこさしすせそたちつてとなにぬねのはひふへほまみむめもやゆよらりるれろわをん";
function number(index: number, style: Reading["numbering"]) {
  if (style === "number") return String(index + 1).padStart(2, "0");
  let label = "";
  for (let i = index; i >= 0; i = Math.floor(i / kana.length) - 1)
    label = kana[i % kana.length] + label;
  return label;
}

export function ReadingGuide({
  headings,
  settings,
}: {
  headings: Heading[];
  settings: Reading;
}) {
  const [active, setActive] = useState(headings[0]?.id);
  const [tools, setTools] = useState<HTMLElement | null>(null);
  const bar = useRef<HTMLDivElement>(null);
  const drawer = useRef<HTMLDialogElement>(null);
  const desktop = useRef<HTMLElement>(null);
  const pinnedAtEnd = useRef<string | null>(null);
  const toc = settings.toc && headings.length > 0;
  useEffect(() => {
    setTools(document.getElementById("reading-tools"));
  }, []);
  useEffect(() => {
    const body = document.getElementById("article-body");
    if (!body || (!toc && !settings.progress)) return;
    const titles = toc
      ? headings
          .map((h) => document.getElementById(h.id))
          .filter((el) => el !== null)
      : [];
    const header = document.querySelector("header");
    let frame = 0;
    let offsets: number[] = [];
    function measure() {
      offsets = titles.map(
        (title) => title.getBoundingClientRect().top + window.scrollY,
      );
      schedule();
    }
    const update = () => {
      frame = 0;
      const bounds = body.getBoundingClientRect();
      const top = (header?.offsetHeight ?? 86) + 24;
      const distance = Math.max(
        1,
        bounds.bottom + window.scrollY - window.innerHeight,
        Math.min(
          window.innerHeight / 3,
          document.documentElement.scrollHeight - window.innerHeight,
        ),
      );
      const atBottom =
        window.scrollY > 0 &&
        window.scrollY + window.innerHeight >=
          document.documentElement.scrollHeight - 2;
      if (bar.current) {
        const progress = atBottom
          ? 1
          : Math.max(0, Math.min(1, window.scrollY / distance));
        bar.current.style.transform = "scaleX(" + progress + ")";
      }
      if (titles.length) {
        const line =
          window.scrollY + top + Math.min(140, window.innerHeight * 0.15);
        const index = offsets.findLastIndex((y) => y <= line);
        if (!atBottom) pinnedAtEnd.current = null;
        setActive(
          atBottom
            ? (pinnedAtEnd.current ?? titles[titles.length - 1].id)
            : titles[Math.max(0, index)].id,
        );
      }
    };
    function schedule() {
      if (!frame) frame = requestAnimationFrame(update);
    }
    // Update heading positions after images, fonts or folded code change the layout.
    const observer = new IntersectionObserver(measure, {
      rootMargin: "-100px 0px -50% 0px",
    });
    titles.forEach((title) => observer.observe(title));
    const resize = new ResizeObserver(measure);
    resize.observe(body);
    measure();
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", measure);
    return () => {
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", measure);
      cancelAnimationFrame(frame);
      observer.disconnect();
      resize.disconnect();
    };
  }, [headings, toc, settings.progress]);
  useEffect(() => {
    const list = desktop.current;
    const item = list?.querySelector<HTMLElement>("[aria-current]");
    if (!list || !item) return;
    const offset = item.offsetTop - list.scrollTop;
    if (offset < 0 || offset + item.offsetHeight > list.clientHeight)
      list.scrollTop = item.offsetTop - list.clientHeight / 2;
  }, [active]);
  function jump(e: React.MouseEvent<HTMLAnchorElement>, id: string) {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    const el = document.getElementById(id);
    if (!el) return;
    e.preventDefault();
    drawer.current?.close();
    if (
      window.scrollY + window.innerHeight >=
      document.documentElement.scrollHeight - 2
    ) {
      pinnedAtEnd.current = id;
      setActive(id);
    }
    history.replaceState(null, "", "#" + encodeURIComponent(id));
    el.scrollIntoView({
      block: "start",
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches
        ? "instant"
        : "smooth",
    });
  }
  const links = toc && (
    <div className="contents-list">
      {headings.map((h, i) => (
        <a
          key={h.id}
          href={"#" + encodeURIComponent(h.id)}
          data-level={h.level}
          aria-current={active === h.id ? "location" : undefined}
          onClick={(e) => jump(e, h.id)}
        >
          {settings.numbering !== "none" && (
            <span>{number(i, settings.numbering)}</span>
          )}
          {h.text}
        </a>
      ))}
    </div>
  );
  return (
    <>
      {settings.progress && (
        <div className="read-progress" aria-hidden ref={bar} />
      )}
      {toc && (
        <>
          <aside
            className="desktop-contents"
            aria-label="文章目录"
            ref={desktop}
          >
            <div className="contents-title">
              目录 <em>Contents</em>
            </div>
            {links}
          </aside>
          {tools &&
            createPortal(
              <button
                aria-label="展开目录"
                aria-haspopup="dialog"
                className="open-contents"
                onClick={() => drawer.current?.showModal()}
              >
                <List size={17} />
                目录
              </button>,
              tools,
            )}
          <dialog
            className="contents-sheet"
            aria-label="文章目录"
            ref={drawer}
            onClick={(e) => {
              if (e.target === drawer.current) drawer.current.close();
            }}
          >
            <div>
              <div className="contents-title">
                目录 <em>Contents</em>
                <button
                  className="icon"
                  aria-label="关闭目录"
                  onClick={() => drawer.current?.close()}
                >
                  <X />
                </button>
              </div>
              {links}
            </div>
          </dialog>
        </>
      )}
    </>
  );
}
