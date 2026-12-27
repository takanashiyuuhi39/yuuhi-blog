"use client";
import { useState } from "react";

export function ShelfCover({
  src,
  fallbackSrc,
  title,
}: {
  src: string;
  fallbackSrc?: string;
  title: string;
}) {
  const candidates = [src, fallbackSrc]
    .filter((u): u is string => Boolean(u))
    .filter((u, idx, arr) => arr.indexOf(u) === idx);
  const [stage, setStage] = useState(0);
  const [loaded, setLoaded] = useState("");
  const current = candidates[stage] ?? "";
  const isFallbackLandscape = Boolean(
    fallbackSrc && /\/header\.jpg(?:[?#]|$)/i.test(current),
  );

  return (
    <span
      className={
        isFallbackLandscape ? "cover-frame cover-landscape" : "cover-frame"
      }
    >
      <span
        className="shelf-placeholder"
        aria-hidden="true"
        style={current && loaded === current ? { opacity: 0 } : undefined}
      >
        {Array.from(title).slice(0, 6).join("")}
      </span>
      {current && (
        <img
          key={current}
          ref={(img) => {
            if (img?.complete && img.naturalWidth) setLoaded(current);
          }}
          loading="lazy"
          referrerPolicy="no-referrer"
          src={current}
          alt={title + "封面"}
          style={{ opacity: loaded === current ? 1 : 0 }}
          onLoad={() => setLoaded(current)}
          onError={() => {
            setLoaded("");
            if (stage + 1 < candidates.length) {
              setStage(stage + 1);
            }
          }}
        />
      )}
    </span>
  );
}
