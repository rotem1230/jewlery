import { JEWELRY_GEOMETRY_JS } from '@/src/lib/jewelryGeometry.generated'

/**
 * The 3D studio page. The piece is built from the design's parameters by the shared parametric
 * geometry (the same code the server exports STL and pictures with), so what the designer sees is
 * what gets made.
 *
 * Messages (window.__studioSet): { type: 'setDesign', itemType, parameters, ringChartDiameterMm }
 * rebuilds the piece; { type: 'zoom', factor }, { type: 'view', view: 'front' | 'side' | 'top' }
 * and { type: 'resize', width, height } move the view;
 * { type: 'edit', target: { kind: 'stone' | 'element', index } | null } makes a one-finger drag move
 * that item instead of turning the view. Where the finger lets go is posted back as
 * 'placement:' + JSON { kind, index, angleDeg, offsetMm } (the angle on the piece and the place
 * across the band, from the shared geometry).
 *
 * The elements tab (1.12): { type: 'grab', elements: number[] | null, stones: number[] | null } -
 * while a list is set, a touch on an element (its triangles, or within GRAB_TOLERANCE points of its
 * middle) posts 'select:' + JSON { kind: 'element', index }, and a drag from one of the listed
 * elements moves it like the edit drag above ('placement:' when let go; an element on another
 * moves its host). The stone and setting tabs (the meeting of 7.12, note 17) do the same with the
 * stones: a stone's triangles and its head's (the shared geometry's stoneRanges), kind 'stone'.
 * A stone or an element dragged from its tray: { type: 'dropHover', x, y } shows where it would go,
 * { type: 'dropEnd' } stops, and { type: 'drop', x, y, kind, item } posts 'drop:' + JSON
 * { angleDeg, offsetMm, behindHead?, on? } placed on the design with the item added (on: the
 * stone or element already there that it was let go on), or { miss: true } off the piece (x, y in
 * the page's points; a miss by up to DROP_TOLERANCE points still lands).
 *
 * The notes of 17.12: { type: 'select', item: { kind, index } | null, labels } shows "delete" and
 * "duplicate" by that item, posted back as 'action:' + JSON { action, kind, index }; a tap beside
 * every item posts 'select:null'. Front / side / top also leave a zoom; while zoomed in, strips at
 * the left and the bottom slide the view.
 */
