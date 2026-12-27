"use client";
import { Lightbox } from "@/components/interactive";
import type { AlbumPhotoItem } from "@/lib/album-photos";
import { useCallback, useRef, useState } from "react";

export default function Photos({
  slug,
  initialPhotos,
  initialCursor,
  total,
}: {
  slug: string;
  initialPhotos: AlbumPhotoItem[];
  initialCursor: string | null;
  total: number;
}) {
  const [photos, setPhotos] = useState<AlbumPhotoItem[]>(initialPhotos);
  const [cursor, setCursor] = useState<string | null>(initialCursor);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [index, set] = useState<number | null>(null);
  const loadingRef = useRef(false);
  const cursorRef = useRef(initialCursor);
  cursorRef.current = cursor;

  const loadMore = useCallback(async (): Promise<number> => {
    const next = cursorRef.current;
    if (!next || loadingRef.current) return 0;
    loadingRef.current = true;
    setLoading(true);
    setError("");
    try {
      const res = await fetch(
        `/api/albums/${encodeURIComponent(slug)}/photos?cursor=${encodeURIComponent(next)}`,
        { cache: "no-store" },
      );
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "加载更多照片失败，请重试。");
        return -1;
      }
      const incoming: AlbumPhotoItem[] = Array.isArray(data.photos)
        ? data.photos
        : [];
      let added = 0;
      setPhotos((prev) => {
        const seen = new Set(prev.map((p) => p.id));
        const unique = incoming.filter((p) => {
          if (seen.has(p.id)) return false;
          seen.add(p.id);
          return true;
        });
        added = unique.length;
        return unique.length ? [...prev, ...unique] : prev;
      });
      const newCursor = typeof data.nextCursor === "string" ? data.nextCursor : null;
      cursorRef.current = newCursor;
      setCursor(newCursor);
      return added;
    } catch {
      setError("网络请求失败，请重试。");
      return -1;
    } finally {
      loadingRef.current = false;
      setLoading(false);
    }
  }, [slug]);

  const hasMore = Boolean(cursor);

  return (
    <>
      <div className="photo-flow">
        {photos.map((p, i) => (
          <button key={p.id} type="button" onClick={() => set(i)}>
            <img
              src={p.thumbUrl}
              width={p.width ?? undefined}
              height={p.height ?? undefined}
              loading="lazy"
              decoding="async"
              alt={p.caption || "照片 " + (i + 1)}
            />
            {p.caption && <span>{p.caption}</span>}
          </button>
        ))}
      </div>
      {(hasMore || error) && (
        <div className="album-more">
          {hasMore && (
            <button
              type="button"
              className="btn secondary"
              disabled={loading}
              onClick={() => void loadMore()}
            >
              {loading
                ? `正在加载…（已显示 ${photos.length} / ${total}）`
                : `加载更多（已显示 ${photos.length} / ${total}）`}
            </button>
          )}
          {error && (
            <p className="album-more-error" role="alert">
              {error}
            </p>
          )}
        </div>
      )}
      {index !== null && (
        <Lightbox
          images={photos.map((p) => p.url)}
          details={photos}
          start={index}
          close={() => set(null)}
          alt={"摄影作品"}
          total={total}
          hasMore={hasMore}
          loadingMore={loading}
          onLoadMore={loadMore}
        />
      )}
    </>
  );
}
