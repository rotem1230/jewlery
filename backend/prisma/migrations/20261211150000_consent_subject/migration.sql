-- What a recorded decision is about (the client's QA 04.03, 03.01, 05.03): the plan bought, the
-- design (and its version) published to the gallery, the jeweler a design is handed to. Nullable
-- columns: the running server is not affected.

SET LOCAL lock_timeout = '10s';

ALTER TABLE "user_consents" ADD COLUMN "subject" TEXT;
ALTER TABLE "user_consents" ADD COLUMN "subjectVersion" INTEGER;
