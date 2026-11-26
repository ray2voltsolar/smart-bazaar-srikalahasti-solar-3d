// ============================================================================
//  DESIGN CONFIG — the open design decisions, one value each.
//  Change a value, then run:   node tools/build-layout.mjs
//  (regenerates webapp/js/layout-data.js and layout.json).
// ============================================================================

export const CONFIG = {
  // ---- proposed plant ----
  modulePreset: 'M630',
  mountingPreset: 'flush',
  targetModules: 190,          // 190 x 630 Wp = 119.70 kWp (fixed by the owner)
  stringLength: 19,            // 10 strings of 19
  stringsPerPlane: 5,          // 5 strings on the east plane, 5 on the west plane: one orientation per MPPT

  // ---- roof (regularised from the satellite trace in roof-data.js: 20.65 x 36.58 m, +-0.5 m) ----
  roofWidth: 20.65,            // m across the ridge, eave edge to eave edge (plan)
  roofLength: 36.60,           // m along the ridge, rear verge to the front block

  // ---- building (ALL heights are estimates scaled from the four site photos; no site measurements) ----
  rotationDeg: 6.6,            // bearing of the building's long axis (rear -> street front), clockwise from true north; traced
  storeyHeights: [3.9, 3.6, 3.6, 3.0],   // m: ground, first, second, top floor (function hall) up to the eave wall plate — assumed
  roofPitchDeg: 7.0,           // gable pitch, estimated from the rear gable in photo 1 (plausible range 5-10 deg)
  eaveOverhang: 0.60,          // m: sheet beyond the long walls (photos 1, 3, 4) — assumed
  rearVergeOverhang: 0.45,     // m: sheet beyond the rear gable wall (photo 1) — assumed
  parapetTopZ: 16.1,           // m: top of the charcoal cladding band / sign pylons of the front block — assumed
  towerTopZ: 12.3,             // m: flat top of the red corner tower: BELOW the 14.1 m eaves (photo 3); in photo 2 it only looks taller than the band because the camera is close to it - assumed

  // ---- array geometry on each roof plane (metres measured on the sheet) ----
  orientation: 'landscape',    // long side along the ridge; short rails run up the slope along the sheet ribs
  cols: 14,                    // modules along the ridge per row
  rowGroups: [4, 3],           // rows counted from the eave: 4 rows, walkway, 3 rows
  moduleGap: 0.020,            // clamp gap between modules
  walkwayAlongRidge: 0.60,     // maintenance walkway between the two row groups
  crossWalkway: 0.80,          // maintenance walkway across the slope at mid-length (between column 7 and 8)
  setback: { eave: 0.75, southVerge: 0.60, northMin: 1.60 },   // the ridge setback is what remains (about 1.0 m)
  dropSlots: { E: ['r0c11', 'r0c12', 'r0c13'], W: ['r0c11', 'r0c12', 'r0c13'] },   // left free beside the sign pylons / tower (row 0 = eave row, col 0 = rear end)
  moduleUnderside: 0.080,      // module back above the sheet crest (mini-rail + clamp seat)

  // ---- electrical ----
  inverterKw: 100,             // 1 x 100 kW three-phase multi-MPPT string inverter (proposal)
  inverterCount: 1,
  inverterMaxDcV: 1100,        // V, the DC limit of this inverter class
  inverterMppts: 10,           // assumed: one string per MPPT input
  siteMinTempC: 10,            // record-low ambient used for the cold open-circuit check — assumed
  earthPits: 6, lightningArresters: 2, fireExtinguishers: 2,

  // ---- energy (basis of the proposal) ----
  specificYield: 1533,         // kWh/kWp in year 1, before degradation
  degradationPctPerYear: 0.50, // applied from year 2
  gridEmissionFactor: 0.82,    // kg CO2 per kWh
  projectionYears: 30,
  pvgisLossPct: 14,            // PVGIS is used only for the monthly shape and the east/west split
};

export const MODULE_PRESETS = {
  M630: {
    key: 'M630', label: '630 Wp N-type TOPCon bifacial (G12R, dual glass)',
    make: 'Waaree', series: 'N-type TOPCon bifacial, G12R, 132 half-cut cells',
    wp: 630, length: 2.382, width: 1.134, thickness: 0.030, weightKg: 32.5,
    cells: 132, cellCols: 6, cellRows: 22, frameWidth: 0.035,
    efficiencyPct: 23.32, voc: 49.50, vmp: 41.72, isc: 16.12, imp: 15.10, tempCoeffVocPctPerK: -0.25, maxSystemV: 1500,
    note: 'Electrical values (Voc 49.50 V, Vmp 41.72 V, Isc 16.12 A, Imp 15.10 A, 23.32 %) are the 630 Wp row of the published Waaree 132-cell G12R dual-glass datasheet as returned by a web search; the PDF itself could not be opened. Size 2382 x 1134 mm follows from 630 W at 23.32 %; 30 mm frame, 32.5 kg and the -0.25 %/K Voc coefficient are typical for the class. Confirm against the datasheet of the batch supplied.',
  },
};

export const MOUNTING_PRESETS = {
  flush: {
    key: 'flush', label: 'Flush on the metal sheet: aluminium mini-rails and channels on the sheet crests, mid and end clamps',
    railLength: 0.40, railWidth: 0.045, railHeight: 0.050,
  },
};
