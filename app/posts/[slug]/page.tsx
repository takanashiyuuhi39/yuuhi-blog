import { redirect, notFound } from "next/navigation";
import { getPostBySlug } from "@/lib/posts";

export const dynamic = "force-dynamic";

export default async function PostAlias({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  if (!(await getPostBySlug(slug))) notFound();
  redirect("/blog/" + encodeURIComponent(slug));
}
