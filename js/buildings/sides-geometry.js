// Each part is drawn in an elevation frame: x across the image, y up, z out of the wall.
// Bake transforms and vertex tints once so even bolts and stair balusters share draw calls.
export function makeSideBatch(ctx, materials) {
  const T=ctx.THREE, low=ctx.quality==='low', buckets=new Map();
  const cube=new T.BoxGeometry(), sheet=new T.PlaneGeometry();
  const pipe=new T.CylinderGeometry(1,1,1,low?6:10,1,false);
  const p=new T.Vector3(), n=new T.Vector3(), up=new T.Vector3(0,1,0);
  const color=new T.Color(), normalMatrix=new T.Matrix3();
  const group=new T.Group(); group.name='Hall side and rear fittings';
  const transform=(at,size,rotation)=>{
    const q=rotation?.isQuaternion?rotation:new T.Quaternion().setFromEuler(new T.Euler(...(rotation||[0,0,0])));
    return new T.Matrix4().compose(new T.Vector3(...at),q,new T.Vector3(...size));
  };

  function elevation(x=0,z=0,angle=0,part='Wall fittings') {
    const basis=new T.Matrix4().makeRotationY(angle).setPosition(x,0,z);
    function geometry(mat, geo, matrix, tint='#ffffff') {
      const key=part+' / '+mat;
      if(!buckets.has(key)) buckets.set(key,{part, mat, p:[], n:[], uv:[], c:[], idx:[]});
      const b=buckets.get(key), offset=b.p.length/3, m=new T.Matrix4().multiplyMatrices(basis,matrix);
      const attr=geo.attributes, metric=mat==='tread'||mat==='concrete';
      normalMatrix.getNormalMatrix(m); color.set(tint);
      for(let i=0;i<attr.position.count;i++){
        p.fromBufferAttribute(attr.position,i).applyMatrix4(m);
        n.fromBufferAttribute(attr.normal,i).applyNormalMatrix(normalMatrix);
        b.p.push(p.x,p.y,p.z); b.n.push(n.x,n.y,n.z);
        b.c.push(color.r,color.g,color.b);
        if(metric){
          const scale=mat==='tread'?4:.94; // texture repeats per metre
          const floor=Math.abs(n.y)>.7;
          b.uv.push((floor?p.x:Math.abs(n.x)>.7?p.z:p.x)*scale,(floor?p.z:p.y)*scale);
        } else b.uv.push(attr.uv.getX(i),attr.uv.getY(i));
      }
      const indices=geo.index;
      for(let j=0;j<(indices?.count??attr.position.count);j++) b.idx.push(offset+(indices?indices.getX(j):j));
    }
    function box(mat,at,size,tint,rotation) { geometry(mat,cube,transform(at,size,rotation),tint); }
    function face(mat,at,w,h,tint,rotation) { geometry(mat,sheet,transform(at,[w,h,1],rotation),tint); }
    function bar(mat,a,b,width,tint,depth=width,round=false) {
      const start=new T.Vector3(...a), end=new T.Vector3(...b), axis=end.clone().sub(start);
      const len=axis.length(); if(len<1e-6) return;
      const q=new T.Quaternion().setFromUnitVectors(up,axis.divideScalar(len));
      geometry(mat,round?pipe:cube,transform(start.lerp(end,.5).toArray(),[width,len,depth],q),tint);
    }
    function rod(mat,a,b,r,tint) { bar(mat,a,b,r,tint,r,true); }
    function curve(mat,points,r,tint,segments) {
      const line=new T.CatmullRomCurve3(points.map(a=>new T.Vector3(...a)));
      const g=new T.TubeGeometry(line,segments||((points.length-1)*(low?2:4)),r,low?5:8);
      geometry(mat,g,new T.Matrix4(),tint); g.dispose();
    }
    return {geometry,box,face,bar,rod,curve};
  }

  function finish(){
    const occluders=[], stats={triangles:0,drawCalls:0};
    for(const [name,b] of buckets){
      const g=new T.BufferGeometry();
      for(const [key,arr,count] of [['position',b.p,3],['normal',b.n,3],['uv',b.uv,2],['color',b.c,3]])
        g.setAttribute(key,new T.Float32BufferAttribute(arr,count));
      g.setIndex(b.idx); g.computeBoundingSphere();
      const mesh=new T.Mesh(g,materials[b.mat]); mesh.name=name;
      mesh.castShadow=!['stain','patch','fan','coil','twin','glass','hoarding','placard'].includes(b.mat);
      mesh.receiveShadow=true; mesh.userData.kind='building-detail'; group.add(mesh);
      if(b.part==='Rear platform structure'){
        mesh.userData.occluderCategory='buildings'; occluders.push(mesh);
        ctx.registerOccluder?.(mesh);
      }
      stats.triangles+=b.idx.length/3; stats.drawCalls++;
    }
    buckets.clear(); cube.dispose();sheet.dispose();pipe.dispose();
    return {group,occluders,stats};
  }
  return {elevation,finish};
}
