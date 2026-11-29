import * as T from './three.js';
import fittedHeads from './heads-fitted.js';
import {mergeGeometries} from './geometry-utils.js';

// All dimensions are metres. The head faces local +Z and the two hand targets
// use the household's original articulated shoulder/elbow/wrist coordinates.
const v=(x,y,z)=>new T.Vector3(x,y,z);
const up=v(0,1,0);
const profiles={
  resident:{skin:0xa67554,hair:0x312b26,female:true,skirt:true,style:'bun',shape:1.02},
  lin:{skin:0xbd8e6e,hair:0x2d2928,female:true,skirt:false,style:'bun',shape:.98},
  amina:{skin:0xab7859,hair:0x302822,female:true,skirt:true,style:'braid',shape:1.04},
  ravi:{skin:0x936447,hair:0x302822,female:false,skirt:false,style:'wave',shape:.94},
  clara:{skin:0xbd9071,hair:0x49332a,female:true,skirt:true,style:'clip',shape:.96},
  passer:{skin:0xa7795b,hair:0x52473c,female:false,skirt:false,style:'part',shape:1.02}
};
function profile(rings,fold=0,n=32) {
  const pts=[],uv=[],idx=[];
  rings.forEach(([y,rx,rz,cz=0],j)=>{
    for(let i=0;i<=n;i++){
      const a=Math.PI*2*i/n;
      const ripple=1+fold*(Math.sin(9*a+y*3.8)+.37*Math.sin(15*a-y*8));
      pts.push(rx*Math.sin(a)*ripple,y,cz+rz*Math.cos(a)*ripple);
      uv.push(i/n,j/(rings.length-1));
      if(j && i){const q=j*(n+1)+i;idx.push(q-n-2,q-n-1,q,q-n-2,q,q-1);}
    }
  });
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pts,3));
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(idx);g.computeVertexNormals();return g;
}
function patch(points,indices) {
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(points.flat(),3));g.setIndex(indices);
  g.setAttribute('uv',new T.Float32BufferAttribute(points.flatMap(([x,y])=>[x,y]),2));g.computeVertexNormals();return g;
}
function tint(color,f){return new T.Color(color).multiplyScalar(f);}
export function makePerson(id,colors){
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
  const shirtPhoto=imageTexture('-shirt');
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
        vec3 dye=garment>1.5?lowerCloth:sampleCloth;
        diffuseColor.rgb=mix(diffuseColor.rgb,dye,clothingReady);
        diffuseColor.rgb*=1.+weave+broad;
      }
    `);
  };
  ownedM.push(baseMat);actor.userData.figure=id;actor.add(body);body.add(headPivot);headPivot.add(head);headPivot.position.set(0,1.389,-.004);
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
  const shell=(par,col,rs,fl=0)=>part(par,profile(rs,fl),col);
  const shirt=colors[0],lower=colors[1];
  // Front and back rise separately onto the shoulders. The collar closes
  // over the neck; it does not fill the neckline with stretched shirt pixels.
  const torso=profile([[.732,.156,.106,-.004],[.743,.160,.109,-.004],
    [.781,.150,.102,-.004],[.860,.130,.086,-.004],[.941,.137,.093],
    [1.026,.154,.102,.010],[1.096,.166,.108,.012],[1.146,.178,.099,.006],
    [1.183,.181,.086,-.001],[1.200,.171,.079,-.002],[1.215,.136,.069,-.005],
    [1.231,.093,.060,-.008],[1.243,.058,.047,-.012],[1.245,.046,.037,-.014]],.008,48);
  const torsoPos=torso.attributes.position;
  for(let i=0;i<torsoPos.count;i++){
    const x=torsoPos.getX(i),y=torsoPos.getY(i),z=torsoPos.getZ(i);
    const opening=T.MathUtils.smoothstep(y,1.170,1.245)*T.MathUtils.smoothstep(z,-.025,.026);
    torsoPos.setY(i,y-.030*opening*Math.exp(-x*x/.0016));
  }
  torso.computeVertexNormals();part(body,torso,shirt);
  // Each lapel follows the cloth surface; its front point sits on the chest.
  for(const side of [-1,1]){
    const coords=[[.002,1.212,.027],[.044,1.242,-.010],[.054,1.239,-.033],
      [.083,1.229,-.029],[.097,1.214,.030],[.071,1.183,.086],[.037,1.201,.058]];
    if(id==='amina'||id==='lin'){
      part(body,patch([[side*.001,1.214,.027],[side*.044,1.243,-.011],[side*.050,1.250,-.014],
        [side*.031,1.233,.024],[side*.002,1.222,.032]], [0,1,2,0,2,3,0,3,4]),shirt);
    }else{
      part(body,patch(coords.map(([x,y,z])=>[side*x,y,z]),[0,1,6,1,2,3,1,3,4,1,4,6,4,5,6]),shirt);
    }
  }
  // Low-relief front button band. Keep its plane at the front of each ring.
  const band=[],strips=[];
  for(const [y,z] of [[.75,.105],[.80,.098],[.86,.084],[.94,.095],[1.026,.114],[1.096,.122],[1.145,.107],[1.177,.090],[1.20,.057],[1.212,.031]]){
    band.push([-.008,y,z],[.008,y,z]);
    const j=band.length-2;if(j)strips.push(j-2,j-1,j+1,j-2,j+1,j);
  }
  part(body,patch(band,strips),shirt);
  for(const [y,z] of [[.790,.105],[.900,.092],[1.013,.114],[1.122,.118],[1.183,.081]]){
    oval(body,id==='resident'?0x816c49:0x8e846e,.002,y,z,.0048,.0048,.0022);
  }
  if(!p.skirt)shell(body,lower,[[.664,.132,.081],[.706,.143,.092],[.754,.14,.084]],.015);
  const legs=[],knees=[];
  for(const sign of [-1,1]){
    const leg=new T.Group();body.add(leg);leg.position.set(sign*.072,.80,sign*.011);legs.push(leg);
    const knee=new T.Group(),shin=new T.Group();
    leg.add(knee);knee.position.y=-.39;knee.add(shin);shin.position.y=.39;knees.push(knee);
    if(p.skirt){
      shell(leg,p.skin,[[-.418,.044,.047],[-.39,.045,.049],[-.27,.052,.049],[-.13,.061,.06]]);
      shell(shin,p.skin,[[-.736,.028,.031],[-.667,.031,.032],[-.53,.043,.046],[-.43,.044,.05],[-.378,.041,.043]]);
    }else{
      shell(leg,lower,[[-.419,.055,.060],[-.366,.057,.065,.007],[-.296,.061,.062],[-.155,.070,.075],[-.074,.061,.063]],.044);
      shell(shin,lower,[[-.739,.049,.045],[-.727,.055,.050],[-.65,.051,.052],[-.52,.051,.059],[-.402,.054,.058],[-.376,.052,.057]],.044);
      shell(shin,tint(lower,.80),[[-.738,.052,.046],[-.727,.056,.052],[-.722,.054,.051]],.030);
    }
    oval(shin,0x443a32,0,-.752,.022,.048,.036,.094);
    oval(shin,0x3e342e,0,-.77,.044,.047,.018,.096);
    oval(shin,0x594a3a,0,-.736,.014,.041,.028,.059);
  }
  if(p.skirt){
    shell(body,lower,[[id==='clara'?.43:.194,.178,.108],[id==='clara'?.447:.214,.178,.110],[.52,.161,.108],[.66,.153,.104],[.735,.144,.094],[.756,.136,.087]],.055);

  }
  if(id==='resident'){
    const ap=[],ind=[];
    for(const [y,r,d] of [[.43,.139,.125],[.46,.135,.127],[.63,.117,.124],[.72,.105,.126],[.815,.098,.115]]){
      for(let i=0;i<=12;i++){
        const nx=(i/12-.5)*2;ap.push([nx*r,y,d*(1-.41*nx*nx)+.003*Math.cos(nx*12)]);
        const a=ap.length-1;if(a>=14 && i)ind.push(a-14,a-13,a,a-14,a,a-1);
      }
    }
    part(body,patch(ap,ind),0xa3987e);
  }
  const skin=p.skin;
  const faceGeometry=new T.BufferGeometry();
  const fitted=fittedHeads[id];
  function unpack(encoded,TypedArray){
    const raw=Uint8Array.from(atob(encoded),c=>c.charCodeAt(0));
    return new TypedArray(raw.buffer);
  }
  const vertices=Float32Array.from(unpack(fitted.p,Int16Array),n=>n/100000);
  faceGeometry.setAttribute('position',new T.BufferAttribute(vertices,3));
  faceGeometry.setAttribute('uv',new T.Float32BufferAttribute(Float32Array.from(unpack(fitted.uv,Uint16Array),n=>n/65535),2));
  faceGeometry.setAttribute('frontUV',new T.Float32BufferAttribute(Float32Array.from(unpack(fitted.front,Uint16Array),n=>n/65535),2));
  faceGeometry.setAttribute('frontWeight',new T.Float32BufferAttribute(Float32Array.from(unpack(fitted.blend,Uint8Array),n=>n/255),1));
  faceGeometry.setIndex(new T.BufferAttribute(unpack(fitted.i,Uint16Array),1));
  faceGeometry.computeVertexNormals();
  // The six generated portraits include bare skin below the chin. Project
  // that strip across both the turning neck and the fixed collar opening.
  // Measurements are the projected centre and local height of landmark 152.
  const chinBySubject={
    resident:[.5333,.8649,-.1070], lin:[.5326,.8690,-.1086],
    amina:[.5364,.8723,-.1025], ravi:[.5402,.8641,-.1025],
    clara:[.5315,.8648,-.1043], passer:[.5501,.8682,-.1089]
  };
  const [chinU,chinV,chinHeight]=chinBySubject[id];
  function registerThroat(geometry){
    const pos=geometry.getAttribute('position'),coords=[],weights=[];
    for(let i=0;i<pos.count;i++){
      const x=pos.getX(i),y=pos.getY(i);
      const depth=T.MathUtils.clamp((chinHeight-y)/.083,0,1);
      const halfWidth=T.MathUtils.lerp(.137,.107,depth);
      const offset=T.MathUtils.clamp(x/.050,-1,1)*halfWidth;
      coords.push(chinU+offset,1-T.MathUtils.lerp(chinV+.001,.986,depth));
      weights.push(T.MathUtils.smoothstep(chinHeight-y,-.002,.020));
    }
    geometry.setAttribute('throatUV',new T.Float32BufferAttribute(coords,2));
    geometry.setAttribute('throatWeight',new T.Float32BufferAttribute(weights,1));
  }
  registerThroat(faceGeometry);
  const map=imageTexture('-wrap');
  let expressionMap=imageTexture('-expression-wrap');
  const frontMap=imageTexture('');
  let frontActive=imageTexture('-front-expression');
  const frontAvailable={value:0};
  const expressionWeight={value:0};
  const faceMat=new T.MeshStandardMaterial({color:map?0xffffff:skin,map:map||null,roughness:.89});
  if(expressionMap){
    faceMat.onBeforeCompile=shader=>{
      shader.vertexShader='attribute vec2 frontUV;attribute float frontWeight;varying vec2 faceUV;varying float faceWeight;attribute vec2 throatUV;attribute float throatWeight;varying vec2 neckUV;varying float neckWeight;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n neckUV=throatUV;neckWeight=throatWeight;faceUV=frontUV;faceWeight=frontWeight;');
      shader.uniforms.frontMap={value:frontMap};
      shader.uniforms.frontActive={value:frontActive};
      shader.uniforms.frontAvailable=frontAvailable;
      shader.uniforms.expressionWeight=expressionWeight;
      shader.uniforms.expressionMap={value:expressionMap};
      shader.fragmentShader='uniform sampler2D frontMap;uniform sampler2D frontActive;uniform float frontAvailable;varying vec2 faceUV;varying float faceWeight;uniform sampler2D expressionMap;\nuniform float expressionWeight;\nvarying vec2 neckUV;varying float neckWeight;\n'+shader.fragmentShader.replace('#include <map_fragment>',`
        vec4 neutralPortrait=texture2D(map,vMapUv);
        vec4 activePortrait=texture2D(expressionMap,vMapUv);
        vec4 pigment=mix(neutralPortrait,activePortrait,expressionWeight);
        vec4 facial=mix(texture2D(frontMap,faceUV),texture2D(frontActive,faceUV),expressionWeight);
        pigment=mix(pigment,facial,faceWeight*frontAvailable);
        vec3 throat=texture2D(frontMap,neckUV).rgb;
        pigment.rgb=mix(pigment.rgb,throat,neckWeight*frontAvailable);
        diffuseColor*=pigment;
      `).replace('#include <lights_fragment_end>','#include <lights_fragment_end>\n reflectedLight.indirectDiffuse+=.18*diffuseColor.rgb;');
    };
  }
  const mask=new T.Mesh(faceGeometry,faceMat);mask.name=id+'_portrait';mask.userData.portrait=id;mask.castShadow=true;mask.receiveShadow=true;head.add(mask);
  ownedG.push(faceGeometry);ownedM.push(faceMat);
  // This insert stays inside the garment as the head turns. Use the same
  // portrait and material across the join, including the room's bounce light.
  const collarSkin=profile([[1.175,.067,.055,-.009],[1.193,.060,.048,-.012],
    [1.207,.051,.040,-.014],[1.222,.046,.036,-.014],[1.238,.043,.034,-.014]]);
  collarSkin.translate(0,-headPivot.position.y,-headPivot.position.z);
  const collarCount=collarSkin.getAttribute('position').count;
  collarSkin.setAttribute('frontUV',new T.Float32BufferAttribute(new Float32Array(collarCount*2),2));
  collarSkin.setAttribute('frontWeight',new T.Float32BufferAttribute(new Float32Array(collarCount),1));
  registerThroat(collarSkin);
  const neckline=new T.Mesh(collarSkin,faceMat);
  neckline.position.copy(headPivot.position);neckline.userData.portrait=id;
  neckline.name=id+'_neckline';neckline.castShadow=true;neckline.receiveShadow=true;
  body.add(neckline);ownedG.push(collarSkin);
  if(p.style==='bun' || p.style==='braid'){
    oval(head,p.hair,0,-.003,-.098,.053,.045,.043);
    for(let i=0;i<3&&p.style==='braid';i++)oval(head,p.hair,(i%2-.5)*.009,-.048-i*.03,-.09,.027-i*.004,.028,.023);
  }
  if(p.style==='clip')oval(head,p.hair,0,-.057,-.084,.064,.067,.031);
  const limbs=[-1,1].map(sign=>{
    const upper=new T.Group(),fore=new T.Group(),hand=new T.Group();body.add(upper,fore,hand);
    // The sleeve cap is closed and inserted into the shoulder; the hem
    // overlaps bare upper arm, which carries through the hinged elbow.
    shell(upper,shirt,[[-.219,.001,.001],[-.207,.019,.017],[-.170,.037,.035],
      [-.097,.050,.049],[.006,.058,.056],[.143,.059,.059],[.33,.055,.057],
      [.56,.050,.052],[.713,.047,.047],[.748,.047,.048],[.758,.043,.044]],.012);
    shell(upper,p.skin,[[.69,.035,.036],[.76,.041,.039],[.84,.040,.038],
      [.94,.037,.035],[1.00,.034,.031],[1.045,.026,.026],[1.07,.016,.019]]);
    shell(fore,p.skin,[[-.077,.025,.026],[-.035,.032,.029],[.03,.035,.034],[.13,.037,.035],[.30,.039,.035],[.56,.033,.03],[.83,.023,.023],[1.03,.019,.022]],.005);
    oval(hand,p.skin,0,0,0,.026,.030,.018);
    for(let i=0;i<4;i++)oval(hand,p.skin,(i-1.5)*.012,-.026-(i===1?.006:0),.008,.0066,.022-i*.001,.008,[.28,0,(1.5-i)*.065]);
    oval(hand,p.skin,-sign*.022,-.006,.012,.009,.023,.01,[.18,0,-sign*.55]);
    return {sign,upper,fore,hand};
  });
  for(const [par,geos] of lines){
    const g=mergeGeometries(geos);geos.forEach(q=>q.dispose());
    const mesh=new T.Mesh(g,baseMat);mesh.castShadow=true;mesh.receiveShadow=true;par.add(mesh);ownedG.push(g);
  }
  const diff=new T.Vector3();
  function aim(part,a,b){diff.subVectors(b,a);const length=diff.length();part.position.copy(a);part.scale.y=length;part.quaternion.setFromUnitVectors(up,diff.multiplyScalar(1/(length||1)));}
  function arm(index,elbow,wrist){
    const limb=limbs[index];aim(limb.upper,v(limb.sign*.152,1.170,.002),elbow);aim(limb.fore,elbow,wrist);
    limb.hand.position.copy(wrist);limb.hand.rotation.set(-.18,limb.sign*.19,limb.sign*.12);
  }
  arm(0,v(-.17,.99,.02),v(-.15,.81,.08));arm(1,v(.17,.99,.02),v(.15,.81,.08));
  // A separate cranium pivot allows facial tension to accompany the chore
  // without overwriting the actor's line of sight or the current hand pose.
  function expression(strength){
    const weight=T.MathUtils.clamp(Number.isFinite(strength)?strength:0,0,1);
    expressionWeight.value=weight;mask.userData.expression=weight;
    head.rotation.z=(id==='lin'||id==='clara'?-1:1)*weight*.038;
    head.rotation.x=weight*(id==='resident'||id==='ravi'?.048:-.036);
  }
  actor.visible=loads.length===0;
  const ready=Promise.all(loads).then(()=>{
    clothingReady.value=loaded.has('-shirt')?1:0;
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
  return {actor,body,ready,head:headPivot,arm,expression,legs(phase,amplitude=.18){legs.forEach((leg,i)=>{
      const step=phase+i*Math.PI;
      const bend=Math.max(0,Math.cos(step))*amplitude*1.65;
      leg.rotation.x=Math.sin(step)*amplitude-bend*.5;
      knees[i].rotation.x=bend;
    });},
    dispose(){ownedG.forEach(g=>g.dispose());ownedM.forEach(m=>m.dispose());ownedTextures.forEach(tex=>tex.dispose());}};
}
