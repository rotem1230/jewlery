# Element drag & drop and duplicate — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** In the studio's Elements tab, drag an element from the list onto the 3D piece, grab and drag an element on the piece, and duplicate an element (up to 6), keeping the sliders.

**Architecture:** The shared geometry tags each element's triangles in the metal mesh (`elementRanges`). The WebView page uses them to know which element a finger is on (with a screen tolerance), moves it with the existing marker / `dragPlacement`, and answers external drops from the app. The app adds a long-press drag on the add-chips with a floating label, and a duplicate button; pure helpers in `studioParams.ts` carry the logic.

**Tech Stack:** React Native 0.86, react-native-gesture-handler 3.1.0 (no Reanimated: RN `Animated`, JS callbacks), react-native-webview + three.js page, TypeScript, Jest.

**Spec:** `docs/superpowers/specs/2026-12-01-element-drag-drop-design.md`

## Global Constraints

- Max 6 elements (`STUDIO_MAX_ELEMENTS`); no server, DB or `parameters` shape change.
- The metal mesh (positions, normals, indices) must be byte-for-byte unchanged; STL/OBJ/server renders unchanged.
- JS-only change (no new native package) so it can ship by EAS Update.
- Direct grab only while the Elements tab is open; "Move on model" toggle on → today's behaviour wins.
- Drop tolerance ~30 screen points; grab tolerance ~24 points; only the marker moves during a drag.
- Fixed-place elements (drop earring's first standing element, stud-without-stone face: `itemControls(...).angle === false`) are added at their fixed place on drop and are select-only on the model.
- Duplicate: same code/upload/text/variant/size/rotation; no `onElement`, no `behindHead`; auto source → auto copy; placed source → angle + step; selected, toggle not switched on.
- TDD: a failing test before each piece of code. Hebrew + English strings.
- Git: `GIT_DIR=E:/claude-work/malinvosky/repo.git GIT_WORK_TREE=<project>`; local commits only — push to `main` deploys, ask first.

## Review Focus

1. Long-press drag inside the panel's scroll view: a quick swipe must still scroll; a hold then move drags (device only — note for the user's device test).
2. A short tap on an add-chip adds exactly one element, and a long-press drag never also fires the tap.
3. Touching an element nested in another moves its host; touching a fixed-place element only selects it; touching empty space turns the view.
4. A drop when the list already has 6, or off the piece, adds nothing.
5. After a drop / duplicate, "Done" saves the new element with its placement (the `changedDrafts` save path).

---

### Task 1: Geometry — element triangle ranges

**Files:**
- Modify: `backend/src/jewelry/geometry.ts` (`JewelryPart`, `PartSet`, element build sites in `buildRing` ~2240, `chainPiece` `hang`, `buildEarring`)
- Test: `backend/src/jewelry/geometry.spec.ts` (new `describe('element ranges for the studio')`)
- Sync: `node app/scripts/sync-jewelry-geometry.cjs` (regenerates `app/src/lib/jewelryGeometry.generated.ts`)

**Interfaces:**
- Produces: `export interface ElementRange { index: number; start: number; count: number }` (triangle units); `JewelryPart.elementRanges?: ElementRange[]` on the metal part only; `export function elementOfTriangle(ranges: ElementRange[] | undefined, triangle: number): number | null`.

- [ ] **Step 1: Failing tests** — for a ring with 2 placed elements, a necklace with 2, a bracelet with 1 + stone, a stud earring with 1: the metal part has one range per standing element (earrings: two per element, left and right); ranges don't overlap and lie within `indices.length / 3`; `elementOfTriangle(ranges, r.start)` and `(r.start + r.count - 1)` return `r.index`, `(r.start + r.count)` outside all → `null`; an element with `placement.onElement: 0` has no range of its own and the host range grows (its triangles fall inside index 0's range); `turnedModel(model, 0.5).parts[0].elementRanges` equals the original's.
- [ ] **Step 2:** `cd backend && npx`-free run: `node node_modules/jest/bin/jest.js src/jewelry/geometry.spec.ts -t "element ranges"` → FAIL.
- [ ] **Step 3:** Add `PartSet.element<T>(index: number, build: () => T): T` (records `metal.indices.length / 3` before/after, pushes a range when count > 0); wrap each standing element's build (with its nested elements' build inside) at the three sites; `parts()` puts `elementRanges` on the metal part when any.
- [ ] **Step 4:** Same command → PASS; full `src/jewelry` suite green.
- [ ] **Step 5: Mesh unchanged proof (throwaway, not committed):** before editing, hash positions+normals+indices of `buildJewelry` for ~12 specs (4 item types × with/without elements/nesting) into `E:/claude-work/malinvosky/tmp/mesh-before.json`; after, re-hash → identical.
- [ ] **Step 6:** `node app/scripts/sync-jewelry-geometry.cjs` then `--check` → in sync. Commit.

### Task 2: Studio params — add with placement, duplicate, grabbable

