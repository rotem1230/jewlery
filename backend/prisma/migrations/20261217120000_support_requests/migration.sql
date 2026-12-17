-- "Contact and support" as a form in the app (the client's notes of 17.12). A new table: the
-- running server is not affected.

SET LOCAL lock_timeout = '10s';

CREATE TABLE "support_requests" (
    "id" UUID NOT NULL,
    "userId" UUID,
    "name" TEXT NOT NULL,
    "phone" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "message" TEXT NOT NULL,
    "mailedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "support_requests_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "support_requests_userId_idx" ON "support_requests"("userId");
CREATE INDEX "support_requests_createdAt_idx" ON "support_requests"("createdAt");
