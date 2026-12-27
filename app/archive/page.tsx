import { Title } from "@/components/cards";
import { postIndex } from "@/lib/posts";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import "./archive.css";

export const dynamic = "force-dynamic";
export const metadata = { title: "文章归档" };
type Filters = { tag?: string; category?: string };
function url({ tag, category }: Filters) {
  return {
    pathname: "/archive",
    query: { ...(tag ? { tag } : {}), ...(category ? { category } : {}) },
  };
}
function Filter({
  items,
  field,
  filters,
}: {
  items: string[];
  field: keyof Filters;
  filters: Filters;
}) {
  const title = field === "tag" ? "标签" : "分类";
  return (
    <div className="archive-filter" role="group" aria-label={title}>
      <span>{title}</span>
      <div>
        {["", ...items].map((item) => (
          <Link
            key={item}
            href={url({ ...filters, [field]: item })}
            aria-current={(filters[field] || "") === item ? "page" : undefined}
          >
            {item || "全部"}
          </Link>
        ))}
      </div>
    </div>
  );
}
export default async function Archive({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const [list, query] = await Promise.all([postIndex(), searchParams]);
  const single = (v: string | string[] | undefined) =>
    Array.isArray(v) ? v[0] : v;
  const filters = { tag: single(query.tag), category: single(query.category) };
  const { tag, category } = filters;
  const tags = [...new Set(list.flatMap((p) => p.tags))].filter(Boolean);
  const categories = [
    ...new Set(list.flatMap((p) => (p.category ? [p.category] : []))),
  ];
  const years = new Map<string, typeof list>();
  for (const p of list) {
    if ((tag && !p.tags.includes(tag)) || (category && category !== p.category))
      continue;
    const year = p.date.slice(0, 4);
    if (!years.has(year)) years.set(year, []);
    years.get(year)!.push(p);
  }
  return (
    <div className="narrow archive">
      <Title title="文章归档" en="Archive">
        <Link href="/blog" className="more">
          <ArrowLeft size={15} />
          文章列表
        </Link>
      </Title>
      <div className="archive-filters">
        {!!categories.length && (
          <Filter items={categories} field="category" filters={filters} />
        )}
        <Filter items={tags} field="tag" filters={filters} />
      </div>
      {[...years].map(([year, items]) => (
        <section key={year}>
          <h2>
            {year}
            <small>{items.length} 篇</small>
          </h2>
          {items.map((p) => (
            <div key={p.slug} className="archive-row">
              <time dateTime={p.date}>{p.date.slice(5).replace("-", ".")}</time>
              <Link className="archive-name" href={"/blog/" + p.slug}>
                {p.title}
              </Link>
              <div>
                {p.tags.map((t) => (
                  <Link key={t} href={url({ ...filters, tag: t })}>
                    #{t}
                  </Link>
                ))}
              </div>
            </div>
          ))}
        </section>
      ))}
      {!years.size && (
        <p className="archive-empty">
          没有符合条件的文章。<Link href="/archive">查看全部</Link>
        </p>
      )}
    </div>
  );
}
