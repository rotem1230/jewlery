-- A new version of the terms (the client's QA 01.04, message 09.46): whether users accept it again,
-- and a short summary of the change. A defaulted and a nullable column: the running server is not affected.

SET LOCAL lock_timeout = '10s';

ALTER TABLE "content_pages" ADD COLUMN "requiresAcceptance" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "content_pages" ADD COLUMN "changeSummary" TEXT;
