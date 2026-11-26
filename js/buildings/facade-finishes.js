// The sky environment illuminates both sides of a recessed shop as if it were outdoors.
// Estimate the visible sky from the openings, in building coordinates. Direct sun and
// emissive battens are still evaluated separately by the renderer.
export function refineFinishes({clad,walls,metal,fixtures,interior,glazing},f,t,hall) {
  function extend(material,body) {
    material.onBeforeCompile=s=>{
      s.vertexShader='varying vec3 facadeP; varying vec3 facadeN; varying vec2 facadeUV;\n'+s.vertexShader;
      s.vertexShader=s.vertexShader.replace('#include <begin_vertex>',
        '#include <begin_vertex>\nfacadeP=vec3(position.x,-position.z,position.y); facadeN=vec3(normal.x,-normal.z,normal.y); facadeUV=uv;');
      s.fragmentShader='varying vec3 facadeP; varying vec3 facadeN; varying vec2 facadeUV;\n'+s.fragmentShader;
      s.fragmentShader=s.fragmentShader.replace('#include <aomap_fragment>','#include <aomap_fragment>\n'+body);
    };
    material.customProgramCacheKey=()=>material.name;
  }
  const litRoom=`
    bool inTower = facadeP.x < ${t.u1.toFixed(3)} && facadeP.y >= ${t.v0.toFixed(3)};
    float frontLine = inTower ? ${t.v1.toFixed(3)} : ${f.v1.toFixed(3)};
    float depth = max(0.0,frontLine-facadeP.y);
    float sky = 1.0;
    if(facadeP.z < (inTower ? ${t.topZ.toFixed(3)} : ${f.parapetTopZ.toFixed(3)})-.02 && depth>.04) {
      float sideDistance = inTower ? min(facadeP.x-(${t.u0.toFixed(3)}),${t.u1.toFixed(3)}-facadeP.x)
                                   : min(facadeP.x-(${hall.u0.toFixed(3)}),${f.u1.toFixed(3)}-facadeP.x);
      bool outside = (inTower && facadeN.z>.98 && facadeP.z>${(t.topZ-.23).toFixed(3)}) || (!inTower && facadeN.z>.98 && facadeP.z>${(f.parapetTopZ-.13).toFixed(3)}) || (abs(facadeN.x)>.90 && sideDistance<.20) || facadeP.y < ${f.v0.toFixed(3)}+.01;
      if(!outside) {
        float reach = exp(-depth*1.45);
        if(inTower) reach=max(reach,.55*exp(-max(0.,sideDistance)*1.8));
        sky = .13+.40*reach;
        if(facadeN.z<-.5) sky *= .72;
      }
    }
    reflectedLight.indirectDiffuse *= sky;
    reflectedLight.indirectSpecular *= sky;
    reflectedLight.directDiffuse *= mix(.60,1.,sky);
    reflectedLight.directSpecular *= mix(.45,1.,sky);
  `;
  for(const mat of [walls,metal,fixtures,interior])extend(mat,litRoom);
  extend(clad,`
    float across = abs(facadeN.x)>.5 ? facadeP.y : facadeP.x;
    float roll = sin(across*4.3+facadeP.z*.28)*.048+sin(across*11.-facadeP.z*.31)*.014;
    float sheet = 1.+roll;
    reflectedLight.indirectDiffuse *= sheet;
    reflectedLight.indirectSpecular *= .78+roll*2.;
    // Diffuse reflection of the open sky in the lacquer is strongest in the upper cassettes.
    float upper=smoothstep(5.,16.,facadeP.z);
    float grazing=pow(1.-max(dot(normal,normalize(vViewPosition)),0.),2.);
    float lacquer=(.32+.57*upper+.95*grazing)*(.94+.06*sin(across*2.1+facadeP.z*.14));
    if(abs(facadeN.z)<.5) reflectedLight.indirectSpecular+=vec3(.052,.069,.098)*lacquer;
    // The two end signs use satin-finished sheet. The east return also faces the
    // shaded passage between the tower and the shop frame, absent from the sky probe.
    if(abs(facadeN.x)>.9) {
      bool east=facadeN.x>.9;
      reflectedLight.indirectDiffuse *= east ? .48 : .78;
      reflectedLight.indirectSpecular *= east ? .28 : .42;
      reflectedLight.directSpecular *= .24;
      reflectedLight.directDiffuse *= .72;
    }
    // Exposed upper lacquer reflects more pale sky than the courses at shop level.
    if(facadeN.y>.9 && diffuseColor.r>2.*diffuseColor.g) {
      float exposure=smoothstep(4.,12.,facadeP.z);
      reflectedLight.indirectDiffuse *= .83;
      reflectedLight.indirectSpecular+=vec3(.009,.012,.021)*exposure;
    }
    if(facadeN.z<-.5) {
      reflectedLight.indirectDiffuse *= .21;
      reflectedLight.indirectSpecular *= .20;
    }
  `);
  extend(glazing,`
    vec3 ray=inverseTransformDirection(reflect(-normalize(vViewPosition),normal),viewMatrix);
    float angle=atan(ray.z,ray.x);
    float course=floor((angle+3.142)*22.);
    float building=fract(sin(course*23.943)*3185.73);
    float horizon=.025+building*.18;
    bool towerGlass=facadeP.y>${(t.v0+.35).toFixed(3)} && facadeP.x<${(t.u1+.03).toFixed(3)};
    float silhouette=1.-smoothstep(horizon-.007,horizon+.007,ray.y);
    float fresnel=pow(1.-max(dot(normal,normalize(vViewPosition)),0.),3.);
    float s = abs(facadeN.x)>.5 ? facadeP.y : facadeP.x;
    float dust = sin(s*78.+.6*sin(facadeP.z*1.2))*sin(s*17.3)*.006;
    vec3 reflectedSky=mix(vec3(.43,.55,.68),vec3(.27,.34,.48),clamp(ray.y,0.,1.));
    reflectedSky=mix(reflectedSky,vec3(.046,.058,.066),silhouette*.62);
    // The projecting frame is reflected in the glass close to its head.
    float head=smoothstep(.86,1.,facadeUV.y);
    float bead=pow(max(0.,sin(s*77. + .7*sin(facadeP.z*.8))),16.);
    float drying=(1.-smoothstep(.02,.17,facadeUV.y)) * bead;
    reflectedSky*=1.-.16*head;
    reflectedSky+=vec3(.045,.041,.032)*drying;
    reflectedLight.indirectDiffuse=reflectedSky*(.51+.30*fresnel+dust);
    reflectedLight.indirectSpecular*=.14+.28*fresnel;
    reflectedLight.directDiffuse*=.025;
    float lip=1.-smoothstep(0.,.038,facadeUV.y);
    float speck=fract(sin(dot(floor(vec2(s,facadeP.z)*490.),vec2(15.61,73.53)))*937.58);
    reflectedLight.indirectDiffuse+=vec3(.052,.049,.043)*(lip*.5+smoothstep(.946,.997,speck)*.42);
    float opacity=towerGlass ? .52 : .28;
    diffuseColor.a=clamp(opacity+fresnel*.34+silhouette*.056+dust,.28,.89);
  `);
}
