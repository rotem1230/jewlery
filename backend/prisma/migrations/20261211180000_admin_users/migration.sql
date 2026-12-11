-- The admin suspends an account with a reason the user is told (the client's QA 08.01, message
-- 09.45). Nullable columns: the running server is not affected.

SET LOCAL lock_timeout = '10s';

ALTER TABLE "users" ADD COLUMN "suspensionReason" TEXT;
ALTER TABLE "users" ADD COLUMN "suspendedAt" TIMESTAMP(3);
