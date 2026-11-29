import {places, pathTo, canWalk, currentPlace} from '../public/assets/route.js';
import {Vector3} from '../public/assets/three.js';
import assert from 'node:assert/strict';
for (const [name,value] of Object.entries(places)) {
  assert.ok(canWalk(value.eye[0],value.eye[2]), name);
}
for (const [a,b] of [['bedroom','market'],['market','garden'],['garden','home'],['market','school'],['school','garden'],['garden','bedroom']]){
 const start=new Vector3(...places[a].eye), end=new Vector3(...places[b].eye);
 const points=pathTo(start,end,true);assert.ok(points.length>0,a+'->'+b);
 let p=start;
 for(const q of points){
  for(let i=0;i<=120;i++){const v=p.clone().lerp(q,i/120);assert.ok(canWalk(v.x,v.z),a+'->'+b+': '+v.toArray());}
  p=q;
 }
 assert.ok(p.distanceTo(end)<.001,a+'->'+b);
 console.log(a,b,points.length);
}
assert.equal(currentPlace(places.market.eye[0],places.market.eye[2]),'market');
assert.equal(currentPlace(places.garden.eye[0],places.garden.eye[2]),'garden');

const garden = new Vector3(...places.garden.eye);
const classroom = new Vector3(...places.school.eye);
const viaSideDoor = pathTo(garden,classroom);
assert.ok(viaSideDoor.length);
let cursor=garden;
let crossed=false;
for(const point of viaSideDoor) {
  if((cursor.x-12.15)*(point.x-12.15)<=0 && cursor.x!==point.x) {
    const u=(12.15-cursor.x)/(point.x-cursor.x), z=cursor.z+(point.z-cursor.z)*u;
    if(z < -7.57 && z > -8.35)crossed=true;
  }
  cursor=point;
}
assert.ok(crossed,'garden-school shortcut should cross the classroom side doorway');
assert.ok(canWalk(9.25,-6.15),'front classroom entrance still works');
assert.ok(!canWalk(12.15,-8.70),'the solid side wall stays impassable');
console.log('The garden connects directly to the school; the front entrance and main lane stay open.');
