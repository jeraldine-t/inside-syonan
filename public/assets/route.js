import * as T from './three.js';
import {makePantryStates} from './pantry.js';

export const places = {
  bedroom: {eye:[.10,1.43,5.42],target:[-1.30,.86,3.62]},
  kitchen: {eye:[-.08,1.46,1.79],target:[.02,.98,-.07]},
  lane: {eye:[.68,1.37,-4.58],target:[3.74,1.08,-5.75]},
  market: {eye:[15.20,1.37,-2.38],target:[16.57,1.10,-2.11]},
  garden: {eye:[17.93,1.40,-8.83],target:[16.30,.70,-7.84]},
  school: {eye:[9.26,1.41,-6.58],target:[9.27,1.27,-10.61]},
  home: {eye:[-1.49,1.34,.54],target:[-.62,.986,-.14]}
};
export const inhabitants = {
  lin:{name:'Lin Mei',place:'lane',identity:'Chinese',routine:'Brings a basket to the sharing bench.'},
  amina:{name:'Amina',place:'lane',identity:'Malay',routine:'Passes a wrapped parcel at the bench.'},
  ravi:{name:'Ravi',place:'school',identity:'Indian',routine:'Works out a sum on a slate.'},
  clara:{name:'Clara',place:'school',identity:'Eurasian',routine:'Collects slates from the desks.'}
};

// Continuous walkable ground. The bedroom and school connect through real
// openings; solid walls, the bed, kitchen furniture and desks block the route.
const obstacle = [
  [-1.26,1.26,-.60,.98],[-1.45,.47,-1.30,-.69],[-2.86,-1.08,-1.64,-.81],
  [1.15,1.69,-.57,-.03],[2.40,2.87,.46,1.54],
  [-2.75,-1.54,2.94,5.36],[-1.64,-.85,3.31,4.02],[1.05,2.82,4.11,5.01],
  [2.70,4.62,-6.05,-5.25],[16.20,17.34,-2.02,-1.47]
];
for(const x of [7.28,8.31,10.19,11.22])for(const z of [-7.35,-8.93]){
  obstacle.push([x-.50,x+.50,z-.32,z+.62]);
}
const inside = (x,z,a,b,c,d)=>x>=a && x<=b && z>=c && z<=d;
const floors=[
  [-2.71,2.70,-1.76,2.05],[-.47,.47,1.98,2.56],[-2.70,2.69,2.48,5.53],
  [-2.67,2.70,-3.33,-2.17],[.03,1.31,-4.21,-3.17],[-2.75,12.85,-5.88,-4.07],
  [8.66,9.86,-6.42,-5.76],[6.58,11.91,-10.69,-6.31],[12.34,14.83,-5.83,-4.15],[14.20,16.08,-8.98,-1.47],[14.34,18.24,-3.08,-1.46],[14.30,18.25,-9.23,-7.37],[11.72,14.61,-8.35,-7.57]
];
const threshold=[.19,1.23,-2.30,-1.65];
export function canWalk(x,z,doorOpen=true) {
  return (floors.some(r=>inside(x,z,...r)) || (doorOpen && inside(x,z,...threshold))) &&
    !obstacle.some(rect=>inside(x,z,...rect));
}
const boundaries=[...floors,...obstacle,threshold];
function clearSegment(p,q,doorOpen){
  const dx=q.x-p.x,dz=q.z-p.z,ts=[0,1];
  for(const [x0,x1,z0,z1] of boundaries){
    if(dx)for(const x of [x0,x1]){const t=(x-p.x)/dx;if(t>0&&t<1)ts.push(t);}
    if(dz)for(const z of [z0,z1]){const t=(z-p.z)/dz;if(t>0&&t<1)ts.push(t);}
  }
  ts.sort((a,b)=>a-b);
  for(let i=1;i<ts.length;i++){
    const t=(ts[i-1]+ts[i])*.5;
    if(!canWalk(p.x+dx*t,p.z+dz*t,doorOpen))return false;
  }
  return true;
}
export function currentPlace(x,z){
  if(z>2.23)return 'bedroom';
  if(x>=14.00 && z>-4.0)return 'market';
  if(x>=14.00 && z<-6.27)return 'garden';
  if(x>6.31 && x<12.1 && z<-6.07)return 'school';
  if(z<-2.08)return 'lane';
  return 'kitchen';
}
const step=.17;
const key=(x,z)=>x+','+z;
export function pathTo(start,end,doorOpen=true){
  const a=[Math.round(start.x/step),Math.round(start.z/step)];
  const b=[Math.round(end.x/step),Math.round(end.z/step)];
  const visited = new Map([[key(...a),null]]), open=[a];
  let found;
  for(let i=0;i<open.length;i++){
    const cell=open[i], [x,z]=cell;
    if(x===b[0] && z===b[1]){found=cell;break;}
    const choices=[[x+1,z],[x-1,z],[x,z+1],[x,z-1]];
    choices.sort((a,c)=>Math.hypot(a[0]-b[0],a[1]-b[1])-Math.hypot(c[0]-b[0],c[1]-b[1]));
    for(const next of choices){
      const k=key(...next);
      if(visited.has(k)||!canWalk(next[0]*step,next[1]*step,doorOpen))continue;
      visited.set(k,cell);open.push(next);
    }
  }
  if(!found)return [];
  let last,points=[];
  while(found){points.push(new T.Vector3(found[0]*step,1.46,found[1]*step));last=found;found=visited.get(key(...last));}
  points.reverse();points[0]=start.clone();points[points.length-1]=end.clone();
  // String-pull the grid path to avoid zig-zag cornering while respecting furniture.
  const smooth=[points[0]];
  for(let i=0;i<points.length-1;){
    let best=i+1;
    for(let j=i+2;j<points.length;j++){
      if(!clearSegment(points[i],points[j],doorOpen))break;
      best=j;
    }
    smooth.push(points[best]);i=best;
  }
  return smooth.slice(1);
}

