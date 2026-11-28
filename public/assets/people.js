import * as T from './three.js';
import headSculpt from './head-blender.js';
import headFits from './head-blends.js';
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
      if(zone===1 && parent===body){
        // Roll the shirt around the side seam; the front is projected from
        // collar to hem so buttons, print and creases remain continuous.
        // Each row keeps its own cloth height around both shoulders. Sweeping
        // V into a mid-shirt swatch here would fold the photographed collar
        // back into the shoulder blades.
        const front=T.MathUtils.smoothstep(z,-.04,.027);
        const frontU=T.MathUtils.clamp(.5+x/.402,.065,.935);
        const flankU=x<0?.18:.82;
        const height=T.MathUtils.clamp((y-.736)/.508,.025,.994);
        coords.push(T.MathUtils.lerp(flankU,frontU,front),height-(1-front)*.07);
      }else if(zone===1){
        coords.push(.29+.10*Math.sin(x*14.+z*17.),.63-.38*y);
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
  const shirt=colors[0],lower=colors[1],seam=tint(shirt,.67),trim=tint(shirt,1.22);
  const chest=p.shape;
  shell(body,shirt,[[.732,.155,.108,-.003],[.746,.159,.111],[.777,.151,.105],[.864,.125,.086,-.005],[.92,.128,.083],[1.015,.144,.101,.01],[1.091,.16,.106,.014],[1.17,.182,.092],[1.205,.166,.084],[1.235,.118,.063],[1.247,.057,.052],[1.246,.034,.031,-.005]],.021);
  // Keep the garment silhouette simple. Fine collar edges, buttonholes,
  // stitching and folds come from the original garment image on the cloth.
  for(const sign of [-1,1])oval(body,shirt,sign*.142,1.167,.002,.052,.053,.057);
  if(!p.skirt)shell(body,lower,[[.664,.132,.081],[.706,.143,.092],[.754,.14,.084]],.015);
  const legs=[];
  for(const sign of [-1,1]){
    const leg=new T.Group();body.add(leg);leg.position.set(sign*.072,.80,sign*.011);legs.push(leg);
    if(p.skirt){
      shell(leg,p.skin,[[-.736,.028,.031],[-.667,.031,.032],[-.53,.043,.046],[-.43,.044,.05],[-.351,.042,.042],[-.27,.052,.049],[-.13,.061,.06]]);
    }else{
      shell(leg,lower,[[-.739,.049,.045],[-.727,.055,.050],[-.65,.051,.052],[-.52,.051,.059],[-.412,.054,.058],[-.366,.057,.065,.007],[-.296,.061,.062],[-.155,.070,.075],[-.106,.068,.073],[-.074,.061,.063]],.044);
      shell(leg,tint(lower,.80),[[-.738,.052,.046],[-.727,.056,.052],[-.722,.054,.051]],.030);
    }
    oval(leg,0x443a32,0,-.752,.022,.048,.036,.094);
    oval(leg,0x3e342e,0,-.77,.044,.047,.018,.096);
    oval(leg,0x594a3a,0,-.736,.014,.041,.028,.059);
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
  const vertices=new Float32Array(headSculpt.position);
  const deltas=atob(headFits[id]);
  const bytes=Uint8Array.from(deltas,c=>c.charCodeAt(0));
  const fit=new DataView(bytes.buffer);
  for(let vertex=0;vertex<vertices.length/3;vertex++){
    vertices[vertex*3]+=fit.getInt16(vertex*4,true)/100000;
    vertices[vertex*3+2]+=fit.getInt16(vertex*4+2,true)/100000;
  }
  faceGeometry.setAttribute('position',new T.BufferAttribute(vertices,3));
  faceGeometry.setAttribute('uv',new T.Float32BufferAttribute(headSculpt.uv,2));
  faceGeometry.setIndex(headSculpt.index);
  faceGeometry.computeVertexNormals();
  const map=imageTexture('-wrap');
  let expressionMap=imageTexture('-expression-wrap');
  const expressionWeight={value:0};
  const faceMat=new T.MeshStandardMaterial({color:map?0xffffff:skin,map:map||null,roughness:.89});
  if(expressionMap){
    faceMat.onBeforeCompile=shader=>{
      shader.vertexShader='varying float headY;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n headY=position.y;');
      shader.uniforms.expressionWeight=expressionWeight;
      shader.uniforms.expressionMap={value:expressionMap};
      shader.fragmentShader='uniform sampler2D expressionMap;\nuniform float expressionWeight;\nvarying float headY;\n'+shader.fragmentShader.replace('#include <map_fragment>',`
        vec4 neutralPortrait=texture2D(map,vMapUv);
        vec4 activePortrait=texture2D(expressionMap,vMapUv);
        vec4 pigment=mix(neutralPortrait,activePortrait,expressionWeight);
        // Extend each subject's lateral cheek pigment down the continuous
        // neck. Leave the photographed chin intact above the jaw.
        float side=sin((vMapUv.x-.5)*6.283185);
        vec3 leftTone=texture2D(map,vec2(.28,.38+.016*side)).rgb;
        vec3 rightTone=texture2D(map,vec2(.72,.38+.016*side)).rgb;
        vec3 complexion=mix(leftTone,rightTone,smoothstep(-.9,.9,side));
        float neck=1.-smoothstep(-.131,-.098,headY);
        float throatDistance=(headY+.128)/.016;
        float underChin=1.-.13*exp(-throatDistance*throatDistance);
        pigment.rgb=mix(pigment.rgb,complexion*underChin,neck);
        diffuseColor*=pigment;
      `);
    };
  }
  const mask=new T.Mesh(faceGeometry,faceMat);mask.name=id+'_portrait';mask.userData.portrait=id;mask.castShadow=true;mask.receiveShadow=true;head.add(mask);
  ownedG.push(faceGeometry);ownedM.push(faceMat);
  if(p.style==='bun' || p.style==='braid'){
    oval(head,p.hair,0,-.003,-.098,.053,.045,.043);
    for(let i=0;i<3&&p.style==='braid';i++)oval(head,p.hair,(i%2-.5)*.009,-.048-i*.03,-.09,.027-i*.004,.028,.023);
  }
  if(p.style==='clip')oval(head,p.hair,0,-.057,-.084,.064,.067,.031);
  const limbs=[-1,1].map(sign=>{
    const upper=new T.Group(),fore=new T.Group(),hand=new T.Group();body.add(upper,fore,hand);
    shell(upper,shirt,[[-.02,.043,.046],[.07,.051,.053],[.22,.052,.052],[.54,.048,.045],[.79,.044,.043],[1.0,.042,.042]],.039);
    shell(upper,trim,[[.85,.044,.043],[.99,.043,.043],[1.01,.041,.041]],.024);
    shell(fore,p.skin,[[-.035,.032,.029],[.03,.035,.034],[.13,.037,.035],[.30,.039,.035],[.56,.033,.03],[.83,.023,.023],[1.03,.019,.022]],.005);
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
    const limb=limbs[index];aim(limb.upper,v(limb.sign*.155,1.177,.007),elbow);aim(limb.fore,elbow,wrist);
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
    if(map&&!loaded.has('-wrap')){
      faceMat.map=null;faceMat.color.setHex(skin);
      faceMat.onBeforeCompile=()=>{};faceMat.needsUpdate=true;
    }else if(!loaded.has('-expression-wrap')){
      expressionMap=map;
    }
    actor.visible=true;
  });
  return {actor,body,ready,head:headPivot,arm,expression,legs(phase,amplitude=.18){legs.forEach((leg,i)=>leg.rotation.x=Math.sin(phase+i*Math.PI)*amplitude);},
    dispose(){ownedG.forEach(g=>g.dispose());ownedM.forEach(m=>m.dispose());ownedTextures.forEach(tex=>tex.dispose());}};
}
