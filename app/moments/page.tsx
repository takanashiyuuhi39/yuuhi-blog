import { momentText } from "@/lib/moment-text";
import Link from "next/link";
import Markdown from "react-markdown";
import { hasAccess, visible } from "@/lib/auth";
import { db } from "@/lib/db";
import { Title } from "@/components/cards";
import { Gallery, Reveal, Unlock } from "@/components/interactive";
import { dateText, access } from "@/lib/labels";
import { getSiteConfig } from "@/lib/read-config";
import { MomentClock, MomentTime, CopyLink } from "./moment-tools";
import "./moments.css";

export const dynamic = "force-dynamic";
export const metadata = { title: "动态" };

const months = "一 二 三 四 五 六 七 八 九 十 十一 十二".split(" ");
const filterUrl = (tag: string) => ({ pathname: "/moments", query: { tag } });

export default async function Moments({
  searchParams,
}: {
  searchParams: Promise<{ tag?: string | string[] }>;
}) {
  const [admin, friend, { config }, items, { tag }] = await Promise.all([
    hasAccess("admin"),
    hasAccess("friend"),
    getSiteConfig(),
    db.moment.findMany({
      where: await visible(),
      orderBy: { publishAt: "desc" },
    }),
    searchParams,
  ]);
  const { groupMomentsByMonth, relativeMomentTime } = config.reading;
  const selected = Array.isArray(tag) ? tag[0] : tag;
  // Both the facet list and timeline are derived exclusively from visible rows.
  const tags = new Set(items.flatMap((item) => item.tags));
  const groups = new Map<string, typeof items>();
  for (const item of items) {
    if (selected && !item.tags.includes(selected)) continue;
    const month = groupMomentsByMonth
      ? dateText(item.publishAt).slice(0, 7)
      : "";
    const group = groups.get(month);
    if (group) group.push(item);
    else groups.set(month, [item]);
  }
  return (
    <div className="narrow">
      <Title title="动态" en="Moments">
        <Unlock admin={admin} friend={friend} />
      </Title>
      <div className="moment-filters" role="group" aria-label="按标签筛选">
        <Link href="/moments" aria-current={!selected ? "page" : undefined}>
          全部
        </Link>
        {Array.from(tags, (t) => (
          <Link
            key={t}
            href={filterUrl(t)}
            aria-current={selected === t ? "page" : undefined}
          >
            {t}
          </Link>
        ))}
      </div>
      <MomentClock initial={Date.now()} enabled={relativeMomentTime}>
        {Array.from(groups, ([month, entries]) => (
          <div key={month} className="moment-group">
            {month && (
              <h2>
                {months[Number(month.slice(5)) - 1]}月
                <small>·　{month.slice(0, 4)}</small>
              </h2>
            )}
            {entries.map((m) => {
              const full = dateText(m.publishAt);
              const day = full.slice(0, 10);
              const weekday = "日一二三四五六"[new Date(day).getUTCDay()];
              return (
                <Reveal key={m.id}>
                  <article id={m.id} className="moment">
                    <a
                      className="moment-day"
                      href={"#" + m.id}
                      title={full}
                      aria-label={"定位到 " + full + " 的动态"}
                    >
                      <span>{day.slice(8)}</span>周{weekday}
                    </a>
                    <div className="moment-entry">
                      <div className="byline">
                        <strong>{config.profile.name}</strong>
                        <MomentTime
                          value={m.publishAt}
                          full={full}
                          grouped={groupMomentsByMonth}
                        />
                        {m.visibility !== "PUBLIC" && (
                          <span className="moment-access">
                            {access[m.visibility]}
                          </span>
                        )}
                      </div>
                      {momentText(m) && (
                        <div className="markdown">
                          <Markdown skipHtml disallowedElements={["img"]}>
                            {momentText(m)}
                          </Markdown>
                        </div>
                      )}
                      {!!m.images.length && <Gallery images={m.images} />}
                      <div className="moment-meta">
                        {m.place && <span>{m.place}</span>}
                        {m.mood && <span>{m.mood}</span>}
                        {Array.from(new Set(m.tags), (t) => (
                          <Link key={t} href={filterUrl(t)}>
                            #{t}
                          </Link>
                        ))}
                        <CopyLink id={m.id} />
                      </div>
                    </div>
                  </article>
                </Reveal>
              );
            })}
          </div>
        ))}
      </MomentClock>
      {!groups.size && (
        <div className="moment-empty">
          {selected ? (
            <>
              <p>没有符合这个标签的动态。</p>
              <Link href="/moments">查看全部动态</Link>
            </>
          ) : (
            <>
              <p>暂时没有动态。</p>
              {admin && <Link href="/admin">写一条动态</Link>}
            </>
          )}
        </div>
      )}
    </div>
  );
}
