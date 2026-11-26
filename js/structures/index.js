import * as THREE from 'three';

export async function buildStructures(ctx){
  const group=new THREE.Group(), fixed=new THREE.Group(), context=new THREE.Group();
  group.name='structures';fixed.name='Compound walls, gates and lean-to';context.name='Market street context';
  group.add(fixed,context);
  async function finish(){
    const [{Batch},{makeMaterials},{buildWalls},{buildNeighbours},{buildPoles,buildTower},{buildStalls}]=await Promise.all([
      import('./kit.js'),import('./materials.js'),import('./walls.js'),import('./neighbours.js'),import('./poles.js'),import('./stalls.js')
    ]);
    const batch=new Batch();
    let start=performance.now();
    async function run(steps){
      let step=steps.next();
      while(!step.done){
        if(performance.now()-start>12){await ctx.breathe();start=performance.now();}
        step=steps.next();
      }
      return step.value;
    }
    const mats=await run(makeMaterials(ctx)),meshes=new Map();
    async function show(parent,registry){
      await run(batch.publish(mats,parent,registry));ctx.invalidate();await ctx.breathe();start=performance.now();
    }
    await run(buildWalls(ctx,batch));await show(fixed,new Map());
    await run(buildStalls(ctx,batch));await run(buildPoles(ctx,batch));
    buildTower(batch,ctx.quality==='low');await show(context,meshes);
    await run(buildNeighbours(ctx,batch,context));await show(context,meshes);
  }
  let completion;
  return {group,finish:()=>completion??=finish(),setContextVisible(v){context.visible=Boolean(v);ctx.invalidate();}};
}
