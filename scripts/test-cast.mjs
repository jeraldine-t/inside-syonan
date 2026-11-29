import assert from 'node:assert/strict';
import {Vector3} from '../public/assets/three.js';
import {makePerson} from '../public/assets/people.js';
const specs=[
 ['resident',false,false],['lin',false,false],['amina',false,false],['ravi',false,false],
 ['clara',false,false],['passer',false,false],['lin',true,true],['amina',true,true],
 ['ravi',true,true],['clara',true,true],['ravi',false,true],['passer',false,true]
];
for(const [id,child,plainUniform] of specs){
 const person=makePerson(id,[0x88765d,0x544f45],{child,plainUniform});
 assert.ok(person.actor.userData.anatomicalMesh,id);
 const mesh=person.actor.getObjectByName(id+'_portrait');
 assert.equal(mesh.type,'Mesh');
 assert.ok(mesh.geometry.attributes.position.count>4000);
 assert.ok(mesh.geometry.index.count>25000);
 assert.equal(person.actor.getObjectByName(id+'_neckline'),undefined);
 mesh.geometry.computeBoundingBox();
 const b=mesh.geometry.boundingBox;
 assert.ok(b.min.y<-.174 && b.max.y>.120);
 assert.ok(b.min.z<-.060 && b.max.z>.080,'head must have real depth');
 const rig=person.actor.getObjectByName(id+'-skinned-body');
 assert.equal(rig.isSkinnedMesh,true,'ordinary scene navigation must show a live skinned body');
 assert.ok(rig.geometry.attributes.position.count>8500);
 assert.equal(rig.skeleton.bones.length,13);
 const wt=rig.geometry.attributes.skinWeight.array;
 for(let j=0;j<wt.length;j+=4)assert.ok(Math.abs(wt[j]+wt[j+1]+wt[j+2]+wt[j+3]-1)<.00001);
 const vertex=new Vector3(), before=[];
 person.actor.updateMatrixWorld(true);
 for(let j=0;j<rig.geometry.attributes.position.count;j+=29)before.push(rig.getVertexPosition(j,vertex).clone());
 assert.equal(person.actor.getObjectByName('shoe-1').isMesh,undefined,'only a nonrendered shoe anchor may remain');
 const initial=mesh.geometry.attributes.position.array.slice();
 person.walk(.31,1,.82);person.faceMotion(1,.9);person.actor.updateMatrixWorld(true);
 let changed=0;
 for(let j=0;j<before.length;j++){
   rig.getVertexPosition(j*29,vertex);assert.ok(vertex.toArray().every(Number.isFinite));
   if(vertex.distanceTo(before[j])>.025)changed++;
 }
 assert.ok(changed>55,'walk must actually deform whole arms and legs on the mesh');
 const posed=mesh.geometry.attributes.position.array;
 assert.ok(posed.some((v,i)=>Math.abs(v-initial[i])>.001));
 assert.ok(posed.every(Number.isFinite));
 person.dispose();
}
console.log('All civilian, uniform, and child instances use a continuous skinned body with weighted joints and a moving anatomical head.');
