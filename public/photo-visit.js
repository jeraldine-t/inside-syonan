import {createPhotoMotion} from './photo-motion.js';
const scene = (file, alt, focus, points = []) => ({file, alt, focus, points});
const to = (x,y,key,label) => ({x,y,key,label,type:'route'});
const see = (x,y,key,label) => ({x,y,key,label,type:'inspect'});
const person = (x,y,key,label) => ({x,y,key,label,type:'person'});
export const scenes = {
  bedroom:scene('bedroom.webp','A low wooden bed, woven mat and shuttered windows in a modest kampong bedroom.',[.57,.50],[to(.85,.58,'kitchen','Kitchen')]),
  kitchen:scene('kitchen.webp','A timber kitchen with a rice jar, a bowl and an enamel flask.',[.54,.55],[see(.41,.43,'jar','Rice jar'),see(.64,.62,'bowl','Rice bowl'),see(.81,.48,'flask','Milk flask')]),
  'kitchen-1943':scene('kitchen-1943.webp','Rice sits lower in the jar, with a little chopped tapioca in the bowl.',[.54,.55],[see(.41,.43,'jar','Rice jar'),see(.64,.62,'bowl','Rice bowl'),see(.81,.48,'flask','Milk flask')]),
  'kitchen-1944':scene('kitchen-1944.webp','A much emptier rice jar, a small bowl of rice and tapioca, and one banknote.',[.56,.56],[see(.41,.43,'jar','Rice jar'),see(.64,.62,'bowl','Rice bowl'),see(.81,.48,'flask','Milk flask'),see(.55,.80,'note','Ten-dollar note')]),
  'kitchen-late':scene('kitchen-late.webp','The same kitchen with a much lower rice supply, tapioca and occupation notes.',[.54,.55],[see(.41,.43,'jar','Rice jar'),see(.64,.62,'bowl','Rice bowl'),see(.81,.48,'flask','Milk flask'),see(.56,.82,'note','Ten-dollar note')]),
  lane:scene('lane.webp','Neighbours sort provisions at a timber doorstep facing the shophouses and sheltered stalls of a reconstructed eastern Singapore street.',[.51,.54],[person(.32,.44,'lin','Lin Mei'),person(.50,.57,'amina','Amina'),to(.74,.46,'school','School'),to(.66,.62,'market','Provisions')]),
  school:scene('school.webp','Pupils work from slates in a timber classroom with daylight from the shutters.',[.50,.52],[person(.46,.39,'teacher','Teacher'),to(.80,.45,'garden','Garden path'),to(.22,.47,'home','Home for supper')]),
  market:scene('/assets/story/provisions.webp','At the provisions row, a neighbour pauses as a distant patrol approaches.',[.49,.48],[person(.32,.39,'trader','Provisions seller'),to(.74,.50,'patrol','See the patrol'),to(.58,.67,'garden','Garden path')]),
  'market-later':scene('market-later.webp','Neighbours wait beside a modest provisions counter along the kampong lane.',[.50,.53],[person(.49,.40,'trader','Provisions seller'),to(.68,.62,'garden','Garden path')]),
  garden:scene('/assets/story/hopscotch.webp','Barefoot children play hopscotch near the garden as neighbours watch and work.',[.53,.48],[person(.81,.34,'gardener','Gardener'),to(.67,.67,'school','School'),to(.22,.69,'market','Provisions')]),
  home:scene('/assets/story/supper.webp','A woman chops tapioca at a kitchen table as two children watch.',[.50,.49],[person(.37,.35,'householder','Householder'),see(.40,.70,'bowl','Rice bowl'),to(.70,.66,'bedroom','Bedroom')]),
  'home-listen':scene('supper-listen.webp','The householder pauses at the table and turns to look at you.',[.50,.49],[person(.37,.36,'householder','Householder'),see(.40,.70,'bowl','Rice bowl')]),
  'market-listen':scene('market-listen.webp','The provisions seller looks up from his basket.',[.50,.53],[person(.49,.40,'trader','Provisions seller'),to(.68,.62,'garden','Garden path')]),
  meal:scene('meal.webp','A chipped enamel bowl containing the finished rice and finely chopped tapioca.',[.50,.57],[person(.48,.38,'householder','Householder'),to(.75,.68,'home','Back to supper')]),
  patrol:scene('/assets/story/provisions.webp','A patrol is visible farther down the 1942 provisions lane.',[.74,.49],[to(.60,.67,'market','Provisions row')]),
  newyear:scene('new-year.webp','A fictional household shares a little poached kampong chicken, rice and greens for Chinese New Year 1946.',[.52,.53],[person(.43,.37,'householder','Householder'),see(.49,.83,'chicken','Kampong chicken'),to(.77,.62,'home','Back to 1942–45')]),
  'flask-inside':scene('milk-last-drop.webp','The open enamel flask viewed from above, with one small drop of milk at the bottom.',[.51,.52]),
  shelter:scene('shelter.webp','An enamel flask sits by a table leg in the shadow of a household shelter.',[.51,.55])
};
const imageUrl = file => file.startsWith('/') ? file : '/assets/photo/'+file;
const clamp=(n,a,b)=>Math.min(b,Math.max(a,n));

