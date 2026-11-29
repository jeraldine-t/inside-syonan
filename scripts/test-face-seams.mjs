import assert from 'node:assert/strict';
import {makePerson} from '../public/assets/people.js';
for(const id of ['resident','lin','amina','ravi','clara','passer']){
 const p=makePerson(id,[0x88765d,0x544f45]);
 const m=p.actor.getObjectByName(id+'_portrait');
 const g=m.geometry, position=g.getAttribute('position'), front=g.getAttribute('frontWeight'), throat=g.getAttribute('throatWeight');
 let neckActive=0;
 for(let i=0;i<position.count;i++){
   const x=position.getX(i),y=position.getY(i),z=position.getZ(i),a=Math.abs(Math.atan2(x,z+.005));
   assert.ok(Number.isFinite(front.getX(i))&&Number.isFinite(throat.getX(i)));
   if(a>1.03)assert.equal(front.getX(i),0);
   if(y>=-.11||Math.abs(x)>=.057||z<=.008)assert.equal(throat.getX(i),0);
   if(throat.getX(i)>.025)neckActive++;
 }
 assert.ok(neckActive>0,'retain a little forward natural throat tone');
 p.dispose();
}
console.log('All six head meshes keep the front portrait off the outer profile and the throat texture off the cheek.');
