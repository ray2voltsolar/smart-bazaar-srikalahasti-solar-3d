import { readSurvey } from './satellite.js';
import { buildGround } from './ground.js';
import { buildHills } from './context.js';
import { addTreeProxies } from './trees.js';
import { shopfrontStep } from './forecourt.js';

function disposeBranch(branch) {
  const items=new Set();
  branch.traverse(o=>{
    if(!o.isMesh)return;
    items.add(o.geometry);items.add(o.material);
    for(const value of Object.values(o.material))if(value?.isTexture)items.add(value);
  });
  branch.removeFromParent();
  for(const item of items)item.dispose();
}

export async function buildEnvironment(ctx) {
  const {THREE}=ctx, group=new THREE.Group();
  group.name='Srikalahasti street environment';
  function layer(name){
    const sub=new THREE.Group();sub.name=name;group.add(sub);return sub;
  }
  const survey=await readSurvey().catch(()=>null);
  const terrain=buildGround(ctx,survey);
  group.add(terrain.mesh,shopfrontStep(ctx));
  const context=layer('Distant landscape'), vegetation=layer('Vegetation'), vehicles=layer('Parked vehicles and local traffic');
  context.add(buildHills(ctx));
  addTreeProxies(ctx,vegetation);
  let requested=ctx.quality,installed=null,trees=null,pending=null;
  async function populate() {
    const [{buildTrees},{buildVehicles}]=await Promise.all([import('./trees.js'),import('./vehicles.js')]);
    terrain.finish();
    if(!vehicles.children.length){await ctx.breathe();buildVehicles(ctx,vehicles);}
    while(installed!==requested) {
      const tier=requested,next=new THREE.Group();
      next.name='Market street planting';
      await buildTrees({...ctx,quality:tier},next);
      if(tier!==requested){disposeBranch(next);continue;}
      if(trees)disposeBranch(trees);
      vegetation.add(next);trees=next;installed=tier;
      ctx.invalidate();
    }
  }
  function finish(){
    if(!pending)pending=populate().finally(()=>{pending=null;});
    return pending;
  }
  return {group,ground:terrain.mesh,attribution:survey?.attribution||'',satellite:terrain.satellite,finish,
    setSatelliteVisible:terrain.setSatelliteVisible,
    setVegetationVisible(v){vegetation.visible=!!v;ctx.invalidate();},
    setVehiclesVisible(v){vehicles.visible=!!v;ctx.invalidate();},
    setContextVisible(v){context.visible=!!v;terrain.setContextVisible(v);},
    setQuality(q){
      if(!['low','medium','high'].includes(q)||q===requested)return pending;
      requested=q;
      if(installed||pending)return finish();
    }
  };
}