**Files:**
- Modify: `app/src/lib/studioParams.ts`
- Test: `app/__tests__/studioCatalogParams.test.ts`

**Interfaces:**
- Produces:
  - `addElement(itemType, list, item, bandWidthMm, stones = 0, placement: StudioPlacement = AUTO_PLACEMENT): StudioElement[]`
  - `duplicateElement(list: StudioElement[], index: number, stepDeg: number): StudioElement[]` (unchanged list at max or bad index)
  - `pieceRadiusMm(itemType: StudioItemType, size: StudioSize, ringDiameterMm: number | null, placement: StudioPlacement): number` — ring: `(ringDiameterMm ?? 17) / 2 + 1.6`; necklace: `necklaceLengthCm * 10 / (2π)` (default 45 cm); bracelet: `wristCircumferenceCm * 10 / (2π)` (default `DEFAULT_WRIST_CM`); earrings: `max(placement.offsetMm, 4)`.
  - `copyStepDeg(sizeMm: number, radiusMm: number): number` — `(sizeMm + 1) / radiusMm` rad in degrees, clamped to [8, 60], rounded to 0.1.
  - `grabbableElements(itemType, elements, parameters): number[]` — indices standing alone (`onElement == null`) whose `itemControls(itemType, 'ELEMENT', slot, parameters).angle` is true (slot = place among standing elements).

- [ ] **Step 1: Failing tests:** `addElement` with a placement keeps it; `duplicateElement` copies code/upload/text/variant/size/rotation, appends, drops `onElement` and `behindHead`, keeps `angleDeg: null` for an auto source, adds `stepDeg` (mod 360) for a placed one, returns the same list at 6; `copyStepDeg(6, 10)` ≈ 40.1, `copyStepDeg(2, 100)` = 8, `copyStepDeg(20, 5)` = 60; `pieceRadiusMm` for each item type; `grabbableElements` excludes a nested element and a drop earring's first standing element, includes a ring's elements.
- [ ] **Step 2:** `TEMP=E:/claude-work/malinvosky/tmp node node_modules/jest/bin/jest.js --ci --cacheDirectory E:/claude-work/malinvosky/jest-cache-app __tests__/studioCatalogParams.test.ts` → FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Same → PASS. Commit.

### Task 3: Viewer — grab, select, external drop

**Files:**
- Modify: `app/src/lib/studioViewerHtml.ts` (page script), `app/src/components/studio/StudioViewer.tsx`
- Test: `app/__tests__/studioViewer.test.ts` (new, pure message parsers + page script contains handlers)

