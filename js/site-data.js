// ============================================================================
//  SITE DATA — the single source of truth for the 3D model.
//  Smart Bazaar Srikalahasti (Ikon Gokul Plaza), Nehru Street — 119.70 kWp rooftop PV on the metal-sheet roof
// ----------------------------------------------------------------------------
//  TWO FRAMES
//  1. PLAN (true compass): x = East (m), y = North (m), z = Up (m) above the road level in front of the building.
//     Origin = centre of the sheet roof.  three.js WORLD: X = East, Y = Up, Z = South  ->  planToWorld(THREE, x, y, z) = (x, z, -y).
//     Sun, compass, satellite ground, neighbours, streets and every module corner are in PLAN.
//  2. BUILDING frame: u = across the building (towards its east long wall), v = along the building (towards the street
//     front), z = Up. Same origin. The building's long axis points 6.6 deg east of north, so
//         x = u cos(R) + v sin(R),   y = -u sin(R) + v cos(R),   R = CONFIG.rotationDeg.
//     Everything that belongs to the building (walls, roof, ledges, signs, platform, inverter station) is given in the
//     BUILDING frame. Helpers: b2p(u, v, z) -> plan [x, y, z];  p2b(x, y) -> [u, v];  buildingFrame(THREE) -> a THREE.Group
//     whose local axes are X = u, Y = up, Z = -v (author building parts inside it with bw(THREE, u, v, z)).
//
//  WHERE THE NUMBERS COME FROM
//    * Roof outline 20.65 x 36.6 m, 6.6 deg rotation, ridge along the length: Google Maps satellite zoom 21 (0.0726 m/px),
//      form cross-checked on Esri World Imagery zoom 18. Precision +-0.5 m. See roof-data.js / tools/build_roof_data.py.
//    * EVERY HEIGHT, the roof pitch, overhangs, ledge, windows, signs, platform: estimated from four site photos
//      (reference/photos). There are no site measurements. Verify on site.
//    * PV layout and stringing: layout-solver.js via tools/build-layout.mjs -> layout-data.js.
//  Pure data + pure maths: NO three.js import, so this also runs under Node.
// ============================================================================
import { CONFIG, MODULE_PRESETS, MOUNTING_PRESETS } from './config.js';
import { ROOF_TRACE_META, ROOF_TRACE_PLAN, CONTEXT_RAW, NEIGHBOURS_RAW } from './roof-data.js';
import { LAYOUTS, PVGIS_DATA, BUILD_INFO } from './layout-data.js';

export { CONFIG, MODULE_PRESETS, MOUNTING_PRESETS, ROOF_TRACE_META, ROOF_TRACE_PLAN, BUILD_INFO };

// ---------------------------------------------------------------------------
// Project / location
// ---------------------------------------------------------------------------
export const PROJECT = {
  customer: 'Smart Bazaar Srikalahasti',
  building: 'Ikon Gokul Plaza',
  businessType: 'Retail store with a function hall on the top floor',
  address: '5/182, Nehru Street, Srikalahasti, Tirupati Dist, Andhra Pradesh 517644',
  preparedBy: 'Ray2Volt Solar',
  systemLabel: '', // filled below from the layout
};

export const SITE = {
  lat: 13.7521, lng: 79.7029, utcOffsetHours: 5.5,
  originGeo: ROOF_TRACE_META.originGeo,        // geographic position of the plan origin (+-5 m)
  imageryOffset: { x: 0, y: 0 },
  imageryRoofLean: { x: -ROOF_TRACE_META.leanXM, y: 0 },   // roof-level features sit this far from their true plan position on the satellite image
  center: { x: 0.6, y: 5.4 },                  // middle of the whole building (hall + front block), plan
  detailBounds: { minX: -75, maxX: 75, minY: -70, maxY: 75 },
};

// ---------------------------------------------------------------------------
// Helpers (pure maths)
// ---------------------------------------------------------------------------
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const mul = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len = (a) => Math.hypot(a[0], a[1], a[2]);
const norm = (a) => mul(a, 1 / len(a));
export const vec = { sub, add, mul, dot, cross, len, norm };
export function planToWorldArray(x, y, z = 0) { return [x, z, -y]; }
export function planToWorld(THREE, x, y, z = 0) { return new THREE.Vector3(x, z, -y); }

export const ROT = CONFIG.rotationDeg * Math.PI / 180;
const CR = Math.cos(ROT), SR = Math.sin(ROT);
/** BUILDING frame (u across, v along) -> PLAN [x, y, z]. */
export function b2p(u, v, z = 0) { return [u * CR + v * SR, -u * SR + v * CR, z]; }
/** PLAN (x, y) -> BUILDING frame [u, v]. */
export function p2b(x, y) { return [x * CR - y * SR, x * SR + y * CR]; }
/** A THREE.Group whose local axes are the BUILDING frame: local X = u, Y = up, Z = -v. Add it to your group and build inside it. */
export function buildingFrame(THREE) { const g = new THREE.Group(); g.name = 'building-frame'; g.rotation.y = -ROT; return g; }
/** Position inside a buildingFrame() group for BUILDING coordinates (u, v, z). */
export function bw(THREE, u, v, z = 0) { return new THREE.Vector3(u, z, -v); }
/** BUILDING-frame rectangle (u0..u1, v0..v1) -> PLAN polygon [[x,y]..] counter-clockwise. */
export function rectB(u0, v0, u1, v1) { return [[u0, v0], [u1, v0], [u1, v1], [u0, v1]].map(([u, v]) => b2p(u, v).slice(0, 2)); }

