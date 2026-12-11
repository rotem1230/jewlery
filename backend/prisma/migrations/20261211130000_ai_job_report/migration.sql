-- An AI picture that does not match the design can be reported (the client's images §3): when, and
-- why. Nullable columns: the running server is not affected.

SET LOCAL lock_timeout = '10s';

ALTER TABLE "ai_generation_jobs" ADD COLUMN "reportedAt" TIMESTAMP(3);
ALTER TABLE "ai_generation_jobs" ADD COLUMN "reportReason" TEXT;
