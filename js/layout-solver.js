// ============================================================================
//  LAYOUT SOLVER — flush landscape modules on the two planes of the gable sheet roof.
//  Pure maths (runs under Node and in the browser). Used by tools/build-layout.mjs, which writes layout-data.js.
//  Plane-local metres: s = distance along the ridge measured from the REAR (south) verge, t = distance up the slope from the eave edge.
// ============================================================================

/** Geometry of one roof plane from the config: {lengthAlongRidge, slopeLength, pitchDeg}. */
export function planeDims(CONFIG) {
  const pitch = CONFIG.roofPitchDeg * Math.PI / 180;
  return { lengthAlongRidge: CONFIG.roofLength, slopeLength: (CONFIG.roofWidth / 2) / Math.cos(pitch), pitchDeg: CONFIG.roofPitchDeg };
}

/** Candidate slots of one plane: [{key:'r{row}c{col}', row (0 = eave row), col (0 = rear end), s0, s1, t0, t1}] plus the setbacks that result. */
export function planeSlots(CONFIG, MODULE) {
  const dims = planeDims(CONFIG), g = CONFIG.moduleGap;
  const along = CONFIG.orientation === 'landscape' ? MODULE.length : MODULE.width;   // module size along the ridge
  const up = CONFIG.orientation === 'landscape' ? MODULE.width : MODULE.length;      // module size up the slope
  const nRows = CONFIG.rowGroups.reduce((a, b) => a + b, 0), half = Math.ceil(CONFIG.cols / 2);
  const arrayS = CONFIG.cols * along + (CONFIG.cols - 2) * g + CONFIG.crossWalkway;
  const arrayT = nRows * up + (nRows - CONFIG.rowGroups.length) * g + (CONFIG.rowGroups.length - 1) * CONFIG.walkwayAlongRidge;
  const sStart = CONFIG.setback.southVerge, northSetback = dims.lengthAlongRidge - sStart - arrayS;
  const tStart = CONFIG.setback.eave, ridgeSetback = dims.slopeLength - tStart - arrayT;
  if (northSetback < CONFIG.setback.northMin - 1e-6) throw new Error(`layout: north setback ${northSetback.toFixed(3)} m is below ${CONFIG.setback.northMin} m`);
  if (ridgeSetback < 0.45) throw new Error(`layout: ridge setback ${ridgeSetback.toFixed(3)} m is too small`);
  const rowsT = []; let t = tStart;
  CONFIG.rowGroups.forEach((n, gi) => { for (let i = 0; i < n; i++) { rowsT.push([t, t + up]); t += up + (i < n - 1 ? g : 0); } if (gi < CONFIG.rowGroups.length - 1) t += CONFIG.walkwayAlongRidge; });
  const colsS = [];
  for (let c = 0; c < CONFIG.cols; c++) { const s0 = sStart + c * (along + g) + (c >= half ? CONFIG.crossWalkway - g : 0); colsS.push([s0, s0 + along]); }
  const slots = [];
  for (let c = 0; c < CONFIG.cols; c++) for (let r = 0; r < nRows; r++) slots.push({ key: `r${r}c${c}`, row: r, col: c, s0: colsS[c][0], s1: colsS[c][1], t0: rowsT[r][0], t1: rowsT[r][1] });
  const walkway = { t0: rowsT[CONFIG.rowGroups[0] - 1][1], t1: rowsT[CONFIG.rowGroups[0]][0] };
  const cross = { s0: colsS[half - 1][1], s1: colsS[half][0] };
  return { dims, slots, rowsT, colsS, arrayS, arrayT, walkway, cross, setbacks: { eave: tStart, ridge: ridgeSetback, southVerge: sStart, north: northSetback } };
}

/**
 * Full layout: both planes, dropped slots removed, modules ordered for stringing (plane E then W; within a plane column by column
 * from the rear end, serpentine up and down the slope so that each string of `stringLength` is one compact patch).
 */
export function solveLayout(CONFIG, MODULE) {
  const base = planeSlots(CONFIG, MODULE); const planes = {}; const order = [];
  for (const id of ['E', 'W']) {
    const drop = new Set(CONFIG.dropSlots[id] || []);
    const kept = base.slots.filter((s) => !drop.has(s.key));
    const seq = [];
    for (let c = 0; c < CONFIG.cols; c++) { const col = kept.filter((s) => s.col === c).sort((a, b) => a.row - b.row); if (c % 2) col.reverse(); seq.push(...col); }
    planes[id] = seq.map((s) => ({ ...s, plane: id }));
    order.push(...planes[id]);
  }
  const n = order.length;
  if (n !== CONFIG.targetModules) throw new Error(`layout: ${n} modules placed, target ${CONFIG.targetModules}`);
  if (n % CONFIG.stringLength) throw new Error(`layout: ${n} modules do not divide into strings of ${CONFIG.stringLength}`);
  const stringOfModule = order.map((_, i) => Math.floor(i / CONFIG.stringLength));
  const coldFactor = 1 + (MODULE.tempCoeffVocPctPerK / 100) * (CONFIG.siteMinTempC - 25);
  const strings = [];
  for (let k = 0; k < n / CONFIG.stringLength; k++) {
    const plane = order[k * CONFIG.stringLength].plane;
    strings.push({ id: `S${String(k + 1).padStart(2, '0')}`, index: k, plane, block: plane, mppt: k + 1, inverter: 'INV-1', modules: CONFIG.stringLength,
      vocStcV: +(CONFIG.stringLength * MODULE.voc).toFixed(1), vocColdV: +(CONFIG.stringLength * MODULE.voc * coldFactor).toFixed(1), vmpV: +(CONFIG.stringLength * MODULE.vmp).toFixed(1),
      impA: MODULE.imp, iscA: MODULE.isc });
  }
  for (const s of strings) if (s.vocColdV >= CONFIG.inverterMaxDcV) throw new Error(`string ${s.id}: ${s.vocColdV} V cold exceeds the ${CONFIG.inverterMaxDcV} V inverter limit`);
  return { base, planes, order, stringOfModule, strings, modules: n, kwp: +(n * MODULE.wp / 1000).toFixed(2) };
}
