-- Minors (the client's QA 01.05, 01.06): a user's birth date; a minor's parent's address, when the
-- parent approved the design tools, and the parts approved; the approval links mailed to the parent.
-- New nullable / defaulted columns and a new table: the running server is not affected.

SET LOCAL lock_timeout = '10s';

ALTER TABLE "users" ADD COLUMN "birthDate" DATE;
ALTER TABLE "users" ADD COLUMN "guardianEmail" TEXT;
ALTER TABLE "users" ADD COLUMN "guardianConsentAt" TIMESTAMP(3);
ALTER TABLE "users" ADD COLUMN "guardianScopes" TEXT[] DEFAULT ARRAY[]::TEXT[];

CREATE TABLE "guardian_consent_tokens" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "scope" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "usedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "guardian_consent_tokens_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "guardian_consent_tokens_tokenHash_key" ON "guardian_consent_tokens"("tokenHash");
CREATE INDEX "guardian_consent_tokens_userId_idx" ON "guardian_consent_tokens"("userId");

ALTER TABLE "guardian_consent_tokens" ADD CONSTRAINT "guardian_consent_tokens_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
