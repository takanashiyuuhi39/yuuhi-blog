import { redirect, notFound } from "next/navigation";
import { posts } from "@/lib/posts";

export default async function PostAlias({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  if (!(await posts()).some((post) => post.slug === slug && !post.draft))
    notFound();
  redirect("/blog/" + encodeURIComponent(slug));
}
