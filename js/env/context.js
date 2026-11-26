import { GeoBuilder, valueNoise } from './util.js';

// from photo 1: the western skyline rises behind town. Assumed radii and relief, not surveyed elevations.
export function buildHills({THREE,sunState,onSunChange}) {
  const gb=new GeoBuilder(), n=600;
  const ridges=[
    {distance:2540,peak:245,phase:.32,colour:0x99aeaa},
    {distance:1860,peak:155,phase:0,colour:0x748d81},
  ];
  for(const {distance,peak,phase,colour} of ridges){
    const rows=[],base=new THREE.Color(colour);
    for(let i=0;i<=n;i++) {
      const a=2*Math.PI*(i%n)/n, x=Math.cos(a), y=Math.sin(a);
      const broad=valueNoise(x*4+10+phase,y*4+4,331);
      const folds=valueNoise(x*16+phase*4,y*16,653);
      const brush=valueNoise(x*97,y*97,924);
      const west=Math.max(0,-x-.14*y);
      const height=7+peak*west**2*(.42+.78*broad+.30*folds)+8*brush;
      const radius=distance+(broad-.5)*180;
      const row=[];
      for(const t of [0,.38,.72,1]) {
        // Broken woodland on the upper slopes gives way to a pale valley floor.
        const shade=.73+.19*folds+.14*brush+.21*(1-t);
        const valley=(1-t)**2*.28;
        const rr=radius-(1-t)*145;
        row.push(gb.vert([x*rr,t*height-(1-t)*8,-y*rr],[0,1,0],[0,0],
          [base.r*shade+valley*.76,base.g*shade+valley*.85,base.b*shade+valley]));
      }
      if(i)for(let j=0;j<3;j++)gb.quad(rows[i-1][j],row[j],row[j+1],rows[i-1][j+1]);
      rows.push(row);
    }
  }
  const material=new THREE.MeshBasicMaterial({vertexColors:true,side:THREE.DoubleSide,transparent:true,
    opacity:.55,depthWrite:false,forceSinglePass:true,fog:true});
  function setLight({elevation}) {
    const day=THREE.MathUtils.smoothstep(elevation,-6,13);
    material.color.setScalar(.027+.973*day);
  }
  if(sunState)setLight(sunState);
  onSunChange?.(setLight);
  const mesh=new THREE.Mesh(gb.build(THREE,{color:true}),material);
  mesh.name='Distant wooded ridge west of town';mesh.userData.noPick=true;mesh.renderOrder=-8;
  return mesh;
}
