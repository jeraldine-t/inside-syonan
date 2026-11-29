import * as T from './three.js';
import {makePerson} from './people.js';

export function makeNeighbourhood(world,onFootsteps=()=>{}) {
  const group=new T.Group(); world.add(group);
  const mats=new Map(), geos=new Set(), actors=[];
  const boxGeo=new T.BoxGeometry(1,1,1);
  const mat=c=>{if(!mats.has(c))mats.set(c,new T.MeshStandardMaterial({color:c,roughness:.89}));return mats.get(c);};
  function mesh(geo,c,x,y,z,sx=1,sy=1,sz=1,p=group){
    geos.add(geo);const m=new T.Mesh(geo,mat(c));p.add(m);m.position.set(x,y,z);m.scale.set(sx,sy,sz);m.receiveShadow=true;return m;
  }
  const box=(c,x,y,z,w,h,d,p=group)=>mesh(boxGeo,c,x,y,z,w,h,d,p);
  // Low-poly is kept for distant leaves only. Near the children's path,
  // lobed crop leaves, bowed banana fronds and fine stems catch daylight.
  const canopy=new T.Group();group.add(canopy);
  const bladeMat=new T.MeshStandardMaterial({vertexColors:true,color:0xffffff,roughness:.86,side:T.DoubleSide});
  const leaves={p:[],c:[],i:[]};
  function leaf(base,angle,len,width,arch,drop,segments,color,ragged=false){
    const begin=leaves.p.length/3;const c=new T.Color(color);
    const fwd=new T.Vector3(Math.sin(angle),0,Math.cos(angle));
    const cw=new T.Vector3(fwd.z,0,-fwd.x);
    for(let i=0;i<=segments;i++){
      const t=i/segments, y=arch*Math.sin(t*Math.PI*.95)-drop*t*t;
      const w=width*Math.pow(Math.sin(t*Math.PI),.66)*(ragged&&i%3===2?.66:1);
      for(let j=-1;j<=1;j++){
        const p=base.clone().addScaledVector(fwd,len*t).addScaledVector(cw,j*w*(1+.12*j));
        p.y+=y-Math.abs(j)*w*.22;
        const val=(j===0?1.08:.80)+.11*Math.sin(i*1.65+angle);
        leaves.p.push(p.x,p.y,p.z);leaves.c.push(c.r*val,c.g*val,c.b*val);
      }
      if(i)for(let j=0;j<2;j++){
        const k=begin+3*i+j;
        leaves.i.push(k-3,k,k+1,k-3,k+1,k-2);
      }
    }
  }
  const stemGeo=new T.CylinderGeometry(.013,.024,1,7);
  for(const [x,z,h] of [[14.62,-9.39,2.66],[17.67,-6.90,3.34],[19.0,-8.61,3.23],[19.55,-11.01,3.33]]){
    const stem=mesh(stemGeo,0x66704a,x,h*.46,z,3.25,h,3.25,canopy);
    stem.rotation.z=.06;
    for(let j=0;j<9;j++)leaf(new T.Vector3(x-.14,h*.92-.01*j,z),j*2.397,1.10+(j%4)*.23,.21+(j%3)*.065,.30,.40+j*.027,13,[0x657745,0x6f804c,0x536239][j%3],true);
  }
  const cropColors=[0x66794b,0x526840,0x849153,0x617640];
  function cassava(x,z,h,j){
    const stem=mesh(stemGeo,0x5e5c3a,x,h*.46-.07,z,.30,h,.30,canopy);
    stem.rotation.z=.09*Math.sin(j*1.8);stem.rotation.x=.09*Math.cos(j);
    for(let tier=0;tier<3;tier++){
      const ay=h*(.51+tier*.20)-.07;
      const cluster=new T.Vector3(x+.085*Math.sin(j+tier),ay,z+.080*Math.cos(j+tier));
      for(let k=0;k<6;k++)leaf(cluster,1.02*k+tier*1.4+j*.48,.18+(k%3)*.036,.022+(k%2)*.013,.045,.041,5,cropColors[(k+j+tier)%4]);
    }
  }
  for(let i=0;i<15;i++){
    const x=15.00+i*.205,z=-9.49+(i%2)*.11;
    cassava(x,z,.35+.10*Math.sin(1.57*i+2),i);
  }
  for(let i=0;i<9;i++)cassava(16.73+i*.23,-6.91-(i%2)*.10,.41+.14*Math.sin(i*2),i+15);
  const leafGeometry=new T.BufferGeometry();
  leafGeometry.setAttribute('position',new T.Float32BufferAttribute(leaves.p,3));
  leafGeometry.setAttribute('color',new T.Float32BufferAttribute(leaves.c,3));leafGeometry.setIndex(leaves.i);
  leafGeometry.computeVertexNormals();
  const shrubs=new T.Mesh(leafGeometry,bladeMat);
  shrubs.castShadow=true;shrubs.receiveShadow=true;canopy.add(shrubs);
  geos.add(leafGeometry);mats.set('crop-leaves',bladeMat);

  let seed=67192;const rand=()=>((seed=(1664525*seed+1013904223)>>>0)/4294967296);
  box(0x75614d,13.68,-.207,-4.98,3.15,.16,1.86);
  box(0x78644f,15.12,-.209,-5.27,2.40,.16,8.05);
  box(0x806c54,16.28,-.208,-2.27,4.10,.16,1.76);
  box(0x5e523e,17.57,-.105,-6.90,2.14,.13,.42);
  box(0x715b43,17.57,.005,-7.145,2.25,.095,.037);
  for(let i=0;i<7;i++)box(0x5b4e39,16.56+i*.334,.071,-7.14,.037,.32,.041);
  box(0x6d5a40,16.32,-.212,-8.36,4.12,.16,2.03);
  // Garden shortcut joins the physical classroom side door.
  box(0x846c51,13.48,-.205,-7.96,2.62,.162,.88);
  for(let i=0;i<12;i++){
    const x=12.54+i*.147;
    box(0x635741,x,-.105,-8.46,.10,.045,.099);
    if(i%3===0)box(0x6b563c,x,.18,-8.55,.041,.60,.040);
  }
  box(0x715c45,13.41,.32,-8.55,1.84,.035,.034);
  box(0x615b40,16.14,-.267,-5.13,8.4,.16,12.4);
  const flecks=new T.InstancedMesh(boxGeo,mat(0xffffff),350), dummy=new T.Object3D();
  const palette=[0x8d775a,0x65513f,0x947b62,0x524c3c];
  for(let i=0;i<350;i++){
    const r=i%3;dummy.position.set(r===0?14.39+rand()*1.43:14.24+rand()*4.08,-.124,r===0?-8.9+rand()*7.2:r===1?-2.96+rand()*1.39:-9.14+rand()*1.59);
    dummy.rotation.y=rand()*Math.PI;dummy.scale.set(.026+rand()*.17,.005,.023+rand()*.12);dummy.updateMatrix();flecks.setMatrixAt(i,dummy.matrix);flecks.setColorAt(i,new T.Color(palette[i%4]));
  }group.add(flecks);
  const shutter=new T.Group();group.add(shutter);shutter.position.set(15.31,1.14,-1.28);
  function storefront(x,z,wall,roof){
    if(x>17){
      box(wall,x,2.02,z,1.92,.865,.11);
      box(wall,x-.73,.80,z,.45,1.66,.11);
      box(wall,x+.65,.80,z,.61,1.66,.11);
      box(0x4d4337,x,.38,z+.92,1.73,1.01,.07);
    }else box(wall,x,1.17,z,1.92,2.59,.11);
    box(wall,x-1.0,1.17,z+.67,.10,2.59,1.44);
    box(wall,x+1.0,1.17,z+.67,.10,2.59,1.44);
    box(0x594d3d,x,.27,z+.06,2.02,.17,.22);
    for(let j=0;j<23;j++)box(j%3===0?0x5c4538:roof,x-1.08+j*.099,2.47,z+.53,.098,.066,1.87).rotation.x=-.12;
    for(let j=0;j<6;j++)box(0x64513e,x-.51+j*.205,1.96,z+.066,.121,.063,.071);
  }
  storefront(15.84,-1.35,0xafa288,0x76594b);storefront(18.00,-1.35,0x8f9683,0x66574b);
  box(0x483b2e,15.85,1.39,-1.276,1.05,.91,.035);
  for(let j=0;j<8;j++)box(0x71664b,.07+j*.123,.25,0,.118,.87,.038,shutter);
  for(const h of [-.09,.56])box(0x574831,.49,h,-.025,1.01,.046,.044,shutter);
  const table=box(0x755941,16.77,.63,-1.74,1.06,.062,.46);
  for(const x of [16.32,17.20])for(const z of [-1.91,-1.58])box(0x69503b,x,.26,z,.061,.68,.066);
  const pots=new T.CylinderGeometry(.10,.067,.18,12);
  for(let j=0;j<4;j++)mesh(pots,[0x8b7158,0xb09a74,0x514f42,0x898670][j],16.38+j*.23,.76,-1.73);
  for(let i=0;i<4;i++) {
    const z=-9.53-i*.40;box(0x55482e,16.47,-.052,z,3.54,.14,.27);
    for(let j=0;j<12;j++){
      const x=14.89+j*.277,s=.086+rand()*.029;
      const leaf=new T.ConeGeometry(s,s*2.45,4);mesh(leaf,j%2?0x627649:0x7f8551,x,.059,z,1,1.28,1).rotation.z=(rand()-.5)*1.4;
    }
  }
  for(let i=0;i<12;i++)box(0x76664b,14.25+i*.34,.36,-9.26,.045,.96,.045);
  for(const y of [.29,.54])box(0x817159,16.18,y,-9.26,3.95,.040,.045);
  // Raised timber homes terminate the views, but their paths continue
  // behind planting and corners rather than ending in a blank horizon.
  box(0x6b654c,20.15,-.23,-5.68,8.3,.17,14.3);
  const roofMat=[0x5f5042,0x6c5946,0x6d6851], wallMat=[0x8f7d61,0x847763,0x766952];
  function rearHouse(x,z,w,d,offset){
    for(const xs of [-1,1])for(const zs of [-1,1])
      box(0x4e4335,x+xs*(w*.42),.18,z+zs*(d*.42),.12,.80,.12);
    box(0x6d5a42,x,.55,z,w,.09,d);
    for(let k=0;k<13;k++)box(wallMat[(k+offset)%3],x-w/2+(k+.5)*w/13,1.36,z+d/2,.982*w/13,1.58,.095);
    for(const sx of [-1,1])for(let k=0;k<8;k++)box(wallMat[(k+offset)%3],x+sx*w/2,1.36,z+(k-3.5)*d/8,.095,1.58,d/8*.98);
    for(const sign of [-1,1]){
      for(let k=0;k<25;k++){
        const r=box(roofMat[(k+offset)%3],x+sign*(w*.257),2.36,z-d*.55+k*d*.047,w*.65,.055,d*.048);
        r.rotation.z=-sign*.31;
      }
    }
    box(0x47382d,x-.36,1.48,z+d*.505,.48,.49,.04);
    for(const sign of [-1,1])box(0x625641,x-.36+sign*.24,1.48,z+d*.516,.11,.61,.045);
  }
  rearHouse(20.21,-5.28,2.62,2.48,0);
  rearHouse(20.54,-10.21,2.90,2.60,1);
  rearHouse(22.93,-7.77,2.82,2.55,2);
  const resident=makePerson('passer',[0x9c8870,0x53625c]), gardener=makePerson('ravi',[0x8f8671,0x616b68]);
  for(const p of [resident,gardener]){actors.push(p);group.add(p.actor);}
  resident.actor.position.set(16.29,-.108,-2.46);resident.actor.rotation.y=-1.78;
  gardener.actor.position.set(16.63,-.108,-8.92);gardener.actor.rotation.y=.18;gardener.actor.scale.setScalar(.83);
  // Distant composite foot patrol. Its boots and the neighbour's
  // eyeline occupy the same moment; it is backdrop, not a combat encounter.
  const patrol=['ravi','passer','ravi','passer'].map((id,i)=>{
    const p=makePerson(id,[[0x83775b,0x665943],[0x857958,0x6a5d47],[0x796e54,0x62543f],[0x8a7f63,0x71624d]][i],{plainUniform:true});
    actors.push(p);group.add(p.actor);
    p.actor.name='Foot patrol '+(i+1);
    p.actor.scale.setScalar([1.02,.98,.94,1.00][i]);
    const cap=mesh(new T.SphereGeometry(1,16,10),0x867458,0,.129,-.013,.087,.035,.090,p.head);
    cap.rotation.x=-.11;
    box(0x74634a,0,.112,-.008,.137,.027,.115,p.head);
    box(0x675942,0,.109,.066,.121,.011,.075,p.head).rotation.x=.12;
    box(0x604f39,0,.761,0,.28,.036,.177,p.body);
    // Two narrow cloth putties per leg, above the shoe.
    for(const side of [-1,1]){
      const ankle=p.actor.getObjectByName('shoe-'+side);
      if(ankle)mesh(new T.CylinderGeometry(.041,.037,.077,12),0x6f6650,0,.050,-.006,1,1,1,ankle);
    }
    p.actor.visible=false;
    return p;
  });
  // Children in a composite neighbourhood, not reenactments of named
  // witnesses. Keep the play visible from the garden path and sheltering
  // in the doorway independent from the visitor camera.
  const kids=['clara','ravi','amina','lin'].map((id,i)=>{
    const p=makePerson(id,[[0xc7b596,0x746050],[0xb2a891,0x74644d],[0x978a72,0x776254],[0xb7a381,0x665648]][i],{child:true,plainUniform:true});
    p.actor.scale.setScalar([.73,.74,.65,.68][i]);
    p.actor.name=['Hopscotch player','Waiting child','Neighbourhood child','Garden onlooker'][i];
    actors.push(p);group.add(p.actor);
    return p;
  });
  const chalk=0xbca98a;
  for(let i=0;i<5;i++){
    const x=15.86+i*.36, z=-7.79, split=i===1||i===3;
    const h=split?.29:.16;
    for(const sign of [-1,1]){
      box(chalk,x,-.122,z+sign*h,.342,.002,.012);
      box(chalk,x+sign*.17,-.122,z,.012,.002,h*2);
    }
    if(split)box(chalk,x,-.122,z,.34,.002,.010);
  }
  const marker=mesh(new T.SphereGeometry(1,8,5),0x766759,16.55,-.107,-7.76,.020,.009,.016);
  const plank=box(0xa08b66,17.72,.36,-8.99,.68,.043,.27);plank.rotation.y=.18;
  const v=(x,y,z)=>new T.Vector3(x,y,z);
  let age=0,attention=0,evade=0,heard=false,playClock=0;
  function step(dt,x,z,year=1942,reduced=false){
    group.visible=x>7.7&&z< -2;
    if(!group.visible)return;
    const near=x>14.30&&z>-3.18&&z<-1.2;
    if(!near){heard=false;}else if(!heard){heard=true;age=0;}
    const prev=age;if(near&&!reduced)age+=dt;
    if(year<1943&&near&&!reduced&&prev<=.14&&age>.14)onFootsteps();
    const affected=year<1943&&near&&!reduced;
    const react=affected?T.MathUtils.smoothstep(age,.2,.9)*(1-T.MathUtils.smoothstep(age,2.1,3.8)):0;
    const hide=affected?T.MathUtils.smoothstep(age,1.7,4.5):0;
    attention=T.MathUtils.damp(attention,react,6,dt);
    evade=T.MathUtils.damp(evade,hide,3,dt);
    shutter.rotation.y=.91*(1-evade);
    resident.actor.position.set(16.29+1.54*evade,-.108,-2.46+1.21*evade);
    resident.actor.rotation.y=T.MathUtils.lerp(-1.78,.52,T.MathUtils.smoothstep(evade,0,.23));
    resident.actor.visible=evade<.99;
    const retreat=T.MathUtils.smoothstep(evade,.01,.20)*(1-T.MathUtils.smoothstep(evade,.71,1));
    resident.walk(evade*2.42,retreat,.81);
    resident.expression(attention);
    resident.faceMotion(age,Math.min(1,attention*1.7+retreat*.55));
    resident.head.rotation.y=-.25-.85*attention;resident.head.rotation.x=-.07-.16*attention;
    // The same four people pass once per approach, with small differences
    // in cadence. Motion is dropped when the visitor requests reduced motion.
    for(let i=0;i<patrol.length;i++){
      const p=patrol[i], offset=i*.79;
      const travel=reduced?1.0:Math.max(0,age-.17);
      p.actor.visible=year<1943&&near&&(reduced||age<9.3);
      p.actor.position.set(18.68+offset-.70*travel,-.103,-3.18-(i%2)*.11);
      p.actor.rotation.y=-Math.PI/2+.035*Math.sin(i*3);
      p.walk(travel*.91+i*.17,reduced?0:1,.77);
      p.head.rotation.y=.035*Math.sin(travel*2.35+i);
      p.faceMotion(reduced?0:age+i*.67,.035);
    }
    const [hopper,watcher,little,onlooker]=kids;
    // Land, settle weight, and then spring. The onlooker waits rather than
    // mirroring the hopper. No movement takes place in reduced-motion mode.
    if(!reduced)playClock+=dt;
    const beat=reduced?0:((playClock+.71)%5.9);
    const stepIndex=Math.min(4,Math.floor(beat/.74));
    const stage=beat/.74-Math.floor(beat/.74);
    const jump=beat<3.7?Math.pow(Math.max(0,Math.sin(Math.PI*stage)),1.3):0;
    const along=beat<3.7?stepIndex+T.MathUtils.smoothstep(stage,0,.9):
      5*(1-T.MathUtils.smoothstep(beat,4.05,5.49));
    const runningBack=beat>=4.0;
    hopper.actor.position.set(15.81+.352*along,-.106+.135*jump,-7.81+.08*Math.sin(stepIndex*1.71)*jump+.17*T.MathUtils.smoothstep(beat,3.7,4.1)*(1-T.MathUtils.smoothstep(beat,5.36,5.85)));
    hopper.actor.rotation.y=Math.PI/2+Math.PI*(T.MathUtils.smoothstep(beat,3.7,4.10)+T.MathUtils.smoothstep(beat,5.49,5.88));
    if(runningBack)hopper.walk((5-along)*.352/.44,.76*T.MathUtils.smoothstep(beat,4.0,4.18)*(1-T.MathUtils.smoothstep(beat,5.35,5.52)),.44);else hopper.hop(jump,stage,reduced);
    hopper.arm(0,v(-.19,.98,.028),v(-.29,.94+.12*jump,.073));
    hopper.arm(1,v(.19,.98,.011),v(.28,.93+.10*jump,-.011));
    hopper.head.rotation.x=.17-.055*jump;
    hopper.faceMotion(playClock,.075);
    watcher.actor.position.set(15.95,-.106,-8.32);
    watcher.actor.rotation.y=1.18+.38*Math.sin(beat*.41);
    watcher.crouch(.78+.055*Math.sin(beat*1.39),Math.sin(beat*.72));
    watcher.head.rotation.y=.61*Math.sin(beat*.71);
    watcher.head.rotation.x=.19;
    watcher.faceMotion(playClock+.71,.09);
    onlooker.actor.position.set(17.30,-.107,-7.38);
    onlooker.actor.rotation.y=-1.9+.1*Math.sin(beat*.81);
    onlooker.body.rotation.x=.14+.034*Math.sin(beat*1.30);
    onlooker.head.rotation.y=.72-.42*Math.sin(beat*.83);
    onlooker.head.rotation.x=.13;
    onlooker.arm(0,v(-.18,.96,.055),v(-.12,.81,.13));
    onlooker.arm(1,v(.19,.94,.081),v(.12,.82,.147));
    onlooker.faceMotion(playClock+1.2,.01);
    marker.visible=beat<4.0;
    const startle=affected?T.MathUtils.smoothstep(age,.24,1.35):0;
    little.actor.position.set(16.60+1.16*startle,-.104,-2.80+1.43*startle);
    little.actor.rotation.y=.85+1.24*startle;
    little.actor.visible=near&&startle<.992;
    little.walk(Math.max(0,startle*2.47),Math.min(1,Math.sin(Math.PI*startle)*1.5),.66);
    little.head.rotation.y=-.73*T.MathUtils.smoothstep(age,.14,.55)*(1-T.MathUtils.smoothstep(age,.94,1.5));
    little.head.rotation.x=.06;
    little.faceMotion(playClock+.29,affected?.54*(1-startle):.08);
    const rake=reduced?.1:Math.sin(performance.now()*.002);
    gardener.arm(0,v(-.18,.95,.10),v(-.14,.77+rake*.04,.17+rake*.05));
    gardener.arm(1,v(.18,.94,.10),v(.17,.77-rake*.03,.17-rake*.05));
    gardener.body.rotation.x=.16;gardener.head.rotation.x=.23;gardener.expression(.24);gardener.faceMotion(reduced?0:performance.now()*.001,.045);
  }
  return {step,dispose(){group.removeFromParent();actors.forEach(a=>a.dispose());geos.forEach(g=>g.dispose());mats.forEach(m=>m.dispose());}};
}

