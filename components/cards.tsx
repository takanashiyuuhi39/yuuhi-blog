import type { Shelf, Work } from "@prisma/client";
import { Star, ArrowUpRight, ArrowLeft, ChevronRight } from "lucide-react";
import { categories } from "@/lib/labels";
import { labels, state, amount } from "@/lib/shelf";
import Link from "next/link";
import { ShelfCover } from "./shelf-cover";
import { ShelfSource } from "./shelf-source";
import { NeteasePlayer } from "./netease-player";
import { formatPlaytime, steamCoverUrls } from "@/lib/steam-helpers";

export function Title({
  title,
  en,
  children,
}: {
  title: string;
  en: string;
  children?: React.ReactNode;
}) {
  return (
    <div className="page-title">
      <h1>
        {title} <small>{en}</small>
      </h1>
      {children}
    </div>
  );
}
export function Back({ href, label }: { href: string; label: string }) {
  return (
    <Link href={href} className="more mb-6">
      <ArrowLeft size={16} />
      返回{label}
    </Link>
  );
}
export function Stars({ n }: { n: number }) {
  return n ? (
    <span className="stars" aria-label={n + " 星"}>
      {[1, 2, 3, 4, 5].map((i) => (
        <Star
          key={i}
          size={15}
          fill="currentColor"
          strokeWidth={0}
          className={n < i ? "dim" : ""}
        />
      ))}
    </span>
  ) : (
    <small>暂未评分</small>
  );
}
export function ShelfInfo({ s }: { s: Shelf }) {
  const text = amount(s);
  const playtime = formatPlaytime(s.playtimeMinutes);
  return (
    <>
      <span className="shelf-info">
        {[
          s.year,
          s.meta,
          s.creator,
          playtime && `游玩 ${playtime}`,
          s.completedAt && s.completedAt.toISOString().slice(0, 10) + " 完成",
        ]
          .filter(Boolean)
          .join(" · ")}
      </span>
      {text && (
        <div className="shelf-meter">
          {s.progressTotal && (
            <progress
              aria-label="作品进度"
              max={s.progressTotal}
              value={
                s.progressCurrent ??
                (state(s) === "completed" ? s.progressTotal : 0)
              }
            />
          )}
          {text}
        </div>
      )}
    </>
  );
}
export function Cover({ s }: { s: Shelf }) {
  const fallbackSrc =
    s.source === "steam" && s.externalId
      ? steamCoverUrls(s.externalId).fallback
      : undefined;
  return <ShelfCover src={s.cover} fallbackSrc={fallbackSrc} title={s.title} />;
}
export function ShelfCard({
  s,
  compact = false,
}: {
  s: Shelf;
  compact?: boolean;
}) {
  return (
    <article
      className={"card lift media shelf-card " + (compact ? "compact" : "")}
    >
      <Cover s={s} />
      <div className="grow min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          <h3>
            <Link href={"/shelf/" + s.id}>{s.title}</Link>
          </h3>
          {s.isFeatured && <span className="featured-badge">精选</span>}
          <span className={"tag " + s.progress}>
            {labels(s.category)[state(s)]}
          </span>
        </div>
        <div className="flex flex-wrap gap-x-3 gap-y-1 items-center mt-2">
          <small>{categories[s.category]}</small>
          <Stars n={s.rating} />
          {s.externalUrl && <ShelfSource s={s} />}
        </div>
        <ShelfInfo s={s} />
        {s.review && <p>{s.review}</p>}
        {!compact && (
          <NeteasePlayer
            provider={s.embedProvider}
            id={s.embedId}
            title={s.title}
          />
        )}
      </div>
      <ChevronRight className="chev" size={17} />
    </article>
  );
}
export function WorkCard({
  w,
  compact = false,
  featured = false,
}: {
  w: Work;
  compact?: boolean;
  featured?: boolean;
}) {
  if (featured && !compact) {
    return (
      <article className="card lift work work-feature">
        <div className="work-preview">
          <img src={w.preview} alt={w.title + " 预览"} />
        </div>
        <div className="work-copy">
          <span className="work-badge">
            精选 <span lang="en">Featured</span>
          </span>
          <h2>
            <Link href={"/works/" + w.id}>
              {w.title} <ArrowUpRight size={20} aria-hidden />
            </Link>
          </h2>
          <p>{w.summary}</p>
          <Tags tags={w.stack} />
          <WorkLinks w={w} />
        </div>
      </article>
    );
  }
  return (
    <div className={"card lift work " + (compact ? "compact" : "")}>
      <Link className="media" href={"/works/" + w.id}>
        {!compact && <img src={w.preview} alt={w.title + " 预览"} />}
        <div className="grow min-w-0">
          <h3>{w.title}</h3>
          <p>{w.summary}</p>
          <Tags tags={w.stack} />
        </div>
        {!compact && <ArrowUpRight className="chev self-start" size={18} />}
      </Link>
      {compact ? (
        <a
          className="text-link"
          href={w.github}
          target="_blank"
          rel="noreferrer"
        >
          GitHub <ArrowUpRight size={14} />
        </a>
      ) : (
        <WorkLinks w={w} />
      )}
    </div>
  );
}
export function WorkLinks({ w }: { w: Work }) {
  return (
    <div className="flex gap-3 flex-wrap">
      <a className="btn primary" href={w.url} target="_blank" rel="noreferrer">
        {w.url.endsWith("/releases/latest") ? "下载最新版" : "在线预览"}{" "}
        <ArrowUpRight size={16} />
      </a>
      <a
        className="btn secondary"
        href={w.github}
        target="_blank"
        rel="noreferrer"
      >
        GitHub <ArrowUpRight size={16} />
      </a>
    </div>
  );
}
export function Tags({ tags }: { tags: string[] }) {
  return (
    <div className="tags">
      {tags.map((t) => (
        <span className="tag" key={t}>
          {t}
        </span>
      ))}
    </div>
  );
}
