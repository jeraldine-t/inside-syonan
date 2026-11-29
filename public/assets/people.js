import * as T from './three.js';
import anatomicalCast from './anatomical-cast.js';
import {mergeGeometries} from './geometry-utils.js';
import {fitBody} from './cast-skin.js';

// All dimensions are metres. The head faces local +Z and the two hand targets
// use the household's original articulated shoulder/elbow/wrist coordinates.
const v=(x,y,z)=>new T.Vector3(x,y,z);
const profiles={
  resident:{skin:0xa67554,hair:0x312b26,female:true,skirt:true,style:'bun',shape:1.02},
  lin:{skin:0xbd8e6e,hair:0x2d2928,female:true,skirt:false,style:'bun',shape:.98},
  amina:{skin:0xab7859,hair:0x302822,female:true,skirt:true,style:'braid',shape:1.04},
  ravi:{skin:0x936447,hair:0x302822,female:false,skirt:false,style:'wave',shape:.94},
  clara:{skin:0xbd9071,hair:0x49332a,female:true,skirt:true,style:'clip',shape:.96},
  passer:{skin:0xa7795b,hair:0x52473c,female:false,skirt:false,style:'part',shape:1.02}
};
export function makePerson(id,colors,{plainUniform=false,child=false}={}){
  // Measured scale of movement is shared with the foot plant; the differences
  // are postural rather than changing speed or putting feet off the path.
  const carriage=child?{lean:.058,roll:.051,swing:1.17}:plainUniform?{lean:.017,roll:.022,swing:.74}:({
    resident:{lean:.031,roll:.032,swing:.84}, lin:{lean:.027,roll:.033,swing:.83},
    amina:{lean:.040,roll:.042,swing:.93}, ravi:{lean:.047,roll:.035,swing:1.02},
    clara:{lean:.023,roll:.043,swing:.85}, passer:{lean:.035,roll:.040,swing:1}
  })[id];
  const p=profiles[id],actor=new T.Group(),body=new T.Group(),headPivot=new T.Group(),head=new T.Group();
  const ownedG=[],ownedM=[],ownedTextures=[];
  const baseMat=new T.MeshStandardMaterial({color:0xffffff,vertexColors:true,roughness:.83,side:T.DoubleSide});
  // A low-contrast weave and broad worn areas are evaluated in local cloth
  // space. Screen derivatives fade the thread pattern before it can shimmer.
  const clothingReady={value:0};
  const loads=[];
  const loaded=new Set();
  function imageTexture(suffix){
    if(typeof document==='undefined')return null;
    let finish;
    loads.push(new Promise(resolve=>{finish=resolve;}));
    const texture=new T.TextureLoader().load(new URL('./faces/'+id+suffix+'.jpg',import.meta.url).href,
      ()=>{loaded.add(suffix);finish();},undefined,()=>finish());
    texture.colorSpace=T.SRGBColorSpace;texture.anisotropy=2;ownedTextures.push(texture);
    return texture;
  }
  const shirtPhoto=plainUniform?null:imageTexture('-shirt');
  baseMat.onBeforeCompile=shader=>{
    shader.uniforms.shirtPhoto={value:shirtPhoto};shader.uniforms.clothingReady=clothingReady;
    shader.vertexShader='attribute float isCloth; attribute vec2 tailorUV; varying float garment; varying vec3 clothPoint; varying vec2 photoUV;\n'+shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\n garment=isCloth; clothPoint=position;photoUV=tailorUV;');
    shader.fragmentShader='uniform sampler2D shirtPhoto; uniform float clothingReady; varying float garment; varying vec3 clothPoint; varying vec2 photoUV;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      vec2 threads=vec2(clothPoint.x+clothPoint.z,clothPoint.y)*2200.;
      vec2 aa=1.-smoothstep(vec2(.9),vec2(3.1),fwidth(threads));
      float weave=.02*dot(sin(threads)*aa,vec2(.7,.3));
      float broad=.022*sin(clothPoint.y*45.+7.*sin(clothPoint.x*29.))+ .013*sin(clothPoint.z*91.+clothPoint.x*19.);
      if(garment>.5){
        vec3 sampleCloth=texture2D(shirtPhoto,photoUV).rgb;
        // Sampling a small unadorned area for leg/skirt fabric keeps the
        // photographic cloth relief while preserving its separate dye.
        float luma=dot(sampleCloth,vec3(.30,.59,.11));
        vec3 lowerCloth=diffuseColor.rgb*(.63+1.03*sqrt(max(.005,luma)));
        vec3 dye=garment>1.5?lowerCloth:mix(sampleCloth,diffuseColor.rgb*(.67+1.09*sqrt(max(.005,luma))),.62);
        diffuseColor.rgb=mix(diffuseColor.rgb,dye,clothingReady);
        diffuseColor.rgb*=1.+weave+broad;
      }
    `);
  };
  ownedM.push(baseMat);actor.userData.figure=id;actor.userData.plainUniform=plainUniform;actor.add(body);body.add(headPivot);headPivot.add(head);headPivot.position.set(0,1.389,-.004);
  if(child)head.scale.setScalar(1.06);
  const lines=new Map();
  function part(parent,geometry,color,pos=[0,0,0],scale=[1,1,1],rot=[0,0,0]){
    const mesh=new T.Mesh(geometry);mesh.position.fromArray(pos);mesh.scale.fromArray(scale);mesh.rotation.set(...rot);mesh.updateMatrix();
    let g=geometry.index?geometry.toNonIndexed():geometry.clone();geometry.dispose();g.applyMatrix4(mesh.matrix);
    // Position-dependent variation preserves the seam and fold relief in diffuse light.
    const c=new T.Color(color), col=[],pts=g.attributes.position;
    for(let i=0;i<pts.count;i++){
      const shade=.97+.025*Math.sin(pts.getY(i)*115+pts.getX(i)*19);
      col.push(c.r*shade,c.g*shade,c.b*shade);
    }
    g.setAttribute('color',new T.Float32BufferAttribute(col,3));
    const zone=color===colors[0]?1:(color===colors[1]||color===0xa3987e)?2:0;
    const coords=[];
    for(let i=0;i<pts.count;i++){
      const x=pts.getX(i),y=pts.getY(i),z=pts.getZ(i);
      const apron=color===0xa3987e;
      const swatchU=.27+.089*Math.sin(x*14.+z*9.);
      const swatchV=.28+.12*Math.cos(y*4.4+x*6.);
      if(zone===1){
        // The photograph contains a collar, sleeves and a button placket. Only
        // use its uninterrupted cloth here; the tailoring is actual geometry.
        // Sides and sleeves have their own cut so the weave stays at scale.
        const sleeve=parent!==body;
        const u=.315+(sleeve?.70*x+.23*z:.38*x+.21*z);
        const vv=sleeve?.16+.26*y:.17+.56*(y-.735);
        coords.push(u,T.MathUtils.clamp(vv,.12,.50));
      }else{
        coords.push(swatchU,swatchV+(apron?.10:0));
      }
    }
    g.setAttribute('isCloth',new T.Float32BufferAttribute(new Float32Array(pts.count).fill(zone),1));
    g.setAttribute('tailorUV',new T.Float32BufferAttribute(coords,2));
    if(!lines.has(parent))lines.set(parent,[]);lines.get(parent).push(g);
  }
  const oval=(par,col,x,y,z,rx,ry,rz,rot=[0,0,0])=>part(par,new T.SphereGeometry(1,12,9),col,[x,y,z],[rx,ry,rz],rot);
  // The body is one rigged model, not hinged visible primitives. These
  // empty anchors still support existing accessory and animation contracts.
  const legs=[-1,1].map((sign,index)=>{
    const shoe=new T.Group();
    shoe.name='shoe-'+sign;body.add(shoe);
    return {sign,hip:sign*.075,shoe,index};
  });
  const skinned=fitBody(body,baseMat,id,colors,p.skin,{child,plainUniform});
  const skin=p.skin;
  const faceGeometry=new T.BufferGeometry();
  const fitted=anatomicalCast[child?id+'-child':id]||anatomicalCast[id];
  actor.userData.anatomicalMesh=true;
  function unpack(encoded,TypedArray){
    const raw=Uint8Array.from(atob(encoded),c=>c.charCodeAt(0));
    return new TypedArray(raw.buffer);
  }
  const vertices=Float32Array.from(unpack(fitted.p,Int16Array),n=>n/100000);
  faceGeometry.setAttribute('position',new T.BufferAttribute(vertices,3));
  faceGeometry.setAttribute('uv',new T.Float32BufferAttribute(Float32Array.from(unpack(fitted.uv,Uint16Array),n=>n*1.5/65535),2));
  faceGeometry.setAttribute('frontUV',new T.Float32BufferAttribute(Float32Array.from(unpack(fitted.front,Uint16Array),n=>n/65535),2));
  faceGeometry.setAttribute('frontWeight',new T.Float32BufferAttribute(Float32Array.from(unpack(fitted.blend,Uint8Array),n=>n/255),1));
  faceGeometry.setIndex(new T.BufferAttribute(unpack(fitted.i,Uint16Array),1));
  faceGeometry.computeVertexNormals();
  // Front and profile share the atlas at the jaw. Front-image neck
  // sampling is restricted to the area below the chin and forward of
  // the throat; it must never paint a polygon onto the cheek or ear.
  const chinBySubject={
    resident:[.5333,.8649,-.1070], lin:[.5326,.8690,-.1086],
    amina:[.5364,.8723,-.1025], ravi:[.5402,.8641,-.1025],
    clara:[.5315,.8648,-.1043], passer:[.5501,.8682,-.1089]
  };
  const [chinU,chinV,chinHeight]=chinBySubject[id];
  function registerThroat(geometry){
    const pos=geometry.getAttribute('position'),coords=[],weights=[];
    for(let i=0;i<pos.count;i++){
      const x=pos.getX(i),y=pos.getY(i),z=pos.getZ(i);
      const depth=T.MathUtils.clamp((chinHeight-y-.006)/.077,0,1);
      const offset=.092*T.MathUtils.clamp(x/.055,-1,1);
      coords.push(chinU+offset,1-T.MathUtils.lerp(chinV+.009,.961,depth));
      const below=T.MathUtils.smoothstep(-.113-y,0,.030);
      const front=T.MathUtils.smoothstep(z,.008,.032)*(1-T.MathUtils.smoothstep(Math.abs(x),.024,.051));
      weights.push(.64*below*front);
    }
    geometry.setAttribute('throatUV',new T.Float32BufferAttribute(coords,2));
    geometry.setAttribute('throatWeight',new T.Float32BufferAttribute(weights,1));
  }
  registerThroat(faceGeometry);
  const map=imageTexture('-wrap');
  if(map)map.wrapS=T.RepeatWrapping;
  let expressionMap=imageTexture('-expression-wrap');
  if(expressionMap)expressionMap.wrapS=T.RepeatWrapping;
  const frontMap=imageTexture('');
  let frontActive=imageTexture('-front-expression');
  const frontAvailable={value:0};
  const expressionWeight={value:0};
  const faceMat=new T.MeshStandardMaterial({color:map?0xffffff:skin,map:map||null,roughness:.89});
  if(expressionMap){
    faceMat.onBeforeCompile=shader=>{
      shader.vertexShader='attribute vec2 frontUV;attribute float frontWeight;varying vec2 faceUV;varying float faceWeight;attribute vec2 throatUV;attribute float throatWeight;varying vec2 neckUV;varying float neckWeight;varying float lowerNeck;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n neckUV=throatUV;neckWeight=throatWeight;lowerNeck=1.-smoothstep(-.170,-.124,position.y);faceUV=frontUV;faceWeight=frontWeight;');
      shader.uniforms.frontMap={value:frontMap};
      shader.uniforms.neckPigment={value:new T.Color(p.skin)};
      shader.uniforms.frontActive={value:frontActive};
      shader.uniforms.frontAvailable=frontAvailable;
      shader.uniforms.expressionWeight=expressionWeight;
      shader.uniforms.expressionMap={value:expressionMap};
      shader.fragmentShader='uniform sampler2D frontMap;uniform sampler2D frontActive;uniform vec3 neckPigment;uniform float frontAvailable;varying vec2 faceUV;varying float faceWeight;uniform sampler2D expressionMap;\nuniform float expressionWeight;\nvarying vec2 neckUV;varying float neckWeight;varying float lowerNeck;\n'+shader.fragmentShader.replace('#include <map_fragment>',`
        vec4 neutralPortrait=texture2D(map,vMapUv);
        vec4 activePortrait=texture2D(expressionMap,vMapUv);
        vec4 pigment=mix(neutralPortrait,activePortrait,expressionWeight);
        vec4 facial=mix(texture2D(frontMap,faceUV),texture2D(frontActive,faceUV),expressionWeight);
        pigment=mix(pigment,facial,faceWeight*frontAvailable);
        vec3 throat=texture2D(frontMap,neckUV).rgb;
        pigment.rgb=mix(pigment.rgb,throat,neckWeight*frontAvailable);
        pigment.rgb=mix(pigment.rgb,neckPigment,(.40+.60*neckWeight)*lowerNeck);
        diffuseColor*=pigment;
      `).replace('#include <lights_fragment_end>','#include <lights_fragment_end>\n reflectedLight.indirectDiffuse+=.18*diffuseColor.rgb;');
    };
  }
  const mask=new T.Mesh(faceGeometry,faceMat);mask.name=id+'_portrait';mask.userData.portrait=id;mask.userData.neckPigment=new T.Color(p.skin).toArray();mask.castShadow=true;mask.receiveShadow=true;head.add(mask);
  ownedG.push(faceGeometry);ownedM.push(faceMat);
  // The ears are part of the Blender mesh, not separate overlapping solids.
  if(p.style==='bun' || p.style==='braid'){
    oval(head,p.hair,0,-.003,-.083,.046,.041,.034);
    for(let i=0;i<7&&p.style==='braid';i++)oval(head,p.hair,(i%2-.5)*.012,-.029-i*.015,-.099+i*.003,.022-i*.0013,.017,.018-i*.0011,[.1,0,(i%2?-.28:.28)]);
  }
  if(p.style==='clip')oval(head,p.hair,0,-.057,-.084,.064,.067,.031);
  for(const [par,geos] of lines){
    const g=mergeGeometries(geos);geos.forEach(q=>q.dispose());
    const mesh=new T.Mesh(g,baseMat);mesh.castShadow=true;mesh.receiveShadow=true;par.add(mesh);ownedG.push(g);
  }
  function arm(index,elbow,wrist){
    const sign=index?1:-1;
    skinned.arm(index,v(sign*.152,1.170,.002),elbow,wrist);
  }
  arm(0,v(-.17,.99,.02),v(-.15,.81,.08));arm(1,v(.17,.99,.02),v(.15,.81,.08));
  const gaitHip=v(0,0,0), gaitKnee=v(0,0,0), gaitAnkle=v(0,0,0), gaitVector=v(0,0,0);
  const clamp=T.MathUtils.clamp;
  let gaitLean=0;
  function plantLeg(leg,forward,lift,roll,shift,bob){
    gaitHip.set(leg.hip,.79,.006);
    gaitAnkle.set(leg.hip*1.10-shift,.061+lift-bob,forward);
    gaitVector.subVectors(gaitAnkle,gaitHip);
    const L=Math.min(.766,gaitVector.length()), D=.391, C=.376;
    gaitVector.normalize();const along=(D*D-C*C+L*L)/(2*L);
    const flex=Math.sqrt(Math.max(0,D*D-along*along));
    gaitKnee.copy(gaitHip).addScaledVector(gaitVector,along);
    gaitKnee.y+=gaitVector.z*flex;gaitKnee.z-=gaitVector.y*flex;
    leg.shoe.position.copy(gaitAnkle);leg.shoe.rotation.set(roll,leg.sign*.073,-leg.sign*.022);
    skinned.leg(leg.index,gaitHip,gaitKnee,gaitAnkle,leg.shoe);
  }
  function legsPose(phase=0,amount=0,stride=.72){
    const amount01=clamp(amount,0,1), stance=.60;
    const wave=phase*Math.PI*2;
    const shift=.027*Math.sin(wave)*amount01;
    const bob=.017*(.35-.65*Math.cos(wave*2))*amount01;
    body.position.set(shift,bob,-.012*amount01);
    body.rotation.set(carriage.lean*amount01,.085*Math.cos(wave)*amount01,-carriage.roll*Math.sin(wave)*amount01);
    gaitLean=amount01;
    for(let i=0;i<2;i++){
      const leg=legs[i], u=((phase+i*.5)%1+1)%1;
      const swing=clamp((u-stance)/(1-stance),0,1);
      const swingEase=swing*swing*(3-2*swing);
      const reach=stance*stride;
      // Symmetric reach and constant stance speed cancel root motion.
      const offset=u<stance?reach*(.5-u/stance):reach*(-.5+swingEase);
      const height=.119*Math.pow(Math.sin(Math.PI*swing),1.55);
      const toe=u<stance?-.22*Math.max(0,(u-.43)/.17):.31*Math.sin(Math.PI*swing*1.65);
      plantLeg(leg,offset*amount01,height*amount01,toe*amount01,shift,bob);
    }
  }
  function walk(phase,amount=1,stride=.72){
    legsPose(phase,amount,stride);
    for(let i=0;i<2;i++){
      const side=i?1:-1, swing=Math.cos(Math.PI*2*(phase+i*.5))*gaitLean*carriage.swing;
      arm(i,v(side*.169,.969,-.090*swing),v(side*.160,.791+.014*Math.max(0,-swing),-.164*swing+.041));
    }
  }
  function hop(jump,phase,settled=false){
    const landing=settled?0:Math.sin(phase*Math.PI*2)*.022;
    body.position.set(-.024*jump,0,-.012*jump);
    body.rotation.set(.088-.19*jump,landing,.095*jump);
    plantLeg(legs[0],.12*jump,.026*jump,.16*jump,0,0);
    plantLeg(legs[1],-.22*jump,.28*jump,-.31*jump,0,0);
  }
  function crouch(amount,sway=0){
    const lower=-.27*clamp(amount,0,1);
    body.position.set(.010*sway,lower,0);
    body.rotation.set(.13+.07*amount,0,.027*sway);
    plantLeg(legs[0],.062,0,.022,0,lower);
    plantLeg(legs[1],.086,0,-.025,0,lower);
    arm(0,v(-.205,.956,.088),v(-.13,.782,.241));
    arm(1,v(.203,.950,.097),v(.135,.779,.245));
  }
  legsPose();
  // Deform the anatomical mesh rather than swapping the rendered face; the
  // registered portrait follows the face, eyelids and mouth across the cue.
  const baseFace=vertices.slice();
  const eyeSpecs=fitted.eyes.map(([x,y,z])=>({x,y,w:.019,z}));
  const mouthY=-.060;
  const signals=[];
  for(let i=0;i<baseFace.length/3;i++){
    const j=i*3,x=baseFace[j],y=baseFace[j+1],z=baseFace[j+2];
    let eye=null;
    for(const spot of eyeSpecs){
      const sx=(x-spot.x)/spot.w, sy=(y-spot.y)/.010;
      const k=Math.max(0,1-sx*sx)*Math.exp(-Math.pow(sy,4));
      if(k>.002&&z>spot.z+.003)eye={center:spot.y,k};
    }
    const brow=Math.exp(-Math.pow((y-eyeSpecs[0].y-.018)/.013,2))*Math.exp(-Math.pow((Math.abs(x)-.029)/.022,2));
    const lips=Math.exp(-Math.pow((y-mouthY)/.018,2))*Math.exp(-Math.pow(x/.045,4));
    if(z>.057&&(eye||brow>.012||lips>.012))signals.push({j,x,y,z,eye,brow,lips});
  }
  let lastBlink=-1,lastFear=-1, clockBias=Object.keys(profiles).indexOf(id)*.83;
  function faceMotion(time,fear=0){
    fear=clamp(fear,0,1);
    const stamp=((time+clockBias)%4.73+4.73)%4.73;
    const blink=Math.max(0,1-Math.abs(stamp-.23)/.103)**1.45;
    if(Math.abs(lastBlink-blink)<.012&&Math.abs(lastFear-fear)<.015)return;
    lastBlink=blink;lastFear=fear;
    for(const {j,x,y,z,eye,brow,lips} of signals){
      const close=eye?eye.k*(blink*.92-(1-blink)*fear*.36):0;
      vertices[j]=x*(1-lips*.055*fear);
      vertices[j+1]=y-(y-(eye?.center??y))*close+.0034*brow*fear-.0032*lips*fear*Math.max(0,1-Math.abs(x)/.038);
      vertices[j+2]=z+.0016*lips*fear;
    }
    faceGeometry.getAttribute('position').needsUpdate=true;
    // Normals are the original soft anatomical normals; differences here
    // are a few millimetres and avoiding normal recalculation prevents flicker.
  }
  function expression(strength){
    const weight=clamp(Number.isFinite(strength)?strength:0,0,1);
    expressionWeight.value=weight*.24;mask.userData.expression=weight;
    head.rotation.z=(id==='lin'||id==='clara'?-1:1)*weight*.038;
    head.rotation.x=weight*(id==='resident'||id==='ravi'?.048:-.036);
  }
  actor.visible=loads.length===0;
  const ready=Promise.all(loads).then(()=>{
    clothingReady.value=!plainUniform&&loaded.has('-shirt')?1:0;
    frontAvailable.value=loaded.has('')?1:0;
    if(!loaded.has('-front-expression'))frontActive=frontMap;
    if(map&&!loaded.has('-wrap')){
      faceMat.map=null;faceMat.color.setHex(skin);
      faceMat.onBeforeCompile=()=>{};faceMat.needsUpdate=true;
    }else if(!loaded.has('-expression-wrap')){
      expressionMap=map;
    }
    actor.visible=true;
  });
  return {actor,body,ready,head:headPivot,arm,expression,walk,hop,crouch,faceMotion,
    dispose(){skinned.dispose();ownedG.forEach(g=>g.dispose());ownedM.forEach(m=>m.dispose());ownedTextures.forEach(tex=>tex.dispose());}};
}