export function ringArea(r) { let a = 0; for (let i = 0; i < r.length; i++) { const p = r[i], q = r[(i + 1) % r.length]; a += p[0] * q[1] - q[0] * p[1]; } return a / 2; }
export function pointInRing(x, y, r) {
  let inside = false;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    const xi = r[i][0], yi = r[i][1], xj = r[j][0], yj = r[j][1];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

// ---------------------------------------------------------------------------
// BUILDING — all coordinates in the BUILDING frame (u, v, z). Heights are photo estimates.
// ---------------------------------------------------------------------------
const H = CONFIG.storeyHeights;                                  // [3.9, 3.6, 3.6, 3.0]
const Z1 = H[0], Z2 = H[0] + H[1], Z3 = H[0] + H[1] + H[2];      // floor levels 3.9, 7.5, 11.1
const WALL_TOP = Z3 + H[3];                                      // 14.1  top of the long walls (eave wall plate)
const HALF_W = CONFIG.roofWidth / 2, HALF_L = CONFIG.roofLength / 2;   // 10.325, 18.30
const TAN_P = Math.tan(CONFIG.roofPitchDeg * Math.PI / 180);
const WALL_U = HALF_W - CONFIG.eaveOverhang;                     // 9.725  outer face of the long walls
const ROOF_Z_AT_WALL = WALL_TOP + 0.10;                          // sheet crest above the wall plate (purlin + sheet)
const EAVE_Z = ROOF_Z_AT_WALL - CONFIG.eaveOverhang * TAN_P;     // sheet crest at the eave edge  (about 14.13)
const RIDGE_Z = EAVE_Z + HALF_W * TAN_P;                         // sheet crest at the ridge      (about 15.39)

export const BUILDING = {
  name: 'Ikon Gokul Plaza', floors: 4, rotationDeg: CONFIG.rotationDeg,
  floorLevels: [0, Z1, Z2, Z3], storeyHeights: H, wallTopZ: WALL_TOP,
  roofZ: EAVE_Z,                      // kept for engine code that wants one roof level: the eave
  eaveZ: EAVE_Z, ridgeZ: RIDGE_Z,
  heightConfidence: 'low to medium: four storeys seen on the photos; storey heights scaled from windows and AC outdoor units (+-1.5 m overall)',
  // --- main hall under the sheet roof (retail floors below, function hall on the top floor) ---
  hall: {
    u0: -WALL_U, u1: WALL_U, v0: -HALF_L + CONFIG.rearVergeOverhang, v1: HALF_L,   // outer wall faces; v0 = rear wall, v1 = junction with the front block
    lowerWall: '#e6dcae',             // cream / pale-yellow paint, ground to the ledge (photos 3, 4)
    upperWall: '#8d8b85',             // unpainted grey cement plaster, top storey (photos 1, 3, 4)
    rearWall: '#b9ae8c',              // weathered cement plaster / faded cream, rear gable wall (photo 1)
  },
  // --- gable sheet roof: ridge along v at u = 0, eaves along both long walls ---
  roof: {
    u0: -HALF_W, u1: HALF_W, v0: -HALF_L, v1: HALF_L, ridgeU: 0, pitchDeg: CONFIG.roofPitchDeg,
    eaveZ: EAVE_Z, ridgeZ: RIDGE_Z, eaveOverhang: CONFIG.eaveOverhang, rearVergeOverhang: CONFIG.rearVergeOverhang,
    sheet: { profile: 'trapezoidal', ribPitch: 0.25, ribHeight: 0.030, color: '#b4b7b8', underside: '#9ea2a4', note: 'weathered galvalume, ribs run up the slope; lighter replaced sheets in two patches of the west plane' },
    purlins: { spacing: 1.30, section: [0.06, 0.12], color: '#d8d8d2', note: 'purlin ends project under the rear verge (photo 1) — spacing assumed' },
    gutter: { width: 0.18, depth: 0.14, color: '#7c8388' }, ridgeCapWidth: 0.6,
  },
  // --- cantilevered service ledge on both long walls at the top-floor level, carrying the split-AC outdoor units ---
  ledge: { z: Z3, thickness: 0.12, projection: 1.20, bracketSpacing: 1.30, bracket: [0.12, 0.22], color: '#8b8a86', undersideColor: '#6f6d68',
    note: 'thin slab on exposed bracket beams at about 1.3 m centres (photos 1, 3, 4); runs the full length of both long walls' },
  // --- street front (corrected after the round-1 photo review): a SHALLOW ACP-clad frontage zone across the north gable
  //     of the hall, and a LOWER red corner tower that projects towards the street at the west end ---
  frontBlock: { u0: -10.3, u1: 10.3, v0: HALF_L, v1: HALF_L + 1.5, terraceZ: 14.4, parapetTopZ: CONFIG.parapetTopZ, bandBottomZ: Z3 + 0.3,
    terraceColor: '#a3524c', acpRed: '#c9202b', acpCharcoal: '#2b2d31', glass: '#5d7480', signGold: '#e0a516',
    note: 'cladding zone about 1.5 m deep in front of the hall gable (camera fits of photos 3 and 4 give its end faces 1.1 to 2.0 m wide): red ACP with shop windows on the first and second floors, a recessed top-floor balcony, and a charcoal band (top 16.1 m) with the building name in gold script; the band stands 2.0 m above the eaves across the north end of the sheet roof' },
  tower: { u0: -WALL_U, u1: -4.3, v0: HALF_L + 1.5, v1: HALF_L + 6.0, topZ: CONFIG.towerTopZ,
    bays: [{ floor: 1, z0: 4.1, z1: 6.6 }, { floor: 2, z0: 7.7, z1: 10.3 }],            // glazed corner bays with railings; glass wraps the north-west and north-east corners
    signBoard: { z0: 2.2, z1: 4.0, projection: 0.6, color: '#17181a', note: 'black bakery sign box across the tower front at ground-floor fascia level, white lettering (photo 2): neutral stand-in lettering' },
    note: 'red corner tower projecting about 4.5 m in front of the facade plane at the WEST end, its west face flush with the hall wall; its flat top (about 12.3 m) is BELOW the eaves, so it cannot shade the roof. In photo 2 it only looks taller than the charcoal band because the camera stands a few metres from it' },
  // the two "sign pylons" are the END FACES of the charcoal band, standing 0.6 m proud of the long walls at the two front corners
  pylons: [
    { id: 'PY-W', side: 'W', v0: HALF_L, v1: HALF_L + 1.5, depth: 0.6, z0: 10.5, z1: CONFIG.parapetTopZ, splitZ: 12.2,
      note: 'west end face (photo 3): charcoal above 12.2 m with "IKON" (white), "GOKUL" (yellow), "FUNCTION" (yellow, reading downwards); red below with "HALL" (yellow); the box stops at 10.5 m, the cream hall wall continues below it' },
    { id: 'PY-E', side: 'E', v0: HALF_L, v1: HALF_L + 1.5, depth: 0.6, z0: 0, z1: CONFIG.parapetTopZ, splitZ: 11.4,
      note: 'east end face (photo 4): charcoal above with yellow Telugu lettering reading downwards, plain red down to the ground' },
  ],
  spiralStair: { u: -10.9, v: HALF_L + 3.3, radius: 1.1, z0: 3.4, z1: CONFIG.towerTopZ, color: '#1b1b1d', note: 'black steel spiral stair against the west face of the corner tower, from the shed-roof level up to the tower roof (photo 3)' },
  // steel service platform stack at the rear, carrying the store's AC outdoor units (photo 1, rear-left)
  servicePlatform: { u0: -9.7, u1: -5.2, v0: -HALF_L + CONFIG.rearVergeOverhang - 2.5, v1: -HALF_L + CONFIG.rearVergeOverhang, decks: [Z1, Z2], railing: 1.0, color: '#3a3b3d' },
  // openings and wall furniture: STARTING positions read off the photos (+-1 m). v = centre along the wall, z = sill/bottom.
  eastWall: {
    windows: [-12.5, -4.5, 4.0, 13.0].map((v) => ({ v, w: 1.8, h: 1.05, sill: 12.2 })),      // four sliding windows, top storey (photos 1, 4)
    acUnits: [-15.2, -14.2, -12.0, -6.3, -1.2, 2.8, 8.9],                                    // outdoor units standing on the ledge
    floodlights: [{ v: -11.5, z: 10.2 }, { v: -4.0, z: 7.0 }, { v: 4.5, z: 7.2 }, { v: -13.0, z: 3.2 }, { v: -4.5, z: 3.3 }, { v: 2.5, z: 3.3 }, { v: 12.0, z: 3.3 }],
    downpipes: [-17.2, -6.2, 2.4, 9.6], hoarding: { v0: 9.0, v1: 14.0, z0: 4.0, z1: 7.3, note: 'printed advertising hoarding near the front (photo 4): show a neutral panel' },
  },
  westWall: {
    windows: [5.5, -3.7, -11.0].map((v) => ({ v, w: 1.8, h: 1.05, sill: 12.2 })),            // three sliding windows (photo 3)
    acUnits: [8.2, 7.0, 4.2, -1.5, -8.2, -13.5],
    floodlights: [{ v: 12.5, z: 9.3 }, { v: 9.0, z: 8.6 }, { v: 6.5, z: 8.6 }, { v: 2.0, z: 8.3 }, { v: -6.5, z: 8.0 }, { v: -1.0, z: 5.6 }],
    downpipes: [8.5, -14.0],
  },
};

// ---------------------------------------------------------------------------
// ROOF PLANES (sheet crest surface) in PLAN coordinates
// ---------------------------------------------------------------------------
/** Plane from its eave edge (two points) and the point on the ridge above eaveStart. u = along the eave, v = up-slope, n = upward normal. */
function makePlane(def) {
  const { eaveStart, eaveEnd, highStart } = def;
  const u = norm(sub(eaveEnd, eaveStart)), v = norm(sub(highStart, eaveStart)), n = norm(cross(u, v));
  if (n[2] < 0) throw new Error(`plane ${def.id}: eave points are in the wrong order`);
  const width = len(sub(eaveEnd, eaveStart)), length = len(sub(highStart, eaveStart));
  const tiltDeg = Math.acos(n[2]) * 180 / Math.PI;
  const azimuthDeg = ((Math.atan2(n[0], n[1]) * 180 / Math.PI) + 360) % 360;            // direction the plane faces, clockwise from north
  const corners = [eaveStart, eaveEnd, add(eaveEnd, sub(highStart, eaveStart)), highStart];
  return { ...def, u, v, n, width, length, tiltDeg, azimuthDeg, corners };
}
/** Point on a roof plane: a metres along the eave from eaveStart, b metres up the slope, `offset` along the normal. */
export function planePoint(plane, a, b, offset = 0) { return add(add(add(plane.eaveStart, mul(plane.u, a)), mul(plane.v, b)), mul(plane.n, offset)); }
/** Inverse: plan point -> plane-local {u (along eave), v (up-slope), h (above the plane)}. */
export function planeLocal(plane, p) { const d = sub(p, plane.eaveStart); return { u: dot(d, plane.u), v: dot(d, plane.v), h: dot(d, plane.n) }; }
/** Sheet-crest height at a plan position (either plane); null outside the roof. */
export function roofZAt(x, y) { const [u, v] = p2b(x, y); if (Math.abs(u) > HALF_W || Math.abs(v) > HALF_L) return null; return RIDGE_Z - Math.abs(u) * TAN_P; }

export const ROOF_PLANES = {
  // East plane: eave along the east wall, u runs rear -> front
  E: makePlane({ id: 'E', name: 'East roof plane', facing: 'E', eaveStart: b2p(HALF_W, -HALF_L, EAVE_Z), eaveEnd: b2p(HALF_W, HALF_L, EAVE_Z), highStart: b2p(0, -HALF_L, RIDGE_Z) }),
  // West plane: eave along the west wall, u runs front -> rear
  W: makePlane({ id: 'W', name: 'West roof plane', facing: 'W', eaveStart: b2p(-HALF_W, HALF_L, EAVE_Z), eaveEnd: b2p(-HALF_W, -HALF_L, EAVE_Z), highStart: b2p(0, HALF_L, RIDGE_Z) }),
};

/** Roof outline for engine code that wants polygons (plan, CCW, no holes). */
export const ROOF = {
  polygons: [{ id: 'SHEET', outer: rectB(-HALF_W, -HALF_L, HALF_W, HALF_L), holes: [] }],
  z: EAVE_Z, ridgeZ: RIDGE_Z, grossAreaM2: CONFIG.roofWidth * CONFIG.roofLength,
  sheetAreaM2: 2 * ROOF_PLANES.E.width * ROOF_PLANES.E.length,
};

/** The two roof planes, used for reporting and camera presets (same role as the wings of earlier models). */
export const BLOCKS = {
  E: { id: 'E', name: 'East roof plane', short: 'East plane', color: '#d98a1f', bounds: { u0: 0, u1: HALF_W, v0: -HALF_L, v1: HALF_L }, polygon: rectB(0, -HALF_L, HALF_W, HALF_L), azimuthDeg: ROOF_PLANES.E.azimuthDeg, tiltDeg: ROOF_PLANES.E.tiltDeg },
  W: { id: 'W', name: 'West roof plane', short: 'West plane', color: '#2f7fd0', bounds: { u0: -HALF_W, u1: 0, v0: -HALF_L, v1: HALF_L }, polygon: rectB(-HALF_W, -HALF_L, 0, HALF_L), azimuthDeg: ROOF_PLANES.W.azimuthDeg, tiltDeg: ROOF_PLANES.W.tiltDeg },
};
export function blockOf(x, y) { return p2b(x, y)[0] >= 0 ? 'E' : 'W'; }

/**
 * Things that stand above the sheet roof and can shade it (BUILDING frame boxes, z above ground; `polygon` = plan footprint).
 * Heights are assumed. The shading analysis must include all of them.
 */
const box = (id, type, u0, v0, u1, v1, z0, zTop, note) => ({ id, type, u0, v0, u1, v1, z0, zTop, h: zTop - z0, polygon: rectB(u0, v0, u1, v1), note });
const FB = BUILDING.frontBlock, TW = BUILDING.tower;
export const OBSTACLES = [
  box('FRONT-BAND', 'parapet', -WALL_U, FB.v0, WALL_U, FB.v1, 0, FB.parapetTopZ, 'street-front cladding zone: its charcoal band stands 2.0 m above the eaves across the north end of the sheet roof'),
  box('TOWER', 'tower', TW.u0, TW.v0, TW.u1, TW.v1, 0, TW.topZ, 'red corner tower (lower than the eaves)'),
  ...BUILDING.pylons.map((p) => p.side === 'W'
    ? box(p.id, 'pylon', -WALL_U - p.depth, p.v0, -WALL_U, p.v1, p.z0, p.z1, 'west end face of the cladding band (sign)')
    : box(p.id, 'pylon', WALL_U, p.v0, WALL_U + p.depth, p.v1, p.z0, p.z1, 'east end face of the cladding band (sign)')),
];

// ---------------------------------------------------------------------------
// SURROUNDINGS (PLAN coordinates, read off the satellite capture; heights assumed)
// ---------------------------------------------------------------------------
export const NEIGHBOURS = NEIGHBOURS_RAW;                         // [{id, polygon:[[x,y]..], h, kind, note}]
export const TREES = CONTEXT_RAW.trees.map((t) => (t.id === 'T-SE' ? { ...t, x: 6.0, y: -23.6, r: 6.0, h: 13.5, note: 'large broad-leaved tree behind the rear wall, in front of the camera in photo 1; position from the satellite capture, crown radius and height (12.5 to 14.5 m) from the camera fit of photo 1' } : t));                           // [{id, x, y, r (crown radius), h, note}]  T-SE is the tree of photo 1
export const ROAD = CONTEXT_RAW.street;                           // Nehru Street: {name, width, centerline:[[x,y]..]}
export const SIDE_ROAD = CONTEXT_RAW.sideRoad;                    // Market Road, east of the open plot
/** Ground-level arrangement around the building. BUILDING-frame numbers are estimates from photos 3 and 4. */
const FORECOURT_V = 30.5;                                         // street edge of the paved forecourt (building frame) — from the satellite trace, +-3 m
const streetEdge = (x, off = 5.0) => { const c = ROAD.centerline; for (let k = 0; k < c.length - 1; k++) if (x <= c[k + 1][0] || k === c.length - 2) { const t = (x - c[k][0]) / (c[k + 1][0] - c[k][0]); return c[k][1] + t * (c[k + 1][1] - c[k][1]) - off; } };
export const COMPOUND = {
  polygon: rectB(-12.4, -23.5, 12.1, FORECOURT_V),                // paved apron around the building including the forecourt (procedural ground inside it)
  forecourt: { u0: -12.4, u1: 12.1, v0: FB.v1, v1: FORECOURT_V, polygon: rectB(-12.4, FB.v1, 12.1, FORECOURT_V), note: 'paved forecourt and parking between the frontage and Nehru Street (photo 2 was taken from it); depth from the satellite trace' },
  eastWall: { u: 12.1, v0: -23.5, v1: 26.0, height: 1.6, color: '#8f8f8a', note: 'low board-marked concrete boundary wall a couple of metres from the east wall (photo 4); stepped, 1.2-2.0 m' },
  // boundary wall along the SOUTH edge of Nehru Street, WEST of the building: the gate, pillars, notices and posters of photo 3 (PLAN coordinates)
  streetWall: { points: [-46, -37.4, -34.2, -25, -15.9].map((x) => [x, +streetEdge(x).toFixed(2)]),
    gate: { x0: -37.4, x1: -34.2, pillar: [0.75, 0.75, 2.4], note: 'two plastered gate pillars with stepped caps, about 2.4 m high; black vertical-slat steel gate leaves standing open inwards; "NO PARKING" notices in English and Telugu on the leaves' },
    westPart: { height: 2.0, note: 'plain plastered wall west of the gate (not visible in the photos — assumed)' },
    eastPart: { masonry: 1.15, fenceTop: 2.0, pillar: [0.5, 0.5, 1.9], pillarSpacing: 3.4, note: 'east of the gate: low plastered wall covered with film posters (neutral stand-ins), a printed banner and black vertical-slat fence above it between small capped pillars; ends at the shops next to the building forecourt' },
    innerWall: { note: 'low yellow-washed wall running south from the gate along the east side of the yard drive (photo 3, right)', height: 1.3 },
    note: 'the rusty corrugated-sheet shed row stands directly behind the east part of this wall' },
  westShed: CONTEXT_RAW.westShed,                                 // {polygon (plan), h}: rusty corrugated-sheet shed row inside the west wall
  eastPlot: CONTEXT_RAW.eastPlot, westYard: CONTEXT_RAW.westYard, // open bare ground polygons (plan)
  rearYard: { polygon: rectB(-12.4, -23.5, 12.1, -HALF_L), rearWallV: -23.5, note: 'rear yard with the large tree and the service platform (photo 1); its depth (about 5.5 m) is assumed' },
  wallHeight: 2.0,
};
export const SURROUNDINGS = {
  note: 'Dense two- and three-storey market street. Nothing nearby is taller than the 14 m eave: the only objects that can shade the array are the building\'s own front block, corner tower, sign pylons and the tree behind the rear wall.',
  stalls: 'street-vendor carts with tarpaulin canopies along the east plot and the street (photo 4)',
  poles: 'concrete electricity poles with cross-arms and many overhead lines along the street and both side lanes (photos 3, 4)',
  farField: 'a wooded hill and a lattice telecom tower to the west (photo 1)',
};

// ---------------------------------------------------------------------------
// MODULE, MOUNTING, LAYOUT
// ---------------------------------------------------------------------------
export const VARIANT = { m: CONFIG.modulePreset, t: CONFIG.mountingPreset, key: `${CONFIG.modulePreset}|${CONFIG.mountingPreset}` };
export const VARIANT_KEYS = [VARIANT.key];
export const MODULE = { ...MODULE_PRESETS[VARIANT.m], model: MODULE_PRESETS[VARIANT.m].label, frame: { width: MODULE_PRESETS[VARIANT.m].frameWidth, color: '#c9ccd0' } };
export const MOUNTING = { ...MOUNTING_PRESETS[VARIANT.t], gap: CONFIG.moduleGap, moduleUnderside: CONFIG.moduleUnderside, orientation: CONFIG.orientation,
  walkway: CONFIG.walkwayAlongRidge, crossWalkway: CONFIG.crossWalkway, tiltDeg: CONFIG.roofPitchDeg };
export const LAYOUT = LAYOUTS[VARIANT.key];
export const CAPACITY_STUDY = [];                                 // single offered design: no variant study on this job
export const TABLES = [];                                         // no free-standing tables: modules sit flush on the roof planes

/** Plane-local (a along the eave from eaveStart) for a slot whose s is measured from the rear (south) verge. */
function slotA(planeId, s0, s1) { return planeId === 'E' ? [s0, s1] : [CONFIG.roofLength - s1, CONFIG.roofLength - s0]; }

let _modules = null;
/**
 * Every PV module, in stringing order (instance i of the module mesh = module i):
 * { index, id:'M001', plane:'E'|'W', block (= plane), row (0 = eave row), col (0 = rear end), key:'r0c0',
 *   corners:[4 x plan xyz] top-glass corners in the order eave-left, eave-right, ridge-right, ridge-left (left/right along plane.u),
 *   center:[x,y,z], u (unit, along the module LONG side = along the ridge), v (unit, up-slope = module SHORT side), n (unit normal),
 *   sizeU (2.382), sizeV (1.134), string:'S01', stringIndex, mppt, inverter:'INV-1', tiltDeg, azimuthDeg, wp }
 */
export function computeLayout() {
  if (_modules) return _modules;
  const top = MOUNTING.moduleUnderside + MODULE.thickness; const out = [];
  LAYOUT.order.forEach((s, i) => {
    const plane = ROOF_PLANES[s.plane]; const [a0, a1] = slotA(s.plane, s.s0, s.s1);
    const corners = [planePoint(plane, a0, s.t0, top), planePoint(plane, a1, s.t0, top), planePoint(plane, a1, s.t1, top), planePoint(plane, a0, s.t1, top)];
    const st = LAYOUT.strings[LAYOUT.stringOfModule[i]];
    out.push({ index: i, id: `M${String(i + 1).padStart(3, '0')}`, plane: s.plane, block: s.plane, row: s.row, col: s.col, key: s.key,
      corners, center: planePoint(plane, (a0 + a1) / 2, (s.t0 + s.t1) / 2, top), u: plane.u, v: plane.v, n: plane.n, sizeU: a1 - a0, sizeV: s.t1 - s.t0,
      string: st.id, stringIndex: st.index, mppt: st.mppt, inverter: st.inverter, tiltDeg: plane.tiltDeg, azimuthDeg: plane.azimuthDeg, wp: MODULE.wp });
  });
  _modules = out; return out;
}

// ---------------------------------------------------------------------------
// ELECTRICAL AND BALANCE OF SYSTEM
// ---------------------------------------------------------------------------
/** [{id:'S01', index, plane, mppt, inverter, modules:19, vocStcV, vocColdV, vmpV, impA, iscA}] */
export const STRINGS = LAYOUT.strings;
/** [{id:'INV-1', kw:100, station:'ST-1', strings:10, modules:190, dcKwp:119.7, dcAc:1.197, mppts:10}] */
export const INVERTERS = LAYOUT.inverters;

const SP = BUILDING.servicePlatform, REAR_V = BUILDING.hall.v0;
const pt = (u, v, z) => ({ u, v, z, p: b2p(u, v, z) });
/**
 * Inverter station — ASSUMED position: wall-mounted on the rear wall at the upper deck of the existing steel service platform
 * (staff-only, reachable by the platform, AC route straight down to ground level), under a small sheet canopy for shade.
 * x, y = plan position of the centre of the equipment wall; normal = direction the equipment faces (plan).
 */
export const INVERTER_STATIONS = [{
  id: 'ST-1', wall: 'S', inverters: ['INV-1'], block: 'W', assumed: true,
  u: -6.9, v: REAR_V, z: SP.decks[1], x: b2p(-6.9, REAR_V)[0], y: b2p(-6.9, REAR_V)[1], normal: b2p(0, -1).slice(0, 2), width: 3.4, frontClearM: 2.5,
  equipment: ['DCDB (string fuses, DC isolator, Type-2 surge protection)', '100 kW string inverter', 'ACDB (MCCB, AC surge protection)', 'Wi-Fi / LAN data logger', '2 fire extinguishers (CO2 / DCP)', 'safety signage'],
  canopy: { depth: 1.4, z: SP.decks[1] + 2.5 },
  note: 'Position assumed from photo 1; to be fixed at the detailed survey.',
}];
/** Everything else of the balance of system. Routes are polylines of BUILDING-frame points {u, v, z, p:[plan xyz]}. All positions assumed. */
export const BOS = (() => {
  const vS = -HALF_L + 0.42, vN = -HALF_L + LAYOUT.setbacks.southVerge + LAYOUT.arrayS;   // tray line in the 0.6 m rear verge strip
  const dropU = -6.9 - 1.2;                                                        // above the DCDB
  // The trays run in the free strip between the top module row and the ridge cap (about 1.0 m wide on each plane), 0.65 m from
  // the ridge, so that the maintenance walkways stay clear; they join in the rear verge strip and drop down the rear wall.
  const uT = 0.65, zT = (u) => RIDGE_Z - Math.abs(u) * TAN_P + 0.10;
  return {
    dcTrays: [
      { id: 'DC-E', plane: 'E', strings: 5, width: 0.15, route: [pt(uT, vN, zT(uT)), pt(uT, vS, zT(uT)), pt(0, vS, RIDGE_Z + 0.12), pt(-uT, vS, zT(uT))] },
      { id: 'DC-W', plane: 'W', strings: 5, width: 0.15, route: [pt(-uT, vN, zT(uT)), pt(-uT, vS, zT(uT))] },
      { id: 'DC-DROP', plane: null, strings: 10, width: 0.30, route: [pt(-uT, vS, zT(uT)), pt(dropU, vS, zT(dropU)), pt(dropU, -HALF_L, zT(dropU)), pt(dropU, REAR_V - 0.08, WALL_TOP - 0.3), pt(dropU, REAR_V - 0.08, SP.decks[1] + 1.9)] },
    ],
    acRoute: { cable: '60 sq mm XLPE armoured, on a ladder tray', route: [pt(-5.6, REAR_V - 0.08, SP.decks[1] + 0.9), pt(-4.9, REAR_V - 0.08, SP.decks[1] + 0.9), pt(-4.9, REAR_V - 0.08, 0.6), pt(-3.2, REAR_V - 0.08, 0.6)] },
    ltPanel: { ...pt(-2.6, REAR_V - 0.35, 0), size: [1.2, 0.5, 1.9], note: 'LT panel and net meter at ground level on the rear wall — position assumed' },
    lightningArresters: [
      { id: 'LA-1', ...pt(0, -HALF_L + 0.14, RIDGE_Z), mast: 3.0, pit: 'EP-1', down: [pt(0, -HALF_L + 0.14, RIDGE_Z), pt(0, REAR_V - 0.05, WALL_TOP), pt(0, REAR_V - 0.05, 0.3), pt(1.5, REAR_V - 2.4, 0)] },
      { id: 'LA-2', ...pt(0, HALF_L - 0.80, RIDGE_Z), mast: 3.0, pit: 'EP-2', down: [pt(0, HALF_L - 0.80, RIDGE_Z), pt(HALF_W, HALF_L - 0.80, EAVE_Z), pt(WALL_U + 0.05, HALF_L - 2.2, WALL_TOP), pt(WALL_U + 0.05, HALF_L - 2.2, 0.3), pt(WALL_U + 1.3, HALF_L - 2.2, 0)] },
    ],
    earthPits: [
      { id: 'EP-1', role: 'Lightning arrester 1', ...pt(1.5, REAR_V - 2.4, 0) },
      { id: 'EP-2', role: 'Lightning arrester 2', ...pt(WALL_U + 1.3, HALF_L - 2.2, 0) },
      { id: 'EP-3', role: 'DC side: module frames and rails', ...pt(4.5, REAR_V - 2.4, 0) },
      { id: 'EP-4', role: 'DC side: module frames and rails', ...pt(7.5, REAR_V - 2.4, 0) },
      { id: 'EP-5', role: 'AC side: inverter and ACDB', ...pt(-1.5, REAR_V - 3.6, 0) },
      { id: 'EP-6', role: 'AC side: inverter and ACDB', ...pt(-4.5, REAR_V - 3.6, 0) },
    ],
    earthStrip: 'GI strip from the rails and the equipment to the pits',
    note: 'One 100 kW inverter with DCDB and ACDB, 6 earth pits, 2 lightning arresters, 6 sq mm DC cable in trays and armoured AC cable are as listed in the proposal. Their positions and routes in this model are assumed.',
  };
})();

export const STRING_COLORS = ['#e6194b', '#ffe119', '#f58231', '#d6249f', '#8c2d04', '#1f6fff', '#46e6f0', '#2fb84a', '#8a3ffc', '#00a6a6',
  '#b8d200', '#ff6f91', '#7b5cff', '#00c2ff', '#ff9e44', '#59c36a', '#c44dff', '#f2c230', '#3d8bfd', '#e2547a'];
export const INVERTER_COLORS = { 'INV-1': '#2f7fd0' };
export const PLANE_COLORS = { E: BLOCKS.E.color, W: BLOCKS.W.color };

// ---------------------------------------------------------------------------
// ENERGY — basis of the proposal: 1,533 kWh/kWp in year 1. PVGIS 5.3 gives only the monthly shape and the east/west split.
// ---------------------------------------------------------------------------
export const PVGIS = PVGIS_DATA;          // { E: { annual (kWh/kWp), monthly:[12], ... }, W: {...}, FLAT0: {...} }
export const GRID_EMISSION_FACTOR = CONFIG.gridEmissionFactor;
/** Figures of the proposal that the app may quote (energy and technical only). */
export const PROPOSAL = {
  specificYield: CONFIG.specificYield, degradationPctPerYear: CONFIG.degradationPctPerYear,
  gridEmissionFactor: CONFIG.gridEmissionFactor, projectionYears: CONFIG.projectionYears,
  metering: 'Net metering', installation: 'Metal-sheet rooftop',
  inverter: '1 × 100 kW three-phase multi-MPPT string inverter', structure: 'Aluminium rails and channels on the metal sheet',
  dcCable: '6 sq mm, UV resistant, double insulated, 1500 V DC', acCable: '60 sq mm XLPE armoured', earthing: '6 earth pits with chemical, maintenance-free electrodes', lightning: '2 lightning arresters with dedicated earth pits',
  monitoring: 'Wi-Fi / LAN data logger with the manufacturer monitoring platform', safety: '2 fire extinguishers at the inverter, DC / AC hazard signage',
  warranties: { module: '12 years product / 30 years performance', inverter: '7 years', structure: '5 years' },
};

export function systemSummary(modules = computeLayout()) {
  const n = modules.length, kwp = n * MODULE.wp / 1000;
  const perBlock = {}; for (const b of Object.keys(BLOCKS)) perBlock[b] = { modules: 0, kwp: 0, strings: STRINGS.filter((s) => s.plane === b).length };
  for (const m of modules) { perBlock[m.block].modules++; perBlock[m.block].kwp += MODULE.wp / 1000; }
  const annualKwh = Math.round(kwp * CONFIG.specificYield);                          // year 1: 119.70 x 1,533 = 1,83,500 kWh
  // monthly shape and plane split from PVGIS, scaled to the proposal total
  const raw = { E: PVGIS.E.monthly.map((e) => e * perBlock.E.kwp), W: PVGIS.W.monthly.map((e) => e * perBlock.W.kwp) };
  const rawTotal = raw.E.reduce((a, b) => a + b, 0) + raw.W.reduce((a, b) => a + b, 0), k = annualKwh / rawTotal;
  const monthlyKwh = raw.E.map((e, i) => (e + raw.W[i]) * k);
  for (const b of ['E', 'W']) { perBlock[b].monthlyKwh = raw[b].map((e) => e * k); perBlock[b].annualKwh = perBlock[b].monthlyKwh.reduce((a, c) => a + c, 0); perBlock[b].pvgisYield = PVGIS[b].annual; }
  const d = 1 - CONFIG.degradationPctPerYear / 100; const yearly = [];
  for (let y = 0; y < CONFIG.projectionYears; y++) yearly.push(Math.round(annualKwh * d ** y));
  const acKw = INVERTERS.reduce((s, v) => s + v.kw, 0);
  const shadingLossPct = LAYOUT.shading ? LAYOUT.shading.electricalLossPct : null;
  return { modules: n, kwp, perBlock, perPlane: perBlock, strings: STRINGS.length, stringLength: CONFIG.stringLength, inverters: INVERTERS.length, acKw, dcAcRatio: kwp / acKw,
    annualKwh, year1Kwh: annualKwh, annualBeforeDegradationKwh: annualKwh, monthlyKwh, specificYield: CONFIG.specificYield, specificYieldYear1: annualKwh / kwp,
    yearlyKwh: yearly, lifetimeKwh: yearly.reduce((a, b) => a + b, 0), yearNKwh: yearly[yearly.length - 1], projectionYears: CONFIG.projectionYears,
    degradationPctPerYear: CONFIG.degradationPctPerYear, capacityFactorPct: annualKwh / (kwp * 8760) * 100,
    shadingLossPct, shadingInsideSystemLoss: false,   // the year-1 figure is the proposal basis (kWp x 1,533); the modelled near-shading loss is reported beside it, not deducted
    energyBasisNote: 'Year-1 generation is the proposal basis of 1,533 kWh/kWp. PVGIS 5.3 gives the monthly distribution and the east/west split only.',
    co2TonnesPerYear: annualKwh * GRID_EMISSION_FACTOR / 1000,
    moduleAreaM2: n * MODULE.length * MODULE.width, tiltDeg: CONFIG.roofPitchDeg, azimuthDeg: { E: ROOF_PLANES.E.azimuthDeg, W: ROOF_PLANES.W.azimuthDeg },
    vocColdV: STRINGS[0].vocColdV, vocStcV: STRINGS[0].vocStcV, vmpV: STRINGS[0].vmpV, inverterMaxDcV: CONFIG.inverterMaxDcV, variant: VARIANT.key };
}
PROJECT.systemLabel = `${(LAYOUT.modules * MODULE.wp / 1000).toFixed(2)} kWp Rooftop Solar PV`;

// ---------------------------------------------------------------------------
// CAMERA: the four site-photo viewpoints (BUILDING frame; eye level). Starting values — tune against the photos.
// ---------------------------------------------------------------------------
const view = (id, name, photo, cam, target, fov) => ({ id, name, photo, fov, cam: b2p(...cam), target: b2p(...target), camB: cam, targetB: target });
export const PHOTO_VIEWS = [
  view('photo1', 'Rear corner', 'reference/photos/1-rear-corner-roof-eave.jpg', [21.3, -39.5, 1.6], [5.2, -15.8, 10.6], 32),
  view('photo2', 'Street front', 'reference/photos/2-front-facade.jpg', [-2.9, 33.5, 1.45], [-1.2, FB.v1, 9.2], 50),
  view('photo3', 'West side', 'reference/photos/3-side-function-hall-sign.jpg', [-42.2, 35.0, 1.6], [-20.7, 14.6, 6.25], 38),
  view('photo4', 'East side', 'reference/photos/4-side-telugu-sign.jpg', [33.6, 13.7, 1.5], [5.6, 6.0, 8.9], 50),
];

// ---------------------------------------------------------------------------
// LABELS (CSS2D) — plan position + text
// ---------------------------------------------------------------------------
export const LABELS = (() => {
  const L = []; const s = LAYOUT.perBlock;
  for (const b of ['E', 'W']) { const [x, y] = b2p(b === 'E' ? 5.2 : -5.2, -2); L.push({ id: `block-${b}`, kind: 'roof', x, y, z: RIDGE_Z + 3.5, title: BLOCKS[b].name, sub: `${s[b].modules} modules · ${s[b].kwp.toFixed(2)} kWp`, block: b }); }
  const st = INVERTER_STATIONS[0]; L.push({ id: st.id, kind: 'equipment', x: st.x, y: st.y, z: st.z + 3.4, title: 'Inverter station', sub: `1 × ${CONFIG.inverterKw} kW · DCDB · ACDB` });
  const r = ROAD.centerline[2]; L.push({ id: 'road', kind: 'context', x: r[0], y: r[1], z: 1, title: ROAD.name, sub: '' });
  return L;
})();
