import {mountPhotoVisit,pictureFor} from './photo-visit.js';
import {speaker} from './characters.js';
import {createCardLedger} from './ration-card.js';
const $ = id => document.getElementById(id);
const objects = {jar:'Rice jar',bowl:'Rice bowl',note:'Ten-dollar note',flask:'Milk flask'};
const places = {bedroom:'Bedroom',kitchen:'Kitchen',lane:'Kampong lane',school:'School',market:'Provisions row',garden:'Garden path',newyear:'Chinese New Year'};
const neighbors = {lin:'Lin Mei',amina:'Amina',ravi:'Ravi',clara:'Clara'};
const actions = {bedroom:'bedroom',kitchen:'kitchen',door:'lane',school:'school',market:'market',garden:'garden',home:'kitchen',newyear:'newyear',card:null};
let world, worldLoad, walking=false, walkRequest=0;
let visit, guide, selected, mealTimer, character=null, patrolView=false, renderedMeal=false;
let place = 'bedroom', pendingMeal = false, homeSupper = false;
const nextActions = {
  bedroom:['kitchen','Go to the kitchen'],
  kitchen:['door','Open the front door'],
  lane:['school','Walk to school'],
  school:['home','Take me home'],
  market:['garden','Follow the garden path'],
  garden:['school','School via the garden path'],
  newyear:['home','Back to 1942–45']
};
const zoomActions = {
  'zoom-in':'Closer view', 'zoom-out':'Wider view', 'zoom-reset':'Default view'
};
let autoStartPending = true, guideAttempt = 0;
const demoPage = /^\/demo\/?$/.test(globalThis.location?.pathname || '');
let demoState = demoPage ? 'connecting' : '', demoAudioReady = false, demoHasVoice = false;
let demoTimer, demoStep = 0, demoStarted = 0, demoElapsed = 0;
const demoSteps = [[0,'bedroom'],[7200,'kitchen'],[14500,'card'],[19700,'door'],[28000,'school'],[40100,'home'],[54400,'return'],[60000,'finish']];
function demoPlaying() {return demoState === 'running' || demoState === 'visual-only';}
function setDemoState(value) {
  demoState = value;
  $('viewport').dataset.demoState = value;
  $('demo-start').hidden = !['blocked','failed'].includes(value);
  $('demo-start').textContent = value === 'failed' ? 'Retry live demo' : 'Start demo';
  $('demo-visual').hidden = value !== 'failed';
}
function advanceDemo() {
  if (!demoPlaying()) return;
  const elapsed = performance.now() - demoStarted;
  const [at,step] = demoSteps[demoStep];
  if (elapsed + 5 < at) {demoTimer = setTimeout(advanceDemo,at-elapsed);return;}
  $('viewport').dataset.demoStep = step;
  demoStep++;
  if (step === 'finish') {
    setDemoState('complete');
    guide?.end();
    $('voice-state').textContent = 'Demo complete.';
    return;
  }
  if (step === 'bedroom') {
    if (demoHasVoice) guide?.demoCue?.('bedroom');
  } else if (!route(step === 'return' ? 'bedroom' : step)) {
    cancelDemo();$('voice-state').textContent = 'The guided route could not continue.';return;
  }
  advanceDemo();
}
function runDemo(visual = false) {
  if (!demoPage || !['connecting','ready','blocked','failed'].includes(demoState)) return;
  if (!visit || (!visual && !demoAudioReady) || document.hidden) return;
  demoHasVoice = !visual;
  setDemoState(visual ? 'visual-only' : 'running');
  $('demo-start').hidden = true;$('demo-visual').hidden = true;
  $('talk').hidden = true;$('hear').hidden = true;$('end').hidden = false;$('end').textContent = 'Stop demo';
  $('voice-state').textContent = visual ? 'Visual-only demo' : 'Live AI narration · microphone off';
  hideHint();closeMenus();
  demoStarted = performance.now()-demoElapsed;
  clearTimeout(demoTimer);advanceDemo();
}
function cancelDemo() {
  if (!demoPage || ['cancelled','complete'].includes(demoState)) return;
  setDemoState('cancelled');
  autoStartPending = false;guideAttempt++;
  clearTimeout(demoTimer);
  guide?.end();$('hear').hidden = true;$('end').hidden = true;$('talk').hidden = false;
  $('end').textContent = 'End voice';
  $('voice-state').textContent = 'Explore freely or start the AI guide.';
}
if (demoPage) {
  setDemoState('connecting');$('hint').hidden = true;$('end').textContent = 'Stop demo';
  document.addEventListener('pointerdown',e => {
    if (e.target.closest('#scene,#objects,#travel,#route,#next-action,#route-toggle,#travel-toggle,#object-toggle,#timeline,.years,#meal,#shelter')) cancelDemo();
  },true);
  document.addEventListener('click',e => {
    if (e.target.closest('[data-action],[data-step],[data-person],[data-id],[data-zoom],[data-year],#next-action')) cancelDemo();
  },true);
  document.addEventListener('keydown',e => {
    if (e.target === $('scene') && /^(Key[WASD]|Arrow|Home|Enter)/.test(e.code)) cancelDemo();
  },true);
}
let heldCard=false,epilogueUnlocked=false;
const ledger=createCardLedger();
let mealRunning = false, revealed = false, activeCaption = '', soundCaption = '', roomMuted = false;
let year = 1942, guideActive = false, guideSpeaking = false, audioUnlocked = false;
let currentCue = null, shelterView = false, flaskInside=false;
let rainStrength = 0, rainRequested = false, weatherTimer;
const mealAudio = new Audio('/sounds/kitchen.mp3');
const rain = new Audio('/sounds/eaves.mp3');
rain.loop = true;
rain.preload = 'auto';
mealAudio.preload = 'auto';
const motion = matchMedia('(prefers-reduced-motion: reduce)');
$('reduce').checked = motion.matches;
const cues = {
  threshold:{label:'[A wooden latch lifts. Footsteps cross the threshold.]',volume:.42},
  slates:{label:'[Chalk moves across a slate.]',volume:.38},
  footsteps:{label:'[Bootsteps approach from another lane.]',volume:.34},
  warning:{label:'[Aircraft rumble overhead. An air-raid warning rises.]',volume:.25}
};
function warningControl() {
  const playing = currentCue?.name === 'warning';
  const button = $('warning');
  button.disabled = roomMuted;
  button.setAttribute('aria-pressed',String(playing));
  button.textContent = playing ? 'Stop warning' : 'Play quiet air-raid warning';
  button.title = roomMuted ? 'Unmute room sounds to hear this sound.' : '';
}
function stopCue() {
  if (!currentCue) return;
  const cue = currentCue;
  currentCue = null;
  cue.audio.pause();
  if (soundCaption === cue.label) {soundCaption = '';caption();}
  $('effect-caption').textContent = '';
  warningControl();
}
function playCue(name) {
  stopCue();
  if (!audioUnlocked || roomMuted || document.hidden || !Object.hasOwn(cues,name)) return;
  if (name === 'warning' && ($('warning').hidden || $('focus-info').hidden)) return;
  const {label,volume} = cues[name];
  const audio = new Audio(name==='warning'?'/sounds/air-raid-memory.wav':'/sounds/'+name+(name==='footsteps'?'.wav':'.mp3'));
  audio.volume = volume * (guideActive ? (guideSpeaking ? .10 : .35) : 1);
  const cue = {name,label,audio};
  currentCue = cue;
  const finish = () => {if (currentCue === cue) stopCue();};
  audio.addEventListener('ended',finish,{once:true});
  audio.addEventListener('error',finish,{once:true});
  audio.play().then(() => {
    if (currentCue !== cue) return;
    soundCaption = label;
    if ($('captions').checked) $('effect-caption').textContent = label;
    caption();
    warningControl();
  }).catch(finish);
}
function mixRain() {
  const wet = rainStrength > 0 && audioUnlocked && $('ambience').checked && !roomMuted && !document.hidden;
  rain.volume = .17 * rainStrength * (guideActive || mealRunning ? .12 : 1);
  if (wet === rainRequested) return;
  rainRequested = wet;
  if (!wet) {rain.pause();return;}
  rain.play().catch(error => {
    if (error.name !== 'NotAllowedError') return;
    window.addEventListener('pointerdown',retryRain,{once:true});
    window.addEventListener('keydown',retryRain,{once:true});
  });
}
function retryRain() {
  window.removeEventListener('pointerdown',retryRain);
  window.removeEventListener('keydown',retryRain);
  if (!rain.paused) return;
  rainRequested = false;
  mixRain();
}
function setWeather(strength) {
  const next = Math.min(1,Math.max(0,Number(strength) || 0));
  if (next === rainStrength) return;
  rainStrength = next;
  $('viewport').style.setProperty('--rain-tone',String(next * .15));
  mixRain();
}
function mixAudio() {
  mealAudio.muted = roomMuted || $('mute').checked;
  supper.muted = mealAudio.muted;
  if (roomMuted || document.hidden) {stopCue();stopSupper();}
  warningControl();
  mixRain();
  $('kitchen-mute').setAttribute('aria-pressed', String(mealAudio.muted));
  $('kitchen-mute').textContent = mealAudio.muted ? 'Unmute sounds' : 'Mute sounds';
  $('audio-toggle').setAttribute('aria-pressed', String(roomMuted));
  const label = roomMuted ? 'Unmute room sounds' : 'Mute room sounds';
  $('audio-toggle').setAttribute('aria-label', label);
  $('audio-toggle').title = label;
}
function unlockAudio() {audioUnlocked = true;mixAudio();}
window.addEventListener('pointerdown', unlockAudio, {once:true});
window.addEventListener('keydown', unlockAudio, {once:true});
document.addEventListener('visibilitychange', mixAudio);
$('audio-toggle').onclick = () => {roomMuted = !roomMuted; mixAudio();};
$('ambience').onchange = mixAudio;
$('mute').onchange = mixAudio;
$('kitchen-mute').onclick = () => {
  if (roomMuted) {roomMuted = false; $('mute').checked = false;}
  else $('mute').checked = !$('mute').checked;
  mixAudio();
};
function caption() {
  $('caption').textContent = guideSpeaking && activeCaption ? activeCaption : soundCaption || activeCaption;
  $('caption').hidden = !$('captions').checked || !$('caption').textContent;
}
function closeMenus() {
  for (const [panel, toggle] of [['objects','object-toggle'],['travel','travel-toggle'],['route','route-toggle']]) {
    $(panel).hidden = true; $(toggle).setAttribute('aria-expanded','false');
  }
}
function toggleMenu(panel, toggle) {
  const open = $(panel).hidden;
  closeMenus();
  $(panel).hidden = !open;
  $(toggle).setAttribute('aria-expanded',String(open));
  if (open) {hideHint(); $('focus-info').hidden = true; if (currentCue?.name === 'warning') stopCue();}
}
function hideHint() {$('hint').hidden = true;}
function describe(title, date = '') {
  $('focus-info').hidden = false;
  $('object-name').textContent = title;
  $('object-date').textContent = date;
  $('object-date').hidden = !date;
  $('handle-bowl').hidden=true;
  $('meal').hidden = true;
  $('shelter').hidden = true;
  $('flask-inside').hidden=true;
  $('warning').hidden = true;
  shelterView = false;flaskInside=false;
  $('shelter').textContent = 'Look under the table';
  $('sound-status').textContent = '';
}
function updateNextAction() {
  $('next-action').textContent = place === 'kitchen' && homeSupper ? 'Show the meal' : nextActions[place][1];
}
let desiredPicture, pendingPicture;
function refreshPicture(keepView=false) {
  if (!visit) return Promise.resolve(false);
  const state=pictureFor({place,year,homeSupper,shelter:shelterView,flaskInside,meal:renderedMeal,patrol:patrolView,character});
  if (desiredPicture===state) return pendingPicture;
  desiredPicture=state;
  pendingPicture=visit.show(state,{keepView}).then(ok=>{
    if(ok)$('scene-state').hidden=true;
    else if(desiredPicture===state){desiredPicture=undefined;$('scene-state').textContent='Scene could not load. Choose a stop to try again.';$('scene-state').hidden=false;}
    syncPanorama();return ok;
  });
  return pendingPicture;
}
function showPlace(id) {
  if (!Object.hasOwn(places,id)) return;
  const changed = place !== id;
  place = id;
  if (id !== 'kitchen') homeSupper = false;
  updateNextAction();
  $('place-name').textContent = places[id];
  $('room-year').textContent=id==='newyear'?'1946':String(Math.round(year));
  if(id==='newyear')$('year-state').textContent='2 February 1946 · Postwar epilogue';
  else paintYearState();
  const visitingNeighbours = ['lane','school','garden','market','kitchen'].includes(id);
  $('object-toggle').textContent = visitingNeighbours ? 'People & objects' : 'Objects';
  $('inspect-heading').textContent = visitingNeighbours ? 'Look closer' : 'Inspect an object';
  document.querySelectorAll('[data-person]').forEach(button => {button.hidden = button.dataset.in !== id;});
  if (changed) {
    guide?.location?.(id);
    if (currentCue?.name === 'warning') stopCue();
  }
  $('viewport').dataset.place = id;
  paintCard();
  refreshPicture();
}
function arrived(action) {
  $('viewport').dataset.arrived = action;
  if (demoPlaying()) {
    if (demoHasVoice) {
      const stop = action === 'door' ? 'lane' : action === 'bedroom' ? 'return' : action;
      guide?.demoCue?.(stop);
    }
  } else guide?.arrival?.(action);
  if(action==='newyear'){
    $('year-transition').textContent='1946';
    if(!$('reduce').checked)$('year-transition').animate([{opacity:0},{opacity:1,offset:.26},{opacity:0}],{duration:600});
    describe('Chinese New Year · 2 February 1946','Postwar epilogue');
    $('sound-status').textContent='This household has a little chicken to share. Food was still scarce across Singapore.';
  }
  if (action === 'school') playCue('slates');
  if (action === 'market' && Math.round(year) === 1942 && !demoPlaying() && $('ambience').checked) playCue('footsteps');
  if (action === 'home') {
    homeSupper = true;updateNextAction();
    $('place-name').textContent = 'Home for supper';
    refreshPicture();
    guide?.location?.('home');
    playSupper();
  }
  if (pendingMeal && action === 'kitchen') {
    pendingMeal = false;
    queueMicrotask(showMeal);
  }
}
function completeAction(action) {
  if (!Object.hasOwn(actions,action)) return;
  if (action !== 'card') {leaveCharacter(false);homeSupper=false;shelterView=false;flaskInside=false;renderedMeal=false;patrolView=false;updateNextAction();}
  stopCue();stopSupper();
  $('viewport').dataset.lastAction = action;
  if (action !== 'kitchen') pendingMeal = false;
  closeMenus();hideHint();
  if (mealRunning && action !== 'card') stopMeal(false);
  if (action === 'door') playCue('threshold');
  if (action === 'card') {
    heldCard = true;
    $('viewport').dataset.heldCard = 'true';
    guide?.location?.('card');
    if (demoPlaying() && demoHasVoice) guide?.demoCue?.('card');
    describe('Household ration card','In your hand');
    paintCard();
    refreshPicture();
  } else {
    $('focus-info').hidden = true;
    showPlace(actions[action]);arrived(action);
  }

}
function syncPanorama(){
  const active=walking||visit?.isPanorama();
  $('panorama-toggle').setAttribute('aria-pressed',String(Boolean(active)));
  $('panorama-toggle').textContent=active?'Front view':place==='newyear'||shelterView?'Look around':'Walk in 3D';
}
function exitWalk(){
  ++walkRequest;world?.putBowl();
  walking=false;world?.stopTravel();
  $('walk-world').hidden=true;$('scene').hidden=false;$('steps').hidden=true;
  $('panorama-toggle').disabled=false;syncPanorama();
}
async function enterWalk(){
  const ticket=++walkRequest;
  $('panorama-toggle').textContent='Opening 3D…';$('panorama-toggle').disabled=true;
  try{
    worldLoad??=import('./scene.js').then(({mountScene})=>mountScene($('walk-world'),{
      onPlace(id){if(walking)showPlace(id);},
      onArrive(action){if(walking)completeAction(action);},
      onAction(action){if(walking&&action==='card')completeAction(action);},
      onInspect(id){if(walking)select(id,false,false);},
      onNeighbor(id){if(walking)meet(id);},
      onError(){exitWalk();worldLoad=null;world=null;}
    }));
    const ready=await worldLoad;
    if(ticket!==walkRequest)return;
    world=ready;const destination=place;
    world.setReducedMotion($('reduce').checked);world.setYear(year);world.setMeal(renderedMeal);
    walking=true;$('walk-world').hidden=false;$('scene').hidden=true;$('steps').hidden=false;
    if(world.place!==destination)world.action(destination==='lane'?'door':destination);
    if(heldCard&&!world.holdingCard)world.action('card');
    $('walk-world').focus({preventScroll:true});
  }catch{
    worldLoad=null;exitWalk();
    $('scene-state').textContent='3D unavailable on this device. Use the scene markers to explore.';$('scene-state').hidden=false;
  }finally{$('panorama-toggle').disabled=false;syncPanorama();}
}
async function turnView(amount,toggle=false){
  if(walking){if(toggle)exitWalk();else world.lookBy(-amount*Math.PI/180,0);return;}
  if(!shelterView&&place!=='newyear'){await enterWalk();if(walking&&amount)world.lookBy(-amount*Math.PI/180,0);return;}
  if(toggle&&visit.isPanorama())await visit.panorama(false);
  else if(amount)await visit.turn(amount);
  else await visit.panorama();
  syncPanorama();
}
const lookTurns={'look-left':-90,'look-right':90,'look-behind':180,'look-around':0};
const details={
 'bed':['bedroom',.37,.59,'Woven sleeping mat'],
 shutters:['bedroom',.23,.34,'Timber shutters'],
 bicycle:['lane',.88,.57,'Bicycle by the lane'],
 laundry:['lane',.61,.40,'Laundry under the eaves'],
 slate:['school',.54,.72,'Hand slate'],
 chalkboard:['school',.54,.31,'Classroom chalkboard'],
 cassava:['garden',.79,.58,'Cassava leaves'],
 hopscotch:['garden',.47,.79,'Chalk hopscotch squares'],
 basket:['market',.40,.84,'Provisions basket']
};
function inspectDetail(key){
  const detail=details[key];if(!detail)return false;
  const [room,x,y,label]=detail;exitWalk();
  if(room!==place)completeAction(room==='lane'?'door':room);
  describe(label);
  refreshPicture().then(()=>{if(place===room){visit.at(x,y,1.65);syncPanorama();}});
  return true;
}
function route(action) {
  if(Object.hasOwn(lookTurns,action)){turnView(lookTurns[action]);return true;}
  if(action==='lift-bowl'||action==='put-bowl'){
    if(!walking||place!=='kitchen')return false;
    if(action==='lift-bowl'){if(!world.liftBowl())return false;}else world.putBowl();
    select('bowl',true,false);return true;
  }
  if(action==='show-meal'){if(place==='newyear')return route('chicken');showMeal();return true;}
  if(action==='flask-inside'){openFlask();return true;}
  if(action==='stamp-card')return stampCard();
  if(action==='newyear'){
    exitWalk();if(!epilogueUnlocked){setYear(1945);}
    completeAction('newyear');return true;
  }
  if(action==='chicken'){
    if(place!=='newyear')route('newyear');
    describe('A little kampong chicken','2 February 1946');
    $('sound-status').textContent='A special dish for this fictional family, not a sign that shortages had ended.';
    refreshPicture().then(()=>{if(place==='newyear'){visit.focusAt('chicken');syncPanorama();}});
    return true;
  }
  if(action==='shelter'){openAirRaid();return true;}
  if(action==='guide'){leaveCharacter();return true;}
  if(action.startsWith('talk:'))return talkTo(action.slice(5));
  if(action.startsWith('detail:'))return inspectDetail(action.slice(7));
  if(action.startsWith('inspect:')){const id=action.slice(8);if(!Object.hasOwn(objects,id))return false;select(id,true,true);return true;}
  if(action==='patrol'){
    exitWalk();
    if(Math.round(year)!==1942)return false;
    closeMenus();hideHint();
    if(place!=='market')completeAction('market');
    leaveCharacter(false);patrolView=true;refreshPicture().then(()=>{if(patrolView)visit.at(.76,.48,1.64);syncPanorama();});
    describe('Patrol down the provisions lane','1942');return true;
  }
  if (Object.hasOwn(zoomActions,action)) {
    if(walking)return world.action(action);
    visit?.zoomBy(action === 'zoom-reset' ? 0 : action === 'zoom-in' ? .20 : -.20);
    $('zoom-status').textContent = zoomActions[action];
    return true;
  }
  if (!Object.hasOwn(actions,action)) return false;
  if(walking){if(action!=='card')world.putBowl();return world.action(action);}
  completeAction(action);return true;
}
function select(id,fromVoice = false,focusView = !fromVoice) {
  if (!Object.hasOwn(objects,id)) return;
  if(id==='flask'&&!shelterView){openAirRaid();return;}
  if(walking&&focusView)world.focus(id);
  if (id !== 'bowl' && mealRunning) stopMeal(false);
  if (id !== 'bowl') pendingMeal = false;
  stopCue();
  selected = id;
  hideHint();closeMenus();
  describe(objects[id],id === 'flask' ? 'Katong · Before the fall, early 1942' : '');
  $('handle-bowl').hidden=id!=='bowl'||!walking;
  $('handle-bowl').textContent=world?.bowlHeld?'Put down the bowl':'Pick up the bowl';
  $('meal').hidden = id !== 'bowl' || mealRunning;
  $('shelter').hidden = id !== 'flask';
  $('flask-inside').hidden=true;
  $('flask-inside').textContent='Look inside the flask';
  $('warning').hidden = id !== 'flask';
  warningControl();
  $('sound-status').textContent = id === 'bowl' && revealed ? 'Rice with finely chopped tapioca.' : '';
  document.querySelectorAll('[data-id]').forEach(b => b.setAttribute('aria-pressed',String(b.dataset.id === id)));
  if(!walking&&place!=='kitchen') {leaveCharacter(false);homeSupper=false;renderedMeal=false;showPlace('kitchen');}
  if(id==='note'&&Math.round(year)<1944){
    $('sound-status').textContent='Notes on the table are visible in the 1944 and 1945 views.';
  }
  const ready=refreshPicture();
  if(focusView)ready.then(()=>{if(selected===id){visit.focusAt(id);syncPanorama();}});
  if (!fromVoice) guide?.inspect(id);
}
function paintSpeaker(){
  const p=speaker(character);
  $('speaker-badge').hidden=!p;
  $('speaker-name').textContent=p?.name||'';
  $('talk-label').textContent=p?'Talk to '+p.name.replace(/^The /,'the '):'Start AI guide';
  $('talk').setAttribute('aria-label',$('talk-label').textContent);
}
function leaveCharacter(update=true){
  if(!character)return;
  character=null;guide?.character(null);paintSpeaker();
  if(update)refreshPicture();
}
function talkTo(id){
  const p=speaker(id);if(!p)return false;
  if(!p.where.includes(place))return false;
  if(id==='householder'&&place==='kitchen'){homeSupper=true;renderedMeal=false;updateNextAction();}
  character=id;paintSpeaker();hideHint();closeMenus();
  visit.panorama(false);syncPanorama();
  refreshPicture();
  if(guideActive){guide?.character(id,true);return true;}
  beginGuide(false);return true;
}
function meet(id) {
  if(speaker(id)){talkTo(id);return;}
  if (!Object.hasOwn(neighbors,id)) return;
  if (mealRunning) stopMeal(false);
  stopCue();closeMenus();hideHint();describe(neighbors[id]);
  guide?.neighbor?.(neighbors[id]);
}
const supper = new Audio('/sounds/kitchen.mp3');
let supperCutoff;
function stopSupper() {
  clearTimeout(supperCutoff);
  supper.pause();
  supper.currentTime = 0;
  if (soundCaption === '[Chopping tapioca for supper]') {soundCaption = '';caption();}
}
function playSupper() {
  stopSupper();
  if (roomMuted || $('mute').checked || mealRunning || !audioUnlocked) return;
  supper.volume = guideActive ? .13 : .45;
  supper.play().then(() => {
    if (supper.paused) return;
    soundCaption = '[Chopping tapioca for supper]';
    caption();
    supperCutoff = setTimeout(stopSupper,1790);
  }).catch(() => {});
}
function stopMeal(show) {
  clearInterval(mealTimer);
  mealRunning = false; mealAudio.pause(); mealAudio.currentTime = 0;
  soundCaption = ''; caption();
  world?.setMeal(show);
  if (show) {revealed = true;renderedMeal=true;homeSupper=true;visit.panorama(false);updateNextAction();refreshPicture();}
  $('skip').hidden = true; $('kitchen-mute').hidden = true;
  $('meal').hidden = selected !== 'bowl';
  $('meal').textContent = revealed ? 'Show the meal again' : 'Show the meal';
  $('sound-status').textContent = revealed && selected === 'bowl' ? 'Rice with finely chopped tapioca.' : '';
  mixAudio();
}
function showMeal() {
  if (mealRunning) return;
  stopCue();
  if (place !== 'kitchen') {
    pendingMeal = true;
    if (!route('kitchen')) pendingMeal = false;
    return;
  }
  stopSupper();renderedMeal=false;homeSupper=true;select('bowl',true);
  refreshPicture();
  if ($('reduce').checked || roomMuted) {stopMeal(true);return;}
  revealed = false; mealRunning = true;
  $('skip').hidden = false; $('kitchen-mute').hidden = false; $('meal').hidden = true;
  $('sound-status').textContent = 'Preparing the meal…';
  mealAudio.currentTime = 0; mixAudio();
  mealAudio.play().catch(() => {if (mealRunning) {stopMeal(true);$('sound-status').textContent = 'Rice with finely chopped tapioca. Kitchen audio unavailable.';}});
  const tick = () => {
    const pos = mealAudio.currentTime;
    soundCaption = pos < 1.84 ? '[Chopping on a board]' : pos < 4.30 ? '[Water simmers]' : '[Bowl touches the table]';
    if (pos >= 4.30 && !revealed) {world?.setMeal(true);revealed = true;renderedMeal=true;homeSupper=true;visit.panorama(false);updateNextAction();refreshPicture();$('sound-status').textContent='Finished dish: rice with finely chopped tapioca.';}
    caption();
  };
  tick(); mealTimer = setInterval(tick,40);
}
mealAudio.addEventListener('ended', () => stopMeal(true));
$('warning').onclick = () => {
  if (roomMuted || $('warning').hidden || $('focus-info').hidden) return;
  if (currentCue?.name === 'warning') stopCue();
  else playCue('warning');
};
function openFlask(){openAirRaid();}
function openAirRaid(){
  exitWalk();stopCue();
  if(place!=='kitchen')completeAction('kitchen');
  leaveCharacter(false);shelterView=true;select('flask',true,false);shelterView=true;
  visit.panorama(false);refreshPicture();syncPanorama();
  $('shelter').textContent='Return to the kitchen';
  $('sound-status').textContent='Chu Shuen Choo recalled carrying her baby and a flask of milk downstairs to shelter under a table.';
  guide?.inspect('flask');
}
$('shelter').onclick=()=>{stopCue();shelterView=false;selected=null;$('focus-info').hidden=true;refreshPicture();syncPanorama();};
$('memory-toggle').onclick=openAirRaid;
document.querySelectorAll('[data-step]').forEach(b=>b.onclick=()=>world?.move(b.dataset.step,.43));
$('panorama-toggle').onclick=()=>turnView(0,true);
$('speaker-return').onclick=()=>leaveCharacter();
$('handle-bowl').onclick=()=>route(world?.bowlHeld?'put-bowl':'lift-bowl');
$('meal').onclick = showMeal;
$('skip').onclick = () => stopMeal(true);
$('captions').onchange = caption;
function syncMotion() {
  world?.setReducedMotion($('reduce').checked);
  visit?.setReduced($('reduce').checked);
  if ($('reduce').checked && mealRunning) stopMeal(true);
}
$('reduce').onchange = syncMotion;
motion.addEventListener('change',e => {$('reduce').checked = e.matches; syncMotion();});
function paintCard(){
  const card=$('held-card');
  card.hidden=!heldCard||place==='newyear';
  if(card.hidden)return;
  const current=Math.round(year), left=ledger.count(current);
  card.setAttribute('data-remaining',String(left));
  $('card-date').textContent=current+' · Example card';
  $('card-balance').textContent=left===0?'No spaces left':left===1?'Last space left':left+' spaces left';
  for(const [i,cell] of [...$('card-entries').children].entries()){
    cell.textContent=i<4-left?'✕':'';
    cell.dataset.used=String(i<4-left);
  }
  const b=$('card-stamp');
  b.textContent=place==='market'?(left===0?'Card fully marked':'Stamp one space'):'Go to provisions';
  b.disabled=place==='market'&&left===0;
  guide?.card?.(current,left,false);
}
function stampCard(){
  if(!heldCard){completeAction('card');}
  if(place!=='market'){
    $('sound-status').textContent='Take the card to the provisions counter to have it marked.';
    return false;
  }
  const {marked,left}=ledger.stamp(Math.round(year));
  paintCard();
  if(marked){
    const cell=$('card-entries').children[3-left];
    if(!$('reduce').checked)cell.animate([{transform:'scale(1.18)',opacity:.45},{transform:'scale(1)',opacity:1}],{duration:175});
    guide?.card?.(Math.round(year),left,true);
  }
  return marked;
}
$('card-stamp').onclick=()=>place==='market'?stampCard():route('market');
$('card-stow').onclick=()=>{
  world?.stowCard();heldCard=false;delete $('viewport').dataset.heldCard;$('held-card').hidden=true;
};
function paintYearState(){
  const current=Math.round(year);
  $('year-state').textContent={1942:'1942 · Early occupation',1943:'1943 · Rations stretched',1944:'1944 · Supplies shrink',1945:'1945 · Near the end of occupation'}[current];
}
function setYear(value) {
  if(place==='newyear')completeAction('kitchen');
  const previous = Math.round(year);
  year = Math.max(1942,Math.min(1945,Number(value)));
  world?.setYear(year);
  const current = Math.round(year);
  $('timeline').value = String(year);
  $('timeline').style.setProperty('--progress',((year-1942)/3*100)+'%');
  $('room-year').textContent = String(current);
  const date = current === 1942 ? '1942, after the fall in February' : current === 1945 ? '1945, the Occupation ends in September' : String(current);
  $('timeline').setAttribute('aria-valuetext',date);
  document.querySelectorAll('[data-year]').forEach(b => b.setAttribute('aria-current',String(Number(b.dataset.year) === current)));
  if(previous!==current){
    if(place==='kitchen'||place==='market'){visit?.panorama(false);renderedMeal=false;homeSupper=false;updateNextAction();$('place-name').textContent=places[place];}
    patrolView=false;
    const film=$('year-transition');
    film.textContent=String(current);
    if(!$('reduce').checked)film.animate([{opacity:0,transform:'scale(.97)'},{opacity:1,offset:.32},{opacity:0,transform:'scale(1.025)'}],{duration:560,easing:'ease-out'});
  }
  $('patrol-route').hidden=current!==1942;
  paintYearState();paintCard();
  epilogueUnlocked=epilogueUnlocked||current===1945;
  $('newyear-unlock').textContent=epilogueUnlocked?'1946 · Chinese New Year':'Unlock 1946 bonus';
  $('newyear-unlock').title=epilogueUnlocked?'Open the postwar epilogue':'Reach 1945 to unlock the postwar epilogue';
  refreshPicture(true);
  if(current!==1942 && currentCue?.name==='footsteps')stopCue();
  if (previous !== current) guide?.year?.(current);
  mixAudio();
}
$('newyear-unlock').onclick=()=>{
  if(!epilogueUnlocked){
    setYear(1945);
    $('newyear-unlock').focus();
    return;
  }
  if(place==='newyear')route('home');else route('newyear');
};
$('timeline').oninput = e => {hideHint();closeMenus();setYear(e.target.value);};
document.querySelectorAll('[data-year]').forEach(b => b.onclick = () => {hideHint();closeMenus();setYear(b.dataset.year);});
$('object-toggle').onclick = () => toggleMenu('objects','object-toggle');
$('travel-toggle').onclick = () => toggleMenu('travel','travel-toggle');
$('route-toggle').onclick = () => toggleMenu('route','route-toggle');
$('next-action').onclick = () => {
  if (place === 'kitchen' && homeSupper) showMeal();
  else route(nextActions[place][0]);
};
document.querySelectorAll('[data-zoom]').forEach(b => b.onclick = () => route(b.dataset.zoom));
document.querySelectorAll('[data-action]').forEach(b => b.onclick = () => route(b.dataset.action));
$('scene').addEventListener('pointerdown',() => {hideHint();closeMenus();});
document.querySelectorAll('[data-look]').forEach(b => b.onclick=()=>turnView(-Number(b.dataset.look)*90));
document.querySelectorAll('[data-person]').forEach(b => b.onclick = () => meet(b.dataset.person));
document.querySelectorAll('[data-id]').forEach(b => b.onclick = () => select(b.dataset.id));
$('dismiss').onclick = () => {stopCue();$('focus-info').hidden = true;if (mealRunning) stopMeal(false);if(shelterView||flaskInside){shelterView=false;flaskInside=false;refreshPicture();}};
$('settings').onclick = () => {closeMenus();$('prefs').showModal();};
document.querySelectorAll('dialog .close').forEach(b => b.onclick = () => b.closest('dialog').close());
document.addEventListener('keydown',e => {if (e.key === 'Escape') closeMenus();});
visit=mountPhotoVisit($('scene'),{onPoint({type,key}){
  if(demoPlaying())cancelDemo();
  hideHint();closeMenus();
  if(type==='route')route(key);
  else if(type==='person')meet(key);
  else if(key==='chicken')route('chicken');
  else select(key);
}});
$('next-action').disabled=false;$('route-toggle').disabled=false;$('object-toggle').disabled=false;
syncMotion();setYear(1942);showPlace('bedroom');
import('/assets/weather.js').then(({rainAt,weatherClock})=>{
  const sample=()=>{if(!document.hidden)setWeather(rainAt(weatherClock()));};
  sample();weatherTimer=setInterval(sample,250);
}).catch(()=>setWeather(0));
runDemo();
const descriptions = {idle:'Speak freely. Interrupt at any time.',connecting:'Connecting…',listening:'Listening',speaking:'Speaking · you can interrupt',error:'Voice unavailable. You can still move and explore.'};
function status(state,detail) {
  guideSpeaking = state === 'speaking';
  guideActive = ['connecting','listening','speaking','playback-blocked'].includes(state);
  if (!guideActive && currentCue?.name !== 'warning') stopCue();
  if (guideSpeaking && currentCue) currentCue.audio.volume = cues[currentCue.name].volume * .10;
  $('talk').hidden = guideActive; $('end').hidden = !guideActive;
  $('hear').hidden = state !== 'playback-blocked';
  $('voice-state').textContent = state === 'error' && /permission was denied/i.test(detail || '')
    ? 'Allow microphone access, then tap Start AI guide.' : detail || descriptions[state] || '';
  if (!guideActive) {activeCaption = '';caption();}
  if (demoPage && !['complete','cancelled'].includes(demoState)) {
    $('talk').hidden = true;
    if (state === 'playback-blocked') {
      if (demoPlaying()) {demoElapsed=performance.now()-demoStarted;clearTimeout(demoTimer);}
      demoAudioReady=false;setDemoState('blocked');$('hear').hidden=true;
      $('voice-state').textContent='Tap Start demo to hear live narration.';
    } else if (state === 'listening' || state === 'speaking') {
      demoAudioReady=true;
      if (!demoPlaying()) {setDemoState('ready');runDemo();}
      if (demoPlaying()) $('voice-state').textContent='Live AI narration · microphone off';
    } else if (state === 'error' || state === 'idle') {
      if (demoPlaying()) {demoElapsed=performance.now()-demoStarted;clearTimeout(demoTimer);}
      demoAudioReady=false;setDemoState('failed');$('end').hidden=false;
      $('voice-state').textContent='Live narration unavailable.';
    }
  }
  mixAudio();
}
const languagePicker=$('guide-language');
try {const saved=localStorage.getItem('syonan-guide-language');if(Array.from(languagePicker.options).some(o=>o.value===saved))languagePicker.value=saved;} catch {}
languagePicker.addEventListener('change',()=>{
  try{localStorage.setItem('syonan-guide-language',languagePicker.value);}catch{}
  guide?.setLanguage(languagePicker.value);
});
const guideReady = import('/voice.js').then(({createGuide}) => {
  guide = createGuide({
    onStatus:status, onCaption:text => {activeCaption = text || '';caption();},
    onFocus:(id,zoom)=>select(id,true,zoom===true),onAction:route,
    onMealOffer:() => {select('bowl',true);$('sound-status').textContent = 'Say yes or tap Show the meal.';},
    onMeal:showMeal,onSpeechStart:() => {if (demoPlaying()) cancelDemo();pendingMeal = false;stopCue();stopSupper();activeCaption = '';if (mealRunning) stopMeal(false);caption();}
  });
  guide.setLanguage(languagePicker.value);
  guide.year?.(Math.round(year));
  guide.location?.(place);
  if(character)guide.character(character);
  if (heldCard) guide.location?.('card');
}).catch(() => {status('error');});
async function beginGuide(automatic) {
  if (automatic && (!autoStartPending || document.hidden)) return;
  autoStartPending = false;
  const attempt = ++guideAttempt;
  stopCue();
  if (!automatic) {hideHint();closeMenus();}
  status('connecting','Opening the AI guide…');
  if (!guide) await guideReady;
  if (attempt !== guideAttempt) return;
  if (!guide) {status('error');return;}
  const narratedDemo = demoPage && !['cancelled','complete'].includes(demoState);
  if (automatic && !narratedDemo && globalThis.navigator?.permissions?.query) {
    let permission;
    try { permission = await navigator.permissions.query({name:'microphone'}); }
    catch { /* Browsers without microphone permission queries use getUserMedia. */ }
    if (attempt !== guideAttempt) return;
    if (permission?.state === 'denied') {
      status('error','Allow microphone access, then tap Start AI guide.');
      return;
    }
  }
  if(!narratedDemo)guide.character(character);
  try {await guide.start(narratedDemo ? {demo:true} : undefined);} catch {if (attempt === guideAttempt) status('error');}
}
$('talk').onclick = () => beginGuide(false);
$('hear').onclick = () => guide?.resumeAudio?.();
$('demo-start').onclick = () => {
  unlockAudio();
  if (demoState === 'blocked') guide?.resumeAudio?.();
  else {setDemoState('connecting');beginGuide(false);}
};
$('demo-visual').onclick = () => {
  unlockAudio();guide?.end();setDemoState('failed');runDemo(true);
};
function endGuide() {
  if (demoPage && !['cancelled','complete'].includes(demoState)) {cancelDemo();return;}
  autoStartPending = false;
  guideAttempt++;
  stopCue();stopSupper();guide?.end();
  if (mealRunning) stopMeal(false);
  status('idle','Conversation ended.');
}
$('end').onclick = endGuide;
guideReady.then(() => beginGuide(true));
document.addEventListener('visibilitychange',() => {
  if (!document.hidden && autoStartPending) beginGuide(true);
  else if (!document.hidden && demoState === 'ready') runDemo();
});
window.addEventListener('pagehide',event => {
  if (!event.persisted) clearInterval(weatherTimer);
  audioUnlocked = false;endGuide();rain.pause();
});
