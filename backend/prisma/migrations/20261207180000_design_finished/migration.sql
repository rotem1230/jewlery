-- The client meeting of 7.12.2026, note 8: "my designs" shows the jewelry the designer finished
-- (tapped "continue to the design details" at the end of the studio) apart from the drafts still
-- in the works. The design stays a draft; this marks when it was finished. Nullable, no default:
-- a metadata-only change, safe while the previous server version still runs.

SET LOCAL lock_timeout = '10s';

ALTER TABLE "designs" ADD COLUMN "finishedAt" TIMESTAMP(3);
