"use client";

import { useState } from "react";
import { ArrowUpRight, Play, X } from "lucide-react";
import { neteaseEmbedUrl, neteaseSongUrl } from "@/lib/shelf-embed";

export function NeteasePlayer({
  provider,
  id,
  title,
}: {
  provider?: string | null;
  id?: string | null;
  title?: string;
}) {
  const [open, setOpen] = useState(false);
  const embedSrc = neteaseEmbedUrl(provider, id);
  const songHref = neteaseSongUrl(provider, id);
  if (!embedSrc || !songHref) return null;

  return (
    <div className="netease-box">
      {!open ? (
        <button
          type="button"
          className="netease-trigger"
          aria-expanded={false}
          onClick={() => setOpen(true)}
        >
          <Play size={12} fill="currentColor" strokeWidth={0} aria-hidden />
          试听
        </button>
      ) : (
        <div className="netease-panel">
          <div className="netease-head">
            <span>网易云音乐试听</span>
            <div className="netease-actions">
              <a
                href={songHref}
                target="_blank"
                rel="noopener noreferrer"
                className="netease-ext"
              >
                前往原站
                <ArrowUpRight size={13} />
              </a>
              <button
                type="button"
                className="netease-close"
                aria-label="收起试听"
                onClick={() => setOpen(false)}
              >
                <X size={14} />
                收起
              </button>
            </div>
          </div>
          <div className="netease-frame">
            <iframe
              src={embedSrc}
              title={title ? `${title} · 网易云音乐试听` : "网易云音乐试听"}
              width="100%"
              height={86}
              loading="lazy"
              referrerPolicy="strict-origin-when-cross-origin"
              sandbox="allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox"
              allow="encrypted-media; autoplay"
            />
          </div>
          <p className="netease-tip">
            部分 VIP / 版权曲目可能无法在线试听，可点右上角前往原站收听。
          </p>
        </div>
      )}
    </div>
  );
}
