import Link from "next/link";
import { Title } from "@/components/cards";
import { FriendAvatar } from "@/components/friend-avatar";
import { friends } from "@/lib/community-repository";
import { ArrowUpRight } from "lucide-react";

export const metadata = { title: "友链" };
export default async function Friends() {
  const { rows } = await friends();
  const groups = Map.groupBy(rows, (row) => row.group);
  return (
    <div className="friends-page">
      <Title title="友链" en="Friends" />
      {!rows.length && <p className="muted">还没有收录友链。</p>}
      {Array.from(groups, ([name, links]) => (
        <section key={name}>
          {(name || groups.size > 1) && <h2>{name || "其他"}</h2>}
          <div className="friend-grid">
            {links.map((row) => (
              <a
                className="surface-card friend-card"
                key={row.id}
                href={row.url}
                target="_blank"
                rel="noopener noreferrer"
              >
                <FriendAvatar name={row.name} src={row.avatarUrl} />
                <span>
                  <strong>{row.name}</strong>
                  {row.description && <span>{row.description}</span>}
                </span>
                <ArrowUpRight size={16} aria-hidden />
              </a>
            ))}
          </div>
        </section>
      ))}
      <section className="exchange">
        <h2>交换友链</h2>
        <p>
          欢迎来信介绍你的个人站点。请附上站名、网址、一句话简介和一张可公开访问的方形头像。联系方式见
          <Link href="/about">关于我</Link>。
        </p>
      </section>
    </div>
  );
}
