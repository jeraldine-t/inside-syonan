import * as T from './three.js';
import fullCast from './full-cast.js';

function unpack(x,C){return new C(Uint8Array.from(atob(x),c=>c.charCodeAt(0)).buffer);}
const v=(x,y,z)=>new T.Vector3(x,y,z), basis=new T.Matrix4();
function orient(y,axis){
  const dir=y.clone().normalize();
  const side=(axis||v(1,0,0)).clone().addScaledVector(dir,-dir.dot(axis||v(1,0,0))).normalize();
  if(side.lengthSq()<.0001)side.set(0,0,1).addScaledVector(dir,-dir.z).normalize();
  const normal=side.clone().cross(dir).normalize();
  return basis.makeBasis(side,dir,normal);
}
const cache=new Map();
const bindPose=fullCast.rest.map(([a,b])=>[v(...a),v(...b)]);
function decoded(key){
  if(cache.has(key))return cache.get(key);
  const d=fullCast.figures[key];
  const result={
    positions:Float32Array.from(unpack(d.p,Int16Array),p=>p*.0001),
    index:unpack(d.i,Uint16Array),weights:unpack(d.s,Uint8Array),appearance:unpack(d.q,Uint8Array)
  };
  cache.set(key,result);return result;
}
export function fitBody(body,material,id,colors,skinColor,{child,plainUniform}){
  let variant=id+(child?'-child':plainUniform?'-uniform':'');
  if(!fullCast.figures[variant])variant=id;
  const {positions,index,weights,appearance}=decoded(variant);
  const geo=new T.BufferGeometry();
  geo.setIndex(new T.BufferAttribute(index,1));
  geo.setAttribute('position',new T.BufferAttribute(positions,3));
  const palette=[new T.Color(skinColor),new T.Color(colors[0]),new T.Color(colors[1]),new T.Color(plainUniform?0x463e31:0x514433)];
  const n=positions.length/3, painted=new Float32Array(n*3), uv=new Float32Array(n*2);
  const skinIndex=new Uint16Array(n*4), skinWeight=new Float32Array(n*4), clothes=new Float32Array(n);
  for(let i=0;i<n;i++){
    const k=appearance[i*2], f=appearance[i*2+1]/255;
    const x=positions[i*3], y=positions[i*3+1], z=positions[i*3+2];
    const c=palette[k], light=.88+.21*f;
    let seam=1;
    if(k===1&&z>.036&&Math.abs(x)<.011&&y>.82&&y<1.184){
      seam=Math.abs(x)<.004?.82:.93;
      const ordinal=Math.round((y-.86)/.078), gap=y-(.86+ordinal*.078);
      if(ordinal>=0&&ordinal<=4&&gap*gap+x*x<.000043)seam*=.54;
    }
    painted.set([c.r*light*seam,c.g*light*seam,c.b*light*seam],i*3);
    // Texture samples woven cloth, not the skin or buttons in a portrait.
    const around=(Math.atan2(x-.01,z-.006)/Math.PI+1)*.5;
    const u=.63+((around*2.7+.021*Math.sin(y*24))%1)*.15;
    const t=.22+((y*1.73)%1+1)%1*.24;
    uv.set([u,t],i*2);
    clothes[i]=k===1?1:k===2?2:0;
    for(let j=0;j<4;j++){
      skinIndex[i*4+j]=weights[i*8+j*2];
      skinWeight[i*4+j]=weights[i*8+j*2+1]/255;
    }
  }
  geo.setAttribute('color',new T.BufferAttribute(painted,3));
  geo.setAttribute('skinIndex',new T.BufferAttribute(skinIndex,4));
  geo.setAttribute('skinWeight',new T.BufferAttribute(skinWeight,4));
  geo.setAttribute('isCloth',new T.BufferAttribute(clothes,1));
  geo.setAttribute('tailorUV',new T.BufferAttribute(uv,2));
  geo.computeVertexNormals();geo.computeBoundingSphere();
  const mesh=new T.SkinnedMesh(geo,material);
  mesh.name=id+'-skinned-body';mesh.userData.fullCast=variant;
  mesh.castShadow=true;mesh.receiveShadow=true;mesh.frustumCulled=false;
  body.add(mesh);
  const bones=bindPose.map(([restStart,restEnd],i)=>{
    const bone=new T.Bone();bone.name='cast-joint-'+i;
    bone.position.copy(restStart);
    if(i&&i!==9&&i!==12)bone.quaternion.setFromRotationMatrix(orient(restEnd.clone().sub(restStart)));
    mesh.add(bone);return bone;
  });
  mesh.updateMatrixWorld(true);
  mesh.bind(new T.Skeleton(bones));
  const length=bindPose.map(([a,b])=>a.distanceTo(b));
  const identity=new T.Quaternion();
  function segment(i,a,b,scaled=true){
    bones[i].position.copy(a);
    const diff=b.clone().sub(a);
    bones[i].quaternion.setFromRotationMatrix(orient(diff));
    bones[i].scale.set(1,scaled?T.MathUtils.clamp(diff.length()/length[i],.47,1.45):1,1);
  }
  return {mesh,arm(index,shoulder,elbow,wrist){
    const i=index===0?1:4;
    segment(i,shoulder,elbow);segment(i+1,elbow,wrist);
    segment(i+2,wrist,wrist.clone().add(wrist.clone().sub(elbow).normalize().multiplyScalar(.064)),false);
  },leg(index,hip,knee,ankle,shoe){
    const i=index===0?7:10;
    segment(i,hip,knee);segment(i+1,knee,ankle);
    bones[i+2].position.copy(ankle);
    bones[i+2].quaternion.copy(shoe?.quaternion||identity);
  },dispose(){mesh.skeleton.dispose();geo.dispose();mesh.removeFromParent();}};
}
