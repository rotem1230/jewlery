-- Safety in the chat (the client's QA 05.08; messages 09.25, 09.44): reports of a conversation, for
-- support to review, and blocks between two users. New tables: the running server is not affected.

SET LOCAL lock_timeout = '10s';

CREATE TABLE "chat_reports" (
    "id" UUID NOT NULL,
    "conversationId" UUID NOT NULL,
    "reporterUserId" UUID NOT NULL,
    "reportedUserId" UUID NOT NULL,
    "reason" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "reviewedAt" TIMESTAMP(3),

    CONSTRAINT "chat_reports_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "user_blocks" (
    "blockerUserId" UUID NOT NULL,
    "blockedUserId" UUID NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "user_blocks_pkey" PRIMARY KEY ("blockerUserId","blockedUserId")
);

CREATE INDEX "chat_reports_reviewedAt_createdAt_idx" ON "chat_reports"("reviewedAt", "createdAt");
CREATE INDEX "chat_reports_reportedUserId_idx" ON "chat_reports"("reportedUserId");
CREATE INDEX "user_blocks_blockedUserId_idx" ON "user_blocks"("blockedUserId");

ALTER TABLE "chat_reports" ADD CONSTRAINT "chat_reports_conversationId_fkey" FOREIGN KEY ("conversationId") REFERENCES "conversations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "chat_reports" ADD CONSTRAINT "chat_reports_reporterUserId_fkey" FOREIGN KEY ("reporterUserId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "chat_reports" ADD CONSTRAINT "chat_reports_reportedUserId_fkey" FOREIGN KEY ("reportedUserId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "user_blocks" ADD CONSTRAINT "user_blocks_blockerUserId_fkey" FOREIGN KEY ("blockerUserId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "user_blocks" ADD CONSTRAINT "user_blocks_blockedUserId_fkey" FOREIGN KEY ("blockedUserId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
