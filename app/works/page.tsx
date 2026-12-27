import { workOrder } from "@/lib/work-order";
import { db } from "@/lib/db";
import { Title, WorkCard } from "@/components/cards";
import { Reveal } from "@/components/interactive";
export const dynamic = "force-dynamic";
export const metadata = { title: "项目" };
export default async function Works() {
  const items = await db.work.findMany({ orderBy: workOrder });
  return (
    <div className="narrow">
      <Title title="项目" en="Works" />
      <div className="stack">
        {items.map((w) => (
          <Reveal key={w.id}>
            <WorkCard w={w} />
          </Reveal>
        ))}
      </div>
    </div>
  );
}