export function pictureFor({place,year=1942,homeSupper=false,shelter=false,flaskInside=false,meal=false,patrol=false,character=null}){
  if(flaskInside)return 'flask-inside';
  if(shelter)return 'shelter';
  if(meal&&place==='kitchen')return 'meal';
  if(place==='market'&&patrol&&Math.round(year)===1942)return 'patrol';
  if(place==='kitchen'&&character==='householder'&&homeSupper)return 'home-listen';
  if(place==='market'&&character==='trader'&&Math.round(year)>=1943)return 'market-listen';
  if(homeSupper&&place==='kitchen')return 'home';
  if(place==='kitchen' && Math.round(year)>=1945)return 'kitchen-late';
  if(place==='kitchen' && Math.round(year)>=1943)return 'kitchen-'+Math.round(year);
  if(place==='market' && Math.round(year)>=1943)return 'market-later';
  return Object.hasOwn(scenes,place)?place:'bedroom';
}

export function mountPhotoVisit(host,{onPoint,entry='bedroom'}={}){
  const img=host.querySelector(':scope > img'), pins=host.querySelector('.photo-pins'), pano=host.querySelector('.panorama');
  const motion=createPhotoMotion(host,pins);
  const syncMotion=()=>motion.pause(wide||host.classList.contains('photo-reduced'));
  const rings=Array.from(pano.querySelectorAll('img'));
  const baseFor=key=>key==='flask-inside'?'shelter':key==='meal'||key.startsWith('home')||key.startsWith('kitchen')?'kitchen':key==='patrol'||key.startsWith('market')?'market':key;
  let wide=false,yaw=0,vertical=0,panoReady='',panoRevision=0;
  const renderTurn=()=>{
    const measure=host.clientWidth, h=host.clientHeight;
    if(!measure||!h)return;
    const width=Math.max(measure*3.9,h*2.06), height=width*.50;
    const left=measure*.5-width*(((yaw%360)+360)%360/360),top=clamp((h-height)*.5+vertical,h-height,0);
    rings.forEach((el,i)=>{
      el.style.width=width+'px';el.style.height=height+'px';
      el.style.transform='translate3d('+(left+(i-1)*width)+'px,'+top+'px,0)';
    });
    host.dataset.heading=String(Math.round(((yaw%360)+360)%360));
  };
  async function panorama(value=true){
    const token=++panoRevision;
    if(!value){wide=false;pano.hidden=true;pins.hidden=false;host.classList.remove('photo-wide');syncMotion();return false;}
    const key=baseFor(id);
    if(panoReady!==key){
      const path='/assets/photo/pano-'+key+'.webp';
      const probe=new Image();
      const loaded=new Promise((resolve,reject)=>{probe.onload=resolve;probe.onerror=reject;});probe.src=path;
      try{await loaded;}catch{return false;}
      if(token!==panoRevision)return false;
      rings.forEach(el=>el.src=path);panoReady=key;
    }
    if(!wide){yaw=180;vertical=0;}
    wide=true;pano.hidden=false;pins.hidden=true;host.classList.add('photo-wide');syncMotion();renderTurn();return true;
  }
  async function turn(delta){
    if(!wide && !await panorama())return false;
    yaw+=delta;renderTurn();return true;
  }
  let id=entry,zoom=1,panX=0,panY=0,frameW=0,frameH=0,imageW=16,imageH=9,revision=0,pointer;
  const assetCache=new Map();
  const warm=(key,priority='low')=>{
    const path=imageUrl(scenes[key].file);
    if(assetCache.has(path))return assetCache.get(path);
    const p=new Image();p.decoding='async';p.fetchPriority=priority;
    const outcome=new Promise((resolve,reject)=>{p.onload=()=>resolve(p);p.onerror=reject;});
    p.src=path;assetCache.set(path,outcome);
    outcome.catch(()=>assetCache.delete(path));return outcome;
  };
  function layout(){
    frameW=host.clientWidth;frameH=host.clientHeight;
    if(wide)renderTurn();
    if(!frameW||!frameH)return;
    const scale=Math.max(frameW/imageW,frameH/imageH)*zoom;
    const width=imageW*scale,height=imageH*scale;
    const [fx,fy]=scenes[id].focus;
    const left=clamp(frameW*.5-width*fx+panX,frameW-width,0);
    const top=clamp(frameH*.48-height*fy+panY,frameH-height,0);
    for(const el of [img,motion.canvas,pins]){
      el.style.width=width+'px';el.style.height=height+'px';
      el.style.transform='translate3d('+left+'px,'+top+'px,0)';
    }
    for(const p of pins.children){
      const x=left+Number(p.dataset.x)*width,y=top+Number(p.dataset.y)*height;
      p.hidden=x<44||x>frameW-44||y<135||y>frameH-154;
    }
    host.classList.toggle('can-pan',width>frameW+12||height>frameH+12);
  }
  function setPoints(points){
    const m=document.createDocumentFragment();
    for(const p of points){
      const b=document.createElement('button');b.type='button';b.className='photo-pin';
      b.dataset.kind=p.type;b.dataset.x=p.x;b.dataset.y=p.y;
      b.style.left=(p.x*100)+'%';b.style.top=(p.y*100)+'%';
      b.textContent=p.label;b.setAttribute('aria-label',(p.type==='route'?'Go to ':p.type==='person'?'Talk to ':'Inspect ')+p.label);
      b.addEventListener('click',()=>onPoint?.(p));m.append(b);
    }
    pins.replaceChildren(m);
  }
  async function show(next,{keepView=false}={}){
    if(!Object.hasOwn(scenes,next))return false;
    const request=++revision;
    try{
      const decoded=await warm(next,'high');
      if(request!==revision)return false;
      const changed=id!==next||!img.getAttribute('src');
      if(changed&&baseFor(id)!==baseFor(next))await panorama(false);
      id=next;imageW=decoded.naturalWidth;imageH=decoded.naturalHeight;
      if(changed&&!keepView){zoom=1;panX=0;panY=0;}
      img.alt=scenes[id].alt;img.src=decoded.src;host.dataset.photo=id;
      setPoints(scenes[id].points);layout();syncMotion();motion.show(id,decoded);
      if(changed&&!host.classList.contains('photo-reduced')){
        img.getAnimations().forEach(a=>a.cancel());
        img.animate([{opacity:.78},{opacity:1}],{duration:170,easing:'ease-out'});
      }
      if(id==='bedroom')warm('kitchen').catch(()=>{});
      if(id==='kitchen')for(const k of ['lane','home','kitchen-1943','kitchen-1944','kitchen-late','meal'])warm(k).catch(()=>{});
      if(id==='lane')for(const k of ['school','market','garden'])warm(k).catch(()=>{});
      return true;
    }catch{return false;}
  }
  function zoomBy(step){
    if(step===0){zoom=1;panX=0;panY=0;}else zoom=clamp(zoom+step,1,2.1);
    layout();
  }
  function nudge(x,y){
    if(wide){yaw-=x*.25;vertical+=y;renderTurn();return;}
    panX=clamp(panX+x,-frameW*2,frameW*2);panY=clamp(panY+y,-frameH*2,frameH*2);layout();
  }
  host.addEventListener('pointerdown',e=>{
    if(e.target.closest('button')||e.button!==0)return;
    pointer={id:e.pointerId,x:e.clientX,y:e.clientY};host.setPointerCapture(e.pointerId);
    host.classList.add('panning');
  });
  host.addEventListener('pointermove',e=>{
    if(pointer?.id!==e.pointerId)return;
    nudge(e.clientX-pointer.x,e.clientY-pointer.y);pointer.x=e.clientX;pointer.y=e.clientY;
  });
  function release(e){if(pointer?.id===e.pointerId){pointer=undefined;host.classList.remove('panning');}}
  host.addEventListener('pointerup',release);host.addEventListener('pointercancel',release);
  host.addEventListener('keydown',e=>{
    const offsets={ArrowLeft:[72,0],ArrowRight:[-72,0],ArrowUp:[0,64],ArrowDown:[0,-64]};
    if(e.target!==host||!offsets[e.key])return;e.preventDefault();nudge(...offsets[e.key]);
  });
  const observer=new ResizeObserver(layout);observer.observe(host);
  function focusAt(key){
    const item=scenes[id].points.find(p=>p.key===key);
    if(!item)return false;
    panorama(false);
    zoom=key==='patrol'?1.56:1.7;panX=0;panY=0;
    const width=imageW*Math.max(frameW/imageW,frameH/imageH)*zoom;
    const height=imageH*Math.max(frameW/imageW,frameH/imageH)*zoom;
    const [fx,fy]=scenes[id].focus;
    panX=(fx-item.x)*width;panY=(fy-item.y)*height;
    layout();return true;
  }
  function at(x,y,level=1.5){
    panorama(false);zoom=level;panX=0;panY=0;
    const scale=Math.max(frameW/imageW,frameH/imageH)*zoom;
    const [fx,fy]=scenes[id].focus;panX=(fx-x)*imageW*scale;panY=(fy-y)*imageH*scale;layout();
  }
  return {show,zoomBy,nudge,panorama,turn,focusAt,at,isPanorama:()=>wide,setReduced(value){host.classList.toggle('photo-reduced',value);syncMotion();}};
}
