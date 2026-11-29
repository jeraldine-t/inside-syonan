import assert from 'node:assert/strict';
import {Vector3} from '../public/assets/three.js';
import {makePerson} from '../public/assets/people.js';
import {makeHousehold} from '../public/assets/household.js';
import {Scene} from '../public/assets/three.js';
const rig=makePerson('passer',[0x9c8870,0x53625c]);
function pose(t){
  rig.actor.position.z=t*.86;rig.walk(t,1,.86);rig.actor.updateMatrixWorld(true);
  return ['shoe--1','shoe-1'].map(n=>rig.actor.getObjectByName(n).getWorldPosition(new Vector3()));
}
const a=pose(.12), b=pose(.29);
assert.ok(Math.abs(a[0].z-b[0].z)<.035,'stance shoe should not slide');
assert.ok(a[1].distanceTo(b[1])>.08,'swing shoe should clear stance');
assert.ok(Math.max(a[1].y,b[1].y)>Math.max(a[0].y,b[0].y)+.04,'swing toe must clear the lane');
const head=rig.actor.getObjectByName('passer_head');
const mesh=head?.geometry?head:rig.head.children.flatMap(x=>x.children).find(o=>o.userData.portrait==='passer'&&o.geometry);
assert.ok(mesh,'expected a textured anatomical head mesh');
const pos=mesh.geometry.getAttribute('position');
const neutral=Array.from(pos.array);
rig.faceMotion(1,1);
assert.ok(pos.array.every(Number.isFinite),'morph should keep coordinates finite');
assert.ok(pos.array.some((x,i)=>Math.abs(x-neutral[i])>.001),'fear should move actual head vertices');
const changed=Array.from(pos.array);
rig.faceMotion(2,0);
assert.ok(pos.array.some((x,i)=>Math.abs(x-changed[i])>.001),'facial pose should release with the cue');
const house=makeHousehold(new Scene());
for(let i=0;i<1500;i++)house.frame(i*.032,0,false);
house.dispose();rig.dispose();
console.log('Stance held, swing cleared the ground, facial vertices moved and released, household frames ran.');
