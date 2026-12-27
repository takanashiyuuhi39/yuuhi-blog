import { shelfById } from "@/lib/shelf-repository";
import { Back, Stars, Cover, ShelfInfo } from "@/components/cards";
import { categories } from "@/lib/labels";
import { labels, state } from "@/lib/shelf";
import { notFound } from "next/navigation";
import { ShelfSource } from "@/components/shelf-source";
import { NeteasePlayer } from "@/components/netease-player";

export const dynamic = "force-dynamic";

export default async function Item({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const s = await shelfById((await params).id);
  if (!s || !s.isVisible) notFound();
  return (
    <div className="narrow">
      <Back href="/shelf" label="阅览" />
      <article className="card detail">
        <Cover s={s} />
        <div>
          <small>{categories[s.category]}</small>
          <h1>{s.title}</h1>
          <div className="flex flex-wrap items-center gap-3 mb-5">
            {s.isFeatured && <span className="featured-badge">精选</span>}
            <span className={"tag " + s.progress}>
              {labels(s.category)[state(s)]}
            </span>
            <Stars n={s.rating} />
            {s.externalUrl && <ShelfSource s={s} />}
          </div>
          <ShelfInfo s={s} />
          {s.review && <p>{s.review}</p>}
          <NeteasePlayer
            provider={s.embedProvider}
            id={s.embedId}
            title={s.title}
          />
        </div>
      </article>
    </div>
  );
}
