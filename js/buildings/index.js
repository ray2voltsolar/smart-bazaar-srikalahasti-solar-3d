// ============================================================================
//  BUILDINGS — composer. Ikon Gokul Plaza is built from three independent parts, each authored in the BUILDING frame
//  (site.buildingFrame: local X = u across the building, Y = up, Z = -v along it; see site-data.js):
//     shell.js   buildShell(ctx, frame)        hall walls, gable sheet roof, purlins, gutters, front-block massing and terrace
//     facade.js  buildFacade(ctx, frame)       street facade cladding, glazing, corner tower, signage, sign pylons
//     sides.js   buildSideDetails(ctx, frame)  AC ledges and outdoor units, windows, pipes, floodlights, spiral stair, service platform
//  Each part returns { group, occluders?: Mesh[], roofMesh?, finish?: async () => void, stats? } and adds nothing to the scene itself.
//  URL option  ?only=shell,facade  builds a subset (dev previews).
// ============================================================================
import * as site from '../site-data.js';

const PARTS = [
  { key: 'shell', path: './shell.js', fn: 'buildShell' },
  { key: 'facade', path: './facade.js', fn: 'buildFacade' },
  { key: 'sides', path: './sides.js', fn: 'buildSideDetails' },
];

export async function buildBuildings(ctx) {
  const { THREE } = ctx;
  const group = new THREE.Group(); group.name = 'buildings';
  const frame = site.buildingFrame(THREE); group.add(frame);
  let only = null;
  try { const o = new URLSearchParams(globalThis.location ? globalThis.location.search : '').get('only'); if (o) only = new Set(o.split(',')); } catch (e) { /* node */ }
  const parts = {}, occluders = [], finishers = [], stats = {};
  for (const p of PARTS) {
    if (only && !only.has(p.key)) continue;
    try {
      const mod = await import(p.path);
      const r = await mod[p.fn](ctx, frame);
      if (r && r.group && !r.group.parent) frame.add(r.group);
      parts[p.key] = r || {};
      if (r && r.occluders) occluders.push(...r.occluders);
      if (r && typeof r.finish === 'function') finishers.push(r.finish);
      if (r && r.stats) stats[p.key] = r.stats;
    } catch (e) {
      console.error(`[buildings] part "${p.key}" failed:`, e);
      (globalThis.__errors || (globalThis.__errors = [])).push(`buildings/${p.key}: ${e && (e.stack || e)}`);
    }
  }
  group.updateMatrixWorld(true);
  let completion = null;
  return { group, frame, parts, occluders, stats, roofMesh: parts.shell ? parts.shell.roofMesh : null,
    finish: () => (completion ??= (async () => { for (const f of finishers) await f(); })()) };
}
