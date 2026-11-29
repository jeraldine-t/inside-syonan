import * as T from './three.js';
import {makePerson} from './people.js';

const clamp = T.MathUtils.clamp;
const smooth = T.MathUtils.smoothstep;
const mix = T.MathUtils.lerp;
const TAU = Math.PI * 2;
const up = new T.Vector3(0,1,0);

// All figures and rain are silent, illustrative set dressing. Static geometry
// uses the same metre scale and y-up coordinates as Blender's glTF export.
export function makeHousehold(world) {
  const group = new T.Group();
  world.add(group);
  const geometries = new Set(), materials = new Map();
  function mesh(shape, color, parent, x=0,y=0,z=0) {
    geometries.add(shape);
    if (!materials.has(color)) materials.set(color,new T.MeshStandardMaterial({color,roughness:.87}));
    const obj=new T.Mesh(shape,materials.get(color));
    obj.position.set(x,y,z);obj.castShadow=true;obj.receiveShadow=true;parent.add(obj);
    return obj;
  }
  const sphere=new T.SphereGeometry(1,12,9);
  const cylinder=new T.CylinderGeometry(1,1,1,10);
  function oval(parent,col,x,y,z,sx,sy,sz) {
    const obj=mesh(sphere,col,parent,x,y,z);obj.scale.set(sx,sy,sz);return obj;
  }
  function turned(parent,color,points) {
    return mesh(new T.LatheGeometry(points.map(([x,y])=>new T.Vector2(x,y)),24),color,parent);
  }
  const vec=new T.Vector3();
  function between(obj,a,b,r) {
    vec.subVectors(b,a);obj.position.copy(a).addScaledVector(vec,.5);
    obj.scale.set(r,Math.max(.001,vec.length()),r);obj.quaternion.setFromUnitVectors(up,vec.normalize());
  }
  const V=(x,y,z)=>new T.Vector3(x,y,z);
  const cast=[];
  function person(id,colors){
    const p=makePerson(id,colors);group.add(p.actor);cast.push(p);return p;
  }
  const resident=person('resident',[0x6e8272,0x655955]);
  const passer=person('passer',[0x9c8870,0x53625c]);
  const supperKids=[['ravi',[0x9c9079,0x5d5e53]],['clara',[0x849080,0x70574d]]].map(([id,colors],i)=>{
    const p=makePerson(id,colors,{child:true,plainUniform:true});
    group.add(p.actor);cast.push(p);
    p.actor.name='Supper child '+(i+1);p.actor.scale.setScalar(i?.72:.64);
    p.actor.visible=false;
    return p;
  });
  passer.actor.scale.setScalar(.96);
  // These are fictional neighbours in a shared composite scene. Identity comes
  // from their exhibit descriptions, never from a face, garment or activity.
  const neighbors=[
    ['lin',[0x8c6651,0x6a6d64]],['amina',[0x657973,0x776253]],
    ['ravi',[0x8f8671,0x616b68]],['clara',[0x71818a,0x755f54]]
  ].map(([id,colors])=>{
    const p=person(id,colors);p.actor.name=id;
    p.actor.traverse(o=>o.userData.neighbor=id);
    return p;
  });
  const [lin,amina,ravi,clara]=neighbors;
  const parcel=mesh(new T.BoxGeometry(.15,.087,.10),0xa89573,group);
  const strap=mesh(new T.BoxGeometry(.019,.091,.104),0x615d47,parcel);
  const slate=mesh(new T.BoxGeometry(.29,.014,.20),0x565b52,group);
  const basket=turned(group,0xa0865b,[[.065,.0],[.12,.02],[.157,.14],[.15,.15],[.137,.14],[.10,.03],[.062,.02]]);
  const chalk=mesh(new T.CylinderGeometry(.004,.004,.045,8),0xd7d0b7,group);
  const leafPacket=mesh(new T.BoxGeometry(.14,.053,.08),0x7c855e,group);
  function setArm(p,index,elbow,wrist){
    p.arm(index,V(...elbow),V(...wrist));
    p.actor.updateMatrixWorld(true);
    return p.body.localToWorld(V(...wrist));
  }
  let laneClock=0,arrivalAge=Infinity,glance=0,attentionAge=Infinity,attentionID=null,attentionPoint=null;
  const byID={resident,passer,lin,amina,ravi,clara};
  function moment(clock,cycle,from,to){
    const local=clock%cycle;
    return smooth(local,from,from+.60)*(1-smooth(local,to-.85,to));
  }
  function expressions(time){
    const snag=moment(laneClock,16.2,4.4,7.3),sum=moment(time,18.7,3.5,6.5),stack=moment(time,21.5,9.2,12.0);
    const cues={lin:glance,amina:.87*snag,ravi:.92*sum,clara:.85*stack,
      resident:chopping?.76*moment(time,6.8,1.0,3.8):.38*moment(time,17,4,6.8),passer:.25*glance};
    amina.head.rotation.x=.065+.23*snag;
    ravi.head.rotation.x=.17+.14*sum;clara.head.rotation.x=.05+.16*stack;
    const notice=smooth(attentionAge,0,.48)*(1-smooth(attentionAge,1.48,3.3));
    for(const [id,person] of Object.entries(byID)){
      const selected=id===attentionID?notice:0;
      person.expression(Math.max(cues[id],selected));
      person.faceMotion(time,(id==='passer'?glance*.55:Math.max(cues[id],selected)*.35));
      if(selected>.001 && attentionPoint){
        person.actor.updateMatrixWorld(true);
        const head=person.head.getWorldPosition(new T.Vector3());
        const target=Math.atan2(attentionPoint.x-head.x,attentionPoint.z-head.z)-person.actor.rotation.y;
        const facing=Math.atan2(Math.sin(target),Math.cos(target));
        person.head.rotation.y=T.MathUtils.lerp(person.head.rotation.y,T.MathUtils.clamp(facing,-.88,.88),selected);
        person.head.rotation.x*=1-selected*.67;
      }
    }
  }
  // Walk, settle, then pivot before the return. The stride follows distance
  // travelled, so changing the pace also changes the footfalls.
  function errand(person,time,ax,az,bx,bz,seconds,pause,ground){
    const half=seconds+pause, returning=time%(2*half)>=half;
    const local=time%half, u=clamp(local/seconds,0,1);
    const travel=smooth(u,0,1), progress=returning?1-travel:travel;
    const distance=Math.hypot(bx-ax,bz-az);
    const gait=TAU*distance*travel/1.00;
    const effort=clamp(6*u*(1-u),0,1);
    const turn=smooth(local,seconds+.12,half-.12);
    person.actor.rotation.y=Math.atan2(bx-ax,bz-az)+Math.PI*((returning?1:0)+turn);
    person.actor.position.set(mix(ax,bx,progress),ground+.012*effort*Math.cos(2*gait),mix(az,bz,progress));
    person.walk(gait/TAU,effort,1);
    person.body.rotation.z=.029*effort*Math.sin(gait);
    return Math.sin(gait)*effort;
  }
  function chores(time,year){
    const phase=.5+.5*Math.sin(laneClock*.85),sway=Math.sin(laneClock*.85);
    // Two baskets meet at the lane bench. The two neighbors work opposite one another.
    lin.actor.position.set(3.10+.18*phase,-.11,-6.05);
    lin.actor.rotation.y=.47-.28*glance;
    lin.head.rotation.y=.20+sway*.11-1.04*glance;
    lin.head.rotation.x=.12-.20*glance;
    lin.body.rotation.x=.10+.065*phase;
    let hand=setArm(lin,1,[.18,.99,.11],[.11,.86+.07*phase,.26]);
    basket.position.copy(hand);basket.position.y-=.09;
    setArm(lin,0,[-.21,.98,.10],[-.14,.83+.06*phase,.23]);
    amina.actor.position.set(4.11,-.11,-6.06);amina.actor.rotation.y=-.45;
    amina.body.rotation.x=.08+.072*(1-phase);
    hand=setArm(amina,0,[-.19,.99,.13],[-.14,.91,.21+phase*.11]);
    parcel.position.copy(hand);parcel.position.x-=.025;
    setArm(amina,1,[.20,.99,.10],[.11,.89,.21]);
    // Slate work at a desk, and a second neighbor gathering the finished slates.
    ravi.actor.position.set(8.28,-.10,-8.57);ravi.actor.rotation.y=Math.PI;
    ravi.body.rotation.x=.18+.04*phase;ravi.head.rotation.x=.17;
    hand=setArm(ravi,1,[.21,.95,.19],[.12+sway*.06,.82,.32]);
    chalk.position.copy(hand);chalk.position.y-=.019;
    setArm(ravi,0,[-.16,.94,.15],[-.17,.80,.27]);
    errand(clara,time+2,9.52,-9.46,9.52,-7.40,3.8,2.8,-.10);
    clara.body.rotation.x=.08+.05*phase;
    hand=setArm(clara,0,[-.20,.98,.125],[-.10,.915,.23]);
    setArm(clara,1,[.19,.99,.12],[.136,.924,.23]);
    slate.position.copy(hand);slate.position.x+=.078;slate.rotation.z=.10-.045*phase;
    leafPacket.position.set(3.64,.73+.01*year,-5.60);leafPacket.scale.y=1-.42*year;
  }
  const stool=mesh(new T.BoxGeometry(.56,.043,.47),0x705640,group,1.42,.671,-.31);
  for(const sx of [-1,1])for(const sz of [-1,1]){
    mesh(new T.BoxGeometry(.041,.65,.044),0x5c4737,group,stool.position.x+sx*.223,.325,stool.position.z+sz*.17);
  }
  const basin=new T.Group();group.add(basin);
  turned(basin,0x587471,[[0,0],[.117,0],[.151,.017],[.212,.105],[.217,.12],[.209,.125],[.20,.116],[.14,.028],[.108,.014],[0,.014]]);
  turned(basin,0xb7c2ae,[[.214,.115],[.218,.12],[.214,.125],[.210,.123]]);
  const water=mesh(new T.CircleGeometry(.165,32),0x788b84,basin,0,.065,0);
  water.rotation.x=-Math.PI/2;
  const ripple=mesh(new T.RingGeometry(.96,1,32),0xb1bfa9,basin,0,.066,0);
  ripple.rotation.x=-Math.PI/2;
  const spoon=mesh(cylinder,0x71573a,group);
  const ladle=oval(group,0x785a3d,0,0,0,.028,.009,.04);
  const heldBowl=turned(group,0xa49b7e,[[0,0],[.034,0],[.052,.014],[.068,.042],[.075,.063],[.071,.066],[.064,.045],[.043,.019],[0,.012]]);
  const cutter=mesh(new T.BoxGeometry(.112,.082,.006),0x9a9b91,group);
  const knifeGrip=mesh(new T.BoxGeometry(.089,.019,.018),0x63513d,group);
  cutter.name='Kitchen chopping blade';knifeGrip.name='Kitchen utensil handle';
  let chopping=false;
  // Roof leak and eave rain; one dynamic draw call for all streaks.
  const count=94, lengths=new Float32Array(count*6);
  const rainGeometry=new T.BufferGeometry();
  const positions=new T.BufferAttribute(lengths,3);
  rainGeometry.setAttribute('position',positions);
  const rainMat=new T.LineBasicMaterial({color:0xc9d4c8,transparent:true,opacity:.49,depthWrite:false});
  const rain=new T.LineSegments(rainGeometry,rainMat);rain.frustumCulled=false;group.add(rain);
  let t=0,wet=0;
  function update(time,year){
    // The same householder stirs, leans down to shift the collecting basin,
    // then returns to portion supper as the visitor advances the timeline.
    const chore=smooth(year,.16,.42)*(1-smooth(year,.72,.94));
    const reach=.5+.5*Math.sin(time*1.75);
    const slide=.5+.5*Math.sin(time*.9);
    const serve=smooth(year,.62,.96);
    resident.actor.position.set(mix(.66-.21*serve,1.34,chore),-.01,mix(-.67,-.66,chore));
    resident.actor.rotation.y=mix(.08,-.10,chore);
    resident.body.position.y=-chore*.095+Math.sin(time*1.1)*.005;
    resident.body.rotation.x=mix(.12+.03*reach,.18,chore);
    resident.head.rotation.x=.16+chore*.19;
    const hand=V(mix(.10+.093*Math.cos(time*1.75),.135+slide*.05,chore),mix(.86+.035*reach,.95+.026*slide,chore),mix(.265+.055*Math.sin(time*1.75),.243,chore));
    hand.x-=serve*.185*reach;hand.y+=serve*.075*reach;
    resident.arm(1,V(.195,mix(.97,1.01,chore),.112),hand);
    resident.arm(0,V(-.215,mix(.975,1.014,chore),.109),V(-.128,mix(.88,.966,chore),mix(.202,.251,chore)));
    resident.actor.updateMatrixWorld(true);
    const handWorld=resident.body.localToWorld(hand.clone());
    const bowlPos=resident.body.localToWorld(V(-.133,.861,.220));
    heldBowl.visible=serve>.45 && chore<.5;heldBowl.position.copy(bowlPos);
    const tip=V(.67,.826+.035*reach,-.215);
    tip.lerp(bowlPos.clone().add(V(0,.074,0)),serve*reach);

    spoon.visible=ladle.visible=chore<.55;
    between(spoon,tip,handWorld,.009);ladle.position.copy(tip);
    basin.position.set(1.37+chore*.10*slide,.695+chore*.025*slide,-.30-chore*.035*slide);
    ripple.visible=wet>.035;
    ripple.scale.setScalar(.025+.128*((time*.92)%1));
    // One continuous out-and-back walk. Easing is reserved for the turns;
    // stride phase follows distance so the feet do not slide along the lane.
    const period=24, speed=.68, distance=4.6;
    const clock=(time+3.6)%period, back=clock>=period*.5, local=clock%(period*.5);
    const travel=Math.min(distance,Math.max(0,(local-.34)*speed));
    const to=back?distance-travel:travel;
    const turn=smooth(local,7.10,8.35);
    passer.actor.position.set(-1.20+to,-.105,-5.05+.028*Math.sin(to*1.76));
    passer.actor.rotation.y=(back?-1:1)*Math.PI*.5+(back?1:-1)*Math.PI*turn;
    const walking=smooth(local,.22,.66)*(1-smooth(local,6.83,7.24));
    passer.walk((back?distance:0)/.86+travel/.86,walking,.86);
    passer.head.rotation.y=(back?-.24:.24)*smooth(local,6.55,7.15)*(1-smooth(local,7.5,8.25));
    passer.head.rotation.x=-.025+.018*Math.sin(travel*4.7);
    chores(time,year);expressions(time);
    for(let i=0;i<supperKids.length;i++){
      const child=supperKids[i];
      child.actor.visible=chopping;
      if(!chopping)continue;
      const phase=.5+.5*Math.sin(time*(i?.78:.91)+i*2.3);
      child.actor.position.set(i?1.71:1.55,-.012,i?-.98:.96);
      child.actor.rotation.y=i?-1.02:-2.2;
      child.body.rotation.z=(i?1:-1)*.049*phase;
      child.body.rotation.x=.045+.035*phase;
      child.head.rotation.y=(i?.24:-.26)*phase;
      child.head.rotation.x=.21+.06*phase;
      child.faceMotion(time+i*.83,.067);
      child.arm(0,V(-.17,.94,.035),V(-.12,.79+.036*phase,.112));
      child.arm(1,V(.17,.94,.035),V(.11,.79+.036*phase,.112));
    }
    cutter.visible=knifeGrip.visible=chopping;
    if(chopping){
      // Return to the same preparation board. The wrist, grip and blade move
      // together, leaving the cutting edge just above the board at contact.
      const chop=.5-.5*Math.cos(time*5.4);
      resident.actor.position.set(-.65,0,-.61);
      resident.actor.rotation.y=-.09;resident.body.rotation.x=.22;
      resident.head.rotation.x=.18;spoon.visible=ladle.visible=heldBowl.visible=false;
      const wrist=setArm(resident,1,[.167,.988,.14],[.086,.932+.11*chop,.295]);
      setArm(resident,0,[-.19,.948,.14],[-.082,.891,.285]);
      knifeGrip.position.copy(wrist);knifeGrip.position.x-=.033;
      cutter.position.copy(knifeGrip.position);cutter.position.x-=.089;cutter.position.y-=.03;
      cutter.rotation.z=knifeGrip.rotation.z=.02+.11*chop;
    }
    const drops=wet>.015 ? 3+Math.round((count-3)*wet) : 0;
    rain.visible=drops>0;rainGeometry.setDrawRange(0,drops*2);
    for(let i=0;i<drops;i++){
      const leak=i<3;
      const x=leak?1.388:((i*83)%317)/317*7.2-3.5;
      const z=leak?-.32:-3.85-((i*59)%87)*.014;
      const h=leak?1.96:2.42;
      const base=leak?.77:-.10;
      const q=(time*(leak?.58:1.04)+i*.373)%1;
      const y=base+(1-q*q)*h,index=i*6;
      lengths[index]=x;lengths[index+1]=y;lengths[index+2]=z;
      lengths[index+3]=x+(leak?0:.017);lengths[index+4]=y+(leak?.019:.075);lengths[index+5]=z;
    }
    positions.needsUpdate=true;
    rainMat.opacity=.27+.28*wet;
  }
  return {
    ready:Promise.all(cast.map(person=>person.ready)),
    person(id){return byID[id];},
    attend(id,point,reduced=false){attentionID=id;attentionPoint=point.clone();attentionAge=reduced?.8:0;},
    clearAttention(){attentionID=null;attentionAge=Infinity;attentionPoint=null;},
    setWeather(value){wet=clamp(value,0,1);},
    approach(){arrivalAge=0;},
    setChopping(value){chopping=Boolean(value);},
    meshes:group,
    frame(delta,year,reduced){
      if(!reduced){
        t+=delta;arrivalAge+=delta;attentionAge+=delta;
        glance=smooth(arrivalAge,.10,.72)*(1-smooth(arrivalAge,1.76,2.95));
        laneClock+=delta*(1-glance);
      }
      update(t,year);
    },
    dispose(){cast.forEach(p=>p.dispose());geometries.forEach(g=>g.dispose());materials.forEach(m=>m.dispose());rainGeometry.dispose();rainMat.dispose();group.removeFromParent();}
  };
}

