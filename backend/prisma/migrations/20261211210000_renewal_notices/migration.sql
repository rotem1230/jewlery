-- A notice before a paid plan renews by itself (the client's QA 04.06): per renewal and channel,
-- sent once, with its outcome. A new table: the running server is not affected.

SET LOCAL lock_timeout = '10s';

CREATE TABLE "renewal_notices" (
    "id" UUID NOT NULL,
    "subscriptionId" UUID NOT NULL,
    "periodEnd" TIMESTAMP(3) NOT NULL,
    "channel" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "attempts" INTEGER NOT NULL DEFAULT 1,
    "detail" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "renewal_notices_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "renewal_notices_subscriptionId_periodEnd_channel_key" ON "renewal_notices"("subscriptionId", "periodEnd", "channel");

ALTER TABLE "renewal_notices" ADD CONSTRAINT "renewal_notices_subscriptionId_fkey" FOREIGN KEY ("subscriptionId") REFERENCES "subscriptions"("id") ON DELETE CASCADE ON UPDATE CASCADE;
