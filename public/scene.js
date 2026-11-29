import * as THREE from './assets/three.js';
import { GLTFLoader } from './assets/loader.js';

import { makeHousehold, makeTimeLapse } from './assets/household.js';
import { makeRoute, places, canWalk, currentPlace, pathTo } from './assets/route.js';
import { rainAt, weatherClock } from './assets/weather.js';
import {makeNeighbourhood} from './assets/neighbourhood.js';
import {makeStreet} from './assets/street.js';

const objects = new Set(['bowl', 'note', 'flask','jar']);
const frames = {
  table: [[-.08, 1.46, 1.79], [.02, .98, -.07], 58],
  jar: [[-.57, 1.37, .65], [-.58, .839, .40], 48],
  bowl: [[-.10, 1.02, .54], [-.17, .811, .19], 47],
  note: [[.31, 1.04, .65], [.278, .752, .427], 40],
  flask: [[.41, 1.07, .29], [.39, .911, -.195], 44],
};
const asVector = (v) => new THREE.Vector3(...v);

/** Mounted canvas owns no audio or evidence state. */
export async function mountScene(host, { onInspect = () => {}, onError = () => {}, onPlace = () => {}, onAction = () => {}, onArrive = () => {}, onNeighbor = () => {}, onWeather = () => {}, onNeighbourhoodSound = () => {} } = {}) {
  const canvas = host.tagName === 'CANVAS' ? host : host.appendChild(document.createElement('canvas'));
  const events = new AbortController();
  const { signal } = events;
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'low-power' });
  } catch (error) {
    onError(error);
    throw error;
  }
  renderer.setPixelRatio(1);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.shadowMap.autoUpdate = false;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.18;
  const world = new THREE.Scene();
  world.background = new THREE.Color(0xd6dfcb);
  world.fog = new THREE.FogExp2(0xd6dfcb, .048);
  const camera = new THREE.PerspectiveCamera(52, 1, .016, 22);
  world.add(camera);
  const ambient = new THREE.HemisphereLight(0xffefce, 0xad9a7b, 1.55);
  world.add(ambient);
  const sun = new THREE.DirectionalLight(0xffe2ae, 2.55);
  sun.position.set(-2.4, 2.95, -5.7);
  sun.target.position.set(-.12, .66, .24);
  sun.castShadow = true;
  Object.assign(sun.shadow.camera, { left: -3, right: 3, top: 2.8, bottom: -2.4, near: .15, far: 15 });
  sun.shadow.camera.updateProjectionMatrix();
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.bias = -.00018;
  sun.shadow.normalBias = .001;
  world.add(sun, sun.target);
  const bounce = new THREE.DirectionalLight(0xffe9cb, .75);
  bounce.position.set(-.8, 2, .65);
  world.add(bounce);

  let model, cardMap;
  try {
    const [gltf,art] = await Promise.all([
      new GLTFLoader().loadAsync(new URL('./assets/kitchen.glb',import.meta.url).href),
      new THREE.TextureLoader().loadAsync(new URL('./assets/ration-card.jpg',import.meta.url).href)
    ]);
    cardMap=art;cardMap.colorSpace=THREE.SRGBColorSpace;
    model = gltf.scene;
  } catch (error) {
    renderer.dispose();
    onError(error);
    throw error;
  }
  const selectable = [];
  const mealMeshes = [];
  const flaskParts = [];
  model.traverse(mesh => {
    if (!mesh.isMesh) return;
    const id = mesh.name.split('__')[0];
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    const map = mesh.material.map;
    if (map) map.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy());
    if (id === 'flask'){mesh.visible=false;flaskParts.push([mesh,mesh.position.clone()]);}
    if (id === 'meal') {
      mesh.visible = false;
      mealMeshes.push(mesh);
    }
    if (objects.has(id) || id === 'meal' || id === 'jarfill') {
      mesh.userData.objectId = id === 'meal' ? 'bowl' : id === 'jarfill' ? 'jar' : id;
      selectable.push(mesh);
    }
  });
  world.add(model);
  renderer.shadowMap.needsUpdate = true;
  const neighbourhood=makeNeighbourhood(world,onNeighbourhoodSound);const street=makeStreet(world);street.setYear(1942);
  const household = makeHousehold(world);
  await household.ready;
  // Reparent the actual tableware so its contents and painted rim travel together.
  const heldBowl=new THREE.Group();
  camera.add(heldBowl);
  const bowlParts=[];
  let bowlWidth=.17;
  function putBowl(){
    for(const {part,parent,matrix} of bowlParts){
      parent.add(part);
      matrix.decompose(part.position,part.quaternion,part.scale);
    }
    bowlParts.length=0;
    renderer.shadowMap.needsUpdate=true;schedule();
  }
  function liftBowl(){
    if(place!=='kitchen'||bowlParts.length)return false;
    const parts=selectable.filter(part=>part.userData.objectId==='bowl');
    const bounds=new THREE.Box3();
    world.updateMatrixWorld(true);
    for(const part of parts)if(part.visible)bounds.expandByObject(part);
    bowlWidth=Math.max(.01,bounds.max.x-bounds.min.x);
    const center=bounds.getCenter(new THREE.Vector3());
    for(const part of parts){
      bowlParts.push({part,parent:part.parent,matrix:part.matrix.clone()});
      const original=part.matrixWorld.clone();
      heldBowl.add(part);original.decompose(part.position,part.quaternion,part.scale);
      part.position.sub(center);
    }
    heldBowl.rotation.set(.56,-.20,-.015);
    renderer.shadowMap.needsUpdate=true;schedule();return true;
  }
  const route=makeRoute(world,camera,model,cardMap);
  const timeline = makeTimeLapse(model,sun,ambient,bounce,household);
  timeline.setYear(1942);
  selectable.push(...timeline.notes);
  const pos = asVector(places.bedroom.eye);
  const gaze = asVector(places.bedroom.target);
  let wantedPos = pos.clone();
  let wantedGaze = gaze.clone();
  let fov = 58;
  let wantedFov = 58;
  let zoom=1,wantedZoom=1;
  let yaw = 0, pitch = 0, pendingFrame = 0, lastTime = 0;
  let reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let disposed = false, active = true, waking = true;
  let rasterScale=1,slowFrames=0,fastSeconds=0;
  function setRasterSize(width,height){
    // Render the 3D surface at a sustainable size. DOM labels and controls keep
    // their native device resolution.
    const ceiling=Math.min(window.devicePixelRatio||1,1.65,Math.sqrt(2400000/(width*height)));
    renderer.setPixelRatio(Math.max(.33,ceiling*rasterScale));
    renderer.setSize(width,height,false);
  }
  function adaptRaster(elapsed){
    if(elapsed<=0 || elapsed>1.8)return;
    if(elapsed>.105){
      slowFrames++;
      fastSeconds=0;
      if(slowFrames>=3 && rasterScale>.82){
        rasterScale=Math.max(.82,rasterScale*.90);slowFrames=0;
        setRasterSize(canvas.clientWidth||1,canvas.clientHeight||1);
      }
    }else{
      slowFrames=0;
      fastSeconds=elapsed<.042?fastSeconds+elapsed:0;
      if(fastSeconds>6 && rasterScale<1){
        rasterScale=Math.min(1,rasterScale+.09);fastSeconds=0;
        setRasterSize(canvas.clientWidth||1,canvas.clientHeight||1);
      }
    }
  }
  const held = new Set();
  // All walking respects a standing visitor's footprint. Inspection can lean
  // over a prop; the next step returns to the visitor's last walkable location.
  const walker = pos.clone();
  let currentYear=1942;
  let place='bedroom', itinerary=null, pendingFocus=null, laneReveal=0;
  let laneApproach=false, shelterView=false, weather=-1;
  const clearSky=new THREE.Color(0xd6dfcb),rainSky=new THREE.Color(0xa4b6b7);
  function syncWeather(){
    const now=rainAt(weatherClock());
    if(Math.abs(now-weather)<.011 && !(now===0 && weather!==0))return;
    weather=now;timeline.setWeather(now);route.setWeather(now);
    world.background.copy(clearSky).lerp(rainSky,now);
    world.fog.color.copy(world.background);
    world.fog.density=.044+.019*now;
    onWeather(now);
  }
  const walkable=(x,z)=>canWalk(x,z,route.isOpen);
  function describePlace(announce=false){
    const value=currentPlace(walker.x,walker.z);
    const distance=Math.hypot(walker.x-3.24,walker.z+5.95);
    if(value==='lane' && distance<3.18 && walker.z< -3.77 && !laneApproach){
      laneApproach=true;if(!reduced)household.approach();
    }else if(value!=='lane' || distance>4.55)laneApproach=false;
    if(announce || value!==place){place=value;onPlace(value);}
  }
  function stopTravel(){itinerary=null;pendingFocus=null;laneReveal=0;household.clearAttention();}
  function leaveShelter(){
    if(!shelterView)return;
    shelterView=false;
    for(const [mesh,origin] of flaskParts){mesh.visible=false;mesh.position.copy(origin); }
    household.meshes.visible=true;route.held.visible=route.isCarrying;
    renderer.shadowMap.needsUpdate=true;
  }
  function peekShelter(){
    if(place!=='kitchen' || itinerary){
      if(!action('kitchen'))return false;
      pendingFocus='shelter';return true;
    }
    stopTravel();waking=false;shelterView=true;
    // The separately dated memory uses one simple cut. The same enamel flask
    // now rests by a table leg; a later ration card is outside this memory.
    for(const [mesh,origin] of flaskParts){mesh.visible=true;mesh.position.copy(origin).add(new THREE.Vector3(.16,-.721,-.085));}
    household.meshes.visible=false;route.held.visible=false;
    pos.set(-.17,.28,.70);gaze.set(.37,.21,-.31);
    wantedPos.copy(pos);wantedGaze.copy(gaze);wantedFov=fov=71;yaw=pitch=0;
    renderer.shadowMap.needsUpdate=true;schedule();return true;
  }
  function action(id){
    if(['zoom-in','zoom-out','zoom-reset'].includes(id)){
      if(id==='zoom-reset')wantedZoom=1;
      else wantedZoom=THREE.MathUtils.clamp(wantedZoom*(id==='zoom-in'?.80:1.25),.45,1.52);
      if(reduced)zoom=wantedZoom;
      schedule();return true;
    }
    if(!['bedroom','kitchen','door','school','market','garden','home','card'].includes(id))return false;
    leaveShelter();waking=false;laneReveal=0;
    if(id==='card'){
      route.takeCard();onAction(id);schedule();return true;
    }
    const key=id==='door'?'lane':id;
    const dest=places[key];
    const crossesDoor=['door','school','market','garden'].includes(id)||['lane','school','market','garden'].includes(place);
    household.setChopping(false);
    const end=asVector(dest.eye),target=asVector(dest.target);
    const points=pathTo(walker,end,route.isOpen||crossesDoor);
    if(!points.length && walker.distanceTo(end)>.22)return false;
    itinerary={id,points,end,target,crossesDoor,pause:0};pendingFocus=null;
    yaw=pitch=0;wantedFov=58;
    onAction(id);
    schedule();return true;
  }
  function inspectNeighbor(id){
    const person=household.person(id);
    const views={lin:[2.81,1.29,-5.10],amina:[3.73,1.29,-5.10],ravi:[8.23,1.30,-9.76],clara:[10.30,1.30,-8.22]};
    if(!person || !Object.hasOwn(views,id))return false;
    leaveShelter();stopTravel();waking=false;
    const end=asVector(views[id]);
    const points=pathTo(walker,end,true);
    if(!points.length && walker.distanceTo(end)>.22)return false;
    person.actor.updateMatrixWorld(true);
    const target=person.head.getWorldPosition(new THREE.Vector3());target.y-=.034;
    itinerary={id,neighbor:true,points,end,target,crossesDoor:true,pause:0};
    yaw=pitch=0;wantedFov=58;
    onNeighbor(id);schedule();return true;
  }
  function advance(dt){
    if(dt>.105){
      const slices=Math.ceil(dt/.10);
      for(let i=0;i<slices;i++)advance(dt/slices);
      return;
    }
    if(!itinerary){
      if(laneReveal>0){
        laneReveal=Math.max(0,laneReveal-dt);
        const blend=reduced?1:THREE.MathUtils.smoothstep(1.65-laneReveal,.42,1.65);
        wantedGaze.set(8.65,1.49,-5.33).lerp(asVector(places.lane.target),blend);
      }
      return;
    }
    const trip=itinerary;
    if(trip.crossesDoor && !route.isOpen &&
       (reduced || Math.hypot(walker.x-.72,walker.z+1.96)<1.05)){
      route.openDoor();trip.pause=reduced?0:.58;
    }
    if(trip.pause>0){
      trip.pause-=dt;wantedGaze.set(.94,1.22,-2.71);return;
    }
    let budget=reduced?Infinity:dt*1.65;
    while(trip.points.length && budget>0){
      const next=trip.points[0],dx=next.x-walker.x,dz=next.z-walker.z;
      const distance=Math.hypot(dx,dz);
      if(distance<.016 || budget>=distance){
        walker.x=next.x;walker.z=next.z;budget-=distance;trip.points.shift();
      } else {
        walker.x+=dx*budget/distance;walker.z+=dz*budget/distance;budget=0;
      }
    }
    walker.y=walker.z < -3.4?1.37:1.46;
    wantedPos.copy(walker);
    if(trip.points.length){
      const next=trip.points[0],dx=next.x-walker.x,dz=next.z-walker.z,len=Math.hypot(dx,dz)||1;
      wantedGaze.set(walker.x+dx/len,walker.y-.13,walker.z+dz/len);
    }else{
      walker.copy(trip.end);wantedPos.copy(trip.end);wantedGaze.copy(trip.target);
      itinerary=null;
      if(trip.id==='home')household.setChopping(true);
      if(trip.neighbor){
        const person=household.person(trip.id);person.actor.updateMatrixWorld(true);
        wantedGaze.copy(person.head.getWorldPosition(new THREE.Vector3()));wantedGaze.y-=.035;
        wantedFov=38;household.attend(trip.id,trip.end,reduced);
      }
      if(trip.id==='door'&&!reduced){laneReveal=1.65;wantedGaze.set(8.65,1.49,-5.33);}
    }
    describePlace();
    if(!itinerary && !trip.neighbor)onArrive(trip.id);
    if(!itinerary && pendingFocus){const id=pendingFocus;pendingFocus=null;if(id==='shelter')peekShelter();else focus(id);}
  }
  const forward = new THREE.Vector3(), horizontal = new THREE.Vector3();
  function respectsPersonalSpace(x,z){
    for(const id of ['resident','lin','amina','ravi','clara','passer']){
      const actor=household.person(id)?.actor;
      if(!actor?.visible)continue;
      const next=(x-actor.position.x)**2+(z-actor.position.z)**2;
      const prior=(walker.x-actor.position.x)**2+(walker.z-actor.position.z)**2;
      if(next<.29&&next<prior)return false;
    }
    return true;
  }
  function move(direction, distance=.24) {
    if(!['forward','back','left','right'].includes(direction))return;
    leaveShelter();waking=false;stopTravel();
    camera.getWorldDirection(forward);
    forward.y=0;
    if(forward.lengthSq()<.01)forward.set(0,0,-1);
    forward.normalize();
    horizontal.set(-forward.z,0,forward.x);
    const axis=direction==='left'||direction==='right'?horizontal:forward;
    const sign=direction==='left'||direction==='back'?-1:1;
    const steps=Math.max(1,Math.ceil(distance/.08));
    for(let i=0;i<steps;i++){
      const dx=axis.x*distance*sign/steps,dz=axis.z*distance*sign/steps;
      if(walkable(walker.x+dx,walker.z)&&respectsPersonalSpace(walker.x+dx,walker.z))walker.x+=dx;
      if(walkable(walker.x,walker.z+dz)&&respectsPersonalSpace(walker.x,walker.z+dz))walker.z+=dz;
    }
    walker.y=walker.z < -3.4?1.37:1.46;describePlace();
    camera.getWorldDirection(forward);
    wantedPos.copy(walker);
    wantedGaze.copy(walker).add(forward);
    wantedFov=58;
    yaw=pitch=0;
    schedule();
  }
  function wake() {
    leaveShelter();stopTravel();wantedPos.copy(asVector(places.bedroom.eye));walker.copy(wantedPos);
    wantedGaze.copy(asVector(places.bedroom.target));wantedFov=58;describePlace(true);
    waking=!reduced;
    pos.copy(wantedPos);gaze.copy(wantedGaze);
    // Eyes settle on the counter after a quiet glance down and across the mat.
    if(waking){pos.y-=.07;gaze.y-=.32;gaze.x-=.28;}
    yaw=pitch=0;schedule();
  }
  const direction = new THREE.Vector3();
  const euler = new THREE.Euler(0, 0, 0, 'YXZ');
  function resize() {
    const width = canvas.clientWidth, height = canvas.clientHeight;
    if (!width || !height) return;
    setRasterSize(width, height);
    camera.aspect = width / height;
    updateProjection();
    schedule();
  }
  function updateProjection() {
    // Preserve both the tabletop and object framing on narrow displays.
    const base=fov+Math.max(0,1.08-camera.aspect)*(fov>=55?46:22);
    const angle=THREE.MathUtils.radToDeg(2*Math.atan(Math.tan(THREE.MathUtils.degToRad(base)/2)*zoom));
    camera.fov=THREE.MathUtils.clamp(angle,24,98);
    camera.updateProjectionMatrix();
  }
  const shadowStops={garden:[16.16,-8.23],market:[16.04,-2.66],school:[9.11,-8.71],lane:[2.46,-4.66]};
  let shadowSector='',lastShadow=0;
  function draw(time) {
    pendingFrame = 0;
    if(!active||document.hidden)return;
    if(!reduced && time-lastTime < 30){schedule();return;}
    const elapsed=lastTime?Math.max(0,(time-lastTime)/1000):.033;
    adaptRaster(elapsed);
    const dt=Math.min(.12,elapsed), travelDt=Math.min(.40,elapsed);
    const travelling=Boolean(itinerary);
    const t=reduced?1:1-Math.exp(-(travelling?travelDt:dt)*(waking?1.4:11));
    for(const key of held)move(({KeyW:'forward',KeyS:'back',KeyA:'left',KeyD:'right'})[key],dt*.92);
    syncWeather();advance(travelDt);neighbourhood.step(dt,walker.x,walker.z,currentYear,reduced);if(!reduced)street.step(Math.min(.28,elapsed));timeline.step(Math.min(.28,elapsed),reduced);
    lastTime = time;
    if(travelling)pos.copy(wantedPos);else pos.lerp(wantedPos,t);
    gaze.lerp(wantedGaze, t);
    fov = THREE.MathUtils.lerp(fov, wantedFov, t);
    zoom=THREE.MathUtils.lerp(zoom,wantedZoom,reduced?1:1-Math.exp(-dt*11));
    updateProjection();
    if(bowlParts.length){
      const height=.8*Math.tan(THREE.MathUtils.degToRad(camera.fov/2)),width=height*camera.aspect;
      heldBowl.scale.setScalar(Math.min(width*.42,height*.56)/bowlWidth);
      heldBowl.position.set(-width*.19,height*.075,-.40);
    }
    camera.position.copy(pos);
    direction.subVectors(gaze, pos).normalize();
    euler.set(pitch, yaw, 0);
    direction.applyEuler(euler);
    camera.lookAt(direction.add(pos));
    if(place!==shadowSector){
      shadowSector=place;const [x,z]=shadowStops[place]||[-.12,.24];
      sun.target.position.set(x,.66,z);sun.position.set(x-2.28,2.95,z-5.94);
      renderer.shadowMap.needsUpdate=true;
    }
    if(!reduced&&shadowStops[place]&&time-lastShadow>150){
      lastShadow=time;renderer.shadowMap.needsUpdate=true;
    }
    if(route.frame(travelDt,reduced))renderer.shadowMap.needsUpdate=true;
    renderer.render(world, camera);
    if (!reduced || itinerary || held.size || pos.distanceToSquared(wantedPos) + gaze.distanceToSquared(wantedGaze) > .00000015 || Math.abs(fov - wantedFov) > .005 || Math.abs(zoom-wantedZoom)>.0003) schedule();
  }
  function schedule() {
    if (!pendingFrame && !disposed) pendingFrame = requestAnimationFrame(draw);
  }
  function focus(id) {
    leaveShelter();
    if(id==='card'){action('card');return;}
    if (!Object.hasOwn(frames,id)) return;
    if(place!=='kitchen'){
      if(action('kitchen'))pendingFocus=id;
      return;
    }
    stopTravel();waking=false;
    if(id==='table')walker.copy(asVector(frames.table[0]));
    const [eye, target, angle] = frames[id];
    wantedPos = asVector(eye);
    wantedGaze = asVector(target);
    wantedFov = angle;
    yaw = pitch = 0;
    schedule();
  }
  const ray = new THREE.Raycaster();
  function pick(x, y) {
    const box = canvas.getBoundingClientRect();
    ray.setFromCamera(new THREE.Vector2((x - box.left) / box.width * 2 - 1, -(y - box.top) / box.height * 2 + 1), camera);
    const hits=ray.intersectObjects(world.children.filter(node=>node!==camera),true);
    const foremost=hits.find(hit=>{
      for(let o=hit.object;o;o=o.parent)if(!o.visible)return false;
      return hit.object.isMesh && !hit.object.userData.lightOnly;
    });
    if(!foremost)return;
    const hit=foremost.object;
    if(hit.userData.action){action(hit.userData.action);return;}
    if(hit.userData.neighbor){inspectNeighbor(hit.userData.neighbor);return;}
    if(selectable.includes(hit)){focus(hit.userData.objectId);onInspect(hit.userData.objectId);}

  }
  function look(dx, dy) {
    waking=false;laneReveal=0;
    yaw = (yaw + dx) % (Math.PI*2);
    pitch = THREE.MathUtils.clamp(pitch + dy, -.55, .64);
    schedule();
  }
  let drag;
  canvas.style.touchAction = 'none';
  canvas.style.cursor = 'grab';
  canvas.addEventListener('pointerdown', e => {
    if (e.button !== 0 || drag) return;
    drag = { id:e.pointerId, x:e.clientX, y:e.clientY, lastX:e.clientX, lastY:e.clientY, moved:false };
    canvas.setPointerCapture(e.pointerId);
    canvas.style.cursor = 'grabbing';
  }, { signal });
  canvas.addEventListener('pointermove', e => {
    if (!drag || drag.id !== e.pointerId) return;
    if (Math.hypot(e.clientX - drag.x, e.clientY - drag.y) > 5) drag.moved = true;
    if (drag.moved) look((e.clientX-drag.lastX)*.004, (e.clientY-drag.lastY)*.003);
    drag.lastX=e.clientX;drag.lastY=e.clientY;
  }, {signal});
  canvas.addEventListener('pointerup', e => {
    if (drag?.id !== e.pointerId) return;
    if (!drag.moved) pick(e.clientX,e.clientY);
    drag=null;canvas.style.cursor='grab';
  }, {signal});
  canvas.addEventListener('lostpointercapture', () => {drag=null;canvas.style.cursor='grab';}, {signal});
  canvas.addEventListener('keydown', e => {
    if (['KeyW','KeyA','KeyS','KeyD'].includes(e.code)) {e.preventDefault();held.add(e.code);schedule();return;}
    if (e.key==='Enter' || e.code==='Space') {
      e.preventDefault();const b=canvas.getBoundingClientRect();pick(b.left+b.width/2,b.top+b.height/2);return;
    }
    const keys = { ArrowLeft:[.08,0], ArrowRight:[-.08,0], ArrowUp:[0,.06], ArrowDown:[0,-.06] };
    if (keys[e.key]) {e.preventDefault();look(...keys[e.key]);}
    if (e.key === 'Home' || e.key === 'Escape') {e.preventDefault();focus('table');}
  }, { signal });
  canvas.addEventListener('keyup',e=>held.delete(e.code),{signal});
  canvas.addEventListener('blur',()=>held.clear(),{signal});
  document.addEventListener('visibilitychange',()=>{held.clear();lastTime=0;if(!document.hidden)schedule();},{signal});
  const visibility=new IntersectionObserver(([entry])=>{active=entry.isIntersecting;lastTime=0;if(active)schedule();});
  visibility.observe(canvas);
  canvas.addEventListener('webglcontextlost', e => {
    e.preventDefault();
    onError(new Error('The 3D view lost its graphics context.'));
  }, { signal });
  const observer = new ResizeObserver(resize);
  observer.observe(canvas);
  const weatherTimer=setInterval(()=>{if(reduced && active && !document.hidden)schedule();},300);
  resize();wake();
  return {
    putBowl,liftBowl,get bowlHeld(){return bowlParts.length>0;},stowCard(){route.stowCard();schedule();},focus,move,lookBy:look,wake,action,peekShelter,inspectNeighbor,stopTravel,
    get place(){return place;},get holdingCard(){return route.isCarrying;},
    setYear(year){currentYear=year;street.setYear(year);route.setYear(year);timeline.setYear(year);renderer.shadowMap.needsUpdate=true;schedule();},
    setMeal(show) {
      for (const mesh of mealMeshes) mesh.visible = Boolean(show);
      renderer.shadowMap.needsUpdate = true;
      schedule();
    },
    setReducedMotion(v) {reduced = Boolean(v);schedule();},
    dispose() {
      disposed = true;
      cancelAnimationFrame(pendingFrame);clearInterval(weatherTimer);observer.disconnect();visibility.disconnect();events.abort();household.dispose();route.dispose();street.dispose();neighbourhood.dispose();
      const materials = new Set();
      model.traverse(m => { if (m.isMesh) { m.geometry.dispose();materials.add(m.material); } });
      for (const mat of materials) {mat.map?.dispose();mat.dispose();}
      sun.shadow.dispose();renderer.dispose();
    }
  };
}
