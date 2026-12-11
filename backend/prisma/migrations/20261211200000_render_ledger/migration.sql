-- The render balance's ledger (the client's QA 04.04, 04.05): grants per period, uses, refunds of
-- failed renders, gifts and expiry. A new table: the running server is not affected (it keeps counting
-- renders as before until the new code runs).

SET LOCAL lock_timeout = '10s';

CREATE TABLE "render_ledger" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "kind" TEXT NOT NULL,
    "delta" INTEGER NOT NULL,
    "refKey" TEXT NOT NULL,
    "subscriptionId" UUID,
    "periodStart" TIMESTAMP(3),
    "jobId" UUID,
    "note" TEXT,
    "actorUserId" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "render_ledger_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "render_ledger_refKey_key" ON "render_ledger"("refKey");
CREATE INDEX "render_ledger_userId_createdAt_idx" ON "render_ledger"("userId", "createdAt");

ALTER TABLE "render_ledger" ADD CONSTRAINT "render_ledger_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
