"use client";

import { createContext, useContext, useEffect, useState } from "react";
import { Check, Link2 } from "lucide-react";
import { relative } from "@/lib/labels";

const Clock = createContext<number | null>(null);

// Share one timer across all rows, starting with the exact server timestamp.
export function MomentClock({
  initial,
  enabled,
  children,
}: {
  initial: number;
  enabled: boolean;
  children: React.ReactNode;
}) {
  const [now, setNow] = useState(initial);
  useEffect(() => {
    if (!enabled) return;
    const timer = window.setInterval(() => setNow(Date.now()), 60000);
    return () => window.clearInterval(timer);
  }, [enabled]);
  return (
    <Clock.Provider value={enabled ? Math.max(now, initial) : null}>
      {children}
    </Clock.Provider>
  );
}

export function MomentTime({
  value,
  full,
  grouped,
}: {
  value: Date;
  full: string;
  grouped: boolean;
}) {
  const now = useContext(Clock);
  const [expanded, setExpanded] = useState(false);
  const label = now ? relative(value, now) : full;
  const text =
    !grouped && label !== full ? full.slice(0, 10) + " · " + label : label;
  const stamp = (
    <time dateTime={value.toISOString()} title={full}>
      {expanded ? full : text}
    </time>
  );
  return text === full ? (
    stamp
  ) : (
    <button
      type="button"
      aria-label={"完整时间 " + full}
      aria-pressed={expanded}
      onClick={() => setExpanded(!expanded)}
    >
      {stamp}
    </button>
  );
}

export function CopyLink({ id }: { id: string }) {
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (location.hash === "#" + id)
      document.getElementById(id)?.scrollIntoView();
  }, [id]);
  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(false), 2000);
    return () => window.clearTimeout(timer);
  }, [copied]);
  async function copy() {
    const url = new URL("/moments#" + encodeURIComponent(id), location.origin)
      .href;
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
    } catch {
      window.prompt("复制这条动态的链接", url);
    }
  }
  return (
    <button type="button" onClick={copy} aria-live="polite">
      {copied ? (
        <>
          <Check size={14} />
          已复制
        </>
      ) : (
        <>
          <Link2 size={14} />
          复制链接
        </>
      )}
    </button>
  );
}
