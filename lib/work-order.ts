import type { Prisma } from "@prisma/client";

// Batch inserts can share both sortOrder and createdAt.
export const workOrder: Prisma.WorkOrderByWithRelationInput[] = [
  { sortOrder: "asc" },
  { createdAt: "desc" },
  { id: "asc" },
];

export async function moveWork(
  tx: Prisma.TransactionClient,
  id: string,
  direction: "up" | "down",
) {
  const rows = await tx.work.findMany({
    orderBy: workOrder,
    select: { id: true, sortOrder: true },
  });
  const from = rows.findIndex((row) => row.id === id);
  const to = from + (direction === "up" ? -1 : 1);
  if (from < 0 || !rows[to]) return false;
  [rows[from], rows[to]] = [rows[to], rows[from]];
  for (const [sortOrder, row] of rows.entries()) {
    if (row.sortOrder !== sortOrder) {
      await tx.work.update({ where: { id: row.id }, data: { sortOrder } });
    }
  }
  return true;
}
