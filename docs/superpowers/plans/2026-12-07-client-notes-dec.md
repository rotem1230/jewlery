# Client notes of 7.12 — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Handle the client's notes 1–16 (bugs, new "gold" options, realistic stones and try-on) without changing any saved design beyond the listed intended changes.

**Architecture:** The shared geometry (`backend/src/jewelry/{catalog,motifs,geometry}.ts`, synced into the app) gains the new options as optional `parameters` fields; the server validates them in `parameters-check.ts`; the studio (React Native + a three.js WebView page) edits and shows them; the server's software renderer draws stones and try-on poses. Every geometry change is followed by `node app/scripts/sync-jewelry-geometry.cjs`.

**Tech Stack:** NestJS + Prisma (backend), React Native 0.86 + react-native-webview + three.js 0.170 (app), TypeScript, Jest.

**Spec:** `docs/superpowers/specs/2026-12-07-client-notes-dec-design.md`

## Global Constraints

- New `parameters` fields are optional; absent = today's behaviour. A saved value (`previous`) always passes the server check.
- Unchanged meshes for every reference design outside the spec's "intended changes" list (harness: `E:/claude-work/malinvosky/tmp/dec07/mesh-fingerprint.cjs`, baseline `mesh-baseline.json`).
- Rings and earrings ≤ 60 000 triangles at their heaviest; no new chain style heavier per cm than today's CABLE.
- Caps unchanged: 12 stones / 6 elements on the server, 6 / 6 in the app.
- JS only (EAS Update); no native package, no paid build.
- Studio page: `htmlRev` → `studio-${itemType}-parametric-v27`.
- Preview pictures: `PREVIEW_RENDER_VERSION` → 4 plus a data-only migration that nulls `previewVersion`, starting with `SET LOCAL lock_timeout = '10s';`.
- Every new user-visible string in Hebrew and English (`app/src/i18n`).
- TDD: a failing test before each piece of production code. One code review at the end.
- Temp / caches on E: (`TEMP=E:/claude-work/malinvosky/tmp`), no npx. Git: `GIT_DIR=E:/claude-work/malinvosky/repo.git GIT_WORK_TREE=<project>`; local commits on `main` only — push, deploy, migration and OTA need the user's approval.

## Commands

- Backend unit (one file): `cd backend && TEMP=E:/claude-work/malinvosky/tmp node node_modules/jest/bin/jest.js --selectProjects unit <path>`
- Backend types: `cd backend && node node_modules/typescript/bin/tsc -p tsconfig.test.json --noEmit`
- Backend e2e: `bash E:/claude-work/malinvosky/tmp/round5/run-e2e.sh <log>` then `node E:/claude-work/malinvosky/tmp/round5/pg-dev.cjs stop`
- App (one file): `cd app && TEMP=E:/claude-work/malinvosky/tmp node node_modules/jest/bin/jest.js --ci --cacheDirectory E:/claude-work/malinvosky/jest-cache <path>`
- App types / lint: `node node_modules/typescript/bin/tsc --noEmit`, `node node_modules/eslint/bin/eslint.js .` (baseline 0 errors, 103 warnings)
- Sync geometry: `node app/scripts/sync-jewelry-geometry.cjs` (then `__tests__/jewelryGeometry.test.ts` passes)
- Mesh compare: `node E:/claude-work/malinvosky/tmp/dec07/mesh-fingerprint.cjs E:/claude-work/malinvosky/tmp/dec07/mesh-after.json`

## Review Focus

1. A design saved by the old app (no new fields) and re-saved by the new app without touching "gold" must keep its `metal` object byte-equal (no `shankProfile: 'FLAT'` etc. written by default) — test in Task 15.
2. A ring with a duplicated stone whose band is too narrow for that head must be refused with the same per-head width message as the centre head, and a saved one must still pass — test in Task 16.
3. Two fingers that only pinch (no move of their midpoint) must zoom exactly as today, with no drift of the view — test in Task 10.
4. Earring sliders at an item that has never been placed must start where the item is drawn, not at 0 — test in Task 4.
5. A try-on overlay requested with `?view=` for a design the user does not own must still be 404, and an unknown view 400 before any render — e2e in Task 21.

---

## Stage 1 — bugs

### Task 1: Empty head on necklaces, bracelets and earrings (note 5)

**Files:** Modify `backend/src/jewelry/geometry.ts` (`chainPiece`, `buildEarring`); Test `backend/src/jewelry/geometry.spec.ts`

**Interfaces:** Produces nothing new; `spec.setting` with no stone now draws `setHead(...)`.

