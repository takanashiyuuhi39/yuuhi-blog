"use client";
import { useCallback, useEffect, useState, useRef } from "react";
import { usePathname } from "next/navigation";
import {
  greetings,
  groupLines,
  isLate,
  pageLines,
  pickLine,
} from "./mascot-lines";
import { Bed, Cat, Info } from "lucide-react";
import type { Portrait } from "@/lib/community";
import type { mount } from "./live2d";

const restKey = "yuuhi.mascot.rest";
const seen = new Set<string>();

function hasSeen(path: string) {
  if (seen.has(path)) return true;
  try {
    return sessionStorage.getItem("yuuhi.mascot.hint:" + path) === "1";
  } catch {
    return false;
  }
}

function markSeen(path: string) {
  seen.add(path);
  try {
    sessionStorage.setItem("yuuhi.mascot.hint:" + path, "1");
  } catch {
    // The in-memory set still covers client-side navigation.
  }
}

export function Mascot({
  mascotMode,
  mascotUrl,
  live2dScale,
  live2dLoadStrategy,
  live2dModelUrl,
  mascotAttribution,
  quotes,
  pageQuotes,
}: Portrait) {
  const [reducedMotion, setReducedMotion] = useState<boolean | null>(null);
  const [hidden, hide] = useState(false);
  const [info, setInfo] = useState(false);
  const [hover, setHover] = useState(false);
  const [requested, start] = useState(false);
  const [failed, fail] = useState(false);
  const [broken, setBroken] = useState(false);
  const [ready, setReady] = useState(false);
  const path = usePathname();
  const [imageReady, setImageReady] = useState(false);
  const lastQuote = useRef<string | undefined>(undefined);
  const taps = useRef<number[]>([]);
  const [quote, setQuote] = useState<{ text: string; path: string } | null>(
    null,
  );
  const host = useRef<HTMLDivElement>(null);
  const player = useRef<ReturnType<typeof mount> | null>(null);
  const live = mascotMode === "live2d";
  const eligible = live && reducedMotion === false && !failed;
  const autoLoad = live2dLoadStrategy === "idle";
  const active = eligible && requested && !hidden;
  useEffect(() => {
    const reduced = matchMedia("(prefers-reduced-motion: reduce)");
    function sync() {
      setReducedMotion(reduced.matches);
    }
    try {
      hide(localStorage.getItem(restKey) === "1");
    } catch {
      // Storage can be unavailable in private browsing.
    }
    sync();
    reduced.addEventListener("change", sync);
    return () => reduced.removeEventListener("change", sync);
  }, []);
  useEffect(() => {
    if (!eligible || hidden || requested || !autoLoad) return;
    const go = () => {
      if (!document.hidden) start(true);
    };
    let cancel = () => {};
    function queue() {
      cancel();
      if (document.hidden) return;
      if (typeof requestIdleCallback === "function") {
        const id = requestIdleCallback(go, { timeout: 3000 });
        cancel = () => cancelIdleCallback(id);
      } else {
        const id = setTimeout(go, 1200);
        cancel = () => clearTimeout(id);
      }
    }
    if (document.readyState === "complete") queue();
    else window.addEventListener("load", queue);
    document.addEventListener("visibilitychange", queue);
    return () => {
      cancel();
      window.removeEventListener("load", queue);
      document.removeEventListener("visibilitychange", queue);
    };
  }, [eligible, hidden, requested, autoLoad]);
  useEffect(() => {
    if (!active || !host.current) return;
    let cancelled = false;
    const parent = host.current;
    const stage = document.createElement("iframe");
    stage.title = "Live2D";
    stage.tabIndex = -1;
    const fallback = () => {
      if (!cancelled) fail(true);
    };
    async function launch() {
      // Test before requesting even the runtime. Release the probe immediately.
      const gl = document.createElement("canvas").getContext("webgl2");
      if (!gl || gl.isContextLost()) return fallback();
      gl.getExtension("WEBGL_lose_context")?.loseContext();
      const { mount } = await import("./live2d");
      if (cancelled) return;
      parent.append(stage);
      player.current = mount(
        stage,
        live2dModelUrl,
        () => {
          if (!cancelled) setReady(true);
        },
        fallback,
      );
    }
    const timer = setTimeout(() => void launch().catch(fallback), 0);
    return () => {
      cancelled = true;
      clearTimeout(timer);
      try {
        player.current?.dispose();
      } finally {
        player.current = null;
        stage.remove();
        setReady(false);
      }
    };
  }, [active, live2dModelUrl]);
  const show = active && ready;
  const available =
    !hidden && (live ? show : imageReady && !broken && !!mascotUrl);
  const credit = !!mascotAttribution && (info || hover);
  const message = credit
    ? mascotAttribution
    : quote?.path === path && quote.text;

  const say = useCallback(
    (pool: string[]) => {
      const text = pickLine(pool, lastQuote.current);
      if (!text) return;
      lastQuote.current = text;
      setQuote({ text, path });
    },
    [path],
  );

  useEffect(() => {
    setQuote(null);
    setInfo(false);
    setHover(false);
  }, [path]);

  useEffect(() => {
    if (!quote) return;
    const timer = setTimeout(() => setQuote(null), 4500);
    return () => clearTimeout(timer);
  }, [quote]);

  useEffect(() => {
    const lines = pageLines(path, pageQuotes);
    if (!available || credit || !lines.length || hasSeen(path)) return;
    let timer: number | undefined;
    function schedule() {
      window.clearTimeout(timer);
      if (document.hidden || hasSeen(path)) return;
      timer = window.setTimeout(() => {
        if (document.hidden || hasSeen(path)) return;
        markSeen(path);
        say(isLate() ? groupLines("night", pageQuotes) : lines);
      }, 1000);
    }
    schedule();
    document.addEventListener("visibilitychange", schedule);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", schedule);
    };
  }, [available, credit, path, pageQuotes, say]);

  useEffect(() => {
    if (!message) return;
    function dismiss(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
      setInfo(false);
      setHover(false);
      setQuote(null);
    }
    document.addEventListener("keydown", dismiss);
    return () => document.removeEventListener("keydown", dismiss);
  }, [message]);

  function greet() {
    // Manual interaction takes precedence over a pending automatic hint.
    markSeen(path);
    setInfo(false);
    setHover(false);
    if (show) player.current?.greet();
    const now = Date.now();
    const last = taps.current.at(-1);
    taps.current = [...taps.current.slice(-2), now];
    if (taps.current.length === 3 && now - taps.current[0] <= 3000) {
      say(groupLines("rapidTap", pageQuotes));
    } else if (last === undefined || now - last > 180000) {
      say(
        isLate()
          ? [...groupLines("night", pageQuotes), ...greetings]
          : greetings,
      );
    } else {
      const lines = [
        ...pageLines(path, pageQuotes),
        ...quotes,
        ...(isLate() ? groupLines("night", pageQuotes) : []),
      ];
      say(lines.length ? lines : greetings);
    }
  }

  useEffect(() => {
    if (!active) return;
    const style = document.body.style;
    style.setProperty("--noir-scale", String(live2dScale));
    return () => {
      style.removeProperty("--noir-scale");
    };
  }, [active, live2dScale]);

  function rest(value: boolean) {
    hide(value);
    setQuote(null);
    setHover(false);
    setInfo(false);
    if (!value && eligible) start(true);
    try {
      if (value) localStorage.setItem(restKey, "1");
      else localStorage.removeItem(restKey);
    } catch {
      // In-memory state still survives SPA navigation.
    }
  }

  if (reducedMotion === null || (live ? !eligible : !mascotUrl || broken))
    return null;
  if (hidden)
    return (
      <button
        className="mascot-wake"
        aria-label="唤醒看板娘"
        onClick={() => rest(false)}
      >
        看板娘休息中
      </button>
    );
  if (live && !autoLoad && !requested)
    return (
      <button
        type="button"
        className="mascot-wake mascot-launch"
        aria-label="加载 Live2D 看板娘"
        onClick={() => start(true)}
      >
        <Cat size={18} aria-hidden />
      </button>
    );
  return (
    <div
      className="site-mascot"
      data-live={live}
      data-ready={show}
      inert={live && !show}
    >
      {message && (
        <span
          key={message}
          className="mascot-bubble surface-card"
          role="status"
        >
          {message}
        </span>
      )}
      <div className="mascot-controls">
        <button
          type="button"
          aria-label="让看板娘休息"
          title="让看板娘休息"
          onClick={() => rest(true)}
        >
          <Bed size={16} aria-hidden />
        </button>
        {mascotAttribution && (
          <button
            type="button"
            aria-label="看板娘署名"
            aria-expanded={!!credit}
            onMouseEnter={() => setHover(true)}
            onMouseLeave={() => setHover(false)}
            onBlur={() => {
              setInfo(false);
              setHover(false);
            }}
            onClick={() => {
              setHover(false);
              setInfo(!info);
              setQuote(null);
            }}
          >
            <Info size={16} aria-hidden />
          </button>
        )}
      </div>
      {active && <div ref={host} aria-hidden className="live-stage" />}
      <button
        className="mascot-touch"
        aria-label="和看板娘打招呼"
        onClick={(event) => {
          greet();
          if (!live && !reducedMotion) {
            event.currentTarget.animate?.(
              [
                { translate: "0 0" },
                { translate: "0 -4px" },
                { translate: "0 0" },
              ],
              { duration: 260, easing: "ease-out" },
            );
          }
        }}
      >
        {!live && (
          <img
            src={mascotUrl}
            alt=""
            decoding="async"
            onLoad={() => setImageReady(true)}
            onError={() => setBroken(true)}
          />
        )}
      </button>
    </div>
  );
}
