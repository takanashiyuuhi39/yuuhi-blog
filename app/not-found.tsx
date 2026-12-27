import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, Compass } from "lucide-react";
import { getSiteConfig } from "@/lib/read-config";

export const metadata: Metadata = {
  title: "未找到页面",
};

export default async function NotFound() {
  const {
    config: { profile },
  } = await getSiteConfig();

  return (
    <section className="not-found" aria-labelledby="not-found-title">
      <div className="not-found-mark" aria-hidden="true">
        404
      </div>
      <p className="not-found-site">
        {profile.name}
        <span>·</span>
        <span lang="en">Page Not Found</span>
      </p>
      <h1 id="not-found-title">这一页暂时走丢了</h1>
      <p className="not-found-copy">
        你访问的页面可能已经移动、被收起，或从未在这里停留过。不妨回到首页，或者去归档里随便翻翻。
      </p>
      <div className="not-found-actions">
        <Link className="btn primary" href="/">
          <ArrowLeft size={15} />
          返回首页
        </Link>
        <Link className="btn" href="/archive">
          <Compass size={15} />
          浏览归档
        </Link>
      </div>
    </section>
  );
}
