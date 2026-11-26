// Each finish is one indexed mesh, including small fittings. Coordinates are building (u,v,height).
export function geometryWriter(T) {
  const batches = new Map(), palette = new Map();
  function quad(material, points, colour, uv = [0, 0, 1, 1]) {
    let b = batches.get(material);
    if (!b) {
      b = { positions: [], normals: [], colours: [], uvs: [], index: [] };
      batches.set(material, b);
    }
    const [a, c, , d] = points;
    const nx = (c[1]-a[1])*(d[2]-a[2]) - (c[2]-a[2])*(d[1]-a[1]);
    const ny = (c[2]-a[2])*(d[0]-a[0]) - (c[0]-a[0])*(d[2]-a[2]);
    const nz = (c[0]-a[0])*(d[1]-a[1]) - (c[1]-a[1])*(d[0]-a[0]);
    const len = Math.hypot(nx,ny,nz);
    if (!len) return;
    if (!palette.has(colour)) palette.set(colour, new T.Color(colour));
    const tint = palette.get(colour), i = b.positions.length / 3;
    for (const [u,v,z] of points) {
      b.positions.push(u,z,-v);
      b.normals.push(nx/len,nz/len,-ny/len);
      b.colours.push(tint.r,tint.g,tint.b);
    }
    const [x0,y0,x1,y1] = uv;
    b.uvs.push(x0,y0,x1,y0,x1,y1,x0,y1);
    b.index.push(i,i+1,i+2,i,i+2,i+3);
  }
  function box(m, u0,u1,v0,v1,z0,z1, colour) {
    const a=[u0,v0,z0], b=[u1,v0,z0], c=[u1,v1,z0], d=[u0,v1,z0];
    const e=[u0,v0,z1], f=[u1,v0,z1], g=[u1,v1,z1], h=[u0,v1,z1];
    quad(m,[a,d,c,b],colour); quad(m,[e,f,g,h],colour);
    quad(m,[a,b,f,e],colour); quad(m,[b,c,g,f],colour);
    quad(m,[c,d,h,g],colour); quad(m,[d,a,e,h],colour);
  }
  // Horizontal coordinates are natural survey coordinates. Atlas text always reads from outside.
  function face(m,side,plane,l,r,b,t,colour,uv) {
    let p;
    if (side === 'N') p=[[r,plane,b],[l,plane,b],[l,plane,t],[r,plane,t]];
    if (side === 'S') p=[[l,plane,b],[r,plane,b],[r,plane,t],[l,plane,t]];
    if (side === 'E') p=[[plane,l,b],[plane,r,b],[plane,r,t],[plane,l,t]];
    if (side === 'W') p=[[plane,r,b],[plane,l,b],[plane,l,t],[plane,r,t]];
    quad(m,p,colour,uv);
  }
  function meshes(group) {
    const meshes = [];
    for (const [material,b] of batches) {
      const geo = new T.BufferGeometry();
      for (const [name,values,size] of [['position',b.positions,3],['normal',b.normals,3],['color',b.colours,3],['uv',b.uvs,2]]) {
        geo.setAttribute(name,new T.Float32BufferAttribute(values,size));
      }
      geo.setIndex(b.index);
      geo.computeBoundingSphere();
      const mesh = new T.Mesh(geo,material);
      mesh.name = material.name;
      mesh.castShadow = !!material.userData.shadowCaster;
      mesh.receiveShadow = true;
      group.add(mesh);
      meshes.push(mesh);
    }
    return meshes;
  }
  return { box, face, quad, meshes };
}
