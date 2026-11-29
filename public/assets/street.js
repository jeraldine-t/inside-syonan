import * as T from './three.js';
import {mergeGeometries} from './geometry-utils.js';

const TAU=2*Math.PI;
const V=(x,y,z)=>new T.Vector3(x,y,z);
const up=V(0,1,0);

// Everything in this street is modelled here in metres. Each group batches
// geometry by material so the detailed spokes, leaves, and stall fittings
// do not cost a draw call apiece.
export function makeStreet(world) {
  const root=new T.Group();root.name='Neighbourhood street';world.add(root);
  const geometries=[],materials=[],textures=[];
  let seed=26271;
  function rand(){seed=(1664525*seed+1013904223)>>>0;return seed/4294967296;}
  function mat(color,options={}) {
    const m=new T.MeshStandardMaterial({color,roughness:.83,...options});materials.push(m);return m;
  }
  const finish=mat(0xffffff,{vertexColors:true,side:T.DoubleSide});
  const metal=mat(0xffffff,{vertexColors:true,metalness:.43,roughness:.6,side:T.DoubleSide});
  const cube=new T.BoxGeometry(1,1,1),ball=new T.SphereGeometry(1,12,9);
  function batch(name) {
    const group=new T.Group();group.name=name;root.add(group);
    const lists=new Map();
    function add(geo,col,pos,scale,rotation=null,m=finish){
      const g=geo.index?geo.toNonIndexed():geo.clone();
      if(!g.getAttribute('uv'))g.setAttribute('uv',new T.Float32BufferAttribute(new Float32Array(g.attributes.position.count*2),2));
      const c=new T.Color(col),colors=new Float32Array(g.attributes.position.count*3);
      for(let i=0;i<colors.length;i+=3){colors[i]=c.r;colors[i+1]=c.g;colors[i+2]=c.b;}
      g.setAttribute('color',new T.BufferAttribute(colors,3));
      const q=rotation?.isQuaternion?rotation:new T.Quaternion().setFromEuler(new T.Euler(...(rotation||[0,0,0])));
      g.applyMatrix4(new T.Matrix4().compose(V(...pos),q,V(...scale)));
      if(!lists.has(m))lists.set(m,[]);lists.get(m).push(g);
    }
    function box(c,x,y,z,w,h,d,rot,m){add(cube,c,[x,y,z],[w,h,d],rot,m);}
    function oval(c,x,y,z,w,h,d,rot,m){add(ball,c,[x,y,z],[w,h,d],rot,m);}
    function rod(c,a,b,r1,r2=r1,m=finish,n=7) {
      const axis=V(...b).sub(V(...a));if(axis.length()<.0001)return;
      const mid=V(...a).lerp(V(...b),.5),q=new T.Quaternion().setFromUnitVectors(up,axis.clone().normalize());
      const shape=new T.CylinderGeometry(r2,r1,axis.length(),n);add(shape,c,mid.toArray(),[1,1,1],q,m);shape.dispose();
    }
    function ring(c,x,y,z,r,t,m=finish,rot=null) {
      const shape=new T.TorusGeometry(r,t,6,34);add(shape,c,[x,y,z],[1,1,1],rot,m);shape.dispose();
    }
    function done(){
      for(const [m,parts] of lists){const g=mergeGeometries(parts);for(const p of parts)p.dispose();geometries.push(g);const o=new T.Mesh(g,m);o.castShadow=o.receiveShadow=true;group.add(o);}
      lists.clear();return group;
    }
    return {group,add,box,rod,ring,oval,done};
  }
  // A crooked trunk divides into slim, tapered branches. Angular variation,
  // pointed leaves with raised midribs, and gaps between sprays transmit light.
  const trees=batch('Rain trees, shrubs and coconut palms'),leaves=[],leafColors=[];
  function leaf(x,y,z,a,len,width,drop,color){
    const dx=Math.cos(a),dz=Math.sin(a),p=V(x,y,z),end=p.clone().add(V(dx*len,drop,dz*len));
    const mid=p.clone().lerp(end,.52),left=mid.clone().add(V(-dz*width,.016,dx*width)),right=mid.clone().add(V(dz*width,.025,-dx*width));
    mid.y+=width*.38;
    const col=new T.Color(color);
    for(const v of [p,left,mid,left,end,mid,end,right,mid,right,p,mid]){leaves.push(v.x,v.y,v.z);leafColors.push(col.r,col.g,col.b);}
  }
  const bark=[0x665647,0x725f4b,0x806952],fol=[0x4a6645,0x698657,0x839159,0x566f43,0x74834d];
  function rainTree(x,z,h,spread){
    const trunk=[x+.18,h*.60,z-.09];trees.rod(bark[0],[x,-.16,z],trunk,h*.038,h*.025,finish,10);
    for(let i=0;i<4;i++){const a=i*1.6;trees.rod(bark[0],[x+Math.cos(a)*.32,-.09,z+Math.sin(a)*.31],[x+.024,.54,z],.085,.043);}
    for(let i=0;i<8;i++){
      const a=i*2.40+rand()*.35,dx=Math.cos(a),dz=Math.sin(a);
      const joint=[x+dx*spread*.53,h*(.68+.22*rand()),z+dz*spread*.52];
      trees.rod(bark[i%3],trunk,joint,h*.019,.033);
      for(let j=0;j<3;j++){
        const branchAngle=a+(j-1)*.56,ex=joint[0]+Math.cos(branchAngle)*spread*.55,ez=joint[2]+Math.sin(branchAngle)*spread*.55,ey=joint[1]+.4+rand()*.48;
        trees.rod(bark[1],joint,[ex,ey,ez],.033,.009);
        for(let k=0;k<16;k++){
          const ka=rand()*TAU,r=rand()*.49,sx=ex+Math.cos(ka)*r,sy=ey+rand()*.35,sz=ez+Math.sin(ka)*r;
          const a2=rand()*TAU;for(let m=0;m<4;m++)leaf(sx,sy,sz,a2+m*1.48,.17+rand()*.16,.039+rand()*.025,-rand()*.14,fol[(i+j+k+m)%5]);
        }
      }
    }
  }
  function palm(x,z,h){
    const crown=[x+.32,h,z-.12];
    trees.rod(0x8f8170,[x,-.18,z],[x+.08,h*.52,z-.04],.146,.105,finish,12);
    trees.rod(0x9d8c72,[x+.08,h*.52,z-.04],crown,.109,.074,finish,12);
    for(let j=0;j<18;j++){
      const t=j/18;trees.ring(0x796d58,x+.32*t*t,h*t,z-.12*t,.141-.070*t,.006,finish,[Math.PI/2,0,0]);
    }
    for(let i=0;i<12;i++){
      const a=i*2.4,r=1.7+rand()*.72,dx=Math.cos(a),dz=Math.sin(a);
      let prev=crown;
      for(let j=1;j<=10;j++){
        const t=j/10,p=[crown[0]+r*dx*t,h+.79*Math.sin(t*3.3)-.23*t,crown[2]+r*dz*t];
        trees.rod(0x858556,prev,p,.024*(1-t)+.004,.016*(1-t)+.002);
        for(const side of [-1,1])leaf(p[0],p[1],p[2],a+side*.85,.64*Math.sin(Math.PI*t)+.15,.043,-.18-.24*Math.sin(Math.PI*t),fol[(i+j)%5]);
        prev=p;
      }
    }
    for(let i=0;i<4;i++)trees.oval(0x81724a,crown[0]+.09*Math.cos(i),h-.14-.045*i,crown[2]+.1*Math.sin(i),.082,.12,.091);
  }
  for(const [x,z,h,r] of [[-2.6,-6.8,3.9,1.2],[5.7,-8.55,4.2,1.65],[14.1,-6.19,3.9,1.55],[-5.4,-7.0,4.3,1.75],[4.2,-12.4,5.0,1.8],[13.1,-12.2,4.6,1.6],[19.0,-10.45,4.45,1.65],[19.78,-7.87,4.75,1.85],[21.27,-4.36,4.6,1.6],[19.76,-.96,4.2,1.63]])rainTree(x,z,h,r);
  for(const [x,z,h] of [[-4.1,-8.8,5.8],[5.4,-10.5,5.3],[11.82,-3.55,4.7],[15.0,-5.3,5.1],[18.75,-6.54,5.3],[20.56,-11.54,5.5]])palm(x,z,h);
  for(let i=0;i<60;i++){
    const x=-3.9+rand()*19;if(x>-.4&&x<1.5)continue;
    const z=-3.62+rand()*.45,y=rand()*.36;for(let j=0;j<12;j++)leaf(x,y,z,j*2.4,.15+rand()*.18,.038,.09+rand()*.12,fol[j%5]);
  }
  const foliage=new T.BufferGeometry();foliage.setAttribute('position',new T.Float32BufferAttribute(leaves,3));foliage.setAttribute('color',new T.Float32BufferAttribute(leafColors,3));foliage.computeVertexNormals();geometries.push(foliage);
  const breeze={value:0};
  const leafFinish=mat(0xffffff,{vertexColors:true,side:T.DoubleSide});
  leafFinish.onBeforeCompile=shader=>{
    shader.uniforms.breezeTime=breeze;
    shader.vertexShader='uniform float breezeTime;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      float sway=smoothstep(0.4,4.0,position.y)*0.029;
      transformed.x+=sway*sin(1.35*breezeTime+position.z*0.82+position.x*0.41);
      transformed.z+=sway*0.47*cos(breezeTime+position.y+position.x*0.62);
    `);
  };
  const leafMesh=new T.Mesh(foliage,leafFinish);leafMesh.castShadow=leafMesh.receiveShadow=true;trees.group.add(leafMesh);trees.done();

  const iron=0x3c4240,nickel=0xb7b3a1,rubber=0x33332c,leather=0x714c36,wood=0x866343;
  function cycle(b,x,z,paint,sidecar=false){
    const Y=-.105;const point=(p)=>[x+p[0],Y+p[1],z+(p[2]||0)];
    const tube=(c,a,d,r,m=metal)=>b.rod(c,point(a),point(d),r,r,m);
    function wheel(cx,cz=0){
      const rad=.33;b.ring(rubber,x+cx,Y+.355,z+cz,rad,.027);
      b.ring(nickel,x+cx,Y+.355,z+cz,rad-.021,.009,metal);
      for(let i=0;i<22;i++){
        const t=TAU*i/22; tube(nickel,[cx,.355,cz+(i%2?.03:-.03)],[cx+Math.cos(t)*.302,.355+Math.sin(t)*.302,cz],.0023);
      }
      tube(nickel,[cx,.355,cz-.06],[cx,.355,cz+.06],.018);
    }
    wheel(-.53);wheel(.54);
    for(const [a,d] of [[[0,.31],[-.15,.83]],[[-.15,.83],[.35,.79]],[[.35,.79],[0,.31]],[[.35,.79],[.54,.355]],[[-.53,.355],[-.15,.83]],[[-.53,.355],[0,.31]]])tube(paint,a,d,.02);
    tube(nickel,[-.15,.83],[-.17,.92],.013);b.oval(leather,x-.184,Y+.944,z,.11,.028,.073);
    tube(paint,[.35,.79],[.319,.974],.018);
    tube(nickel,[.319,.974,-.169],[.319,.974,.169],.014);
    for(const s of [-1,1])tube(rubber,[.319,.974,s*.169],[.239,.979,s*.211],.017);
    b.ring(nickel,x,Y+.31,z+.046,.085,.009,metal);
    tube(nickel,[-.096,.24,.057],[.096,.38,.057],.011);
    for(const s of [-1,1])tube(rubber,[s*.096,.31+s*.07,.057],[s*.096,.31+s*.07,.126],.016);
    tube(iron,[-.735,.72],[-.34,.72],.013);tube(iron,[-.49,.36],[-.72,.72],.008);
    if(sidecar){
      wheel(.015,.82);
      tube(iron,[-.37,.40,0],[-.37,.40,.81],.024);tube(iron,[.20,.39,0],[.20,.39,.81],.024);
      b.box(0xa19171,x-.03,Y+.44,z+.50,.83,.063,.52);
      b.box(0x995f49,x-.20,Y+.59,z+.48,.39,.10,.48);
      b.box(0x805644,x-.40,Y+.78,z+.48,.05,.35,.5,[0,0,.11]);
      for(const zz of [.205,.76]){
        tube(nickel,[-.40,.54,zz],[-.51,1.38,zz],.016);
        tube(nickel,[.22,.49,zz],[.16,1.36,zz],.013);
        tube(wood,[-.38,.755,zz],[.10,.755,zz],.023);
      }
      const cover=new T.BufferGeometry(),raw=[];
      for(let i=0;i<8;i++){
        const l=x-.62+i*.115,r=l+.115,hh=k=>Y+1.39+.105*Math.sin(k*Math.PI/8);
        raw.push(l,hh(i),z+.15,r,hh(i+1),z+.15,r,hh(i+1),z+.82,l,hh(i),z+.15,r,hh(i+1),z+.82,l,hh(i),z+.82);
      }
      cover.setAttribute('position',new T.Float32BufferAttribute(raw,3));cover.computeVertexNormals();b.add(cover,0x6d7056,[0,0,0],[1,1,1]);cover.dispose();
    }
  }
  // East Singapore's interwar terraces form a continuous street edge beyond
  // the sheltered stalls. Keep the school entrance and visitor lane clear.
  const row=batch('Joo Chiat inspired interwar shophouse frontage');
  for(let bay=0;bay<4;bay++){
    const x=-6+3.35*bay, plaster=[0xc0ad89,0xb3b399,0xc9b898,0xb2aa94][bay];
    row.box(plaster,x,2.48,-9.40,3.34,5.16,2.9);
    row.box(0x887968,x,.015,-7.34,3.35,.20,1.45);
    row.box(plaster,x,2.47,-7.37,3.35,.20,1.52);
    row.box(plaster,x,3.68,-6.78,3.35,2.27,.23);
    row.box(0xd1c2a6,x,4.94,-6.72,3.4,.18,.40);
    row.box(plaster,x-1.55,1.18,-6.74,.24,2.48,.26);
    row.box(0x52483a,x,1.04,-7.86,1.95,2.02,.16);
    for(const ox of [-.83,0,.83]){
      row.box(0x504d42,x+ox,3.63,-6.63,.68,1.28,.10);
      for(let n=0;n<8;n++)row.box(0x68766a,x+ox,3.13+n*.14,-6.55,.60,.105,.075,[-.18,0,0]);
      row.box(0xcfc2a3,x+ox,2.94,-6.54,.80,.10,.25);
    }
    row.box(0x865744,x,5.05,-8.01,3.36,.16,3.10,[-.13,0,0]);
  }
  const frontage=row.done();
  // Return the terrace across the far junction so its upper shutters are
  // visible on approach from the house as well as from the stall counter.
  const opposite=frontage.clone();
  opposite.rotation.y=-Math.PI/2;
  opposite.position.set(8.15,0,-4.8);
  root.add(opposite);
  const shelter=batch('Shared roadside hawker shelter');
  for(const x of [-2.30,-.15])for(const z of [-6.55,-5.89])
    shelter.box(wood,x,1.02,z,.074,2.25,.074);
  shelter.box(0x917d56,-1.23,2.15,-6.23,2.54,.10,1.16,[.14,0,0]);
  for(let i=0;i<23;i++)shelter.box(0x796a4e,-2.43+i*.11,2.10,-5.72,.095,.05,.24,[.30,0,0]);
  shelter.done();
  const bicycles=batch('Lane cycle rack');
  cycle(bicycles,2.88,-3.53,0x355249);const earlyBike=bicycles.done();
  const rack=batch('Cycle stand');
  for(const x of [2.57,3.16,3.75]){rack.rod(iron,[x,-.10,-3.60],[x,.27,-3.59],.019);rack.rod(iron,[x,.27,-3.59],[x,.27,-3.36],.018);rack.rod(iron,[x,.27,-3.36],[x,-.1,-3.35],.019);}
  rack.done();
  const taxi=batch('Cycle trishaw');cycle(taxi,6.28,-3.59,0x45564e,true);const trishaw=taxi.done();
  const stalls=batch('Provisions counter and food stalls');
  function table(x,z,w,d,h){
    for(const s of [-1,1])for(const k of [-1,1])stalls.box(0x735b43,x+s*(w*.45),h*.42-.06,z+k*d*.40,.054,h+.11,.050);
    for(let i=0;i<5;i++)stalls.box(i%2?wood:0x957453,x,h,z-d/2+(i+.5)*d/5,w,.046,d/5-.004);
  }
  table(-1.24,-6.18,1.38,.47,.70);
  // The registered counter has a bound household ledger and metal measures.
  stalls.box(0x584c36,-1.44,.746,-6.14,.47,.043,.28,[0,.13,0]);
  stalls.box(0xc2ac7c,-1.44,.771,-6.14,.448,.013,.266,[0,.13,0]);
  for(let i=0;i<9;i++)stalls.box(0x857a60,-1.42,.779,-6.24+i*.021,.365,.0013,.0015,[0,.13,0]);
  for(let i=0;i<3;i++)stalls.rod(i%2?nickel:0x9a947d,[-.90+i*.092,.722,-6.22],[-.90+i*.092,.85+i*.017,-6.22],.040,.046,metal,16);
  const provisionsLabel=new T.PlaneGeometry(.53,.18);
  function sign(text){
    if(typeof document==='undefined')return null;
    const c=document.createElement('canvas');c.width=512;c.height=128;
    const cx=c.getContext('2d');if(!cx)return null;
    cx.fillStyle='#c4ac7e';cx.fillRect(0,0,512,128);cx.strokeStyle='#776045';cx.lineWidth=4;cx.strokeRect(6,6,500,116);
    cx.fillStyle='#3f3a2c';cx.textAlign='center';cx.textBaseline='middle';cx.font='bold 46px Georgia';cx.fillText(text,256,66);
    const tex=new T.CanvasTexture(c);tex.colorSpace=T.SRGBColorSpace;textures.push(tex);return mat(0xffffff,{map:tex});
  }
  const label=sign('PROVISIONS');if(label){
    const ob=new T.Mesh(provisionsLabel,label);ob.position.set(-1.24,.625,-5.931);root.add(ob);geometries.push(provisionsLabel);
  }else provisionsLabel.dispose();
  table(6.05,-6.29,1.07,.52,.50);
  const sack=0x9c895f;
  for(let i=0;i<2;i++){
    const x=5.79+i*.42,z=-6.31;stalls.oval(sack,x,.62,z,.158,.130,.146);stalls.ring(0x796d4b,x,.706,z,.115,.018,finish,[Math.PI/2,0,0]);
    for(let j=0;j<20;j++){const t=j*2.4,r=.104*Math.sqrt(j/20);stalls.oval(i?0xa18450:0xd4c7a1,x+r*Math.cos(t),.711+.036*(1-r/.11),z+r*Math.sin(t),i?.024:.013,.012,.015);}
  }
  for(let j=0;j<6;j++)stalls.oval(0x846546,5.96+j*.066,.55,-6.07,.044,.032,.10,[.12,j*.62,0]);
  // A folded working kerchief and a spare handle belong to Lin Mei,
  // who is occupied with a neighbour at this stop, outside working hours.
  stalls.box(0x9d4435,3.14,.727,-5.47,.31,.022,.18,[0,.21,0]);
  stalls.box(0xb75540,3.18,.743,-5.48,.24,.014,.124,[0,.35,0]);
  stalls.box(0x983a32,3.08,.651,-5.431,.139,.143,.014,[.13,.06,-.09]);
  stalls.ring(0x97744f,3.51,.734,-5.63,.081,.009,finish,[Math.PI/2,.12,0]);
  stalls.done();
  cube.dispose();ball.dispose();
  function setYear(year){earlyBike.visible=year<1943.65;trishaw.visible=year>=1943.55;}
  setYear(1942);
  return {setYear,step(dt){if(Number.isFinite(dt))breeze.value=(breeze.value+dt)%3600;},dispose(){root.removeFromParent();for(const g of geometries)g.dispose();for(const m of materials)m.dispose();for(const t of textures)t.dispose();}};
}
