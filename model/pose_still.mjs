// Convert the same posed Three.js household used in the visitor's room into
// world-space triangles for Blender's CPU rendering of the accessible still.
import * as T from '../public/assets/three.js';
import {makeHousehold} from '../public/assets/household.js';
import {makeRoute} from '../public/assets/route.js';
import {makeStreet} from '../public/assets/street.js';
const world = new T.Scene();
const household = makeHousehold(world);
const location=process.argv[3]||'kitchen';
const street=location==='lane'?makeStreet(world):null;
street?.setYear(Number(process.argv[2]||1942));
const camera=new T.PerspectiveCamera(58,1.41,.016,22);
const route=makeRoute(world,camera,new T.Group(),null);
if(location==='shelter')household.meshes.visible=false;
if(['lane','school','home'].includes(location))route.openDoor();
route.setYear(Number(process.argv[2]||1942));
household.setChopping(location==='home');
household.frame(.22,process.argv[2] === "1945" ? 1 : 0,false);
route.frame(1,true);
world.updateMatrixWorld(true);
const result = [];
const vertex = new T.Vector3();
world.traverseVisible(obj=>{
  if(!obj.isMesh || obj.userData.lightOnly)return;
  // Keep the still exporter small on mobile-scale batched figures.
  let ancestor=obj;
  while(ancestor && !ancestor.userData.figure)ancestor=ancestor.parent;
  if(ancestor){
    const id=ancestor.userData.figure;
    if(location==='school' ? !['clara','ravi'].includes(id) :
        location==='lane' ? !['lin','amina','passer'].includes(id) : !['resident','passer'].includes(id))return;
  }
  const pos = obj.geometry.getAttribute('position');
  const points=[];
  for(let i=0;i<pos.count;i++){
    vertex.fromBufferAttribute(pos,i).applyMatrix4(obj.matrixWorld);
    points.push([vertex.x,-vertex.z,vertex.y].map(x=>Math.round(x*1e5)/1e5));
  }
  const indices=obj.geometry.index?.array || Uint32Array.from({length:pos.count},(_,i)=>i);
  const faces=[];
  for(let i=0;i<indices.length;i+=3)faces.push([indices[i],indices[i+1],indices[i+2]]);
  const part={points,faces,color:obj.material.color.toArray()};
  if(obj.geometry.attributes.color)part.vertexColors=Array.from(obj.geometry.attributes.color.array,x=>Math.round(x*1e4)/1e4);
  const cloth=obj.geometry.getAttribute('isCloth');
  if(cloth && ancestor){
    const zones=Array.from({length:faces.length},(_,i)=>cloth.getX(indices[i*3]));
    if(zones.some(value=>value>0)){
      part.garmentImage='faces/'+ancestor.userData.figure+'-shirt.jpg';
      part.garmentZones=zones;
      part.tailorUV=Array.from(obj.geometry.getAttribute('tailorUV').array,x=>Math.round(x*1e5)/1e5);
    }
  }
  if(obj.userData.portrait)part.headY=Array.from({length:pos.count},(_,i)=>pos.getY(i));
  if(obj.userData.portrait || obj.userData.action==='card'){
    if(obj.userData.expression>.55)part.expression=true;
    part.image=obj.userData.portrait?'faces/'+obj.userData.portrait+(part.expression?'-expression':'')+'-wrap.jpg':'ration-card.jpg';
    part.uv=Array.from(obj.geometry.getAttribute('uv').array);
    if(obj.userData.portrait && obj.geometry.hasAttribute('frontUV')){
      part.frontUV=Array.from(obj.geometry.getAttribute('frontUV').array);
      part.frontWeight=Array.from(obj.geometry.getAttribute('frontWeight').array);
      if(obj.geometry.hasAttribute('throatUV')){
        part.throatUV=Array.from(obj.geometry.getAttribute('throatUV').array);
        part.throatWeight=Array.from(obj.geometry.getAttribute('throatWeight').array);
      }
      part.frontImage='faces/'+obj.userData.portrait+(part.expression?'-front-expression':'')+'.jpg';
    }
  }
  result.push(part);
});
process.stdout.write(JSON.stringify(result));
street?.dispose();
household.dispose();
