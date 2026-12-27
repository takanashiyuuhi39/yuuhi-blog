-- The same table may already have been created by prisma db push.
CREATE TABLE IF NOT EXISTS "SiteConfig" (
    "id" TEXT NOT NULL DEFAULT 'default',
    "profile" JSONB NOT NULL,
    "about" JSONB NOT NULL,
    "theme" JSONB NOT NULL,
    "homeModules" JSONB NOT NULL,
    "revision" INTEGER NOT NULL DEFAULT 1,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,
    CONSTRAINT "SiteConfig_pkey" PRIMARY KEY ("id")
);
