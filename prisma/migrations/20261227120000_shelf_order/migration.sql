ALTER TABLE "Shelf" ADD COLUMN "sortOrder" INTEGER NOT NULL DEFAULT 0;

CREATE INDEX "Shelf_isVisible_isFeatured_sortOrder_idx"
ON "Shelf"("isVisible", "isFeatured", "sortOrder");
