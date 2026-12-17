-- The client's notes of 17.12.2026, data only: every design's picture is drawn again (the heads of the
-- client's pictures, loops on all that hangs, earrings that mirror one another;
-- PREVIEW_RENDER_VERSION 5), one at a time by the preview sweep.
--
-- ONLY ONCE THE NEW SERVER IS LIVE. A server of before would take its own older pictures for current
-- and mark them so, and the new one would not draw them again.

SET LOCAL lock_timeout = '10s';

UPDATE "designs" SET "previewVersion" = NULL WHERE "previewVersion" IS NOT NULL;
