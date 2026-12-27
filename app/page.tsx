import { workOrder } from "@/lib/work-order";
import { db } from "@/lib/db";
import { shelfRows, shelfVisibleCount } from "@/lib/shelf-repository";
import { visible } from "@/lib/auth";
import { dateText } from "@/lib/labels";
import { posts, type Post } from "@/lib/posts";
import { getSiteConfig } from "@/lib/read-config";
import { avatarPresets, resolveBanners, type ModuleId } from "@/lib/site-config";
import { HomeBanner } from "@/components/home-banner";
import { momentText } from "@/lib/moment-text";
import { Reveal } from "@/components/interactive";
import { Introduction, plainQuote } from "@/components/introduction";
import { WorkCard, ShelfCard } from "@/components/cards";
import Link from "next/link";
import { ArrowRight, Globe, Rss } from "lucide-react";

export const dynamic = "force-dynamic";

function stamp(date: Date) {
  return (
    <time dateTime={date.toISOString()}>
      {dateText(date).slice(0, 10).replaceAll("-", ".")}
    </time>
  );
}

function extractCover(content: string): string | null {
  const match = content.match(/!\[[^\]]*\]\(([^)\s]+)(?:\s+"[^"]*")?\)/);
  const src = match?.[1]?.trim();
  if (!src) return null;
  if (src.startsWith("/") && !src.startsWith("//")) return src;
  if (/^https?:\/\//i.test(src)) return src;
  return null;
}

function FeedHeading({
  title,
  en,
  href,
  more,
}: {
  title: string;
  en: string;
  href?: string;
  more?: string;
}) {
  const inner = (
    <h2>
      <span className="section-accent" aria-hidden="true" />
      {title}
      <small lang="en">{en}</small>
    </h2>
  );
  if (!href) return <div className="section-head">{inner}</div>;
  return (
    <Link className="section-head" href={href}>
      {inner}
      <span className="head-more">
        {more && <span>{more}</span>}
        <ArrowRight aria-hidden size={17} />
      </span>
    </Link>
  );
}

function SocialIcon({ url }: { url: string }) {
  if (/github\.com/i.test(url)) {
    return (
      <svg
        width="16"
        height="16"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d="M15 22v-4a4.8 4.8 0 0 0-1-3.5c3 0 6-2 6-5.5.08-1.25-.27-2.48-1-3.5.28-1.15.28-2.35 0-3.5 0 0-1 0-3 1.5-2.64-.5-5.36-.5-8 0C6 2 5 2 5 2c-.3 1.15-.3 2.35 0 3.5A5.403 5.403 0 0 0 4 9c0 3.5 3 5.5 6 5.5-.39.49-.68 1.05-.85 1.65-.17.6-.22 1.23-.15 1.85v4" />
        <path d="M9 18c-4.51 2-5-2-7-2" />
      </svg>
    );
  }
  return <Globe size={16} />;
}

function ArticleFeedItem({ post }: { post: Post }) {
  const cover = extractCover(post.content);
  return (
    <Link
      href={"/blog/" + post.slug}
      className={cover ? "mag-post has-cover" : "mag-post"}
    >
      <div className="mag-post-body">
        <div className="mag-post-meta">
          <time dateTime={post.date}>{post.date.replaceAll("-", ".")}</time>
          <span className="dot-sep" aria-hidden="true" />
          <span>{post.minutes} 分钟</span>
          {post.category && <span className="mag-cat">{post.category}</span>}
        </div>
        <h3>{post.title}</h3>
        <p>{post.summary}</p>
        {!!post.tags.length && (
          <div className="mag-tags">
            {post.tags.slice(0, 3).map((tag) => (
              <span key={tag} className="mag-tag">
                #{tag}
              </span>
            ))}
          </div>
        )}
      </div>
      {cover && (
        <span className="mag-cover">
          <img src={cover} alt="" loading="lazy" />
        </span>
      )}
    </Link>
  );
}

export default async function Home() {
  const {
    config: { profile, about, homeModules, theme },
  } = await getSiteConfig();

  const isVisible = (id: ModuleId) =>
    homeModules.some((m) => m.id === id && m.visible);

  const momentWhere = await visible(true);

  const [
    allPosts,
    momentCount,
    shelfCount,
    currentNow,
    latestMoment,
    latestShelf,
    latestWorks,
  ] = await Promise.all([
    posts().catch(() => [] as Post[]),
    db.moment.count({ where: momentWhere }).catch(() => 0),
    shelfVisibleCount().catch(() => 0),
    db.settings
      .findUnique({
        where: { id: 1 },
        select: { now: true, nowUpdated: true },
      })
      .catch(() => null),
    db.moment
      .findFirst({
        where: momentWhere,
        orderBy: { publishAt: "desc" },
      })
      .catch(() => null),
    (async () => {
      const picked = await shelfRows({
        where: { isVisible: true, isFeatured: true },
        orderBy: { updatedAt: "desc" },
        take: 2,
      });
      if (picked.length < 2) {
        const active = await shelfRows({
          where: {
            isVisible: true,
            id: { notIn: picked.map((s) => s.id) },
            OR: [
              { status: "watching" },
              { status: null, progress: "ACTIVE" as const },
            ],
          },
          orderBy: { updatedAt: "desc" },
          take: 2 - picked.length,
        });
        picked.push(...active);
      }
      if (picked.length < 2) {
        picked.push(
          ...(await shelfRows({
            where: {
              isVisible: true,
              id: { notIn: picked.map((s) => s.id) },
            },
            orderBy: { updatedAt: "desc" },
            take: 2 - picked.length,
          })),
        );
      }
      return picked;
    })().catch(() => []),
    db.work
      .findMany({ orderBy: workOrder, take: 2 })
      .catch(() => []),
  ]);

  const excerpt = latestMoment
    ? momentText(latestMoment)
        .replace(/[*#_~>\x60]/g, "")
        .trim()
    : "";
  const banners = resolveBanners(theme);
  const showBanner = Boolean(banners.day || banners.night);
  const avatarSrc = profile.avatarUrl || avatarPresets[0].url;
  const sideSignature =
    about.intro.trim().split(/\r?\n/)[0] ||
    plainQuote(profile.quote).replace(/\r?\n/g, " ");

  const tagCounts = new Map<string, number>();
  for (const post of allPosts) {
    for (const tag of post.tags) {
      if (tag) tagCounts.set(tag, (tagCounts.get(tag) ?? 0) + 1);
    }
  }
  const topTags = [...tagCounts.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, 8)
    .map(([tag]) => tag);

  const showNow = isVisible("now");
  const showMoments = isVisible("moments");
  const showBlog = isVisible("blog");
  const showShelf = isVisible("shelf");
  const showWorks = isVisible("works");
  const showPair = showShelf || showWorks;

  return (
    <div className="home">
      {showBanner ? (
        <section className="home-banner" aria-label="首页横幅">
          <HomeBanner day={banners.day} night={banners.night} />
          <div className="home-banner-scrim" aria-hidden="true" />
          <div className="home-banner-fade" aria-hidden="true" />
          <div className="hero-inner banner-text">
            <h1>{profile.name}</h1>
            {profile.roman && (
              <div className="roman" aria-hidden="true">
                {profile.roman}
              </div>
            )}
            <Introduction bio={profile.quote} furigana={profile.furigana} />
          </div>
        </section>
      ) : (
        <section className="hero no-banner">
          <div className="hero-inner">
            <h1>{profile.name}</h1>
            {profile.roman && (
              <div className="roman" aria-hidden="true">
                {profile.roman}
              </div>
            )}
            <Introduction bio={profile.quote} furigana={profile.furigana} />
          </div>
        </section>
      )}

      <div
        className={
          showBanner ? "home-layout has-banner-overlap" : "home-layout"
        }
      >
        <aside className="home-sidebar" aria-label="个人名片">
          <Reveal className="sidebar-reveal">
            <section className="surface-card profile-card">
              <div className="profile-head">
                <span className="avatar-frame">
                  <img src={avatarSrc} alt={profile.name} />
                </span>
                <div className="profile-id">
                  <div className="profile-name-row">
                    <h2>{profile.name}</h2>
                    <span className="diamond-mark" aria-hidden="true" />
                  </div>
                  {profile.roman && (
                    <span className="profile-roman" lang="en">
                      {profile.roman}
                    </span>
                  )}
                </div>
              </div>
              {sideSignature && (
                <p
                  className="profile-sign"
                  lang={about.intro.trim() ? undefined : "ja"}
                >
                  {sideSignature}
                </p>
              )}
              <div className="profile-socials">
                {about.links.slice(0, 4).map(({ name, url }, i) => (
                  <a
                    key={i}
                    href={url}
                    target="_blank"
                    rel="noreferrer"
                    aria-label={name}
                    title={name}
                    className="social-chip"
                  >
                    <SocialIcon url={url} />
                  </a>
                ))}
                <Link
                  href="/rss.xml"
                  aria-label="RSS 订阅"
                  title="RSS 订阅"
                  className="social-chip"
                  prefetch={false}
                >
                  <Rss size={16} />
                </Link>
              </div>
              <div className="profile-stats">
                <Link href="/blog">
                  <strong>{allPosts.length}</strong>
                  <span>文章</span>
                </Link>
                <Link href="/moments">
                  <strong>{momentCount}</strong>
                  <span>动态</span>
                </Link>
                <Link href="/shelf">
                  <strong>{shelfCount}</strong>
                  <span>阅览</span>
                </Link>
              </div>
            </section>
          </Reveal>

          {showNow && (
            <Reveal className="sidebar-reveal" delay={0.05}>
              <section className="surface-card now-card">
                <div className="sidebar-head">
                  <span className="section-accent" aria-hidden="true" />
                  <h3>此刻</h3>
                  <small lang="en">Now</small>
                </div>
                {currentNow ? (
                  <>
                    <p className="now-text">{currentNow.now}</p>
                    <div className="now-time">
                      <span className="gold-dot" aria-hidden="true" />
                      更新于 {stamp(currentNow.nowUpdated)}
                    </div>
                  </>
                ) : (
                  <p className="compact-empty">暂无近况。</p>
                )}
              </section>
            </Reveal>
          )}

          {!!topTags.length && (
            <Reveal className="sidebar-reveal hide-mobile-sidebar" delay={0.08}>
              <section className="surface-card tags-card">
                <div className="sidebar-head">
                  <span className="section-accent" aria-hidden="true" />
                  <h3>标签</h3>
                  <small lang="en">Tags</small>
                </div>
                <div className="sidebar-tags">
                  {topTags.map((tag) => (
                    <Link
                      key={tag}
                      href={{ pathname: "/archive", query: { tag } }}
                      className="tag"
                    >
                      {tag}
                    </Link>
                  ))}
                </div>
              </section>
            </Reveal>
          )}
        </aside>

        <div className="home-feed">
          {showMoments && (
            <Reveal delay={0.03}>
              <section className="surface-card feed-card moments-compact">
                <FeedHeading
                  title="最新动态"
                  en="Moments"
                  href="/moments"
                  more="全部"
                />
                {latestMoment ? (
                  <Link
                    href={"/moments#" + latestMoment.id}
                    className={
                      latestMoment.images[0]
                        ? excerpt
                          ? "moment-strip has-thumb"
                          : "moment-strip photos-only"
                        : "moment-strip"
                    }
                  >
                    <div className="moment-strip-body">
                      {excerpt && <p>{excerpt}</p>}
                      <div className="meta">
                        {stamp(latestMoment.publishAt)}
                        {latestMoment.place && (
                          <span>{latestMoment.place}</span>
                        )}
                      </div>
                    </div>
                    {latestMoment.images[0] && (
                      <span className="moment-thumb">
                        <img src={latestMoment.images[0]} alt="动态配图" />
                      </span>
                    )}
                  </Link>
                ) : (
                  <p className="compact-empty">还没有公开的动态。</p>
                )}
              </section>
            </Reveal>
          )}

          {showBlog && (
            <Reveal delay={0.06}>
              <section className="surface-card feed-card blog-mag-card">
                <FeedHeading
                  title="最近文章"
                  en="Articles"
                  href="/blog"
                  more="全部"
                />
                {allPosts.length ? (
                  <div className="mag-list">
                    {allPosts.slice(0, 4).map((post) => (
                      <ArticleFeedItem key={post.slug} post={post} />
                    ))}
                  </div>
                ) : (
                  <p className="compact-empty">暂无公开文章。</p>
                )}
              </section>
            </Reveal>
          )}

          {showPair && (
            <div
              className={
                showShelf && showWorks ? "feed-pair" : "feed-pair single"
              }
            >
              {showShelf && (
                <Reveal className="pair-reveal" delay={0.08}>
                  <section className="surface-card feed-card pair-card">
                    <FeedHeading title="阅览" en="Library" href="/shelf" />
                    {latestShelf.length ? (
                      <div className="pair-body">
                        {latestShelf.map((s) => (
                          <ShelfCard key={s.id} s={s} compact />
                        ))}
                      </div>
                    ) : (
                      <p className="compact-empty">
                        暂无阅览记录，
                        <Link href="/shelf">去记录第一部作品</Link>。
                      </p>
                    )}
                  </section>
                </Reveal>
              )}

              {showWorks && (
                <Reveal className="pair-reveal" delay={0.11}>
                  <section className="surface-card feed-card pair-card">
                    <FeedHeading title="精选项目" en="Works" href="/works" />
                    {latestWorks.length ? (
                      <div className="pair-body">
                        {latestWorks.map((w) => (
                          <WorkCard key={w.id} w={w} compact />
                        ))}
                      </div>
                    ) : (
                      <p className="compact-empty">暂无项目。</p>
                    )}
                  </section>
                </Reveal>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
