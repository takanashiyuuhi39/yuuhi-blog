-- Category is used exclusively by Shelf.
ALTER TYPE "Category" ADD VALUE 'GAME';

ALTER TABLE "Shelf"
    ADD COLUMN "source" TEXT NOT NULL DEFAULT 'manual',
    ADD COLUMN "externalId" TEXT,
    ADD COLUMN "externalUrl" TEXT,
    ADD COLUMN "syncedAt" TIMESTAMPTZ(3),
    ADD COLUMN "syncLocked" BOOLEAN NOT NULL DEFAULT false;

-- PostgreSQL's default NULLS DISTINCT keeps manual entries independent.
CREATE UNIQUE INDEX "Shelf_source_externalId_key" ON "Shelf"("source", "externalId");
