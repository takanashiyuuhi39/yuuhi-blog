"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import {
  Search,
  X,
  FileText,
  Sparkles,
  BookOpen,
  Images,
  FolderGit2,
  CornerDownLeft,
} from "lucide-react";
import type {
  SearchResultGroup,
  SearchResultItem,
  SearchResultType,
} from "@/lib/search";

const typeIcons: Record<SearchResultType, typeof FileText> = {
  post: FileText,
  moment: Sparkles,
  shelf: BookOpen,
  album: Images,
  work: FolderGit2,
};

function highlightMatch(text: string, query: string) {
  if (!query || !text) return text;
  const idx = text.toLowerCase().indexOf(query.toLowerCase());
  if (idx === -1) return text;
  return (
    <>
      {text.slice(0, idx)}
      <mark className="search-mark">{text.slice(idx, idx + query.length)}</mark>
      {text.slice(idx + query.length)}
    </>
  );
}

export function SearchButton() {
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setOpen((prev) => !prev);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const close = useCallback(() => {
    setOpen(false);
    requestAnimationFrame(() => triggerRef.current?.focus());
  }, []);

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        className="icon search-trigger"
        onClick={() => setOpen(true)}
        aria-label="全站搜索"
        aria-haspopup="dialog"
        aria-expanded={open}
        title="搜索（Ctrl / Cmd + K）"
      >
        <Search size={18} />
      </button>
      {open && <SearchDialog close={close} />}
    </>
  );
}

function SearchDialog({ close }: { close: () => void }) {
  const router = useRouter();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const itemRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const [query, setQuery] = useState("");
  const [groups, setGroups] = useState<SearchResultGroup[]>([]);
  const [activeQuery, setActiveQuery] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);

  const flatItems = useMemo<SearchResultItem[]>(
    () => groups.flatMap((g) => g.items),
    [groups],
  );

  useEffect(() => {
    const dialog = dialogRef.current;
    if (dialog && !dialog.open) {
      dialog.showModal();
    }
    inputRef.current?.focus();
  }, []);

  useEffect(() => {
    const trimmed = query.replace(/\s+/g, " ").trim();
    if (!trimmed) {
      setGroups([]);
      setActiveQuery("");
      setError("");
      setLoading(false);
      setActiveIndex(0);
      return;
    }

    const controller = new AbortController();
    setLoading(true);
    setError("");

    const timer = window.setTimeout(async () => {
      try {
        const res = await fetch(
          `/api/search?q=${encodeURIComponent(trimmed)}`,
          { signal: controller.signal },
        );
        const data = await res.json();
        if (!res.ok) {
          setError(data.error || "搜索失败，请稍后重试。");
          setGroups([]);
          return;
        }
        setGroups(Array.isArray(data.groups) ? data.groups : []);
        setActiveQuery(data.query || trimmed);
        setActiveIndex(0);
      } catch (err) {
        if ((err as Error).name !== "AbortError") {
          setError("网络请求失败，请稍后再试。");
        }
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }, 220);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [query]);

  useEffect(() => {
    const el = itemRefs.current[activeIndex];
    if (el) el.scrollIntoView({ block: "nearest" });
  }, [activeIndex]);

  function navigate(item: SearchResultItem) {
    dialogRef.current?.close();
    router.push(item.href);
  }

  function handleKeyDown(e: React.KeyboardEvent) {
    if (e.key === "ArrowDown") {
      if (!flatItems.length) return;
      e.preventDefault();
      setActiveIndex((prev) => (prev + 1) % flatItems.length);
    } else if (e.key === "ArrowUp") {
      if (!flatItems.length) return;
      e.preventDefault();
      setActiveIndex(
        (prev) => (prev - 1 + flatItems.length) % flatItems.length,
      );
    } else if (e.key === "Enter" && !e.nativeEvent.isComposing) {
      const target = flatItems[activeIndex];
      if (target) {
        e.preventDefault();
        navigate(target);
      }
    }
  }

  let runningIndex = -1;

  return createPortal(
    <dialog
      ref={dialogRef}
      className="search-dialog"
      aria-label="全站搜索"
      onClose={close}
      onClick={(e) => {
        if (e.target === dialogRef.current) dialogRef.current.close();
      }}
      onKeyDown={handleKeyDown}
    >
      <div className="search-panel">
        <div className="search-bar">
          <Search size={18} className="search-bar-icon" aria-hidden="true" />
          <input
            ref={inputRef}
            type="search"
            value={query}
            maxLength={60}
            autoComplete="off"
            placeholder="搜索文章、动态、阅览、相册…"
            aria-label="搜索关键词"
            aria-controls="search-results-list"
            aria-activedescendant={
              flatItems[activeIndex]
                ? `search-opt-${activeIndex}`
                : undefined
            }
            onChange={(e) => setQuery(e.target.value)}
          />
          <button
            type="button"
            className="icon search-close"
            aria-label="关闭搜索"
            onClick={() => dialogRef.current?.close()}
          >
            <X size={18} />
          </button>
        </div>

        <div
          id="search-results-list"
          className="search-results"
          role="listbox"
          aria-label="搜索结果"
        >
          {error ? (
            <p className="search-state search-error" role="alert">
              {error}
            </p>
          ) : !query.trim() ? (
            <p className="search-state">
              输入关键词检索全站公开内容（仅含已发布文章与公开记录）
            </p>
          ) : loading && !flatItems.length ? (
            <p className="search-state" aria-live="polite">
              正在检索…
            </p>
          ) : !flatItems.length && !loading ? (
            <p className="search-state" aria-live="polite">
              没有找到与「{activeQuery || query.trim()}」相关的内容
            </p>
          ) : (
            groups.map((group) => {
              const Icon = typeIcons[group.type];
              return (
                <section key={group.type} className="search-group">
                  <div className="search-group-title">
                    <Icon size={13} aria-hidden="true" />
                    <span>{group.label}</span>
                  </div>
                  {group.items.map((item) => {
                    runningIndex += 1;
                    const idx = runningIndex;
                    const selected = idx === activeIndex;
                    return (
                      <button
                        key={item.id}
                        id={`search-opt-${idx}`}
                        ref={(el) => {
                          itemRefs.current[idx] = el;
                        }}
                        type="button"
                        role="option"
                        aria-selected={selected}
                        className={
                          selected ? "search-item is-active" : "search-item"
                        }
                        onMouseEnter={() => setActiveIndex(idx)}
                        onClick={() => navigate(item)}
                      >
                        <div className="search-item-head">
                          <span className="search-item-title">
                            {highlightMatch(item.title, activeQuery)}
                          </span>
                          {selected && (
                            <CornerDownLeft
                              size={13}
                              className="search-enter"
                              aria-hidden="true"
                            />
                          )}
                        </div>
                        {item.snippet && (
                          <p className="search-item-snippet">
                            {highlightMatch(item.snippet, activeQuery)}
                          </p>
                        )}
                        {item.meta && (
                          <span className="search-item-meta">{item.meta}</span>
                        )}
                      </button>
                    );
                  })}
                </section>
              );
            })
          )}
        </div>

        <div className="search-footer" aria-hidden="true">
          <span>
            <kbd>↑</kbd> <kbd>↓</kbd> 选择
          </span>
          <span>
            <kbd>Enter</kbd> 前往
          </span>
          <span>
            <kbd>Esc</kbd> 关闭
          </span>
          {loading && flatItems.length > 0 && (
            <span className="search-footer-busy">更新中…</span>
          )}
        </div>
      </div>
    </dialog>,
    document.body,
  );
}
