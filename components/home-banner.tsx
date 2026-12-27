"use client";

import { useEffect, useState, type CSSProperties } from "react";
import { cssUrl, isStarryBanner } from "@/lib/site-config";

function readTheme(): "day" | "night" {
  if (typeof document === "undefined") return "day";
  return document.documentElement.dataset.theme === "dark" ? "night" : "day";
}

export function HomeBanner({ day, night }: { day: string; night: string }) {
  const same = day === night;
  const [loaded, setLoaded] = useState<{ day: boolean; night: boolean }>({
    day: false,
    night: false,
  });

  useEffect(() => {
    if (same) return;
    const sync = () => {
      const mode = readTheme();
      setLoaded((prev) =>
        prev[mode] ? prev : { ...prev, [mode]: true },
      );
    };
    sync();
    const observer = new MutationObserver(sync);
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["data-theme"],
    });
    return () => observer.disconnect();
  }, [same]);

  const dayTone = isStarryBanner(day) ? "starry" : "custom";
  const nightTone = isStarryBanner(night) ? "starry" : "custom";

  if (same) {
    return (
      <div
        className="home-banner-media"
        data-day-tone={dayTone}
        data-night-tone={nightTone}
        aria-hidden="true"
      >
        <div
          className="home-banner-img home-banner-single"
          style={{ backgroundImage: cssUrl(day) }}
        />
      </div>
    );
  }

  return (
    <div
      className="home-banner-media"
      data-day-tone={dayTone}
      data-night-tone={nightTone}
      data-day-ready={loaded.day ? "true" : undefined}
      data-night-ready={loaded.night ? "true" : undefined}
      style={
        {
          "--banner-day": cssUrl(day),
          "--banner-night": cssUrl(night),
        } as CSSProperties
      }
      aria-hidden="true"
    >
      <div className="home-banner-img home-banner-img-day" />
      <div className="home-banner-img home-banner-img-night" />
    </div>
  );
}