export function makeTimeLapse(root, sun, sky, bounce, household) {
  const sets=new Map();
  root.traverse(obj=>{
    if(!obj.isMesh)return;
    const key=obj.name.split('__')[0];
    if(!sets.has(key))sets.set(key,[]);
    sets.get(key).push(obj);
  });
  const v=new T.Vector3(),notes=[];
  const original=(sets.get('note')||[])[0];
  if(original){
    for(let i=1;i<=4;i++){
      const note=original.clone();
      note.name='note_copy_'+i;
      // Keep each crease in the note's manufactured geometry; move the underlying
      // sheets from one aligned stack to a spread across the tabletop.
      root.add(note);notes.push(note);
    }
  }
  let progress=0,wet=0;
  const day=new T.Color(0xffdf9b),late=new T.Color(0xe0dfcd);
  function squash(list,baseY,scale){
    for(const obj of list||[]){
      obj.scale.y=scale;
      obj.position.y=baseY*(1-scale);
    }
  }
  function setYear(year){
    if(!Number.isFinite(Number(year)))return;
    progress=clamp((year-1942)/3,0,1);
    const p=progress;
    squash(sets.get('sack'),.75,1-.80*p);
    squash(sets.get('jarfill'),.768,1-.65*p);
    for(let i=0;i<2;i++)squash(sets.get('roots'+i),.75,smooth(p,.14+i*.26,.56+i*.30));
    for(let i=0;i<notes.length;i++){
      const obj=notes[i],fan=smooth(p,i*.13,.45+i*.13);
      obj.position.set((i+1)*.040*fan,-.00012-i*.00018,(i+1)*.012*fan);
      obj.visible=fan>.032;
    }
    updateLight();
    household.frame(0,p,false);
  }
  function updateLight(){
    const p=progress;
    sun.position.set(-3.4+5.0*p,3.15-.75*p,-5.2);
    sun.color.copy(day).lerp(late,p).lerp(cloud,wet*.70);
    sun.intensity=mix(3.05,1.65,p)*(1-.53*wet);
    sky.intensity=mix(1.70,1.05,p)*(1-.12*wet);
    bounce.intensity=mix(.79,.56,p)*(1-.16*wet);
  }
  const cloud=new T.Color(0xc7d6d6);
  return {setYear,setWeather(value){wet=clamp(value,0,1);updateLight();household.setWeather(wet);},step(dt,reduced){household.frame(dt,progress,reduced);},notes};
}
