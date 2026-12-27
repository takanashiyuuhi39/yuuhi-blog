import { db } from "@/lib/db";
import { Back, Tags, WorkLinks } from "@/components/cards";
import { notFound } from "next/navigation";
export const dynamic = "force-dynamic";
export default async function Project({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const w = await db.work.findUnique({ where: { id: (await params).id } });
  if (!w) notFound();
  return (
    <div className="narrow">
      <Back href="/works" label="项目" />
      <article className="card detail project-detail">
        <img src={w.preview} alt={w.title} />
        <div>
          <h1>{w.title}</h1>
          <p>{w.summary}</p>
          <Tags tags={w.stack} />
          <div className="mt-6">
            <WorkLinks w={w} />
          </div>
        </div>
      </article>
    </div>
  );
}
