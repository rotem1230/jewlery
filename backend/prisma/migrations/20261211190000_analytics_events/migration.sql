-- What the app reports (the client's images §8; QA 06.03, 06.07): app opens and screens viewed, from
-- an anonymous install id. A new table: the running server is not affected.

SET LOCAL lock_timeout = '10s';

CREATE TABLE "analytics_events" (
    "id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "installId" UUID NOT NULL,
    "userId" UUID,
    "screen" TEXT,
    "occurredAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "analytics_events_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "analytics_events_name_occurredAt_idx" ON "analytics_events"("name", "occurredAt");
CREATE INDEX "analytics_events_installId_occurredAt_idx" ON "analytics_events"("installId", "occurredAt");
