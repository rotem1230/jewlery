-- The client's notes of 7.12.2026, data only (no table changes): every design's picture is drawn
-- again (half-round and split shanks, heads, chains and clasps, stones with real facets that let
-- light through; PREVIEW_RENDER_VERSION 4). The preview sweep redraws them one at a time.

SET LOCAL lock_timeout = '10s';

UPDATE "designs" SET "previewVersion" = NULL WHERE "previewVersion" IS NOT NULL;
