"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname, useSearchParams } from "next/navigation";

export function RouteProgress() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const routeKey = `${pathname}?${searchParams.toString()}`;
  const [state, setState] = useState<"idle" | "loading" | "done">("idle");
  const timerRef = useRef<number | null>(null);
  const doneRef = useRef<number | null>(null);
  const prevKeyRef = useRef(routeKey);

  function clearTimers() {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    if (doneRef.current !== null) {
      window.clearTimeout(doneRef.current);
      doneRef.current = null;
    }
  }

  useEffect(() => {
    if (prevKeyRef.current === routeKey) return;
    prevKeyRef.current = routeKey;
    clearTimers();
    setState((current) => (current === "loading" ? "done" : "idle"));
    doneRef.current = window.setTimeout(() => {
      setState("idle");
    }, 280);
  }, [routeKey]);

  useEffect(() => {
    function handleClick(event: MouseEvent) {
      if (
        event.defaultPrevented ||
        event.button !== 0 ||
        event.metaKey ||
        event.ctrlKey ||
        event.shiftKey ||
        event.altKey
      )
        return;

      const target = event.target;
      if (!(target instanceof Element)) return;
      const anchor = target.closest("a");
      if (!anchor) return;
      if (
        anchor.target === "_blank" ||
        anchor.hasAttribute("download") ||
        anchor.dataset.noProgress === "true"
      )
        return;

      const rawHref = anchor.getAttribute("href");
      if (!rawHref || rawHref.startsWith("#")) return;

      let url: URL;
      try {
        url = new URL(anchor.href, window.location.href);
      } catch {
        return;
      }
      if (url.origin !== window.location.origin) return;
      if (
        url.pathname === window.location.pathname &&
        url.search === window.location.search
      )
        return;

      clearTimers();
      setState("loading");
      timerRef.current = window.setTimeout(() => {
        setState("idle");
      }, 6000);
    }

    document.addEventListener("click", handleClick, true);
    return () => {
      document.removeEventListener("click", handleClick, true);
      clearTimers();
    };
  }, []);

  return (
    <div
      className={`route-progress route-progress-${state}`}
      aria-hidden="true"
    />
  );
}
