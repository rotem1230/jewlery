-- The client's notes of 17.12.2026, data only (no table changes).
-- Names: "red gold"; settings, cuts and elements in Hebrew only (src/jewelry/catalog.ts). Every
-- design's picture is drawn again (the heads of the client's pictures, loops on all that hangs,
-- earrings that mirror one another; PREVIEW_RENDER_VERSION 5), one at a time by the preview sweep.

SET LOCAL lock_timeout = '10s';

UPDATE "metals" SET "labelHe" = 'זהב אדום' WHERE "code" = 'ROSE_GOLD';

UPDATE "settings" s SET "labelHe" = v."labelHe"
FROM (VALUES
  ('BASKET', 'סל'),
  ('PEG_HEAD', 'ראש מחודד'),
  ('DECORATIVE', 'דקורטיבי'),
  ('BEZEL', 'משבצת סגורה'),
  ('HALF_BEZEL', 'חצי משבצת'),
  ('BAR_CHANNEL', 'מוטות'),
  ('BRIGHT_CUT', 'ברייט קאט'),
  ('BRIDGE_ACCENT', 'גשר עם אבן'),
  ('ILLUSION', 'אילוזיה'),
  ('CHANNEL', 'תעלה'),
  ('TRELLIS', 'שתי וערב'),
  ('DOUBLE_PRONG', 'שיניים כפולות'),
  ('DOUBLE_CLAW_PRONG', 'טפרים כפולים'),
  ('V_PRONG', 'שן וי'),
  ('BAND_FRENCH_V_SPLIT', 'וי צרפתי'),
  ('PAVE', 'פאווה'),
  ('BAND_SURFACE_PRONG', 'שיניים על הטבעת'),
  ('BAND_SHARED_PRONG', 'שיניים משותפות'),
  ('BAND_BAR', 'מוטות'),
  ('BAND_BEZEL', 'משבצות סגורות'),
  ('BAND_CHANNEL', 'תעלה'),
  ('BAND_BEAD_BRIGHT_CUT', 'גרעינים'),
  ('BAND_SCALLOP', 'קשתות'),
  ('BAND_FISHTAIL', 'זנב דג'),
  ('BAND_GYPSY_FLUSH', 'שקוע')
) AS v("code", "labelHe")
WHERE s."code" = v."code" AND s."labelHe" <> v."labelHe";

UPDATE "stone_options" o SET "labelHe" = v."labelHe"
FROM (VALUES
  ('ROUND', 'עגול'),
  ('OVAL', 'אובלי'),
  ('PRINCESS', 'פרינסס'),
  ('CUSHION', 'קושן'),
  ('EMERALD', 'אמרלד'),
  ('ASSCHER', 'מרובע'),
  ('RADIANT', 'מלבן'),
  ('PEAR', 'טיפה'),
  ('MARQUISE', 'מרקיזה'),
  ('HEART', 'לב'),
  ('BAGUETTE', 'באגט'),
  ('TRILLION', 'משולש'),
  ('ROSE', 'ורד'),
  ('CABOCHON', 'קבושון עגול'),
  ('CABOCHON_OVAL', 'קבושון אובלי')
) AS v("value", "labelHe")
WHERE o."kind" = 'SHAPE' AND o."value" = v."value" AND o."labelHe" IS DISTINCT FROM v."labelHe";

UPDATE "element_catalog" e SET "labelHe" = v."labelHe"
FROM (VALUES
  ('HEART', 'לב'),
  ('STAR', 'כוכב'),
  ('CRESCENT_MOON', 'ירח / סהר'),
  ('INFINITY', 'אינסוף'),
  ('DOLPHIN', 'דולפין / דג'),
  ('BUTTERFLY', 'פרפר'),
  ('BIRD', 'ציפור / יונה'),
  ('SEASHELL', 'צדף'),
  ('PAW_PRINT', 'כפות רגליים'),
  ('FLOWER', 'פרח קלאסי 5 עלים'),
  ('LEAF', 'עלה / ענף'),
  ('CLOVER', 'תלתן'),
  ('TREE_OF_LIFE', 'עץ החיים'),
  ('FEATHER', 'נוצה'),
  ('HAMSA', 'חמסה'),
  ('STAR_OF_DAVID', 'מגן דוד'),
  ('ANCHOR', 'עוגן'),
  ('ANTIQUE_KEY', 'מפתח עתיק'),
  ('HORSESHOE', 'פרסה'),
  ('CROSS', 'צלב'),
  ('ANGEL_WINGS', 'כנפי מלאך'),
  ('LETTERS', 'אותיות'),
  ('NUMBERS', 'מספרים')
) AS v("code", "labelHe")
WHERE e."code" = v."code" AND e."labelHe" <> v."labelHe";

UPDATE "designs" SET "previewVersion" = NULL WHERE "previewVersion" IS NOT NULL;
