import { Title } from "@/components/cards";
import { PostMeta, PostTags } from "@/components/post-meta";
import { posts } from "@/lib/posts";
import { getSiteConfig } from "@/lib/read-config";
import Link from "next/link";
import { ArrowUpRight, ArrowRight } from "lucide-react";
export const dynamic = "force-dynamic";
export const metadata = { title: "文章" };
export default async function Blog() {
  const [
    list,
    {
      config: { reading },
    },
  ] = await Promise.all([posts(), getSiteConfig()]);
  return (
    <div className="narrow">
      <Title title="文章" en="Blog">
        <Link className="more archive-link" href="/archive">
          文章归档 <ArrowRight size={16} />
        </Link>
      </Title>
      {list.map((p) => (
        <article key={p.slug} className="post-row">
          <Link href={"/blog/" + p.slug} className="block">
            <PostMeta post={p} reading={reading} />
            <h2>
              {p.title}
              <ArrowUpRight className="ml-auto shrink-0" />
            </h2>
            <p>{p.summary}</p>
          </Link>
          <PostTags post={p} />
        </article>
      ))}
    </div>
  );
}
