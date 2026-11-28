import * as T from './three.js';
import {mergeGeometries} from './geometry-utils.js';

// Four reversible tableaux. Contents, colors, repairs and quantities are
// illustrative staging, never measurements or dates from a witness account.
export function makePantryStates(parent,material){
  const groups=[],geometries=new Set(),staged=[];
  const box=new T.BoxGeometry(1,1,1);
  const pot=new T.LatheGeometry([[.01,0],[.060,0],[.088,.023],[.109,.10],[.105,.179],[.076,.207],[.075,.221],[.083,.224],[.083,.237],[.062,.237],[.062,.22]].map(([x,y])=>new T.Vector2(x,y)),20);
  const basket=new T.LatheGeometry([[.01,0],[.085,0],[.115,.014],[.162,.14],[.169,.153],[.164,.165],[.154,.164],[.105,.040],[.043,.020]].map(([x,y])=>new T.Vector2(x,y)),20);
  const tube=new T.CylinderGeometry(.05,.043,.27,9);
  const mats={
    timber:material('teak',0x735339),frame:material('dark',0x5e4936),clay:material('clay',0x956446),glaze:material('enamel',0x769186),
    straw:material('Basket rims',0x8c6849),cane:material('Wicker strips',0xb19865),root:material('peel',0x78604a),
    linen:material('Sackcloth',0xb4a185),rust:material('Mended madder cloth',0x97694f),ink:material('Indigo mend',0x4e6968),thread:material('Unbleached thread',0xd1bf95)
  };
  function surface(name){
    const group=new T.Group();group.name=name;parent.add(group);groups.push(group);
    const batches=new Map();
    function shape(g,m,at,sc,rz=0,ry=0,rx=0){
      const matrix=new T.Matrix4().compose(new T.Vector3(...at),new T.Quaternion().setFromEuler(new T.Euler(rx,ry,rz)),new T.Vector3(...sc));
      const transformed=g.clone().applyMatrix4(matrix);
      if(!batches.has(m))batches.set(m,[]);batches.get(m).push(transformed);
    }
    function finish(){
      for(const [m,parts] of batches){
        const joined=mergeGeometries(parts);parts.forEach(g=>g.dispose());geometries.add(joined);
        const object=new T.Mesh(joined,m);object.castShadow=object.receiveShadow=true;group.add(object);
      }
    }
    return {group,shape,finish};
  }
  const rooms=[{x:-1.72,y:1.00,z:2.35,side:1},{x:2.02,y:1.05,z:-1.86,side:1}];
  function renderShelf(stage,room){
    const {x,y,z}=room;
    const part=surface(stage<0?'Wall hung provisions shelf':'Provisions '+String(1942+stage));
    const sh=(g,m,px,py,pz,sx,sy,sz,rz=0,ry=0,rx=0)=>part.shape(g,m,[x+px,y+py,z+pz],[sx,sy,sz],rz,ry,rx);
    if(stage<0){
      sh(box,mats.timber,0,0,0,1.54,.058,.24);
      for(const k of [-1,1]){sh(box,mats.frame,k*.60,-.125,.006,.055,.24,.072);sh(box,mats.timber,k*.60,-.098,.05,.045,.20,.047,-.04,0,.42);}
    }else{
      staged.push({index:stage,group:part.group});
      if(stage<2){
        const count=stage===0?5:2;
        for(let i=0;i<count;i++){
          const px=-.58+i*.28,scale=i%2===0?1.15:.92;
          sh(pot,i%3===0?mats.glaze:mats.clay,px,.03,0,scale,scale,scale);
          sh(box,mats.frame,px,.033+.239*scale,0,.13*scale,.022,.13*scale,.03);
        }
      }
      if(stage===1){
        sh(box,mats.linen,.31,.121,0,.59,.18,.21);
        sh(box,mats.ink,.15,.10,.114,.095,.14,.008);
        sh(box,mats.linen,.30,-.072,.112,.64,.17,.013);
      }
      if(stage===2){
        for(const cx of [-.37,.26]){
          sh(basket,mats.cane,cx,.03,0,1.22,1.15,.79);
          for(let k=0;k<4;k++)sh(tube,mats.root,cx-.105+k*.058,.19+(k%2)*.042,.014,.66,1.13,.64,.75+k*.20,.35*k);
        }
      }
      if(stage===3){
        sh(pot,mats.glaze,.59,.03,0,.58,.55,.58);
        sh(box,mats.linen,-.48,.052,.007,.35,.044,.18,-.03);
      }
      // A large cloth over the side of the shelf changes its silhouette;
      // visible piecing and hand stitching accumulate in the last two views.
      if(stage>=2){
        sh(box,mats.ink,.45,-.266,.112,.43,.52,.013);
        sh(box,mats.rust,.51,-.30,.124,.16,.15,.009,-.09);
      }
      if(stage===3){
        sh(box,mats.rust,.30,-.17,.13,.13,.14,.009,.12);
        for(let k=0;k<6;k++)sh(box,mats.thread,.37+k*.034,-.36,.134,.018,.005,.004,.04);
        sh(box,mats.frame,-.35,.39,-.015,.61,.036,.044,-.28);
      }
    }
    part.finish();
  }
  for(const room of rooms)for(const stage of [-1,0,1,2,3])renderShelf(stage,room);
  for(let stage=1;stage<=3;stage++){
    const item=surface('Bed mat repair '+stage);
    const px=-2.18+(stage%2)*.22,pz=3.74+(stage-1)*.30;
    item.shape(box,stage===2?mats.rust:mats.ink,[px,.501,pz],[.34,.009,.27],0,(stage-2)*.12);
    for(let j=0;j<7;j++)item.shape(box,mats.thread,[px-.142+j*.046,.507,pz+.104],[.026,.003,.006]);
    item.finish();staged.push({min:stage,group:item.group});
  }
  for(let stage=2;stage<=3;stage++){
    const item=surface('Window cloth and mending '+stage);
    const col=stage===2?mats.linen:mats.rust;
    // Folded cotton at the bedroom shutters. The kitchen window has its own
    // smaller piece, which leaves the original carved louvers visible.
    for(let k=0;k<8;k++){
      const h=.70+.11*Math.sin(k*.68);
      item.shape(box,col,[-2.87+.017*(k%2),1.88-h*.5,3.51+k*.073],[.025,h,.081]);
      item.shape(box,col,[-2.08+k*.069,2.39-h*.39,-1.80+.016*(k%2)],[.075,h*.78,.018]);
    }
    if(stage===3){
      item.shape(box,mats.ink,[-2.844,1.46,3.81],[.012,.22,.29]);
      item.shape(box,mats.linen,[-1.95,1.99,-1.77],[.19,.20,.009]);
    }
    item.finish();staged.push({index:stage,group:item.group});
  }
  const originals=[box,pot,basket,tube];
  function setYear(year){
    const index=Math.round(T.MathUtils.clamp(year-1942,0,3));
    for(const state of staged)state.group.visible=state.min===undefined?index===state.index:index>=state.min;
  }
  setYear(1942);
  return {setYear,dispose(){groups.forEach(g=>g.removeFromParent());geometries.forEach(g=>g.dispose());originals.forEach(g=>g.dispose());}};
}
