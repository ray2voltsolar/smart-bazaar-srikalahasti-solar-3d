import { coverage, makeGroundMaps } from './ground-maps.js';
import { loadImagery } from './satellite.js';
import { courtWear } from './forecourt.js';

export function buildGround(ctx,survey) {
  const {THREE,site}=ctx;
  const {mask,mineral,makeWear}=makeGroundMaps(ctx);
  const vector = () => ({value:new THREE.Vector4(0,0,1,1)});
  const uniforms={
    groundMask:{value:mask}, groundWear:{value:null}, hasWear:{value:0}, grainTile:{value:mineral},
    surveyWide:{value:null}, surveyLocal:{value:null}, wideExtent:vector(), localExtent:vector(),
    hasWide:{value:0}, hasLocal:{value:0}, showSurvey:{value:1}, showContext:{value:1},
    localExtentMetres:{value:coverage}, towardFront:{value:new THREE.Vector2(...site.b2p(0,1,0).slice(0,2))},
    courtBounds:{value:new THREE.Vector4(...['u0','v0','u1','v1'].map(k=>site.COMPOUND.forecourt[k]))},
    courtMarks:{value:null}
  };
  const mat=new THREE.MeshStandardMaterial({roughness:1,envMapIntensity:.28,transparent:true});
  mat.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,uniforms);
    shader.vertexShader='varying vec2 surveyPlan;\n'+shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\n surveyPlan=vec2(position.x,-position.z);');
    shader.fragmentShader=`
      varying vec2 surveyPlan;
      uniform sampler2D groundMask,groundWear,grainTile,surveyWide,surveyLocal,courtMarks;
      uniform vec4 wideExtent,localExtent,courtBounds;
      uniform vec2 towardFront;
      uniform float localExtentMetres,hasWide,hasLocal,showSurvey,showContext,hasWear;
      float insideEdge(vec2 uv,vec2 metres){
        vec2 d=min(uv,1.-uv)*metres;
        return min(d.x,d.y);
      }
      float seam(vec2 s,vec2 width){
        vec2 dist=min(fract(s),1.-fract(s));
        vec2 aa=max(fwidth(s),vec2(.0001));
        vec2 line=(1.-smoothstep(width-aa*.35,width+aa*.35,dist))*min(vec2(1.),(2.*width)/aa);
        return max(line.x,line.y);
      }
    `+shader.fragmentShader.replace('#include <map_fragment>',`
      vec2 p=surveyPlan;
      vec2 uv=p/localExtentMetres+.5;
      vec2 farUV=(p-wideExtent.xy)/wideExtent.zw;
      vec2 nearUV=(p-localExtent.xy)/localExtent.zw;
      float farAlpha=smoothstep(0.,180.,insideEdge(farUV,wideExtent.zw))*hasWide;
      float nearAlpha=smoothstep(0.,30.,insideEdge(nearUV,localExtent.zw))*hasLocal;
      vec4 fine=texture2D(grainTile,p/1.73);
      float mottling=texture2D(grainTile,p/47.).b*.65+texture2D(grainTile,p/14.+.26).g*.35;
      vec3 land=mix(vec3(.227,.204,.171),vec3(.322,.296,.242),mottling);
      if(showSurvey>.5){
        // Continue the outermost ground colour at low frequency as the town dissolves into haze.
        vec2 bank=clamp(farUV,vec2(.022),vec2(.978));
        vec3 hinterland=mix(land*.67,textureLod(surveyWide,bank,5.5).rgb,.33*hasWide);
        land=mix(hinterland,texture2D(surveyWide,farUV).rgb,farAlpha);
        land=mix(land,texture2D(surveyLocal,nearUV).rgb,nearAlpha);
      }
      vec3 m=texture2D(groundMask,uv).rgb;
      float edge=insideEdge(uv,vec2(localExtentMetres));
      // Beyond the trace, let the real streets take over. Keep the paved foundation under the building.
      m*=smoothstep(0.,25.,edge)*vec3(showContext,showContext,1.);
      vec2 local=vec2(dot(p,vec2(towardFront.y,-towardFront.x)),dot(p,towardFront));
      vec2 courtUV=(local-courtBounds.xy)/(courtBounds.zw-courtBounds.xy);
      float block=step(0.,insideEdge(courtUV,courtBounds.zw-courtBounds.xy));
      // Assumed 210 x 105 mm rectangular concrete blocks laid in a 45-degree herringbone.
      vec2 grid=mat2(.7071,-.7071,.7071,.7071)*local/.105;
      vec2 cell=floor(grid);
      float band=mod(cell.x-cell.y,4.);
      bool horizontalBlock=band<2.;
      vec2 base=cell-(horizontalBlock?vec2(band,0.):vec2(0.,3.-band));
      vec2 dim=horizontalBlock?vec2(2.,1.):vec2(1.,2.);
      vec2 border=min(grid-base,dim-(grid-base));
      vec2 aa=max(fwidth(grid),vec2(.001));
      vec2 joints=(1.-smoothstep(.022-aa*.45,.022+aa*.45,border))*min(vec2(1.),.044/aa);
      float joint=max(joints.x,joints.y);
      float slabJoint=seam(local/vec2(2.7,3.8),vec2(.003,.002)); // assumed slab joints
      float blockTint=textureLod(grainTile,(base+.5)/256.,0.).r;
      blockTint=mix(blockTint,.49,smoothstep(.2,1.,max(aa.x,aa.y)));
      float grit=texture2D(grainTile,p/2.13+texture2D(grainTile,p/13.).gb*.032).r;
      float light=.70+.55*mottling+.22*(fine.r-.50);
      vec3 cement=vec3(.257,.232,.194)*light*(1.-.19*slabJoint);
      vec3 paver=mix(vec3(.169,.166,.156),vec3(.325,.317,.293),blockTint)*light*(1.-.39*joint);
      // Photo 4: warm compacted subsoil, pale loose dust and small lateritic chips.
      float crust=texture2D(grainTile,p/6.7+vec2(fine.b*.043)).g;
      float dust=.45*mottling+.55*crust;
      vec3 earth=mix(vec3(.235,.123,.058),vec3(.43,.285,.155),dust);
      earth*=.75+.38*fine.r+.16*fine.g+.15*grit;
      earth+=vec3(.145,.108,.067)*smoothstep(.72,.91,grit);
      // Assumed loose mineral fragments, scattered irregularly and filtered at distance.
      vec2 gravel=p*13.,cellId=floor(gravel);
      vec3 scatter=textureLod(grainTile,(cellId+.5)/256.,0.).rgb;
      vec2 pebble=(fract(gravel)-.5-(scatter.gb-.5)*.70)*vec2(1.,1.5);
      float chip=(1.-smoothstep(.13,.25,length(pebble)))*smoothstep(.56,.74,scatter.r);
      earth+=chip*vec3(.105,.087,.053)*(1.-smoothstep(.20,1.,length(fwidth(gravel))));
      vec2 litter=p*4.4;
      vec3 litterSeed=textureLod(grainTile,(floor(litter)+.5)/256.,0.).rgb;
      vec2 leaf=fract(litter)-.5-(litterSeed.gb-.5)*.53;
      vec2 axis=normalize(litterSeed.gb-.49+vec2(.0001));
      float blade=abs(dot(leaf,axis))*1.05+abs(dot(leaf,vec2(-axis.y,axis.x)))*3.15;
      float litterAA=clamp(length(fwidth(litter))*.6,.012,.21);
      float fallen=(1.-smoothstep(.16-litterAA,.16+litterAA,blade))*smoothstep(.63,.81,litterSeed.r);
      earth=mix(earth,earth*vec3(.58,.49,.40),fallen);
      vec3 tar=mix(vec3(.082,.076,.065),vec3(.166,.149,.117),mottling);
      tar*=.65+.45*fine.r+.21*fine.b+.16*grit;
      float total=min(1.,m.r+m.g+m.b);
      vec3 dressed=tar*m.r+earth*m.g+mix(cement,paver,block)*m.b;
      land=land*(1.-total)+dressed;
      vec4 marks=texture2D(groundWear,uv);
      land=mix(land,marks.rgb,marks.a*total*showContext*hasWear);
      vec4 paint=texture2D(courtMarks,courtUV);
      land=mix(land,paint.rgb,paint.a*block*hasWear*showContext);
      diffuseColor.rgb=land;
    `).replace('#include <opaque_fragment>',`
      // The far apron fades into the existing directional sky, including at dusk.
      outgoingLight=reflectedLight.directDiffuse+reflectedLight.indirectDiffuse*(.38+.31*m.g)+
          reflectedLight.directSpecular*.20+reflectedLight.indirectSpecular*.06;
      float range=length(surveyPlan);
      diffuseColor.a=(1.-.42*smoothstep(180.,820.,range))*(1.-smoothstep(460.,1770.,range));
      #include <opaque_fragment>
    `);
  };
  const geometry=new THREE.PlaneGeometry(4900,4900);
  geometry.rotateX(-Math.PI/2);
  const mesh=new THREE.Mesh(geometry,mat);
  mesh.name='Nehru Street, forecourt and aerial survey';mesh.receiveShadow=true;mesh.renderOrder=-5;
  const satellite=loadImagery(ctx,survey,(key,texture,extent)=>{
    const local=key==='z18';
    uniforms[local?'surveyLocal':'surveyWide'].value=texture;
    uniforms[local?'localExtent':'wideExtent'].value=extent;
    uniforms[local?'hasLocal':'hasWide'].value=1;
    ctx.invalidate();
  });
  return {mesh,satellite,
    finish(){
      if(!uniforms.hasWear.value){
        uniforms.groundWear.value=makeWear();uniforms.courtMarks.value=courtWear(ctx);
        uniforms.hasWear.value=1;ctx.invalidate();
      }
    },
    setSatelliteVisible(v){uniforms.showSurvey.value=Number(!!v);ctx.invalidate();},
    setContextVisible(v){uniforms.showContext.value=Number(!!v);ctx.invalidate();}
  };
}
