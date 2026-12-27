import { shelfRows } from "@/lib/shelf-repository";
import { Title, ShelfCard } from "@/components/cards";
import { Reveal } from "@/components/interactive";
import { categories } from "@/lib/labels";
import { labels, state, states } from "@/lib/shelf";
import Link from "next/link";

export const metadata = { title: "阅览" };

export default async function Shelf({
  searchParams,
}: {
  searchParams: Promise<{
    type?: string;
    status?: string;
    featured?: string;
  }>;
}) {
  const { type, status, featured } = await searchParams;
  const category =
    typeof type === "string" && Object.hasOwn(categories, type)
      ? (type as keyof typeof categories)
      : undefined;
  const selected =
    typeof status === "string" && Object.hasOwn(states, status)
      ? status
      : undefined;
  const onlyFeatured = featured === "1";

  const all = await shelfRows({
    where: { category, isVisible: true },
    orderBy: [{ updatedAt: "desc" }],
  });
  const featuredCount = all.filter((s) => s.isFeatured).length;
  const items = all.filter(
    (s) =>
      (!selected || state(s) === selected) && (!onlyFeatured || s.isFeatured),
  );

  function url(nextType?: string, nextStatus?: string, nextFeatured = false) {
    return {
      pathname: "/shelf",
      query: {
        ...(nextType && nextType !== "all" ? { type: nextType } : {}),
        ...(nextStatus && nextStatus !== "all" ? { status: nextStatus } : {}),
        ...(nextFeatured ? { featured: "1" } : {}),
      },
    };
  }

  return (
    <div className="narrow">
      <Title title="阅览" en="Library" />
      <div className="segments shelf-categories">
        {Object.entries({ all: "全部", ...categories }).map(([k, v]) => (
          <Link
            scroll={false}
            key={k}
            aria-current={(category || "all") === k ? "page" : undefined}
            href={url(k, selected, onlyFeatured)}
          >
            {v}
          </Link>
        ))}
      </div>
      <div className="shelf-states">
        {Object.entries({ all: "全部", ...labels(category) }).map(([k, v]) => (
          <Link
            key={k}
            scroll={false}
            aria-current={(selected || "all") === k ? "page" : undefined}
            href={url(category, k, onlyFeatured)}
          >
            {v}{" "}
            <small>
              {k === "all"
                ? all.length
                : all.filter((s) => state(s) === k).length}
            </small>
          </Link>
        ))}
        <Link
          scroll={false}
          className="shelf-featured-filter"
          aria-current={onlyFeatured ? "page" : undefined}
          href={url(category, selected, !onlyFeatured)}
        >
          精选 <small>{featuredCount}</small>
        </Link>
      </div>
      <div className="stack shelf-list">
        {items.map((s) => (
          <Reveal key={s.id}>
            <ShelfCard s={s} />
          </Reveal>
        ))}
        {!items.length && (
          <p className="compact-empty">
            {onlyFeatured ? "暂无符合条件的精选记录。" : "暂无阅览记录。"}
          </p>
        )}
      </div>
      <div className="shelf-attribution">
        <p>
          部分条目信息与封面来源：
          <a href="https://bgm.tv" target="_blank" rel="noopener noreferrer">
            Bangumi 番组计划
          </a>
          {" · "}部分游戏数据与封面来源：
          <a
            href="https://store.steampowered.com"
            target="_blank"
            rel="noopener noreferrer"
          >
            Steam
          </a>
        </p>
        <p>
          影视数据与海报来源：
          <a
            href="https://www.themoviedb.org"
            target="_blank"
            rel="noopener noreferrer"
          >
            TMDB
          </a>
          （This product uses the TMDB API but is not endorsed or certified by
          TMDB.）
        </p>
      </div>
    </div>
  );
}