**Interfaces:**
- Consumes: `elementRanges`, `GEO.elementOfTriangle`, `GEO.dragPlacement`, `GEO.specFromParameters` (Task 1).
- Produces (StudioViewer):
  - props `grabElements?: number[]` (empty/undefined = no direct grab), `onSelectElement?: (index: number) => void`, `onDrop?: (result: StudioDropResult) => void`, `ref?: Ref<StudioViewerHandle>`
  - `export type StudioDropResult = { miss: true } | { angleDeg: number; offsetMm: number; behindHead?: true }`
  - `export type StudioViewerHandle = { dropHover(x: number, y: number): void; dropEnd(): void; drop(x: number, y: number, element: Record<string, unknown>): void }` (x, y in the viewer's own points)
  - `export function selectFromMessage(data: string): number | null` (`'select:' + JSON { kind: 'element', index }`)
  - `export function dropFromMessage(data: string): StudioDropResult | null` (`'drop:' + JSON`)
- Page messages in: `{ type: 'grab', elements: number[] }`, `{ type: 'dropHover', x, y }`, `{ type: 'dropEnd' }`, `{ type: 'drop', x, y, element }`. Out: `select:`, `placement:` (existing shape, for grabs), `drop:`.

- [ ] **Step 1: Failing tests:** parsers accept valid / reject malformed (non-integer index, NaN angle, wrong prefix, bad JSON); `drop:{"miss":true}` → `{ miss: true }`; `studioViewerHtml()` contains handlers for `'grab'`, `'dropHover'`, `'drop'` and posts `'select:'` / `'drop:'`.
- [ ] **Step 2:** Run `__tests__/studioViewer.test.ts` → FAIL.
- [ ] **Step 3:** Page: keep `lastParams`/`lastOpts` from `setDesign`; compute per-element screen anchors from the metal mesh ranges (centroid of each range's vertices, in `pieceGroup` world space). `onDown` with no `editTarget` and grab on: element under the finger = `elementOfTriangle` of the raycast hit if in `grabElements`, else nearest anchor within 24 pt among `grabElements`, else nearest anchor of any element within 24 pt → select only. Grabbed: post `select:`, after 6 pt of movement place like today (`placeAt` with target `{kind:'element', index}`), keep the last on-piece placement when the finger leaves, post `placement:` on release; a tap posts only `select:`. Drop: hit test with tolerance (exact ray, else rays on rings of 10/20/30 pt, 8 directions, nearest hit); miss → `drop:{"miss":true}`; hit → provisional spec with `element` appended, `dragPlacement(spec, {kind:'element', index: n}, localPoint, null)` → `drop:` JSON. `dropHover` shows the marker at the tolerant hit (hidden on miss); `dropEnd` hides it. StudioViewer: send `grab` on change (after `setDesign`), parse `select:`/`drop:`, expose the handle via `useImperativeHandle`. Bump `htmlRev` to `v26`. Update the header comment's message list.
- [ ] **Step 4:** Run → PASS. Commit.

### Task 4: Element panel — draggable add-chips and duplicate

**Files:**
- Create: `app/src/components/studio/DraggableAddChip.tsx`
- Modify: `app/src/components/studio/StudioElementPanel.tsx`, `app/src/i18n/index.ts`
- Test: `app/__tests__/studioPanels.test.tsx`

**Interfaces:**
- Produces:
  - `DraggableAddChip` props `{ label: string; disabled?: boolean; onAdd(): void; onDragStart(): void; onDragMove(x: number, y: number): void; onDragEnd(x: number, y: number): void; onDragCancel(): void }` (x, y = `absoluteX/absoluteY`). Gestures: `usePanGesture({ activateAfterLongPress: 250, ... })` and `useTapGesture` composed with `useExclusiveGestures(pan, tap)` (check the v3 docs via context7 for exact names before coding).
  - `StudioElementPanel` new props `onDuplicate(): void`, `onDragStart(elementCode: string): void`, `onDragMove(x, y)`, `onDragEnd(x, y)`, `onDragCancel()`.
  - i18n: `studioDuplicate` ('שכפול' / 'Duplicate'), `studioElementDragHint` ('לחיצה ארוכה וגרירה אל התכשיט — או לחיצה להוספה' / 'Hold and drag onto the piece — or tap to add').

- [ ] **Step 1: Failing tests:** the editor shows "שכפול"; pressing it calls `onDuplicate`; it is disabled at 6 elements; the add section shows the drag hint; tapping an add-chip calls `onAdd` once (RNGH `jest-utils` `fireGestureHandler` if it supports v3 hooks, else a test of the chip's handler wiring); add-chips disabled at 6.
- [ ] **Step 2:** Run `__tests__/studioPanels.test.tsx` → FAIL.
- [ ] **Step 3:** Implement; chip look matches `StudioChips` items.
- [ ] **Step 4:** Run → PASS. Commit.

### Task 5: Studio screen — floating label, wiring, scroll lock

**Files:**
- Modify: `app/src/screens/designer/DesignStudioScreen.tsx`
- Test: `app/__tests__/designStudioScreen.test.tsx`

**Interfaces:**
- Consumes: Tasks 2–4.
- Produces: screen behaviour only.

- [ ] **Step 1: Failing tests** (viewer mocked as today; drive its props): on the Elements tab the viewer gets `grabElements = grabbableElements(...)`, on other tabs `[]`; `onSelectElement(1)` selects element 1; panel `onDragStart('HEART')` + `onDragEnd(x, y)` inside the viewer frame calls the handle's `drop(x - frame.x, y - frame.y, elementPayload(newHeart))`; `onDrop({ angleDeg: 120, offsetMm: 0.5 })` adds the heart with that placement and selects it; `onDrop({ miss: true })` adds nothing; a drop for a fixed-place slot adds it with `AUTO_PLACEMENT`; drag end outside the frame calls `dropEnd()` and adds nothing; `onDuplicate` appends the copy and selects it; after a drop, "Done" saves the new element's placement.
- [ ] **Step 2:** Run `__tests__/designStudioScreen.test.tsx` → FAIL.
- [ ] **Step 3:** Implement: `viewerSlot` ref + `measureInWindow` at drag start; floating label (`Animated.View`, absolute, `pointerEvents="none"`, top of `root`) with the element name; `dropHover` throttled to 50 ms while over the frame, `dropEnd` on leaving; pending drop element kept in a ref until `onDrop`; the panel's `ScrollView` from `react-native-gesture-handler` with `scrollEnabled={!dragging}`; duplicate via `duplicateElement(list, i, copyStepDeg(size, pieceRadiusMm(...)))`.
- [ ] **Step 4:** Run → PASS. Commit.

### Task 6: Verify, review, hand off

- [ ] App: full jest, `node node_modules/typescript/bin/tsc --noEmit`, `node node_modules/eslint/bin/eslint.js .` → all green / 0 errors.
- [ ] Backend: `src/jewelry` jest + `tsc --noEmit` green; geometry `--check` in sync.
- [ ] Live: build the viewer page from the code in a browser harness; for ring, necklace, bracelet, stud and drop earrings: grab an element and move it; tap selects; drag on empty space turns; simulated drop (`__studioSet({type:'drop',...})`) returns a placement, off-piece returns miss.
- [ ] One code review (fresh reviewer, whole diff); fix what's real; no second round.
- [ ] Update `docs/HANDOFF-NEXT-SESSION.md` (what changed, what's untested on device). Commit locally; ask the user before push and before an OTA update.
