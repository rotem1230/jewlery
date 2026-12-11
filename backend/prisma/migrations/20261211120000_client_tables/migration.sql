-- The client's tables of 11.12.2026 (backend/src/jewelry/catalog.ts): three heads her setting
-- sheets show that the catalogue lacked (double prong, double claw prong, V prong), on every piece,
-- after the other heads; and coral, the stone her pictures show that it lacked, as a round or oval
-- cabochon. Labels and order follow the catalogue; an admin's active / inactive choice on an existing
-- row is kept. Data only: no table changes; no existing design is drawn differently.

SET LOCAL lock_timeout = '10s';

INSERT INTO "settings" ("id", "code", "labelHe", "labelEn", "minBandWidthMm", "sortOrder", "isActive")
VALUES
  (gen_random_uuid(), 'DOUBLE_PRONG', 'שיניים כפולות (Double-Prong)', 'Double-Prong', 1.8, 12, true),
  (gen_random_uuid(), 'DOUBLE_CLAW_PRONG', 'טפרים כפולים (Double Claw-Prong)', 'Double Claw-Prong', 1.8, 13, true),
  (gen_random_uuid(), 'V_PRONG', 'שן V (V-Prong)', 'V-Prong', 1.8, 14, true)
ON CONFLICT ("code") DO UPDATE SET
  "labelHe" = EXCLUDED."labelHe",
  "labelEn" = EXCLUDED."labelEn",
  "minBandWidthMm" = EXCLUDED."minBandWidthMm",
  "sortOrder" = EXCLUDED."sortOrder";

-- The band styles after the 14 heads, in the catalogue's order.
UPDATE "settings" s SET "sortOrder" = v."sortOrder"
FROM (VALUES
  ('BAND_FRENCH_V_SPLIT', 15),
  ('PAVE', 16),
  ('BAND_SURFACE_PRONG', 17),
  ('BAND_SHARED_PRONG', 18),
  ('BAND_BAR', 19),
  ('BAND_BEZEL', 20),
  ('BAND_CHANNEL', 21),
  ('BAND_BEAD_BRIGHT_CUT', 22),
  ('BAND_SCALLOP', 23),
  ('BAND_FISHTAIL', 24),
  ('BAND_GYPSY_FLUSH', 25)
) AS v("code", "sortOrder")
WHERE s."code" = v."code";

INSERT INTO "setting_item_types" ("settingId", "itemTypeId")
SELECT s."id", t."id" FROM "settings" s CROSS JOIN "item_types" t
WHERE s."code" IN ('DOUBLE_PRONG', 'DOUBLE_CLAW_PRONG', 'V_PRONG')
ON CONFLICT DO NOTHING;

INSERT INTO "stones" ("id", "code", "nameHe", "nameEn", "sortOrder", "isActive")
VALUES (gen_random_uuid(), 'CORAL', 'אלמוג', 'Coral', 25, true)
ON CONFLICT ("code") DO UPDATE SET
  "nameHe" = EXCLUDED."nameHe",
  "nameEn" = EXCLUDED."nameEn",
  "sortOrder" = EXCLUDED."sortOrder";

INSERT INTO "stone_options" ("id", "stoneId", "kind", "value", "labelHe", "sortOrder", "isActive")
SELECT gen_random_uuid(), s."id", 'SHAPE', v."value", v."labelHe", v."sortOrder", true
FROM "stones" s
JOIN (VALUES
  ('CORAL', 'CABOCHON', 'קבושון עגול', 1),
  ('CORAL', 'CABOCHON_OVAL', 'קבושון אובלי', 2)
) AS v("code", "value", "labelHe", "sortOrder") ON v."code" = s."code"
ON CONFLICT ("stoneId", "kind", "value") DO UPDATE SET
  "labelHe" = EXCLUDED."labelHe",
  "sortOrder" = EXCLUDED."sortOrder";