- [ ] **Step 1: Failing tests** in `describe('a head chosen before its stone (7.12, note 5)')`:
  - `necklace with headCode BEZEL and no stone draws a head where the pendant hangs`: metal triangle count of `{size:{necklaceLengthCm:45}, setting:{headCode:'BEZEL'}}` > that of the plain necklace, and the extra metal's bounding-box centre is within 8 mm of the pendant station (bottom of the chain, `y < -b + 12`).
  - same for `BRACELET` (`wristCircumferenceCm:16`).
  - `stud with a head and no stone draws the head instead of the metal ball`: no vertex of the ball (sphere radius 3 at z 0.4) — i.e. metal differs from `stud-plain` — and the metal has a head within 4 mm of the centre.
  - `drop with a head and no stone draws the head under the jump ring`.
  - `a head with no stone and no head code keeps today's piece`: the plain necklace / stud / drop meshes equal those built from the same parameters before (compare with `setting: {}` → identical positions).
- [ ] **Step 2:** Run geometry.spec → the four "draws" tests FAIL (counts equal).
- [ ] **Step 3: Implement.** In `chainPiece`, `else if (spec.setting)` before the elements branch: the head alone at the pendant station (same position as a stone of default size), `setHead(set, set.metal, frameFromUp(centre, [0,0,1], [0,1,0]), 'ROUND', size, spec.setting, spec.prongs, size*0.3, size*0.25)`; elements then hang as when a stone is there. In `buildEarring` stud: `else if (spec.setting)` before `element`: the head on the post at the stone's lift; drop: at the stone's place.
- [ ] **Step 4:** Run geometry.spec → PASS. Sync geometry; app `jewelryGeometry.test.ts` PASS.
- [ ] **Step 5:** Commit `fix(geometry): draw a head chosen before its stone on chains and earrings`.

### Task 2: Split shank without a plate; heads open beneath the stone (note 14)

**Files:** Modify `geometry.ts` (`buildRing`, `buildHead` cases `ILLUSION`, `BRIGHT_CUT`, `PEG_HEAD` on a split shank); Test `geometry.spec.ts`