export function studioViewerHtml(options: { itemType?: string } = {}): string {
  const item = JSON.stringify(options.itemType ?? 'RING')
  return `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover" />
  <style>
    html, body, canvas {
      margin: 0;
      width: 100%;
      height: 100%;
      overflow: hidden;
      background: #F6F2FF;
      touch-action: none;
      -webkit-user-select: none;
      user-select: none;
    }
    canvas { display: block; position: fixed; inset: 0; }
    #tools { display: none; position: fixed; left: 0; top: 0; z-index: 5; gap: 8px; }
    #tools button { width: 34px; height: 34px; padding: 0; border-radius: 17px; border: 2px solid #fff; display: flex; align-items: center; justify-content: center; box-shadow: 0 1px 5px rgba(40, 20, 80, 0.35); }
    #tools-delete { background: #D92D20; }
    #tools-copy { background: #4B2E83; }
    .strip { display: none; position: fixed; z-index: 4; border-radius: 14px; background: rgba(75, 46, 131, 0.14); touch-action: none; }
    .strip i { position: absolute; border-radius: 12px; background: #4B2E83; opacity: 0.75; }
    #strip-y { left: 6px; top: 64px; bottom: 40px; width: 26px; }
    #strip-y i { left: 3px; width: 20px; height: 44px; }
    #strip-x { left: 44px; right: 44px; bottom: 6px; height: 26px; }
    #strip-x i { top: 3px; height: 20px; width: 44px; }
    #err { display: none; position: absolute; inset: 24px; color: #5b4a7a; font: 14px/1.4 -apple-system, sans-serif; text-align: center; }
  </style>
  <script>${JEWELRY_GEOMETRY_JS}</script>
  <script type="importmap">
  {
    "imports": {
      "three": "https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js",
      "three/addons/": "https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/"
    }
  }
  </script>
</head>
<body>
<div id="err">Could not load the 3D preview.</div>
<div id="strip-y" class="strip"><i></i></div>
<div id="strip-x" class="strip"><i></i></div>
<div id="tools" dir="ltr">
  <button id="tools-delete" type="button"><svg width="16" height="16" viewBox="0 0 16 16" stroke="#fff" stroke-width="2.4" stroke-linecap="round"><path d="M3 3l10 10M13 3L3 13"/></svg></button>
  <button id="tools-copy" type="button"><svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2.2" stroke-linejoin="round"><rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15H4V5a1 1 0 0 1 1-1h10v1"/></svg></button>
</div>
<script type="module">
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

const GEO = window.JewelryGeometry;
let ITEM = ${item};
const STAGE = 0xF6F2FF;
/** Viewing angle per piece, in degrees: the same framing as the rendered pictures. */
const VIEWS = {
  RING: { az: 28, el: 20, fill: 0.8 },
  NECKLACE: { az: 0, el: 12, fill: 0.88 },
  BRACELET: { az: 0, el: 18, fill: 0.86 },
  EARRINGS: { az: 16, el: 10, fill: 0.86 },
};

const scene = new THREE.Scene();
scene.background = new THREE.Color(STAGE);
const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 5000);

const renderer = new THREE.WebGLRenderer({ antialias: true, logarithmicDepthBuffer: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
renderer.domElement.style.touchAction = 'none';
renderer.domElement.style.position = 'fixed';
renderer.domElement.style.inset = '0';
renderer.domElement.style.width = '100%';
renderer.domElement.style.height = '100%';
document.body.appendChild(renderer.domElement);

/**
 * The picture is drawn only while something changes: clear stones send the light through them,
 * which makes each frame dear on a phone. Every touch, message from the app, resize and return to
 * the page wakes the drawing for WAKE_FRAMES frames; then the last picture stays on screen.
 */
const WAKE_FRAMES = 90;
let awake = WAKE_FRAMES;
function wake() {
  awake = WAKE_FRAMES;
}
document.addEventListener('visibilitychange', wake);
renderer.domElement.addEventListener('webglcontextrestored', wake);

const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
if ('environmentIntensity' in scene) scene.environmentIntensity = 1.15;

scene.add(new THREE.HemisphereLight(0xfff7ee, 0x6e6480, 0.25));
const key = new THREE.DirectionalLight(0xfff3dc, 1.5);
key.position.set(2.8, 4.6, 3.2);
scene.add(key);
const rim = new THREE.DirectionalLight(0xffe9c4, 0.6);
rim.position.set(-0.4, 2.2, -3.8);
scene.add(rim);

const target = new THREE.Vector3();
/** The piece's middle when it was last framed: two fingers move the view's centre round it. */
const framedCentre = new THREE.Vector3();
const spherical = new THREE.Spherical(40, 1.2, 0.4);
let frameRadius = 20;
/** How far the camera stands when the whole piece is seen; nearer is zoomed in. */
let fitDistance = 40;
function applyCamera() {
  spherical.makeSafe();
  spherical.phi = Math.min(Math.PI - 0.02, Math.max(0.02, spherical.phi));
  spherical.radius = Math.min(frameRadius * 12, Math.max(frameRadius * 0.6, spherical.radius));
  camera.position.setFromSpherical(spherical).add(target);
  camera.near = Math.max(0.05, frameRadius * 0.02);
  camera.far = frameRadius * 60;
  camera.updateProjectionMatrix();
  camera.lookAt(target);
  showStrips();
}

let drag = null;
/** Where the finger went down, while it has not moved: a tap. */
let tapped = null;
let pinch0 = 0;
/** The middle between two fingers, last seen (screen points). */
let mid0 = null;
/** How near (screen points) a finger must be to an element's middle to pick it up. */
const GRAB_TOLERANCE = 24;
/** How far (screen points) a drop, or a finger moving an element, may miss the piece and still land. */
const DROP_TOLERANCE = 30;
/** How far (points) a finger on an element moves before it drags it. */
const GRAB_SLOP = 6;
/**
 * The elements, stone or setting tab is open: { elements, stones }, the ones a drag moves of each
 * kind (a touch on any of that kind selects it; a kind left null is not touched); null = off.
 */
let grabList = null;
/** A touch that began on an element or a stone: { item: { kind, index }, movable, start, moved }. */
let grab = null;
/** The metal mesh shown, and its elements' triangles (from the shared geometry). */
let metalMesh = null;
let metalRanges = null;
/** The middle of each element range, in the piece's own frame, and half its size: [{ index, point, radius }]. */
let anchors = [];
/** The same for each stone with its head: [{ kind: 'stone', index, point, radius }] (an earring's two). */
let stoneAnchors = [];
/** The last design message: a drop is placed on it with the new element added. */
let lastDesign = null;
/** The item a drag places ({ kind, index }), or null: a drag turns the view. */
let editTarget = null;
let placing = null;
let currentSpec = null;
const raycaster = new THREE.Raycaster();
const marker = new THREE.Mesh(
  new THREE.SphereGeometry(1, 24, 16),
  new THREE.MeshBasicMaterial({ color: 0x6b4eff, transparent: true, opacity: 0.55, depthTest: false }),
);
marker.renderOrder = 10;
marker.visible = false;
scene.add(marker);

/** The nearest intersection of the piece under a screen position, or null. */
function rayAt(p) {
  const rect = renderer.domElement.getBoundingClientRect();
  const ndc = new THREE.Vector2(((p.x - rect.left) / rect.width) * 2 - 1, -((p.y - rect.top) / rect.height) * 2 + 1);
  raycaster.setFromCamera(ndc, camera);
  const hits = raycaster.intersectObjects(pieceGroup.children, false);
  return hits.length ? hits[0] : null;
}
/** The point of the piece under a screen position, or null. */
function pieceHit(p) {
  const hit = rayAt(p);
  return hit ? hit.point : null;
}
/**
 * The point of the piece nearest a screen position (within tolerance points) on its side facing
 * the camera, or null: its vertices projected to the screen. One pass over the vertices (a
 * necklace has ~17k); rays round the finger instead cost ~40 ms on a desktop for its 33k triangles.
 */
const nearV = new THREE.Vector3();
const nearW = new THREE.Vector3();
const nearN = new THREE.Vector3();
const nearMvp = new THREE.Matrix4();
const nearNormal = new THREE.Matrix3();
function nearestFacingPoint(p, tolerance) {
  const rect = renderer.domElement.getBoundingClientRect();
  let best = null;
  let bestD = tolerance;
  pieceGroup.children.forEach(function (mesh) {
    const pos = mesh.geometry && mesh.geometry.attributes.position;
    const nor = mesh.geometry && mesh.geometry.attributes.normal;
    if (!pos || !nor) return;
    nearMvp.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).multiply(mesh.matrixWorld);
    nearNormal.getNormalMatrix(mesh.matrixWorld);
    for (let i = 0; i < pos.count; i++) {
      nearV.fromBufferAttribute(pos, i).applyMatrix4(nearMvp);
      if (nearV.z > 1) continue;
      const d = Math.hypot(rect.left + ((nearV.x + 1) / 2) * rect.width - p.x, rect.top + ((1 - nearV.y) / 2) * rect.height - p.y);
      if (d >= bestD) continue;
      nearW.fromBufferAttribute(pos, i).applyMatrix4(mesh.matrixWorld);
      nearN.fromBufferAttribute(nor, i).applyMatrix3(nearNormal);
      if (nearN.dot(nearV.copy(camera.position).sub(nearW)) <= 0) continue;
      bestD = d;
      best = nearW.clone();
    }
  });
  return best;
}
/** The point of the piece under a screen position or, missing it, the nearest within DROP_TOLERANCE. */
function nearPieceHit(p) {
  return pieceHit(p) || nearestFacingPoint(p, DROP_TOLERANCE);
}
/**
 * Where a screen position meets the earrings' face plane (z = 0 in the piece's own frame), or null
 * when the view is edge-on to it: an earring's stone or element goes round its head, where there
 * is no metal to touch (the client's notes of 7.12, note 7).
 */
const faceNormal = new THREE.Vector3();
const facePlane = new THREE.Plane();
function facePlaneHit(p) {
  const rect = renderer.domElement.getBoundingClientRect();
  const ndc = new THREE.Vector2(((p.x - rect.left) / rect.width) * 2 - 1, -((p.y - rect.top) / rect.height) * 2 + 1);
  raycaster.setFromCamera(ndc, camera);
  pieceGroup.updateMatrixWorld();
  faceNormal.set(0, 0, 1).transformDirection(pieceGroup.matrixWorld);
  if (Math.abs(raycaster.ray.direction.dot(faceNormal)) < 0.05) return null;
  facePlane.setFromNormalAndCoplanarPoint(faceNormal, pieceGroup.localToWorld(new THREE.Vector3(0, 0, 0)));
  return raycaster.ray.intersectPlane(facePlane, new THREE.Vector3());
}
/**
 * Where a finger moving an item puts it: on earrings and chains their face plane; on a
 * ring the piece (near: an element picked up, also within DROP_TOLERANCE).
 */
function placeHit(p, near) {
  // A chain's item follows the finger in the chain's plane, so it can hang further out.
  if (ITEM !== 'RING') return facePlaneHit(p) || nearPieceHit(p);
  return near ? nearPieceHit(p) : pieceHit(p);
}
/** Where a point of the piece's own frame is on the screen; front: not behind the camera. */
function screenOf(local) {
  const rect = renderer.domElement.getBoundingClientRect();
  const v = pieceGroup.localToWorld(local.clone()).project(camera);
  return { x: rect.left + ((v.x + 1) / 2) * rect.width, y: rect.top + ((1 - v.y) / 2) * rect.height, front: v.z < 1 };
}
/**
 * Whether an element's middle (a: { index, point, radius }, s: its place on the screen) is in
 * sight: the first thing on the piece along the ray to it is the element itself, or nothing nearer
 * than the element. An element on the far side, behind the band, is not.
 */
function anchorVisible(a, s) {
  const hit = rayAt(s);
  if (!hit) return true;
  if ((a.kind === 'stone' ? stoneOfHit(hit) : elementOfHit(hit)) === a.index) return true;
  const world = pieceGroup.localToWorld(a.point.clone());
  return hit.distance >= camera.position.distanceTo(world) - a.radius;
}
/** The element whose triangles a hit is on, or null. */
function elementOfHit(hit) {
  if (!hit || hit.object !== metalMesh || !metalRanges || !GEO.elementOfTriangle) return null;
  return GEO.elementOfTriangle(metalRanges, hit.faceIndex);
}
/** The stone whose triangles (its own, or its head's on the metal) a hit is on, or null. */
function stoneOfHit(hit) {
  const ranges = hit && hit.object.userData ? hit.object.userData.stoneRanges : null;
  if (!ranges || !GEO.elementOfTriangle) return null;
  return GEO.elementOfTriangle(ranges, hit.faceIndex);
}
/**
 * The item under a finger, of the kinds the open tab touches: the element or stone whose triangles
 * it is on (a stone's head is the stone's), else the one in sight whose middle is nearest within
 * GRAB_TOLERANCE points (one a drag can move first). Null: none.
 */
function itemAt(p) {
  const hit = rayAt(p);
  if (hit && grabList.elements) {
    const index = elementOfHit(hit);
    if (index != null) return { kind: 'element', index: index };
  }
  if (hit && grabList.stones) {
    const index = stoneOfHit(hit);
    if (index != null) return { kind: 'stone', index: index };
  }
  let best = null;
  let bestMovable = null;
  const consider = function (a, kind, movable) {
    const s = screenOf(a.point);
    if (!s.front) return;
    const d = Math.hypot(s.x - p.x, s.y - p.y);
    if (d > GRAB_TOLERANCE) return;
    if (!anchorVisible(a, s)) return;
    const found = { kind: kind, index: a.index, d: d };
    if (!best || d < best.d) best = found;
    if (movable.indexOf(a.index) >= 0 && (!bestMovable || d < bestMovable.d)) bestMovable = found;
  };
  if (grabList.elements) anchors.forEach(function (a) { consider(a, 'element', grabList.elements); });
  if (grabList.stones) stoneAnchors.forEach(function (a) { consider(a, 'stone', grabList.stones); });
  const pick = bestMovable || best;
  return pick ? { kind: pick.kind, index: pick.index } : null;
}
function postSelect(item) {
  if (window.ReactNativeWebView) window.ReactNativeWebView.postMessage('select:' + JSON.stringify({ kind: item.kind, index: item.index }));
}
function showMarker(hit) {
  marker.position.copy(hit);
  marker.scale.setScalar(Math.max(0.6, frameRadius * 0.035));
  marker.visible = true;
}
/** Where the item being dragged was when the drag began (degrees), for keeping it off the head. */
let dragFrom = null;
function itemAngleDeg(target) {
  if (!currentSpec || !target || currentSpec.itemType !== 'RING' || target.kind !== 'element' || !GEO.ringLayout) return null;
  const seat = GEO.ringLayout(currentSpec).elements[target.index];
  return seat ? (seat.angle * 180) / Math.PI : null;
}
/** Places the item (the edit target, or an element picked up) where the finger is (placeHit). */
function placeAt(p, target, near) {
  const item = target || editTarget;
  const hit = placeHit(p, near);
  if (!hit || !currentSpec || !item) return;
  // The piece may be shown turned (a ring's head on top): placements are in the model's own frame.
  const local = pieceGroup.worldToLocal(hit.clone());
  const point = [local.x, local.y, local.z];
  // An element dragged over the head stays against it, on the side it came from.
  const from = placing ? placing.angleDeg : dragFrom;
  placing = GEO.dragPlacement ? GEO.dragPlacement(currentSpec, item, point, from) : GEO.placementFromPoint(currentSpec, point);
  showMarker(hit);
}
function finishPlacing(target) {
  const item = target || editTarget;
  marker.visible = false;
  if (placing && item && window.ReactNativeWebView) {
    window.ReactNativeWebView.postMessage('placement:' + JSON.stringify({
      kind: item.kind, index: item.index, angleDeg: placing.angleDeg, offsetMm: placing.offsetMm,
      behindHead: placing.behindHead === true,
    }));
  }
  placing = null;
}
/**
 * Where something dragged from a tray meets the piece: on it or near it; an earring's goes round
 * its head in the face plane, and a chain's may be let go further out, where it will hang.
 */
function dropHit(p) {
  if (ITEM === 'EARRINGS') return facePlaneHit(p);
  const near = nearPieceHit(p);
  if (near || ITEM === 'RING') return near;
  // No farther from the chain than something can hang from it.
  const perPoint = (2 * spherical.radius * Math.tan((camera.fov * Math.PI) / 360)) / (renderer.domElement.clientHeight || 1);
  return nearestFacingPoint(p, CHAIN_REACH_MM / perPoint) ? facePlaneHit(p) : null;
}
/** The farthest (mm) from a chain, or from what hangs on it, something may be let go. */
const CHAIN_REACH_MM = 22;
/** The farthest (mm) something may be let go from an earring's middle. */
const EARRING_REACH_MM = 20;
/** Where a stone or an element dragged from its tray (item: its saved form) goes if let go at p, or null. */
function dropPlacement(p, kind, item) {
  const hit = dropHit(p);
  if (!hit || !currentSpec || !lastDesign) return null;
  const list = kind === 'stone' ? 'stones' : 'elements';
  const params = Object.assign({}, lastDesign.parameters || {});
  params[list] = (Array.isArray(params[list]) ? params[list] : []).concat([item || {}]);
  const spec = GEO.specFromParameters(ITEM, params, { ringChartDiameterMm: lastDesign.ringChartDiameterMm });
  const index = spec[list].length > currentSpec[list].length ? spec[list].length - 1 : -1;
  const local = pieceGroup.worldToLocal(hit.clone());
  const point = [local.x, local.y, local.z];
  const placed = GEO.dragPlacement ? GEO.dragPlacement(spec, { kind: kind, index: index }, point, null) : GEO.placementFromPoint(spec, point);
  const ray = rayAt(p);
  const onStone = stoneOfHit(ray);
  const onElement = elementOfHit(ray);
  if (ITEM === 'EARRINGS' && placed.offsetMm > EARRING_REACH_MM) return null;
  // Off the chain: only further out, where it hangs; inside the chain there is nothing to hang from.
  if (ITEM !== 'EARRINGS' && ITEM !== 'RING' && !ray && !(placed.offsetMm > 0) && !nearPieceHit(p)) return null;
  const out = { angleDeg: placed.angleDeg, offsetMm: placed.offsetMm };
  if (placed.behindHead === true) out.behindHead = true;
  if (onStone != null) out.on = { kind: 'stone', index: onStone };
  else if (onElement != null) out.on = { kind: 'element', index: onElement };
  return out;
}
function pos(e) {
  var t = e.touches ? e.touches[0] : e;
  return { x: t.clientX, y: t.clientY };
}
function pinchDist(e) {
  var a = e.touches[0], b = e.touches[1];
  return Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
}
function pinchMid(e) {
  var a = e.touches[0], b = e.touches[1];
  return { x: (a.clientX + b.clientX) / 2, y: (a.clientY + b.clientY) / 2 };
}
/**
 * Where the view's centre goes when two fingers move by (dx, dy) screen points: against the
 * camera's right and up, perPoint units a point, so the piece goes with the fingers; kept within
 * limit of centre, so the piece cannot be pushed out of sight.
 */
function pannedTarget(t, right, up, dx, dy, perPoint, centre, limit) {
  var x = t.x - right.x * dx * perPoint + up.x * dy * perPoint;
  var y = t.y - right.y * dx * perPoint + up.y * dy * perPoint;
  var z = t.z - right.z * dx * perPoint + up.z * dy * perPoint;
  var ox = x - centre.x, oy = y - centre.y, oz = z - centre.z;
  var off = Math.hypot(ox, oy, oz);
  var k = off > limit ? limit / off : 1;
  return { x: centre.x + ox * k, y: centre.y + oy * k, z: centre.z + oz * k };
}
/**
 * The strips of a zoomed-in view (the client's notes of 17.12): each thumb stands where the view's
 * centre is between the two ends of the piece, and drags it there.
 */
const strips = { x: document.getElementById('strip-x'), y: document.getElementById('strip-y') };
const ZOOMED = 0.9;
function viewAxis(name) {
  camera.updateMatrixWorld();
  return new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, name === 'x' ? 0 : 1);
}
function showStrips() {
  const on = spherical.radius < fitDistance * ZOOMED;
  ['x', 'y'].forEach(function (name) {
    const strip = strips[name];
    strip.style.display = on ? 'block' : 'none';
    if (!on) return;
    const along = target.clone().sub(framedCentre).dot(viewAxis(name)) / frameRadius;
    const part = Math.min(1, Math.max(0, (name === 'x' ? along + 1 : 1 - along) / 2));
    const thumb = strip.firstElementChild;
    if (name === 'x') thumb.style.left = part * (strip.clientWidth - 44) + 'px';
    else thumb.style.top = part * (strip.clientHeight - 44) + 'px';
  });
}
['x', 'y'].forEach(function (name) {
  const strip = strips[name];
  const slide = function (e) {
    const t = e.touches ? e.touches[0] : e;
    if (!t || (!e.touches && !(e.buttons & 1))) return;
    if (e.cancelable) e.preventDefault();
    wake();
    const rect = strip.getBoundingClientRect();
    const part = name === 'x' ? (t.clientX - rect.left - 22) / (rect.width - 44) : (t.clientY - rect.top - 22) / (rect.height - 44);
    const held = Math.min(1, Math.max(0, part)) * 2 - 1;
    const axis = viewAxis(name);
    const now = target.clone().sub(framedCentre).dot(axis);
    target.addScaledVector(axis, (name === 'x' ? held : -held) * frameRadius - now);
    applyCamera();
  };
  ['touchstart', 'touchmove', 'pointerdown', 'pointermove'].forEach(function (type) { strip.addEventListener(type, slide, { passive: false }); });
});

/** The item chosen on the model ({ kind, index }) and its "delete" and "duplicate", or null. */
let selected = null;
const tools = document.getElementById('tools');
/** Keeps the two buttons at the chosen item's top left, inside the page; away while it is out of sight. */
function placeTools() {
  const list = selected ? (selected.kind === 'stone' ? stoneAnchors : anchors).filter(function (a) { return a.index === selected.index; }) : [];
  const a = list[0];
  const s = a ? screenOf(a.point) : null;
  if (!a || !s.front || grab) { tools.style.display = 'none'; return; }
  const edge = screenOf(a.point.clone().add(new THREE.Vector3(0, a.radius, 0)));
  const reach = Math.max(14, Math.hypot(edge.x - s.x, edge.y - s.y));
  const size = viewportSize();
  const x = Math.min(size.w - 84, Math.max(38, s.x - reach * 0.7 - 38));
  const y = Math.min(size.h - 42, Math.max(4, s.y - reach * 0.7 - 38));
  tools.style.display = 'flex';
  tools.style.transform = 'translate(' + Math.round(x) + 'px,' + Math.round(y) + 'px)';
}
function act(action) {
  if (!selected || !window.ReactNativeWebView) return;
  window.ReactNativeWebView.postMessage('action:' + JSON.stringify({ action: action, kind: selected.kind, index: selected.index }));
}
document.getElementById('tools-delete').addEventListener('click', function () { wake(); act('delete'); });
document.getElementById('tools-copy').addEventListener('click', function () { wake(); act('duplicate'); });

/** Two fingers moving together move the piece on the screen (the client's notes of 7.12, note 1). */
function panBy(dx, dy) {
  if (!framed || !(dx || dy)) return;
  var h = renderer.domElement.clientHeight || viewportSize().h;
  // The height the camera sees at the view's centre, a screen point of it.
  var perPoint = (2 * spherical.radius * Math.tan((camera.fov * Math.PI) / 360)) / h;
  camera.updateMatrixWorld();
  var right = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 0);
  var up = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 1);
  var next = pannedTarget(target, right, up, dx, dy, perPoint, framedCentre, frameRadius);
  target.set(next.x, next.y, next.z);
  applyCamera();
}
function onDown(e) {
  if (e.type.indexOf('pointer') === 0 && e.pointerType !== 'mouse') return;
  if (e.touches && e.touches.length === 2) { drag = null; tapped = null; grab = null; placing = null; marker.visible = false; pinch0 = pinchDist(e); mid0 = pinchMid(e); return; }
  drag = pos(e);
  tapped = drag;
  grab = null;
  if (editTarget) {
    placing = null;
    dragFrom = itemAngleDeg(editTarget);
    placeAt(drag);
  } else if (grabList) {
    const item = itemAt(drag);
    const movable = item ? (item.kind === 'stone' ? grabList.stones : grabList.elements) : null;
    if (item) grab = { item: item, movable: movable.indexOf(item.index) >= 0, start: drag, moved: false };
  }
}
function onMove(e) {
  if (e.type.indexOf('pointer') === 0 && e.pointerType !== 'mouse') return;
  if (e.cancelable) e.preventDefault();
  if (e.touches && e.touches.length === 2 && pinch0) {
    var d = pinchDist(e);
    spherical.radius *= pinch0 / d;
    pinch0 = d;
    applyCamera();
    var m = pinchMid(e);
    if (mid0) panBy(m.x - mid0.x, m.y - mid0.y);
    mid0 = m;
    return;
  }
  if (!drag) return;
  if (e.touches && e.touches.length !== 1) return;
  if (e.buttons !== undefined && e.pointerType === 'mouse' && !(e.buttons & 1)) return;
  var p = pos(e);
  if (tapped && Math.hypot(p.x - tapped.x, p.y - tapped.y) >= GRAB_SLOP) tapped = null;
  if (editTarget) { drag = p; placeAt(p); return; }
  if (grab) {
    if (!grab.moved && Math.hypot(p.x - grab.start.x, p.y - grab.start.y) < GRAB_SLOP) return;
    if (grab.movable) {
      const item = grab.item;
      if (!grab.moved) {
        grab.moved = true;
        postSelect(item);
        placing = null;
        dragFrom = itemAngleDeg(item);
      }
      drag = p;
      placeAt(p, item, true);
      return;
    }
    // An item in a fixed place is only selected; dragging from it turns the view.
    grab = null;
  }
  spherical.theta -= (p.x - drag.x) * 0.008;
  // A finger keeps off the pole (where the view would spin); only the "top" button goes nearer.
  var minPhi = Math.min(0.12, spherical.phi);
  spherical.phi = Math.min(Math.PI - 0.12, Math.max(minPhi, spherical.phi - (p.y - drag.y) * 0.008));
  drag = p;
  applyCamera();
}
function onUp() {
  if (editTarget && drag) finishPlacing();
  else if (grab && grab.moved) finishPlacing(grab.item);
  else if (grab) postSelect(grab.item);
  else if (tapped && drag && grabList && window.ReactNativeWebView) window.ReactNativeWebView.postMessage('select:null');
  tapped = null;
  grab = null;
  drag = null;
  pinch0 = 0;
  mid0 = null;
}
var el = renderer.domElement;
el.addEventListener('touchstart', onDown, { passive: true });
el.addEventListener('touchmove', onMove, { passive: false });
el.addEventListener('touchend', onUp, { passive: true });
el.addEventListener('touchcancel', onUp, { passive: true });
el.addEventListener('pointerdown', onDown);
el.addEventListener('pointermove', onMove);
el.addEventListener('pointerup', onUp);
el.addEventListener('pointercancel', onUp);
el.addEventListener('wheel', function (e) {
  e.preventDefault();
  spherical.radius *= e.deltaY > 0 ? 1.08 : 0.92;
  applyCamera();
}, { passive: false });
// Every touch wakes the drawing (WAKE_FRAMES).
const WAKERS = ['touchstart', 'touchmove', 'touchend', 'touchcancel', 'pointerdown', 'pointermove', 'pointerup', 'pointercancel', 'wheel'];
WAKERS.forEach(function (type) {
  el.addEventListener(type, wake, { passive: true });
});

let viewW = 0;
let viewH = 0;
function viewportSize() {
  var vv = window.visualViewport;
  var w = Math.round((vv && vv.width) || document.documentElement.clientWidth || window.innerWidth || 1);
  var h = Math.round((vv && vv.height) || document.documentElement.clientHeight || window.innerHeight || 1);
  return { w: Math.max(1, w), h: Math.max(1, h) };
}
function resize(nextW, nextH) {
  wake();
  var size = viewportSize();
  var w = nextW > 0 ? nextW : (viewW || size.w);
  var h = nextH > 0 ? nextH : (viewH || size.h);
  if (nextW > 0 && nextH > 0) { viewW = nextW; viewH = nextH; }
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  renderer.setSize(w, h, false);
}
resize();
window.addEventListener('resize', function () { resize(); });
if (window.visualViewport) window.visualViewport.addEventListener('resize', function () { resize(); });

const pieceGroup = new THREE.Group();
scene.add(pieceGroup);
let framed = false;
let framedItem = '';

function linearColor(rgb) {
  return new THREE.Color().setRGB(rgb[0], rgb[1], rgb[2], THREE.LinearSRGBColorSpace);
}
function metalMaterial(code, purity, finish) {
  const f0 = (GEO.METAL_REFLECTANCE && GEO.METAL_REFLECTANCE[code]) || GEO.METAL_REFLECTANCE.YELLOW_GOLD;
  const kind = GEO.finishOf ? GEO.finishOf(finish) : 'POLISHED';
  const matte = kind === 'MATTE';
  const scratched = kind === 'SCRATCHED';
  const material = new THREE.MeshPhysicalMaterial({
    color: linearColor(f0),
    metalness: 1,
    roughness: matte ? 0.42 : scratched ? 0.24 : purity === '18K' ? 0.12 : 0.16,
    clearcoat: matte || scratched ? 0 : 0.45,
    clearcoatRoughness: 0.12,
    envMapIntensity: 1.6,
    side: THREE.DoubleSide,
  });
  if (scratched) scratch(material);
  return material;
}
/** Fine scratches across the metal: its normal tipped line by line, as the server's pictures do (renderer.ts). */
function scratch(material) {
  material.onBeforeCompile = function (shader) {
    shader.vertexShader = 'varying vec3 vPiece;\\n' + shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\\n  vPiece = position;');
    shader.fragmentShader = [
      'varying vec3 vPiece;',
      'uniform mat3 normalMatrix;',
      'vec3 scratchLine(vec3 dir, float per, float k) {',
      '  float u = dot(vPiece, dir) * per;',
      '  float line = floor(u);',
      '  float h = fract(abs(sin(mod(line, 997.0) * 12.9898 + k * 78.233) * 437.585453));',
      '  return h < 0.5 ? vec3(0.0) : dir * sin((u - line) * 6.2831853) * (h - 0.5) * 0.6;',
      '}',
    ].join('\\n') + '\\n' + shader.fragmentShader.replace('#include <normal_fragment_maps>', [
      '#include <normal_fragment_maps>',
      'vec3 tilt = scratchLine(vec3(0.82, 0.31, 0.48), 5.0, 0.0) + scratchLine(vec3(0.7, 0.52, 0.49), 3.5, 1.0) + scratchLine(vec3(0.24, -0.62, 0.75), 2.0, 2.0);',
      'normal = normalize(normal + normalMatrix * tilt);',
    ].join('\\n'));
  };
  material.customProgramCacheKey = function () { return 'scratched'; };
}
/**
 * What a cut stone's facets mirror (the client's notes of 7.12, note 16): a dark room with bright
 * panels, so each facet flashes light or dark as the piece turns, as a real stone's do. The metal
 * keeps the page's own softer room (scene.environment).
 */
function stoneRoom() {
  const room = new THREE.Scene();
  room.background = new THREE.Color(0x0b0b10);
  const box = new THREE.BoxGeometry(1, 1, 1);
  // [x, y, z, width, height, depth, strength]: a big light above, strips round the sides, two below.
  [
    [0, 9, 0, 12, 0.2, 12, 9],
    [-9, 3, 2, 0.2, 6, 3, 6],
    [9, 2, -2, 0.2, 5, 2.5, 6],
    [2, 2, 9, 3, 4, 0.2, 5],
    [-3, 4, -9, 4, 2, 0.2, 5],
    [6, -6, 6, 2, 0.2, 2, 3],
    [-6, -5, -5, 1.5, 0.2, 3, 3],
  ].forEach(function (l) {
    const light = new THREE.MeshBasicMaterial();
    light.color.setScalar(l[6]);
    const panel = new THREE.Mesh(box, light);
    panel.position.set(l[0], l[1], l[2]);
    panel.scale.set(l[3], l[4], l[5]);
    room.add(panel);
  });
  return room;
}
let stoneEnvMap = null;
/** The stones' room as a reflection map: made once, on the first stone drawn, and kept. */
function stoneEnvironment() {
  if (!stoneEnvMap) {
    const room = stoneRoom();
    stoneEnvMap = pmrem.fromScene(room, 0.02).texture;
    room.traverse(function (o) {
      if (o.geometry) o.geometry.dispose();
      if (o.material) o.material.dispose();
    });
  }
  return stoneEnvMap;
}
function stoneMaterial(code, opaque, stone) {
  const hex = (GEO.STONE_COLORS && GEO.STONE_COLORS[code]) || '#DDE3FF';
  if (opaque) {
    // Opal, lapis, turquoise…: no light through the stone, a polished surface.
    return new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(hex),
      metalness: 0,
      roughness: 0.32,
      clearcoat: 0.8,
      clearcoatRoughness: 0.08,
      envMapIntensity: 1.1,
      side: THREE.DoubleSide,
    });
  }
  // A cut stone (note 16): light passes through it and bends by the stone's own index; it splits
  // into its colours as the stone's dispersion says (three.js spreads the index by
  // (ior - 1) * 0.025 * dispersion each side, so red to blue spans the stone's own spread); each
  // facet is flat and mirrors the stones' room.
  const optics = GEO.stoneOptics ? GEO.stoneOptics(stone) : { ior: 1.55, dispersion: 0.012 };
  // A clear stone is drawn lighter than its swatch, a little less glassy and mirroring the room
  // more, so its facets flash light and dark rather than showing the gold under it; a coloured or
  // dark stone keeps its colour.
  const clear = GEO.stoneClearness ? GEO.stoneClearness(hex) : 0;
  const lift = clear * 0.4;
  const n = parseInt(hex.slice(1), 16);
  const tint = '#' + [n >> 16, (n >> 8) & 255, n & 255].map(function (c) {
    return Math.round(c + (255 - c) * lift).toString(16).padStart(2, '0');
  }).join('').toUpperCase();
  return new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(tint),
    metalness: 0,
    roughness: 0,
    transmission: 1 - 0.1 * clear,
    thickness: 5,
    ior: optics.ior,
    dispersion: optics.dispersion / (Math.max(optics.ior - 1, 0.01) * 0.05),
    attenuationColor: new THREE.Color(tint),
    attenuationDistance: 12,
    specularIntensity: 1,
    envMap: stoneEnvironment(),
    envMapIntensity: 1.6 + 8 * clear,
    flatShading: true,
    side: THREE.DoubleSide,
  });
}
function geometryOf(mesh) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(mesh.positions, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(mesh.normals, 3));
  g.setIndex(mesh.indices);
  return g;
}
function clearPiece() {
  while (pieceGroup.children.length) {
    const child = pieceGroup.children[0];
    pieceGroup.remove(child);
    child.traverse(function (o) {
      if (o.geometry) o.geometry.dispose();
      [].concat(o.material || []).forEach(function (m) { m.dispose(); });
    });
  }
}

/** Points the camera at the piece the first time (and when the kind of piece changes). */
function frame(force) {
  if (framed && !force) return;
  const box = new THREE.Box3().setFromObject(pieceGroup);
  if (box.isEmpty()) return;
  const sphere = box.getBoundingSphere(new THREE.Sphere());
  frameRadius = Math.max(sphere.radius, 1);
  framedCentre.copy(sphere.center);
  target.copy(framedCentre);
  const view = VIEWS[ITEM] || VIEWS.RING;
  const fov = (camera.fov * Math.PI) / 180;
  const fitV = frameRadius / Math.sin(fov / 2) / view.fill;
  const hFov = 2 * Math.atan(Math.tan(fov / 2) * Math.max(camera.aspect, 0.2));
  const fitH = frameRadius / Math.sin(hFov / 2) / view.fill;
  const az = (view.az * Math.PI) / 180;
  const elev = (view.el * Math.PI) / 180;
  spherical.radius = Math.max(fitV, fitH);
  fitDistance = spherical.radius;
  spherical.phi = Math.PI / 2 - elev;
  spherical.theta = az;
  framed = true;
  applyCamera();
}

/** The box round an element range's triangles, in the piece's own frame: its middle and half its diagonal. */
function rangeAnchor(mesh, range) {
  const box = new THREE.Box3();
  const v = new THREE.Vector3();
  for (let i = range.start * 3; i < (range.start + range.count) * 3; i++) {
    const k = mesh.indices[i] * 3;
    box.expandByPoint(v.set(mesh.positions[k], mesh.positions[k + 1], mesh.positions[k + 2]));
  }
  return { index: range.index, point: box.getCenter(new THREE.Vector3()), radius: box.getSize(v).length() / 2 };
}

function setDesign(msg) {
  if (msg.itemType && msg.itemType !== ITEM) ITEM = msg.itemType;
  const spec = GEO.specFromParameters(ITEM, msg.parameters || {}, { ringChartDiameterMm: msg.ringChartDiameterMm });
  const model = GEO.buildJewelry(spec);
  currentSpec = spec;
  lastDesign = msg;
  clearPiece();
  metalMesh = null;
  metalRanges = null;
  anchors = [];
  stoneAnchors = [];
  model.parts.forEach(function (part) {
    const material = part.material === 'metal' ? metalMaterial(part.code, spec.purityCode, spec.finishCode) : stoneMaterial(part.code, part.opaque, part.stone);
    const geometry = geometryOf(part.mesh);
    const polished = (part.polishedTriangles || 0) * 3;
    const split = polished > 0 && GEO.finishOf && GEO.finishOf(spec.finishCode) !== 'POLISHED';
    if (split) {
      // A chain stays polished; the finish is its pendants'.
      geometry.addGroup(0, polished, 0);
      geometry.addGroup(polished, part.mesh.indices.length - polished, 1);
    }
    const mesh = new THREE.Mesh(geometry, split ? [metalMaterial(part.code, spec.purityCode, 'POLISHED'), material] : material);
    // Which stone (and its head, on the metal) each triangle was drawn for: a touch picks it.
    mesh.userData.stoneRanges = part.stoneRanges || null;
    (part.stoneRanges || []).forEach(function (r) {
      const a = rangeAnchor(part.mesh, r);
      a.kind = 'stone';
      stoneAnchors.push(a);
    });
    pieceGroup.add(mesh);
    if (part.material === 'metal' && !metalMesh) {
      metalMesh = mesh;
      metalRanges = part.elementRanges || null;
      anchors = (metalRanges || []).map(function (r) { return rangeAnchor(part.mesh, r); });
    }
  });
  // A ring stands with its head on top wherever its centre stone was put, so turning the view and
  // the front / side / top buttons show it the right way up (the client's notes of 24.11).
  pieceGroup.rotation.z = GEO.viewTurn ? GEO.viewTurn(spec) : 0;
  pieceGroup.updateMatrixWorld(true);
  const force = framedItem !== ITEM;
  framedItem = ITEM;
  frame(force);
}

function zoomBy(factor) {
  var k = Number(factor);
  if (!Number.isFinite(k) || k <= 0) return;
  spherical.radius *= k;
  applyCamera();
}

/**
 * Square views of the piece (Y up, a ring's finger hole facing +Z): front (from +Z), side (from
 * +X, the band's width and the head's height) and top (from above, onto the stone).
 */
const SQUARE_VIEWS = {
  front: { theta: 0, phi: Math.PI / 2 },
  side: { theta: Math.PI / 2, phi: Math.PI / 2 },
  top: { theta: 0, phi: 0.02 },
};
function setView(name) {
  const view = SQUARE_VIEWS[name];
  if (!view) return;
  // Back to the whole piece, out of a zoom (the client's notes of 17.12, in place of 7.12's note 16).
  frame(true);
  spherical.theta = view.theta;
  spherical.phi = view.phi;
  applyCamera();
}

function ready() {
  if (window.ReactNativeWebView) window.ReactNativeWebView.postMessage('ready');
}
function fail(err) {
  const box = document.getElementById('err');
  const msg = (err && err.message) ? err.message : String(err || 'load-failed');
  box.style.display = 'block';
  console.error(err);
  if (window.ReactNativeWebView) window.ReactNativeWebView.postMessage('error:' + msg);
  ready();
}

window.__studioSet = function (msg) {
  wake();
  if (!msg || typeof msg !== 'object') return;
  try {
    if (msg.type === 'zoom') zoomBy(msg.factor);
    else if (msg.type === 'view') setView(msg.view);
    // The panel opening or closing: the zoom, the turn and the pan stay (the client's notes of
    // 7.12, note 1); front / side / top put the turn, the pan and the zoom back.
    else if (msg.type === 'resize') resize(msg.width, msg.height);
    else if (msg.type === 'setDesign') setDesign(msg);
    else if (msg.type === 'edit') {
      const target = msg.target;
      editTarget = target && (target.kind === 'stone' || target.kind === 'element') && Number.isInteger(target.index) ? target : null;
      placing = null;
      marker.visible = false;
    }
    else if (msg.type === 'grab') {
      const ints = function (list) { return Array.isArray(list) ? list.filter(function (i) { return Number.isInteger(i); }) : null; };
      const elements = ints(msg.elements);
      const stones = ints(msg.stones);
      grabList = elements || stones ? { elements: elements, stones: stones } : null;
      grab = null;
    }
    else if (msg.type === 'select') {
      const item = msg.item;
      selected = item && (item.kind === 'stone' || item.kind === 'element') && Number.isInteger(item.index) ? item : null;
      if (msg.labels) {
        document.getElementById('tools-delete').setAttribute('aria-label', String(msg.labels.remove || ''));
        document.getElementById('tools-copy').setAttribute('aria-label', String(msg.labels.copy || ''));
      }
    }
    else if (msg.type === 'dropHover') {
      const hit = dropHit({ x: Number(msg.x), y: Number(msg.y) });
      if (hit) showMarker(hit);
      else marker.visible = false;
    }
    else if (msg.type === 'dropEnd') marker.visible = false;
    else if (msg.type === 'drop') {
      marker.visible = false;
      const placed = dropPlacement({ x: Number(msg.x), y: Number(msg.y) }, msg.kind === 'stone' ? 'stone' : 'element', msg.item);
      if (window.ReactNativeWebView) window.ReactNativeWebView.postMessage('drop:' + JSON.stringify(placed || { miss: true }));
    }
  } catch (err) {
    fail(err);
  }
};

if (!GEO) {
  fail(new Error('geometry unavailable'));
} else {
  ready();
}

function tick() {
  requestAnimationFrame(tick);
  if (awake <= 0) return;
  awake -= 1;
  renderer.render(scene, camera);
  placeTools();
}
tick();
</script>
</body>
</html>`
}
