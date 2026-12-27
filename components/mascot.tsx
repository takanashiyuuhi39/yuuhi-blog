"use client";
import { useEffect, useState, useRef } from "react";
import { Bed, Cat, Info } from "lucide-react";
import type { Portrait } from "@/lib/community";
import type { mount } from "./live2d";

const restKey = "yuuhi.mascot.rest";

export function Mascot({
  mascotMode,
  mascotUrl,
  live2dScale,
  live2dLoadStrategy,
  live2dModelUrl,
  mascotAttribution,
  quotes,
}: Portrait) {
  const [reducedMotion, setReducedMotion] = useState<boolean | null>(null);
  const [hidden, hide] = useState(false);
  const [info, setInfo] = useState(false);
  const [hover, setHover] = useState(false);
  const [requested, start] = useState(false);
  const [failed, fail] = useState(false);
  const [broken, setBroken] = useState(false);
  const [ready, setReady] = useState(false);
  const [clicks, tap] = useState(0);
  const [speaking, speak] = useState(false);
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
  useEffect(() => {
    if (!speaking) return;
    const timer = setTimeout(() => speak(false), 4500);
    return () => clearTimeout(timer);
  }, [clicks, speaking]);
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
    speak(false);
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
  const show = active && ready;
  const credit = mascotAttribution && (info || hover);
  const message = credit
    ? mascotAttribution
    : speaking && quotes.length > 0 && quotes[(clicks - 1) % quotes.length];
  return (
    <div
      className="site-mascot"
      data-live={live}
      data-ready={show}
      inert={live && !show}
      onKeyDown={(event) => {
        if (event.key === "Escape") {
          setInfo(false);
          setHover(false);
          speak(false);
        }
      }}
    >
      {message && (
        <span className="mascot-bubble surface-card" role="status">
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
              speak(false);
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
        onClick={() => {
          setInfo(false);
          if (show) player.current?.greet();
          if (quotes.length) {
            tap((n) => n + 1);
            speak(true);
          }
        }}
      >
        {!live && (
          <img
            src={mascotUrl}
            alt=""
            decoding="async"
            onError={() => setBroken(true)}
          />
        )}
      </button>
    </div>
  );
}