**Interfaces:** `HeadInput.onBand` gains `arms?: { centreMm: number; halfMm: number }` (a split shank's arm centre |z| and half width at the head).

- [ ] **Step 1: Failing tests:**
  - `split shank: no metal under the head between the arms` — for every head code (11), a ring `{shankStyle:'SPLIT', bandWidthMm:3}` with a DIAMOND: count metal vertices with angle within ±(headHalf/ro) of 90°, `|z| < innerGap - 0.1` (innerGap = arm centre − arm half at the top) and radial distance `< ro - 0.4` → expect 0.
  - `double / triple shank keep the bridge under the head` (existing behaviour, stays green).
  - `every head is open beneath its stone` — for every head except `PEG_HEAD` (its post is the head), a necklace pendant with DIAMOND in that head: a ray from the stone part's bounding-box centre along −z for 10 mm hits no metal triangle (Möller–Trumbore helper in the spec file).
- [ ] **Step 2:** Run → split test FAILS for all heads (bridge), open test FAILS for ILLUSION and BRIGHT_CUT.
- [ ] **Step 3: Implement.** `buildRing`: bridge only for DOUBLE / TRIPLE (and SPLIT without a head keeps none). Pass `arms` for SPLIT; in `prongSet` with `onBand.arms`, a prong base whose |z| falls in the gap moves out to the arm (`sign(z) * max(|z|, arms.centreMm - arms.halfMm + wire)`). `PEG_HEAD` on arms: the post ends at `ro - 0.1` and a wire (prong wire radius) runs arm to arm there. `ILLUSION`: the solid post becomes a hollow collar (outer `max(reachX,reachZ)*0.45`, wall 0.35 mm). `BRIGHT_CUT`: the block becomes four walls around an opening of `max(reachX,reachZ) - 0.05`.
- [ ] **Step 4:** Run → PASS; mesh compare: only `ring-SPLIT-*` with a head, `ring-head-ILLUSION`, `ring-head-BRIGHT_CUT`, `ring-empty-ILLUSION`, `ring-empty-BRIGHT_CUT` differ. Sync geometry.
- [ ] **Step 5:** Commit `fix(geometry): split shank without a plate under the head; open seats`.

### Task 3: Moving items on chains and earrings on the model (note 7)

**Files:** Modify `app/src/lib/studioViewerHtml.ts` (`placeAt`, new `facePlaneHit`); Test `app/__tests__/studioViewer.test.tsx`

**Interfaces:** Page only.

- [ ] **Step 1: Failing tests** (page source, the project's pattern): `placing a stone or element uses the near-piece tolerance on chains` (`placeAt` calls `nearPieceHit` for stones too); `on earrings the finger lands on the earrings' face plane` (page contains `function facePlaneHit(` and `ITEM === 'EARRINGS' ? facePlaneHit(p)`).
- [ ] **Step 2:** Run → FAIL.
- [ ] **Step 3: Implement.** `facePlaneHit(p)`: the camera ray's intersection with the plane z = 0 in the piece's frame (null when parallel), result through `GEO.dragPlacement`. Stones and elements both use `nearPieceHit` (DROP_TOLERANCE) on chains.
- [ ] **Step 4:** Run → PASS. (Live check in Task 22.)
- [ ] **Step 5:** Commit `fix(studio): move stones and elements on chains and earrings on the model`.

### Task 4: Earring up/down and left/right sliders (note 8)

**Files:** Modify `geometry.ts` (new export), `app/src/lib/studioParams.ts`, `app/src/components/studio/StudioPlacementControls.tsx`, `app/src/i18n/*`; Test `geometry.spec.ts`, `app/__tests__/studioPanels.test.tsx`, `app/__tests__/studioPreviewParams.test.ts`

**Interfaces:**
- Produces `earringItemOffset(spec: JewelrySpec, kind: 'stone' | 'element', index: number): { angleDeg: number; offsetMm: number } | null` (geometry; where `buildEarring` draws the item, its automatic place resolved; null for a fixed centre item).
- Produces `earringXY(p: { angleDeg: number; offsetMm: number }): { xMm: number; yMm: number }` and `placementFromEarringXY(placement: StudioPlacement, xMm: number, yMm: number): StudioPlacement` (studioParams; radius clamped to `EARRING_ORBIT_MAX_MM`, rounded to 0.1, `behindHead` dropped, rotation kept).

- [ ] **Step 1: Failing tests:**
  - geometry: `earringItemOffset gives the drawn place of an unplaced second stone` (stud, DIAMOND + RUBY placed `{angleDeg:90}` only → offset = head reach + size/2 + 0.6, angle 90); `… of a placed one` returns the saved pair.
  - studioParams: `placementFromEarringXY(…, 0, 6)` → `{angleDeg:90, offsetMm:6}`; `(-3,0)` → `{180, 3}`; `(20,0)` → offset 15; `earringXY({angleDeg:90, offsetMm:6})` → `{xMm:0, yMm:6}`.
  - panel: `earrings show up/down and left/right sliders instead of distance` (labels `studioPositionUpDown`, `studioPositionLeftRight`; no `studioPositionDistance`); `an unplaced item's sliders start where it is drawn` (values from `earringItemOffset`).
- [ ] **Step 2:** Run → FAIL.
- [ ] **Step 3: Implement.** For `controls.across === 'DISTANCE'` the panel renders the two sliders (−15..15, step 0.5) instead of angle + distance; the "centre behind head" button stays. The screen passes `drawnOffset` from `earringItemOffset(specFromParameters(...))`.
- [ ] **Step 4:** Run → PASS; sync geometry.
- [ ] **Step 5:** Commit `feat(studio): move an earring's stone up/down and left/right`.

### Task 5: Stone colours on chains and earrings (note 10)

**Files:** Modify `app/src/components/studio/StudioStonePanel.tsx` (+ whatever the reproduction finds); Test `app/__tests__/studioPanels.test.tsx`

- [ ] **Step 1: Reproduce** (superpowers:systematic-debugging): for NECKLACE, EARRINGS, BRACELET with RUBY, AMETHYST, DIAMOND compare the colours the panel offers (`allowedColors`) with the colour the page draws (`STONE_COLORS[spec.stones[i].color]`) and the saved `colorCode`. Write the finding in the commit message.
- [ ] **Step 2: Failing tests:** `a saved colour the stone does not come in shows a notice and no colour selected` (text `studioStoneColorNotOffered`; no swatch `accessibilityState.selected`); plus a test that reproduces the cause found in Step 1.
- [ ] **Step 3:** Run → FAIL.
- [ ] **Step 4: Implement** the notice and the fix for the cause found. Nothing changes the design until the user picks a colour.
- [ ] **Step 5:** Run → PASS. Commit `fix(studio): stone colours match the stone on every piece`.

### Task 6: "Add element" always reachable (notes 2, 9)

**Files:** Modify `app/src/components/studio/StudioElementPanel.tsx`, `app/src/components/studio/StudioSlider.tsx`; Test `app/__tests__/studioPanels.test.tsx`

- [ ] **Step 1: Reproduce** in the panel test for RING, NECKLACE, EARRINGS, BRACELET: add one element, then look for the add chips. Record what hides them.
- [ ] **Step 2: Failing tests:** `the add section comes before the list and the editor` (render order: `studioElementAddTitle` before `studioElementsInPiece`); `with one element of each piece type, another can be added (same or different)` (pressing an add chip twice gives 2 elements; for all four types); `a vertical swipe that starts on a slider lets the panel scroll` (`onResponderTerminationRequest` returns true while |dy| > |dx| and the slider has not moved; false once it moved horizontally).
- [ ] **Step 3:** Run → FAIL.
- [ ] **Step 4: Implement:** move the add section to the top; the slider grants and keeps the responder only on a mostly-horizontal move (keeps the 23.11 rule: a horizontal drag is not stolen).
- [ ] **Step 5:** Run → PASS. Commit `fix(studio): add another element on every piece; sliders let the panel scroll`.

### Task 7: Automatic elements beside the pendant (notes 2, 9)

**Files:** Modify `catalog.ts` (new export), `geometry.ts` (`chainPiece`), `app/src/lib/studioParams.ts` (`autoAngleDeg`); Test `catalog.spec.ts`, `geometry.spec.ts`, `app/__tests__/studioPreviewParams.test.ts`

**Interfaces:** Produces `chainAutoAngleDeg(itemType: 'NECKLACE' | 'BRACELET', slot: number): number` (catalog): slot 0 = `CHAIN_BOTTOM_DEG`; slot k ≥ 1 = 270 − s·⌈k/2⌉ for odd k, 270 + s·⌈k/2⌉ for even k, with s = 15° on a necklace and 25° on a bracelet. A slot counts the chain's standalone elements that are not placed, the pendant (stone or first element) being slot 0.

- [ ] **Step 1: Failing tests:** catalog: `chainAutoAngleDeg('NECKLACE', 1..4)` = 255, 285, 240, 300; bracelet 245, 295. Geometry: `necklace with a stone and two unplaced elements hangs them beside the pendant` (each element range's centre within 25 mm of the pendant, one on each side). App: `autoAngleDeg('NECKLACE','ELEMENT', 1, {stones:1})` = 255 (the viewer's shown angle matches).
- [ ] **Step 2:** Run → FAIL.
- [ ] **Step 3: Implement** in `chainPiece` (unplaced elements only; placed ones unchanged) and `autoAngleDeg`.
- [ ] **Step 4:** Run → PASS; mesh compare: only `necklace-stone-elements-auto` differs. Sync.
- [ ] **Step 5:** Commit `fix(geometry): automatic charms hang beside the pendant`.

### Task 8: "?" on the home screen (note 12)

**Files:** Modify `app/src/screens/designer/DesignerHomeScreen.tsx`, `app/src/i18n/*`; Test `app/__tests__/i18nCopy.test.ts`, new `app/__tests__/designerHome.test.tsx`

- [ ] **Step 1: Failing tests:** `the designer home header has a "?" that explains where to start` (press `helpOpen` → `Alert.alert(helpHomeTitle, helpHomeBody)`); i18n: `helpHomeTitle`/`helpHomeBody` exist in he and en; the Hebrew body mentions "עיצוב חדש" and scrolling down.
- [ ] **Step 2:** Run → FAIL. **Step 3:** `<HomeHeader help={{ title: t('helpHomeTitle'), body: t('helpHomeBody') }} />`. **Step 4:** PASS. **Step 5:** Commit `feat(home): a "?" that says where to start`.

### Task 9: Camera in the try-on (note 4a)

**Files:** Modify `app/src/lib/chatAttachments.ts`, `app/src/screens/designer/DesignStudioScreen.tsx`, `app/src/i18n/*`; Test `app/__tests__/designStudioScreen.test.tsx`, `app/__tests__/media.test.ts`

**Interfaces:** Produces `takeTryOnPhoto(): Promise<LocalFile | null>` = `launchCamera({ ...PICKER_OPTIONS, maxWidth: 1600, maxHeight: 1600, saveToPhotos: false })`.

- [ ] **Step 1: Failing tests:** `the try-on intro offers camera, gallery and cancel` (buttons `studioTryOnCamera`, `studioTryOnGallery`, `cancel`); `camera takes a photo without saving it to the gallery` (launchCamera mock called with `saveToPhotos:false`, `maxWidth:1600`); the gallery path unchanged.
- [ ] **Step 2:** FAIL. **Step 3:** implement. **Step 4:** PASS. **Step 5:** Commit `feat(try-on): take the photo with the camera`.

### Task 10: Two-finger pan; the view kept on resize (note 1)

**Files:** Modify `app/src/lib/studioViewerHtml.ts`, `app/src/components/studio/StudioViewer.tsx` (`htmlRev` v27); Test `app/__tests__/studioViewer.test.tsx`

- [ ] **Step 1: Failing tests:** page has `function panBy(` moving `target` along the camera's right/up by the midpoint's move, clamped to `frameRadius` from the framed centre; the two-finger branch calls both zoom and `panBy`; `resize` does not call `frame(`; `setView` resets the pan (`target.copy(framedCentre)`); a pinch with an unmoved midpoint calls `panBy` with 0,0 (no drift); `htmlRev` is `v27`.
- [ ] **Step 2:** FAIL. **Step 3:** implement. **Step 4:** PASS. **Step 5:** Commit `feat(studio): move the piece with two fingers`.

## Stage 2 — new options in "gold"

### Task 11: Catalogue and server contracts

**Files:** Modify `catalog.ts`, `parameters-check.ts`; Test `catalog.spec.ts`, `parameters-check.spec.ts`

**Interfaces (catalog):**
- `type ShankProfile = 'FLAT' | 'HALF_ROUND'`; `SHANK_PROFILES: {code, labelHe, labelEn}[]` (`'שטוח'`, `'חצי עגול'`); `shankProfileOf(v): ShankProfile` (FLAT fallback).
- `CLASPS: {code, labelHe, labelEn, itemTypes: string[], earringStyle?: 'stud'}[]` — `SPRING_RING` 'טבעת קפיץ', `LOBSTER` 'לובסטר', `TOGGLE` 'סוגר T' (NECKLACE, BRACELET); `BUTTERFLY` 'פרפר', `SCREW_BACK` 'הברגה' (EARRINGS, stud). `claspsFor(itemType, earringStyle?): string[]`.
- `CHAIN_STYLES: {code, labelHe, labelEn, wireMm:{min,max,default}, linkWidthMm:{min,max,default}, solid: boolean}[]` — CABLE 'רולו' (wire 0.5–2.0 def 0.8; width 2–6 def 3.1), CURB 'גורמט' (0.5–2.0 def 0.8; 2.5–8 def 3.6), BOX 'ונציה' (0.5–1.5 def 0.6; 1.5–4 def 2.0), ROPE 'חבל' (0.5–2.0 def 0.7; 1.5–5 def 2.5), SNAKE 'נחש' (solid; width 1–4 def 1.6), BALL 'כדורים' (solid; width 1.5–4 def 2.0). `chainStyleDef(code)`.
- Check `metalErrors(itemType, metal, earringStyle, previousMetal): string[]` called from `catalogErrors`: messages `/metal/shankProfile is for rings only` / `must be FLAT or HALF_ROUND`; `/metal/claspCode is not a clasp for this piece`; `/metal/chain is for necklaces and bracelets only`; `/metal/chain/styleCode is not a chain of the catalogue`; `/metal/chain/wireMm must be <min>–<max>`; `/metal/chain/linkWidthMm must be <min>–<max>`; `/metal/chain/wireMm must be at most half the link width`. A field equal to the saved one passes.

- [ ] **Step 1: Failing tests** for each list and each message above, plus `a saved metal passes even when the catalogue would refuse it now` and `the old parameters with no new fields pass`.
- [ ] **Step 2:** FAIL. **Step 3:** implement. **Step 4:** PASS; sync. **Step 5:** Commit `feat(catalog): shank profile, clasps and chain styles; server checks`.

### Task 12: The spec reads the new fields

**Files:** Modify `geometry.ts` (`JewelrySpec`, `specFromParameters`); Test `geometry.spec.ts`

**Interfaces:** `JewelrySpec.ring.profile: ShankProfile`; `JewelrySpec.clasp: string | null` (null = today's: spring ring on chains, no back on studs); `JewelrySpec.chain: { style: string; wireMm: number; linkWidthMm: number }` (CABLE 0.8 / 3.1 by default; out-of-range values clamped to the style's range).

- [ ] **Step 1: Failing tests:** defaults; reading each field; invalid codes fall back; `shankProfile` ignored on non-rings; studs only take stud backs.
- [ ] **Step 2–4:** FAIL → implement → PASS; mesh compare: no design differs. Sync.
- [ ] **Step 5:** Commit `feat(geometry): read shank profile, clasp and chain from the parameters`.

### Task 13: Half-round shank (note 3)

**Files:** Modify `geometry.ts` (`buildShank`, `sweepBand` callers, `ringLayout`, head seat, band stones, `bandElement`); Test `geometry.spec.ts`

**Interfaces:** Produces `outerRadiusAt(spec: JewelrySpec, z: number): number` (exported; FLAT = `ro`; HALF_ROUND = `ri + t * sqrt(max(0, 1 - (2(z - c)/w)²))` with a 0.3·t minimum edge, c = the nearest band's centre).

- [ ] **Step 1: Failing tests:** `a half-round band's outer surface is curved`: vertices at the band's edge (|z| = w/2) have radius ≤ ri + 0.35t, at its middle ≈ ro; `inside stays flat` (all inner vertices at ri); `the head, band stones and elements sit on the curve` (the lowest metal vertex of the head at |z|≤0.5 is within 0.3 mm of `outerRadiusAt`); `FLAT is today's mesh` (equal hashes).
- [ ] **Step 2–4:** FAIL → implement (revolve and the split arms' sweep use the half-round section; every `ro` used for placing on the band uses `outerRadiusAt` at the item's z) → PASS. Sync.
- [ ] **Step 5:** Commit `feat(geometry): half-round shank`.

### Task 14: Clasps and stud backs (note 6) and chain styles (note 11)

**Files:** Modify `geometry.ts` (`chainPiece`, `buildEarring`, `cableChain` → `chain(style)`); `app/src/lib/designSpecs.ts`, `backend/src/ai/design-choices.ts`; Test `geometry.spec.ts`, `compose.spec.ts`, `app/__tests__/designSpecsCatalog.test.ts`, `backend/src/ai/design-choices.spec.ts`

**Interfaces:** `chain(metal: MeshBuilder, curve, lengthMm, style: JewelrySpec['chain']): Vec3[]` (CABLE with 0.8/3.1 is byte-identical to `cableChain`); `clasp(metal, code, top: Vec3)`; `studBack(metal, code, base: Vec3)`.

- [ ] **Step 1: Failing tests:**
  - `the default chain is today's cable` (hash equal); `each style draws a different chain`; `no style is heavier per cm than CABLE` (triangles / length for every style at its default and at max width ≤ CABLE's at default); `thicker wire, thicker chain` (bounding-box depth grows with `wireMm`).
  - `the bracelet stays narrow` (the existing 175/π + 6 mm test, for every style).
  - `each clasp is drawn at the top`; `LOBSTER differs from SPRING_RING`; `a stud back sits on the post 7–10 mm behind the face`.
  - designSpecs / AI: rows `סוגר: לובסטר — רכיב מוכן`, `שרשרת: גורמט, עובי 1 מ״מ, רוחב 4 מ״מ`, `פרופיל: חצי עגול` (and English).
- [ ] **Step 2–4:** FAIL → implement → PASS. Sync. Mesh compare: none of the reference designs differs.
- [ ] **Step 5:** Commit `feat(geometry): chain styles, clasps and stud backs`.

### Task 15: The "gold" tab edits the new options

**Files:** Modify `app/src/lib/studioParams.ts` (`StudioMetal`, `metalFromParameters`, new `metalPayload`, `viewerParameters`, the save path in `DesignStudioScreen.tsx`), `app/src/components/studio/StudioMetalPanel.tsx`, `app/src/i18n/*`; Test `app/__tests__/studioPreviewParams.test.ts`, `app/__tests__/studioPanels.test.tsx`

**Interfaces:** `StudioMetal = { metalCode; purityCode; shankProfile?: ShankProfile; claspCode?: string; chain?: { styleCode: string; wireMm: number; linkWidthMm: number } }`; `metalPayload(itemType: StudioItemType, metal: StudioMetal, saved: Record<string, unknown> | undefined): Record<string, unknown>` — the saved metal object with the edited keys; keys never chosen are not written.

- [ ] **Step 1: Failing tests:** `an old design re-saved without touching the new options keeps its metal object equal` (Review Focus 1); `a chosen option is written`; panel: `ring: profile chips`, `necklace/bracelet: clasp chips, chain chips and two sliders in the style's range`, `stud: back chips; drop: none`; changing the style keeps wire/width inside the new range.
- [ ] **Step 2–4:** FAIL → implement → PASS.
- [ ] **Step 5:** Commit `feat(studio): profile, clasp and chain in the gold tab`.

### Task 16: Duplicate a stone with its head (note 15)

**Files:** Modify `parameters-check.ts` (`stoneErrors`), `geometry.ts` (`readStone`, `ringLayout`, `buildRing`), `app/src/lib/studioParams.ts`, `app/src/components/studio/StudioStonePanel.tsx`, `app/src/lib/designSpecs.ts`; Test `parameters-check.spec.ts`, `geometry.spec.ts`, `app/__tests__/studioPreviewParams.test.ts`, `app/__tests__/studioPanels.test.tsx`

**Interfaces:**
- `StoneSpec.headCode?: string` (rings, i ≥ 1 of the centre-headed ring, or any accent); geometry treats such a stone as a seated head on the band (like the centre: seat, prongs on the band / arms, bridge under it on DOUBLE / TRIPLE); band stones and elements keep clear of it (`BandArc`).
- Server: `/stones/<i>/headCode is for rings only`, `… is not a head of the catalogue`, and the head's `minBandWidthMm` vs `size.bandWidthMm` (same message as the centre head). Saved value passes.
- App: `StudioStone.headCode?: string`; `duplicateStone(list: StudioStone[], index: number, stepDeg: number, centreHeadCode: string): StudioStone[]` — same stone / cut / colour / size, head = the source's `headCode` (or `centreHeadCode` for the centre), angle = source's shown angle + step; no-op at 6.

- [ ] **Step 1: Failing tests:** server messages + saved pass (Review Focus 2); geometry `a duplicated stone gets its own head` (metal grows by the head's triangle count; stone count +1; a ray down from the copy's centre on a split shank hits no plate); app `duplicateStone` cases and the panel's duplicate button / head chips ("בלי בית").
- [ ] **Step 2–4:** FAIL → implement → PASS; sync. Mesh compare: unchanged.
- [ ] **Step 5:** Commit `feat: duplicate a ring stone with its own head`.

## Stage 3 — realism

### Task 17: Faceted stones (note 16, geometry)

**Files:** Modify `geometry.ts` (`gem` and new `facets*` helpers; `girdleOutline` / `cutProfile` untouched except the round girdle's 32 segments); Test `geometry.spec.ts`, `compose.spec.ts`

**Interfaces:** `gem(mesh, frame, shape, size)` unchanged signature.

- [ ] **Step 1: Failing tests:** `a round brilliant has 57 facets and a 32-segment girdle` (count distinct face normals on the crown+pavilion = 57 ± culet); `step cuts have three crown and three pavilion steps` (EMERALD, ASSCHER, BAGUETTE: distinct pavilion normal groups = 3 per side); `brilliant fancies have star, kite and pavilion facets` (OVAL, PEAR, MARQUISE, HEART, CUSHION, TRILLION: facet count > 40); `the stone's size and depth do not change` (bounding box of every cut equals today's within 0.01 mm); `rose and cabochon unchanged` (hash); `the heaviest ring and earring stay under 60 000 triangles` (12 stones in heads + pavé + 6 elements).
- [ ] **Step 2–4:** FAIL → implement → PASS; sync. Mesh compare: only stone hashes differ, metal hashes unchanged (except Task 2/7 ones).
- [ ] **Step 5:** Commit `feat(geometry): real facets for every cut`.

### Task 18: Transparent stones in the studio (note 16)

**Files:** Modify `catalog.ts` (`StoneDef.ior`, `dispersion`), `app/src/lib/studioViewerHtml.ts` (`stoneMaterial`, stone env map); Test `catalog.spec.ts`, `app/__tests__/studioViewer.test.tsx`

**Interfaces:** `stoneOptics(code): { ior: number; dispersion: number }` (catalog; DIAMOND 2.42 / 0.044, SAPPHIRE & RUBY 1.77 / 0.018, TOPAZ 1.62 / 0.014, EMERALD 1.57 / 0.014, QUARTZ family 1.54 / 0.013, GARNET 1.75 / 0.022, MOISSANITE 2.65 / 0.104, others 1.55 / 0.012).

- [ ] **Step 1: Failing tests:** catalog values; page: transparent stones use `transmission: 1`, `thickness`, `ior: GEO.stoneOptics(...)`, `dispersion`, `attenuationColor`, `flatShading: true`, their own `envMap` (high-contrast panels); metal keeps `scene.environment`; opaque stones unchanged; `transmissionResolutionScale` lowered.
- [ ] **Step 2–4:** FAIL → implement → PASS. Live check (FPS) in Task 22.
- [ ] **Step 5:** Commit `feat(studio): stones that let light through and sparkle`.

### Task 19: Stones in server pictures; previews redrawn

**Files:** Modify `backend/src/jewelry/renderer.ts` (stone shading with its own environment), `backend/src/designs/design-preview.service.ts` (`PREVIEW_RENDER_VERSION = 4`); Create `backend/prisma/migrations/<ts>_preview_v4/migration.sql`; Test `backend/src/jewelry/outputs.spec.ts`, `backend/test/migrations/*`

- [ ] **Step 1: Failing tests:** `a diamond has bright and dark facets` (pixel luminance spread inside the stone's area > today's); `metal pixels are unchanged` (a plain ring renders byte-equal); `PREVIEW_RENDER_VERSION is 4`; migration test: nulls `previewVersion`, starts with `SET LOCAL lock_timeout`.
- [ ] **Step 2–4:** FAIL → implement → PASS; `node scripts/check-migrations.cjs` clean.
- [ ] **Step 5:** Commit `feat(render): faceted stones in pictures; redraw previews`.

### Task 20: Try-on poses on the server (notes 4b, 13)

**Files:** Modify `renderer.ts` (occluder, contact shadow), new `backend/src/jewelry/try-on-pose.ts`, `jewelry-render.service.ts` (`cutout(design, size, view)`), `backend/src/visualization/{visualization.controller.ts,visualization.service.ts,dto/visualization.dto.ts}`, `compose.ts` (light match); Test new `try-on-pose.spec.ts`, `outputs.spec.ts`, `compose.spec.ts`, `backend/test/render/try-on.e2e-spec.ts`

**Interfaces:**
- `type TryOnView = 'DEFAULT' | 'FRONT' | 'SIDE' | 'TOP'`; `tryOnPose(itemType, view): { model: (m: JewelryModel) => JewelryModel; renderView: Partial<RenderView>; occluder: { radiusMm: number; axis: Vec3; centre: Vec3 } | null }` — the spec's pose table (DEFAULT = today, no occluder).
- `RenderOptions.occluder?` (depth-only cylinder); `RenderOptions.contactShadow?: boolean`.
- `matchLight(photo, placement, overlay): RgbaImage` (tint and exposure from the photo's mean around the placement).
- `GET …/overlay?view=` (`ParseEnumPipe`, optional) → 400 on unknown; cache key `id:version:view`; `TryOnPlacementDto.view?: TryOnView`; `process()` renders with that view at supersample 3.

- [ ] **Step 1: Failing tests:** pose table (DEFAULT returns the model unchanged); `a necklace on the neck hides the chain's top` (no opaque pixel above the occluder's top in the cutout); `a ring seen from the front hides the band behind the finger`; `contact shadow adds soft alpha under the piece`; `matchLight` darkens an overlay on a dark photo; e2e: `?view=FRONT` 200 PNG, `?view=BAD` 400, another user's design with `?view=` 404 (Review Focus 5), a job with `placement.view` succeeds.
- [ ] **Step 2–4:** FAIL → implement → PASS (unit + e2e).
- [ ] **Step 5:** Commit `feat(try-on): front / side / top views, shadow, light and the body in front`.

### Task 21: Try-on view buttons in the app

**Files:** Modify `app/src/components/studio/TryOnPlacement.tsx`, `app/src/api/visualization.ts` (`getTryOnOverlay(designId, version, view?, signal?)`, `createVisualizationJob` placement `view`), `app/src/i18n/*`; Test `app/__tests__/tryOnOverlay.test.tsx`, `app/__tests__/renderAndTryOnRequests.test.ts`

- [ ] **Step 1: Failing tests:** buttons per type (ring: front / side / top; necklace: on the neck / side; bracelet: on the wrist / top; earrings: front / side; plus "default"); choosing one refetches the overlay with `?view=` and sends `placement.view`; default sends no `view`.
- [ ] **Step 2–4:** FAIL → implement → PASS.
- [ ] **Step 5:** Commit `feat(try-on): choose the angle of the piece on the photo`.

## Final

### Task 22: Prove it, review it, hand it off

- [ ] **Step 1:** Full suites: backend unit + tsc + e2e + `check-migrations`; app jest + tsc + lint (warnings ≤ 103). Paste counts.
- [ ] **Step 2:** Mesh compare against `mesh-baseline.json`: every difference is on the spec's intended list.
- [ ] **Step 3:** Live: the studio page in a browser for all four types — pan, empty head, drag on earring / chain, faceted transparent stones, FPS on the heaviest model; the server locally with Postgres: save with the new fields, refusals, overlay with / without `view`.
- [ ] **Step 4:** One fresh-context code review (superpowers:requesting-code-review) on `git diff BASE..HEAD` (BASE `fae846d45521f56979268404dde8f7f0e8eb9236`); fix what it finds with tests.
- [ ] **Step 5:** Update `docs/HANDOFF-NEXT-SESSION.md` and project memory; ask the user for: DB backup → migration → push → Render Manual Deploy → OTA.
