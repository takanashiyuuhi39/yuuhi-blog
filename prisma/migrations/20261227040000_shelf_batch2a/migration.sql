-- Additive fields for Batch 2A: visibility, featured flag, and safe NetEase embed.
ALTER TABLE "Shelf"
    ADD COLUMN "isVisible" BOOLEAN NOT NULL DEFAULT true,
    ADD COLUMN "isFeatured" BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN "embedProvider" TEXT,
    ADD COLUMN "embedId" TEXT;
