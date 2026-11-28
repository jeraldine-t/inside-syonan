const $ = id => document.getElementById(id);
const objects = {jar:'Rice jar',bowl:'Rice bowl',note:'Ten-dollar note',flask:'Milk flask'};
const places = {bedroom:'Bedroom',kitchen:'Kitchen',lane:'Kampong lane',school:'School'};
const neighbors = {lin:'Lin Mei',amina:'Amina',ravi:'Ravi',clara:'Clara'};
const actions = {bedroom:'bedroom',kitchen:'kitchen',door:'lane',school:'school',home:'kitchen',card:null};
let scene, guide, selected, mealTimer;
let place = 'bedroom', pendingMeal = false, homeSupper = false, stillZoom = 1;
const nextActions = {
  bedroom:['kitchen','Go to the kitchen'],
  kitchen:['door','Open the front door'],
  lane:['school','Walk to school'],
  school:['home','Take me home']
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
  if (!(scene || fallback) || (!visual && !demoAudioReady) || document.hidden) return;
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
  clearTimeout(demoTimer);scene?.stopTravel?.();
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
let fallback = false, heldCard = false;
let mealRunning = false, revealed = false, activeCaption = '', soundCaption = '', roomMuted = false;
let year = 1942, guideActive = false, guideSpeaking = false, audioUnlocked = false;
let currentCue = null, shelterView = false;
let rainStrength = 0, rainRequested = false, fallbackWeatherTimer;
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
  warning:{label:'[A quiet air-raid warning sounds.]',volume:.25}
};
function warningControl() {
  const playing = currentCue?.name === 'warning';
  const button = $('warning');
  button.disabled = guideActive || roomMuted;
  button.setAttribute('aria-pressed',String(playing));
  button.textContent = playing ? 'Stop warning' : 'Play quiet air-raid warning';
  button.title = guideActive ? 'End the conversation to hear this sound.' : roomMuted ? 'Unmute room sounds to hear this sound.' : '';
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
  if (name === 'warning' && (guideActive || $('warning').hidden || $('focus-info').hidden)) return;
  const {label,volume} = cues[name];
  const audio = new Audio('/sounds/'+name+'.mp3');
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
  if (fallback) $('viewport').style.setProperty('--rain-tone',String(next * .15));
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
  $('meal').hidden = true;
  $('shelter').hidden = true;
  $('warning').hidden = true;
  shelterView = false;
  $('shelter').textContent = 'Look under the table';
  $('sound-status').textContent = '';
}
function updateNextAction() {
  $('next-action').textContent = place === 'kitchen' && homeSupper ? 'Show the meal' : nextActions[place][1];
}
function showPlace(id) {
  if (!Object.hasOwn(places,id)) return;
  const changed = place !== id;
  place = id;
  if (id !== 'kitchen') homeSupper = false;
  updateNextAction();
  $('place-name').textContent = places[id];
  const visitingNeighbours = id === 'lane' || id === 'school';
  $('object-toggle').textContent = visitingNeighbours ? 'People & objects' : 'Objects';
  $('inspect-heading').textContent = visitingNeighbours ? 'Look closer' : 'Inspect an object';
  document.querySelectorAll('[data-person]').forEach(button => {button.hidden = button.dataset.in !== id;});
  if (changed) {
    guide?.location?.(id);
    if (currentCue?.name === 'warning') stopCue();
  }
  $('viewport').dataset.place = id;
  if (fallback) {
    $('viewport').classList.remove('shelter-still');
    $('viewport').style.backgroundImage = "url('/assets/" + id + "-still.jpg')";
    $('held-card').hidden = !heldCard;
  }
}
function arrived(action) {
  $('viewport').dataset.arrived = action;
  if (demoPlaying()) {
    if (demoHasVoice) {
      const stop = action === 'door' ? 'lane' : action === 'bedroom' ? 'return' : action;
      guide?.demoCue?.(stop);
    }
  } else guide?.arrival?.(action);
  if (action === 'school') playCue('slates');
  if (action === 'home') {
    homeSupper = true;updateNextAction();
    if (fallback) $('viewport').style.backgroundImage = "url('/assets/home-still.jpg')";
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
  if (action !== 'card') {homeSupper = false;updateNextAction();}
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
    $('held-card').hidden = !fallback;
  } else {
    $('focus-info').hidden = true;
    if (fallback) {showPlace(actions[action]);arrived(action);}
  }

}
function route(action) {
  if (Object.hasOwn(zoomActions,action)) {
    if (!fallback && !scene?.action(action)) return false;
    if (fallback) {
      if (action === 'zoom-reset') stillZoom = 1;
      else stillZoom = Math.max(1,Math.min(2,stillZoom + (action === 'zoom-in' ? .2 : -.2)));
      $('viewport').style.setProperty('--still-zoom',String(stillZoom));
    }
    $('zoom-status').textContent = zoomActions[action];
    return true;
  }
  if (!Object.hasOwn(actions,action)) return false;
  if (!scene && !fallback) return false;
  if (fallback) {
    completeAction(action);
    return true;
  }
  return scene.action(action);
}
function select(id,fromVoice = false) {
  if (!Object.hasOwn(objects,id)) return;
  if (id !== 'bowl' && mealRunning) stopMeal(false);
  if (id !== 'bowl') pendingMeal = false;
  stopCue();
  selected = id;
  scene?.focus(id);
  hideHint();closeMenus();
  describe(objects[id],id === 'flask' ? 'Katong · Before the fall, early 1942' : '');
  $('meal').hidden = id !== 'bowl' || mealRunning;
  $('shelter').hidden = id !== 'flask' || (!fallback && !scene?.peekShelter);
  $('warning').hidden = id !== 'flask';
  warningControl();
  $('sound-status').textContent = id === 'bowl' && revealed ? 'Rice with finely chopped tapioca.' : '';
  document.querySelectorAll('[data-id]').forEach(b => b.setAttribute('aria-pressed',String(b.dataset.id === id)));
  if (fallback) showPlace('kitchen');
  if (!fromVoice) guide?.inspect(id);
}
function meet(id) {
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
  if (show) {revealed = true; scene?.setMeal(true);}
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
  stopSupper();select('bowl',true);
  if ($('reduce').checked) {stopMeal(true);return;}
  scene?.setMeal(false); revealed = false; mealRunning = true;
  $('skip').hidden = false; $('kitchen-mute').hidden = false; $('meal').hidden = true;
  $('sound-status').textContent = 'Preparing the meal…';
  mealAudio.currentTime = 0; mixAudio();
  mealAudio.play().catch(() => {if (mealRunning) {stopMeal(true);$('sound-status').textContent = 'Rice with finely chopped tapioca. Kitchen audio unavailable.';}});
  const tick = () => {
    const pos = mealAudio.currentTime;
    soundCaption = pos < 1.84 ? '[Chopping on a board]' : pos < 4.30 ? '[Water simmers]' : '[Bowl touches the table]';
    if (pos >= 4.30 && !revealed) {revealed = true;scene?.setMeal(true);}
    caption();
  };
  tick(); mealTimer = setInterval(tick,40);
}
mealAudio.addEventListener('ended', () => stopMeal(true));
$('warning').onclick = () => {
  if (guideActive || roomMuted || $('warning').hidden || $('focus-info').hidden) return;
  if (currentCue?.name === 'warning') stopCue();
  else playCue('warning');
};
$('shelter').onclick = () => {
  if (fallback) {
    shelterView = !shelterView;
    $('viewport').classList.toggle('shelter-still',shelterView);
    $('viewport').style.backgroundImage = "url('/assets/"+(shelterView ? 'shelter-still' : 'kitchen-still')+".jpg')";
  } else if (shelterView) {
    scene?.focus('flask');
    shelterView = false;
  } else {
    if (!scene?.peekShelter || scene.peekShelter() === false) return;
    shelterView = true;
  }
  $('shelter').textContent = shelterView ? 'Return to the flask' : 'Look under the table';
};
$('meal').onclick = showMeal;
$('skip').onclick = () => stopMeal(true);
$('captions').onchange = caption;
function syncMotion() {
  scene?.setReducedMotion($('reduce').checked);
  if ($('reduce').checked && mealRunning) stopMeal(true);
}
$('reduce').onchange = syncMotion;
motion.addEventListener('change',e => {$('reduce').checked = e.matches; syncMotion();});
function setYear(value) {
  const previous = Math.round(year);
  year = Math.max(1942,Math.min(1945,Number(value)));
  const current = Math.round(year);
  $('timeline').value = String(year);
  $('timeline').style.setProperty('--progress',((year-1942)/3*100)+'%');
  $('room-year').textContent = String(current);
  const date = current === 1942 ? '1942, after the fall in February' : current === 1945 ? '1945, the Occupation ends in September' : String(current);
  $('timeline').setAttribute('aria-valuetext',date);
  document.querySelectorAll('[data-year]').forEach(b => b.setAttribute('aria-current',String(Number(b.dataset.year) === current)));
  scene?.setYear(year);
  if ($('viewport').classList.contains('still-view')) {
    $('viewport').style.setProperty('--late-opacity', String((year-1942)/3));
  }
  if (previous !== current) guide?.year?.(current);
  mixAudio();
}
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
document.querySelectorAll('[data-step]').forEach(b => b.onclick = () => {stopCue();scene?.move(b.dataset.step);});
$('scene').addEventListener('keydown',e => {if (['KeyW','KeyA','KeyS','KeyD','Home'].includes(e.code)) stopCue();});
document.querySelectorAll('[data-look]').forEach(b => b.onclick = () => scene?.lookBy(Number(b.dataset.look)*.19,0));
document.querySelectorAll('[data-person]').forEach(b => b.onclick = () => {
  if (fallback) meet(b.dataset.person); else scene?.inspectNeighbor(b.dataset.person);
});
document.querySelectorAll('[data-id]').forEach(b => b.onclick = () => select(b.dataset.id));
$('dismiss').onclick = () => {stopCue();$('focus-info').hidden = true;if (mealRunning) stopMeal(false);};
$('settings').onclick = () => {closeMenus();$('prefs').showModal();};
document.querySelectorAll('dialog .close').forEach(b => b.onclick = () => b.closest('dialog').close());
document.addEventListener('keydown',e => {if (e.key === 'Escape') closeMenus();});
setYear(1942);showPlace('bedroom');
function sceneFailed() {
  if (fallback) return;
  fallback = true;
  import('/assets/weather.js').then(({rainAt,weatherClock}) => {
    const sample = () => {if (!document.hidden) setWeather(rainAt(weatherClock()));};
    sample();
    fallbackWeatherTimer = setInterval(sample,250);
  }).catch(() => setWeather(0));
  $('viewport').classList.add('still-view');
  $('still-world').hidden = false;
  $('next-action').disabled = false;
  $('route-toggle').disabled = false;
  $('object-toggle').disabled = false;
  showPlace(place);
  $('viewport').style.setProperty('--late-opacity', String((year-1942)/3));
  $('scene-state').textContent = '2D view · Use Go to… to travel.';
  $('scene-state').hidden = false; $('aim').hidden = true;
  $('travel-toggle').textContent = 'Zoom'; $('travel-heading').textContent = 'Zoom';
  closeMenus();runDemo();
}
import('/scene.js').then(async ({mountScene}) => {
  scene = await mountScene($('scene'),{onInspect:id => select(id),onNeighbor:meet,onPlace:showPlace,onAction:completeAction,onArrive:arrived,onWeather:setWeather,onError:sceneFailed});
  if (scene) {
    $('scene-state').hidden = true; $('aim').hidden = false;
    $('next-action').disabled = false; $('route-toggle').disabled = false; $('object-toggle').disabled = false;
    scene.setReducedMotion($('reduce').checked);
    scene.setYear(year);
    if (selected && !$('focus-info').hidden) scene.focus(selected);
    if (revealed) scene.setMeal(true);
    runDemo();
  }
}).catch(sceneFailed);
const descriptions = {idle:'Speak freely. Interrupt at any time.',connecting:'Connecting…',listening:'Listening',speaking:'Speaking · you can interrupt',error:'Voice unavailable. You can still move and explore.'};
function status(state,detail) {
  guideSpeaking = state === 'speaking';
  guideActive = ['connecting','listening','speaking','playback-blocked'].includes(state);
  if ((guideActive && currentCue?.name === 'warning') || !guideActive) stopCue();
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
const guideReady = import('/voice.js').then(({createGuide}) => {
  guide = createGuide({
    onStatus:status, onCaption:text => {activeCaption = text || '';caption();},
    onFocus:id => select(id,true),onAction:route,
    onMealOffer:() => {select('bowl',true);$('sound-status').textContent = 'Say yes or tap Show the meal.';},
    onMeal:showMeal,onSpeechStart:() => {if (demoPlaying()) cancelDemo();pendingMeal = false;stopCue();stopSupper();activeCaption = '';if (mealRunning) stopMeal(false);caption();}
  });
  guide.year?.(Math.round(year));
  guide.location?.(place);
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
  if (!event.persisted) clearInterval(fallbackWeatherTimer);
  audioUnlocked = false;endGuide();rain.pause();
});
