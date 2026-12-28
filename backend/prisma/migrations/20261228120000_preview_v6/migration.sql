-- Regenerate previews through the normal sweep for the 27 December geometry.
-- Run after the v6 renderer is live, so the old worker cannot populate outdated previews.
SET LOCAL lock_timeout = '10s';
UPDATE "designs" SET "previewVersion" = NULL WHERE "previewVersion" IS NOT NULL;