export function makeRoute(world,camera,model,cardMap) {
  const room=new T.Group();room.name='Visit route';world.add(room);
  const door=new T.Group();room.add(door);door.position.set(.075,.011,-1.96);
  const mats=new Map();
  model.traverse(o=>{if(o.material)mats.set(o.material.name,o.material);});
  const ownedMats=new Set(),ownedGeometry=new Set();
  function material(name,color){
    if(mats.has(name))return mats.get(name);
    const m=new T.MeshStandardMaterial({color,roughness:.82});mats.set(name,m);ownedMats.add(m);return m;
  }
  const pantry=makePantryStates(room,material);
  const oak=material('teak',0x76543a),iron=material('iron',0x504b40),sage=material('greenlight',0x7e8569);
  function mesh(parent,geom,mat,x=0,y=0,z=0){
    const o=new T.Mesh(geom,mat);parent.add(o);o.position.set(x,y,z);o.castShadow=true;o.receiveShadow=true;ownedGeometry.add(geom);return o;
  }
  const cube=new T.BoxGeometry(1,1,1);
  function box(parent,mat,x,y,z,w,h,d){const o=mesh(parent,cube,mat,x,y,z);o.scale.set(w,h,d);return o;}
  for(let i=0;i<7;i++)box(door,sage,.09+i*.177,1.17,0,.173,2.32,.054);
  for(const side of [-1,1]){
    for(const y of [.21,1.89])box(door,oak,.625,y,side*.035,1.22,.087,.037);
  }
  const brace=box(door,oak,.63,1.06,.052,.070,2.04,.046);brace.rotation.z=-.53;
  for(const y of [.25,1.84])box(door,iron,.055,y,.072,.18,.041,.023);
  box(door,iron,1.075,1.02,.086,.076,.044,.055);
  door.traverse(o=>o.userData.action='door');
  const paper=material('Original ration card',0xffffff);
  paper.map=cardMap;paper.side=T.DoubleSide;paper.color.set(0xffffff);paper.needsUpdate=true;
  const cardShape=new T.PlaneGeometry(.182,.112);
  const card=mesh(room,cardShape,paper,-1.17,.497,3.64);
  card.rotation.set(-Math.PI/2,0,-.14);card.userData.action='card';
  const held=new T.Group();held.name='Held provisions card';camera.add(held);
  const front=mesh(held,cardShape,paper);
  front.castShadow=front.receiveShadow=false;
  const skin=material('Visitor hand',0x976e54);
  const finger=new T.SphereGeometry(1,10,8);
  const thumb=mesh(held,finger,skin,-.070,-.047,.005);thumb.scale.set(.011,.022,.007);thumb.rotation.z=.62;
  const palm=mesh(held,finger,skin,-.094,-.083,-.004);palm.scale.set(.025,.044,.010);palm.rotation.z=.52;
  held.visible=false;
  // Sun from the side of the open threshold reaches the lane between the
  // roofs. Feathered contact patches give the light a soft edge on wet earth.
  const thresholdLight=new T.PointLight(0xffcf89,5.4,7,2);
  thresholdLight.position.set(1.85,2.17,-3.10);room.add(thresholdLight);
  const laneLight=new T.DirectionalLight(0xffc78e,.66);
  laneLight.position.set(13.7,5.7,-6.87);laneLight.target.position.set(1,0,-5.16);
  room.add(laneLight,laneLight.target);
  const lightMat=new T.MeshBasicMaterial({vertexColors:true,transparent:true,depthWrite:false,side:T.DoubleSide,toneMapped:false});
  ownedMats.add(lightMat);
  function streak(a,b,z,w,h,drift,strength){
    const pts=[],colors=[],indices=[];
    for(let i=0;i<5;i++){
      const t=i/4,fade=Math.sin(t*Math.PI);
      for(const k of [-1,0,1]){
        pts.push(T.MathUtils.lerp(a,b,t),h,z+t*drift+k*w*(.38+.62*fade));
        colors.push(.95,.56,.24,(1-Math.abs(k))*strength*fade);
      }
      if(i<4)for(let k=0;k<2;k++){
        const n=i*3+k;indices.push(n,n+3,n+1,n+1,n+3,n+4);
      }
    }
    const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pts,3));g.setAttribute('color',new T.Float32BufferAttribute(colors,4));g.setIndex(indices);
    const o=mesh(room,g,lightMat);o.castShadow=o.receiveShadow=false;o.userData.lightOnly=true;
  }
  streak(-1.8,11.7,-4.42,.33,-.095,-.64,.19);
  streak(-.80,9.25,-4.91,.21,-.093,-.44,.15);
  for(let i=0;i<3;i++)streak(-.4,1.37,-2.79-i*.16,.045,-.002,.22,.18);
  const boardChalk=material('Chalk marks',0xd1cbb1);
  for(let r=0;r<3;r++){
    for(let j=0;j<4-r;j++)box(room,boardChalk,8.62+j*.072,1.76-r*.21,-10.738,.012,.075,.005);
    box(room,boardChalk,9.1,1.73-r*.21,-10.738,.065,.009,.005);
    box(room,boardChalk,9.1,1.76-r*.21,-10.738,.065,.009,.005);
    for(let j=0;j<4-r;j++)box(room,boardChalk,9.32+j*.071,1.76-r*.21,-10.738,.013,.066,.005);
  }
  const slates=[];
  for(const x of [7.28,8.31,10.19,11.22]){
    for(let j=0;j<3;j++)slates.push(box(room,boardChalk,x-.08,.674,-7.35+j*.033,.072+.033*j,.001,.004));
  }
  const bundles=[];
  for(let i=0;i<7;i++){
    const o=mesh(room,finger,material('Wrapped provisions',0x988864),3.23+Math.sin(i*2.4)*.085,.83+Math.floor(i/4)*.08,-5.67+Math.cos(i*2.4)*.06);
    o.scale.set(.066,.063,.084);bundles.push(o);
  }
  let doorOpen=false,opening=0,carrying=false,lift=0,year=0,wet=0;
  function openDoor(){doorOpen=true;}
  function takeCard(){carrying=true;card.visible=false;held.visible=true;}
  function setYear(value){
    year=T.MathUtils.clamp((value-1942)/3,0,1);pantry.setYear(value);
    setLight();
    bundles.forEach((o,i)=>{o.scale.y=.063*(1-.61*year);o.visible=i<7-Math.round(year*5);});
    slates.forEach((o,i)=>{o.visible=i<(4+Math.round(year*8));});
  }
  function setLight(){
    thresholdLight.intensity=(5.4-1.6*year)*(1-.48*wet);
    laneLight.intensity=(.66-.21*year)*(1-.61*wet);
    lightMat.opacity=1-.75*wet;lightMat.transparent=true;
  }
  function frame(dt,reduced){
    const previous=opening;
    const target=doorOpen?1:0;
    opening=reduced?target:T.MathUtils.damp(opening,target,4.8,dt);
    door.rotation.y=opening*1.48;
    if(carrying){
      lift=reduced?1:T.MathUtils.damp(lift,1,5.4,dt);
      const hh=Math.tan(camera.fov*Math.PI/360)*.32;
      const hw=hh*camera.aspect,size=Math.min(1,hw/.26);
      held.scale.setScalar(size*.79);
      held.position.set(-hw*.63,-hh*.62-(1-lift)*.16,-.32);
      held.rotation.set(-.18,.24,-.13);
    }
    return Math.abs(previous-opening)>.008;
  }
  return {room,openDoor,takeCard,stowCard(){carrying=false;lift=0;held.visible=false;card.visible=true;},setYear,setWeather(value){wet=value;setLight();},frame,door,card,held,
    get isOpen(){return doorOpen;},get isCarrying(){return carrying;},
    dispose(){pantry.dispose();held.removeFromParent();room.removeFromParent();ownedGeometry.forEach(g=>g.dispose());ownedMats.forEach(m=>m.dispose());cardMap?.dispose();}
  };
}
