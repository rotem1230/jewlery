-- AI creations of more than one kind (the client's notes of 17.12): the design worn on the designer's
-- photo, a personal element's silhouette, a design read from a picture. Additive: rows there are
-- already are pictures of a design, and the running server does not read the new columns.

SET LOCAL lock_timeout = '10s';

ALTER TABLE "ai_generation_jobs"
    ADD COLUMN "kind" TEXT NOT NULL DEFAULT 'DESIGN',
    ADD COLUMN "inputUploadId" UUID,
    ADD COLUMN "result" JSONB,
    ADD COLUMN "purgedAt" TIMESTAMP(3);

-- Photos of the designer sent to the AI provider: off until the admin turns it on, once the privacy
-- policy that says so is published.
INSERT INTO "feature_flags" ("id", "key", "enabled", "rolloutPct", "updatedAt")
VALUES (gen_random_uuid(), 'ai_body_photo', false, 100, CURRENT_TIMESTAMP)
ON CONFLICT ("key") DO NOTHING;
