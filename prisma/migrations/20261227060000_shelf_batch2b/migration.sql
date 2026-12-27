-- Additive fields for Batch 2B: Steam playtime metadata.
ALTER TABLE "Shelf"
    ADD COLUMN "playtimeMinutes" INTEGER,
    ADD COLUMN "lastPlayedAt" TIMESTAMPTZ(3);
