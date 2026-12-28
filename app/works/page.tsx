import { workOrder } from "@/lib/work-order";
import { db } from "@/lib/db";
import { Title, WorkCard } from "@/components/cards";
import { Reveal } from "@/components/interactive";
export const dynamic = "force-dynamic";
export const metadata = { title: "项目" };
export default async function Works() {
  const items = await db.work.findMany({ orderBy: workOrder });
  return (
    <div className="narrow works-page">
      <Title title="项目" en="Works" />
      <div className="stack">
        {!items.length && <p className="compact-empty">暂无项目。</p>}
        {items.map((w, index) => (
          <Reveal key={w.id}>
            <WorkCard w={w} featured={index === 0} />
          </Reveal>
        ))}
      </div>
    </div>
  );
}
