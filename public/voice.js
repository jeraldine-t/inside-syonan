import {speaker,characterCue} from './characters.js';
import {guideLanguage,alternateTourLines,localizedMove} from './guide-language.js';
// Based on https://developers.openai.com/api/docs/guides/voice-webrtc
// Mic and remote speech stay on distinct, continuously active WebRTC tracks.
const objects = {
  jar: 'Illustrative household rice jar. The level is reconstructed. BiblioAsia, Wartime Victuals, documents rationed provisions.',
  note: 'Ten-dollar note, National Museum 1996-02373; teachers’ guide p. 17. Ration entitlement and currency were distinct.',
  bowl: 'Ismail bin Zain, NAS 000601/05/02 p. 23. His household mixed finely chopped tapioca with insufficient rice.',
  flask: 'Separate pre-fall memory in Katong: Chu Shuen Choo, NAS 000462, reel 1 pp. 9–10, took her baby and milk flask downstairs to shelter under a table.'
};
const destinations = {
  bedroom: 'The visitor is standing in the sleeping area.',
  lane: 'The visitor is outside on the neighborhood lane.',
  kitchen: 'The visitor is in the kitchen.',
  door: 'The visitor is at the open front door, looking outside.',
  school: 'The visitor has reached the classroom.',
  market: 'The visitor is at the small provisions row, past a turn from the main lane.',
  garden: 'The visitor is on the garden path, a different branch off the main lane.',
  home: 'The visitor has returned home for supper.',
  newyear:'The visitor is at the postwar Chinese New Year epilogue on 2 February 1946. The small chicken meal is fictional and food is still scarce.',
  card: 'The ration purchasing card is lifted into view. It documents an entitlement distinct from currency.'
};

const invitations = {
  kitchen:'You can ask what went into the rice, or we can open the front door.',
  door:'Would you like to walk to school or look around here?',
  school:'You can ask about the school slates or head home for supper.',
  home:'Would you like to see how the household stretches its rice?'
};
const demoLines={
  bedroom:'You wake in a kampong bedroom in wartime Singapore.',
  kitchen:'Even a ten-dollar note couldn’t guarantee more rice.',
  card:'This card recorded a household’s entitlement to rationed provisions.',
  lane:'Lin Mei brings a basket to the bench. Amina passes a wrapped parcel.',
  school:'David Chelliah’s student pass records his study of Japanese.',
  home:'Ismail bin Zain recalled stretching rice with finely chopped tapioca.',
  return:'Back in the bedroom.'
};
const zoomFeedback = {
  'zoom-in':'The visitor zoomed in at their current location.',
  'zoom-out':'The visitor widened their view at their current location.',
  'zoom-reset':'The visitor restored the default view here.'
};

// Live's client delegation has an ID and a timeline offset, not named tool
// parameters. Resolve a narrow set of actions from the request at that offset.
export function requestedAction(utterance) {
  const cjk=String(utterance).trim().replace(/[。！？!?,.]+$/,'');
  if(/^(?:往左看|向左看|看左边|看左邊|pandang kiri|lihat kiri|இடப்பக்கம் பார்)$/iu.test(cjk))return 'look-left';
  if(/^(?:往右看|向右看|看右边|看右邊|pandang kanan|lihat kanan|வலப்பக்கம் பார்)$/iu.test(cjk))return 'look-right';
  if(/^(?:回头看看|回頭看看|看后面|看後面|pandang belakang|lihat belakang|பின்னால் பார்)$/iu.test(cjk))return 'look-behind';
  const local=localizedMove(utterance);if(local)return local;
  const corrected = utterance.split(/(?:[,.!?]\s*|\s+)(?:actually|on second thought|scratch that|no,? instead)\b[ ,]*/i).at(-1);
  const text = corrected.toLowerCase().replace(/[’‘]/g, "'")
    .replace(/^[\s.,!?]*(?:(?:hey|wait|sorry|actually|instead|okay|ok|yes|well|now|no)[\s.,!?]+)*/i, '')
    .replace(/^(?:i(?:'d| would) (?:like|love) to|i want to|let(?:'s| us)|(?:can|could|would|will|may) (?:you|we|i)|please)\s+/i, '')
    .replace(/^(?:please|just)\s+/i, '').trim();
  if (/\b(?:don't|do not|not yet|never mind|instead of|without|won't|didn't)\b/.test(text)) return null;
  if (/^(?:show|explain|teach)\s+(?:me|us)\s+(?:what|why|how|whether)\b/.test(text)) return null;
  const view = text.replace(/[.,!?]+$/g,'').replace(/[, ]+please$/,'').trim();
  if (/^(?:look|turn|face|pan|look to|turn to)(?: to the| the)? (?:left|right)$/.test(view)) return view.endsWith('left')?'look-left':'look-right';
  if (/^(?:look|turn|face)(?: all the way)? (?:around|behind(?: me| us| you)?|backwards|back)(?: around)?$/.test(view)) return /\b(behind|back)/.test(view)?'look-behind':'look-around';
  if (/^(?:show me|see|open)(?: the)? (?:360(?: degree)? view|panorama)$/.test(view)) return 'look-around';
  if (/^(?:go|switch|talk|speak)(?: back)? to (?:the )?(?:ai )?guide$/.test(view)) return 'guide';
  if(/^(?:pick up|lift|hold) (?:this |the |my )?(?:rice )?bowl$/.test(view))return 'lift-bowl';
  if(/^(?:put down|set down|put back) (?:this |the |my )?(?:rice )?bowl$/.test(view))return 'put-bowl';
  const talk=/^(?:talk (?:to|with)|speak (?:to|with)|let me talk to)(?: the)? (householder|woman cooking|cook|lin mei|amina|trader|provisions seller|teacher|gardener)$/.exec(view);
  if(talk)return 'talk:'+({'woman cooking':'householder',cook:'householder','lin mei':'lin','provisions seller':'trader'}[talk[1]]||talk[1]);
  if(/^(?:visit|open|go to|show me|take me to) (?:the )?(?:1946|chinese new year|new year|postwar epilogue)(?: bonus| scene| epilogue)?$/.test(view))return 'newyear';
  if(/^(?:look at|inspect|show me) (?:the )?(?:kampong chicken|chicken)$/.test(view))return 'chicken';
  if(/^(?:stamp|mark|punch)(?: one space on)? (?:my |the )?(?:ration |purchasing )?card$/.test(view))return 'stamp-card';
  if(/^(?:show me|show|see|look at|bring up) (?:the )?(?:soldiers|patrol|1942 patrol)$/.test(view))return 'patrol';
  if(/^(?:look inside|look into|open|show me inside|inspect inside) (?:the )?(?:milk )?flask$/.test(view)||/^(?:show me|look at|see) (?:the )?last drop(?: of milk)?$/.test(view))return 'flask-inside';
  if(/^(?:open|play|show me|show|visit|hear) (?:the )?(?:air[ -]raid (?:memory|warning)|shelter)$/.test(view))return 'shelter';
  if(/^(?:show me|show|see|reveal) (?:the )?(?:finished )?(?:meal|dish)$/.test(view))return 'show-meal';
  const object=/^(?:look at|take a look at|show me|see|inspect|examine|zoom in on|look closer at) (?:a |the |this |that )?(rice jar|jar|rice bowl|bowl|milk flask|flask|ten[ -]dollar note|banknote|note)$/.exec(view);
  if(object)return 'inspect:'+({'rice jar':'jar','rice bowl':'bowl','milk flask':'flask','ten-dollar note':'note','ten dollar note':'note',banknote:'note'}[object[1]]||object[1]);

  const detail=/^(?:look at|show me|see|inspect|examine|zoom in on|look closer at) (?:the |this |that )?(bed|sleeping mat|shutters|bicycle|laundry|slate|chalkboard|blackboard|cassava leaves|cassava plants|hopscotch|hopscotch squares|basket)$/.exec(view);
  if(detail)return 'detail:'+({'sleeping mat':'bed',blackboard:'chalkboard','cassava leaves':'cassava','cassava plants':'cassava','hopscotch squares':'hopscotch'}[detail[1]]||detail[1]);
  if (/^(?:reset|restore)(?: the| my| this)? (?:view|zoom)(?: level)?(?: (?:to normal|to default))?$/.test(view)) return 'zoom-reset';
  if (/^(?:zoom in(?: (?:a little|a bit|closer|some more|on (?:the |this )?(?:bowl|card|note|flask|jar|room)))?|(?:a (?:little|bit) )?closer|(?:move|come|get|look)(?: a little| a bit)? closer|(?:give|show) me a closer (?:look|view))$/.test(view)) return 'zoom-in';
  if (/^(?:zoom out(?: (?:a little|a bit|more))?|(?:show|give) me a wider view|(?:step|move|pull) back(?: (?:a little|a bit|so (?:i|we) can see more))?|(?:a (?:little|bit) )?wider)$/.test(view)) return 'zoom-out';
  if (/\b(?:zoom|wider|closer than|wider than|compared to)\b/.test(view)) return null;
  if (!/^(?:go|head|lead|take|walk|bring|move|step|come|return|show|open|pick|lift|hold|inspect|examine|look|grab|collect|get|enter|visit|leave|reach|back|outside|home|let me|see)\b/.test(text)) return null;
  if (/\b(?:used to|back then|in those days|when (?:they|people)|tell me|what (?:it|the|they)|about)\b/.test(text)) return null;
  if (/\b(?:pick|lift|hold|show|inspect|examine|look|grab|collect|get|see|take|bring)\b/.test(text) && /\b(?:ration|purchasing|provisions?|household)?\s*cards?\b/.test(text)) return 'card';
  if (/\b(?:bedroom|bed room|back to (?:my |the )?bed|sleeping (?:area|room)|room (?:i|we) (?:woke up|started) in|where (?:i|we) (?:woke up|started))\b/.test(text)) return 'bedroom';
  if (/\b(?:garden(?: path)?|vegetable patch|allotment)\b/.test(text)) return 'garden';
  if (/\b(?:market|provisions row|ration shop|provisions shop|shops)\b/.test(text)) return 'market';
  if (/\b(?:door(?:way)?|porch|outside|outdoors|out of the house|out of the home|front gate)\b/.test(text)) return 'door';
  if (/\b(?:school(?:house)?|class(?:room)?|lesson|where (?:they|students|children) (?:learn|study))\b/.test(text)) return 'school';
  if (/\b(?:back home|home|house|supper|back for dinner)\b/.test(text) && !/\bkitchen\b/.test(text)) return 'home';
  if (/\b(?:kitchen|where (?:they|the family) (?:cook|prepare|make supper))\b/.test(text)) return 'kitchen';
  return null;
}

function invitation(guideText){
  if(/要不要|想不想|愿不愿|願不願|好吗|好嗎|mahu|hendak|nak|விரும்பு|வேண்டுமா/iu.test(guideText)){
    if(/厨房|廚房|dapur|சமையலறை/iu.test(guideText))return 'kitchen';
    if(/大门|大門|pintu depan|முன் கதவு/iu.test(guideText))return 'door';
    if(/学校|學校|sekolah|பள்ளி/iu.test(guideText))return 'school';
    if(/回家|balik|pulang|வீட்டுக்கு|வீட்டிற்க/iu.test(guideText))return 'home';
  }
  if(!/\b(?:shall we|would you like|you can|want to|we can|like to|let's)\b/i.test(guideText))return null;
  if(/(?:to|into) the kitchen/i.test(guideText))return 'kitchen';
  if(/open (?:the|your) front door/i.test(guideText))return 'door';
  if(/(?:to school|to the classroom)/i.test(guideText))return 'school';
  if(/(?:head|go|walk|return|take you) (?:back )?home/i.test(guideText))return 'home';
  return null;
}
function turnAction(s,text){
  const affirmative=/^\s*(?:(?:yes|yeah|sure|okay|ok|please do|go ahead|let's go|let's do that)(?:[,! ]+(?:please|let's go|go ahead))?)[.?! ]*$/i.test(text);
  const localYes=/^\s*(?:好|好的|可以|好啊|行|是的|走吧|對|对|ya|baik|baiklah|boleh|jom|சரி|ஆம்|ஆமாம்|போகலாம்)[\s.。!！]*$/iu.test(text);
  return requestedAction(text)||((affirmative||localYes)?s.proposal:null);
}
function subject(text){
  if(/\b(school|classroom|language class|ration cards?|purchasing cards?|provisions? cards?)\b/i.test(text)) return;
  if(/\b(siren|shelter|air[ -]?raid|flask|katong|baby|milk|chu)\b/i.test(text)) return 'flask';
  if(/\b(afford|buy|purchas\w*|money|currency|inflation|note|banknote|dollars?|payment|pay|prices?|cost|ration card)\b/i.test(text)) return 'note';
  if(/\b(jar|storage)\b/i.test(text)) return 'jar';
  if(/\b(bowl|cook\w*|tapioca|stretch\w*|meal|ismail|eat|food|rice)\b/i.test(text)) return 'bowl';
}
function waitForIce(pc,signal){
  return new Promise((resolve,reject)=>{
    function finish(error){
      clearTimeout(timer);
      pc.removeEventListener('icegatheringstatechange',check);
      signal.removeEventListener('abort',abort);
      error?reject(error):resolve();
    }
    function check(){if(pc.iceGatheringState==='complete') finish();}
    function abort(){finish(new Error('Conversation ended.'));}
    const timer=setTimeout(()=>finish(new Error('The network could not establish an audio connection.')),10000);
    pc.addEventListener('icegatheringstatechange',check);
    signal.addEventListener('abort',abort,{once:true});
    if(signal.aborted) abort(); else check();
  });
}
export function createGuide({
  onStatus=()=>{},onCaption=()=>{},onFocus=()=>{},onAction=()=>false,onMealOffer=()=>{},onMeal=()=>{},onSpeechStart=()=>{}
}={}){
  let current=null,selected=null,viewYear=1942,place=null,holdingCard=false,neighborName=null,characterId=null;
  let hasConnected=false, language='en-SG';
  function character(id,prompt=false){
    const next=speaker(id)?id:null;
    if(next===characterId&&!prompt)return;
    characterId=next;
    if(current&& !current.demo){
      signal(current,'session.instructions.append',characterCue(characterId,place==='newyear'?1946:viewYear)+(prompt?' Briefly acknowledge the visitor once as this character. Then listen.':' Wait for the visitor to speak.'));
    }
  }
  function setLanguage(value){
    if(!Object.hasOwn(guideLanguage,value))return;
    language=value;
    if(current && !current.demo)signal(current,'session.instructions.append',guideLanguage[value]+' Apply this from the next reply. Do not greet again or speak until the visitor talks.');
  }
  const visited=new Set();
  function demoCue(id){
    const s=current;
    if(!s?.demo || !Object.hasOwn(demoLines,id) || s.spokenCues.has(id))return false;
    if(!s.ready){s.pendingCue=id;return true;}
    s.pendingCue=null;
    s.spokenCues.add(id);
    signal(s,'session.instructions.append','Read the following words verbatim now. Begin with the first word; add no introduction or location label. Stop at the final punctuation and stay silent until another cue.\n'+(alternateTourLines[language]?.[id]||demoLines[id]));
    return true;
  }
  function arrival(id){
    const s=current;
    if(!s?.ready || s.demo || characterId || !Object.hasOwn(invitations,id) || visited.has(id))return;
    visited.add(id);
    const quiet=performance.now()-s.lastSpeech>2200;
    // A single arrival event may invite. Conversation already underway takes
    // priority; there is no delayed narration waiting for the visitor to pause.
    if(quiet)signal(s,'session.commentary.append',invitations[id]);
    else signal(s,'session.thinking.append',destinations[id]+' If already answering, continue that answer. A next-step invitation is available visually.');
  }
  const neighbors={
    lin:'Lin Mei brings a basket to the lane sharing bench.',
    amina:'Amina passes a wrapped parcel at the same bench.',
    ravi:'Ravi works out a sum on a school slate.',
    clara:'Clara collects slates from classroom desks.'
  };
  function neighbor(id){
    const normalized=String(id).toLowerCase().replace(/[ _-]/g,'');
    const key=normalized==='linmei'?'lin':normalized;
    if(!Object.hasOwn(neighbors,key))return;
    neighborName=key;
    if(current)signal(current,'session.thinking.append','The visitor selected this fictional composite neighbor: '+neighbors[key]+' This is an invented scene, not testimony.');
  }
  function location(id){
    if(!Object.hasOwn(destinations,id))return;
    if(id==='card')holdingCard=true;
    else {place=id;selected=null;neighborName=null;}
    if(current)signal(current,'session.thinking.append',destinations[id]);
  }
  function year(value){
    if(!Number.isInteger(value)||value<1942||value>1945||value===viewYear)return;
    viewYear=value;
    if(current){sendYear(current);if(characterId)signal(current,'session.instructions.append',characterCue(characterId,place==='newyear'?1946:viewYear)+' Wait for the visitor to speak.');}
  }
  function sendYear(s){
    signal(s,'session.thinking.append','The visitor is viewing '+viewYear+' on the illustrative room timeline. Keep witness memories dated independently.');
  }
  function signal(s,type,content,id=null) {
    if(s.demo && type!=='session.instructions.append')return;
    if(s.ready && s.channel?.readyState==='open'){
      s.channel.send(JSON.stringify({type,event_id:crypto.randomUUID(),delegation_id:id,content}));
    }
  }
  async function resumeAudio(){
    const s=current;
    if(!s)return false;
    try{
      if(s.clock?.state==='suspended')await s.clock.resume();
      if(!s.audio.srcObject){
        if(s.demo && s.clock?.state==='running'){s.blocked=false;onStatus('connecting','Connecting listen-only live guide…');return true;}
        return false;
      }
      await s.audio.play();
      if(s!==current)return false;
      s.blocked=false;
      if(s.ready)onStatus('listening',s.demo?'Listen-only guided tour · microphone off':'Listening');
      return true;
    }catch{
      if(s===current)onStatus('playback-blocked','Tap Hear guide to enable sound.');
      return false;
    }
  }
  function card(view,left,marked=false){
    if(current&&!current.demo)signal(current,'session.thinking.append','The exhibit uses an illustrative purchasing card, not a historical quantity. The '+view+' card shows '+left+' space(s) left.'+(marked?' One entry has just been visibly marked.':''));
  }
  function inspect(id){
    if(!Object.hasOwn(objects,id))return;
    selected=id;
    if(current) signal(current,'session.thinking.append','The visitor is looking at the '+id+'. '+objects[id]);
  }
  function dispose(s){
    clearTimeout(s.drainTimer);
    clearTimeout(s.openTimer);
    clearTimeout(s.captionTimer);
    clearTimeout(s.commandTimer);
    s.abort.abort();
    s.media?.getTracks().forEach(t=>t.stop());
    if(s.clock && s.clock.state!=='closed')s.clock.close().catch(()=>{});
    s.audio.pause();
    s.audio.srcObject=null;
    s.audio.remove();
    s.channel?.close();
    s.pc?.close();
    s.input.length=0;
    s.caption='';
  }
  function finish(s,detail){
    if(current!==s)return;
    current=null;
    dispose(s);
    onCaption('');
    onStatus(detail?'error':'idle',detail||'Conversation ended.');
  }
  function end(){
    const s=current;
    if(!s)return;
    current=null;
    s.abort.abort();
    s.media?.getTracks().forEach(t=>t.stop());
    if(s.clock && s.clock.state!=='closed')s.clock.close().catch(()=>{});
    s.audio.muted=true;
    clearTimeout(s.openTimer);
    clearTimeout(s.captionTimer);
    onCaption('');
    onStatus('idle','Conversation ended.');
    if(s.ready && s.channel?.readyState==='open'){
      s.channel.send(JSON.stringify({type:'session.close'}));
      s.drainTimer=setTimeout(()=>dispose(s),15000);
    }else dispose(s);
  }
  function applyAction(s,action,delegationId) {
    s.offered=false;s.proposal=null;
    let applied=false;
    try { applied=onAction(action)!==false; } catch { /* Keep the conversation usable. */ }
    let result='The scene action could not be applied. The visitor can use the visible route controls.';
    if(applied && Object.hasOwn(zoomFeedback,action)){
      result=zoomFeedback[action];
    }else if(applied && action.startsWith('inspect:')){
      selected=action.slice(8);result='The visitor requested a close view of the '+selected+'. '+(objects[selected]||'');
    }else if(applied && action.startsWith('look-')){
      result='The visual client accepted the requested change in the visitor’s viewing direction.';
    }else if(applied && action.startsWith('talk:')){
      result='The visitor selected a fictional character. Use the new persona cue and answer in character.';
    }else if(applied && action==='card'){
      holdingCard=true;
      result=destinations.card;
    }else if(applied){
      selected=null;
      result='The visitor started the '+action+' action. Wait for location updates before describing arrival.';
    }
    signal(s,'session.thinking.append',result,delegationId);
    return result;
  }
  function scheduleRoute(s,turn){
    if(!turn || turn.applied || s.commandTimer || (!turn.punctuated && !turn.answered))return;
    const action=turnAction(s,turn.text);
    if(!action)return;
    s.commandTimer=setTimeout(()=>{
      s.commandTimer=null;
      if(current!==s || s.latestInput!==turn || turn.applied)return;
      turn.applied=applyAction(s,action,null);
    },750);
  }
  function updateCommand(s,event){
    clearTimeout(s.commandTimer);
    s.commandTimer=null;
    // Some Live turns omit terminal punctuation. An assistant response or a
    // delegation on the same timeline also distinguishes an addressed request
    // from speech that the visitor is still forming.
    const previous=s.latestInput;
    if(!previous || event.start_ms-previous.end>1200 ||
       (event.start_ms-previous.end>=400 && (previous.applied || previous.delegated))){
      s.latestInput={text:'',start:event.start_ms,end:0,applied:null};
    }
    const turn=s.latestInput;
    turn.text=(turn.text+event.delta).slice(-640);
    turn.end=event.end_ms;
    turn.punctuated=/[.!?]["’”']?\s*$/.test(turn.text);
    scheduleRoute(s,turn);
  }
  function delegate(s,event){
    const d=event.delegation;
    if(d?.target!=='client'||!d.id)return;
    const recent=s.input.filter(p=>p.start_ms<=event.offset_ms && p.end_ms>s.lastOffset);
    const currentTurn=s.latestInput;
    const turn=currentTurn && currentTurn.start<=event.offset_ms+200 && currentTurn.end>=event.offset_ms-3600?currentTurn:null;
    const text=turn?turn.text.trim():recent.map(p=>p.delta).join('').trim();
    s.lastOffset=Math.max(s.lastOffset,event.offset_ms);
    if(turn)turn.delegated=true;
    if(turn?.applied){
      signal(s,'session.thinking.append',turn.applied,d.id);
      return;
    }
    const action=turnAction(s,text);
    if(action){
      clearTimeout(s.commandTimer);s.commandTimer=null;
      const result=applyAction(s,action,d.id);
      if(turn)turn.applied=result;
      return;
    }
    if(turn)turn.answered=true;
    const affirmed=/^(?:yes\b|yeah\b|sure\b|please do\b|show (?:me|the meal)\b|go ahead\b|okay\b)/i.test(text)
      && !/\b(no|don't|do not|stop|instead|but)\b/i.test(text);
    let id=subject(text), fact;
    if(s.offered && affirmed && (!id||id==='bowl')){
      id='bowl';s.offered=false;onFocus(id);onMeal();
      fact='The visitor accepted the illustrative meal sequence. It is starting now. Leave space to hear it.';
    }else{
      if(id){
        selected=id;onFocus(id);
        s.offered=id==='bowl' && /cook|stretch|meal|put in|prepare|make|show/i.test(text);
        if(s.offered)onMealOffer();
      }
      fact=id?objects[id]:'Use the current conversation and curated sources. The visitor can also select any object directly.';
    }
    signal(s,'session.thinking.append',fact,d.id);
  }
  function handle(s,event){
    if(event.type==='session.closed'){
      if(current===s)finish(s);
      else dispose(s);
      return;
    }
    if(current!==s)return;
    if(event.type==='session.started'){
      s.ready=true;hasConnected=true;s.lastSpeech=performance.now();clearTimeout(s.openTimer);
      if(!s.blocked)onStatus('listening',s.demo?'Listen-only guided tour · microphone off':'Listening');
      if(s.demo){
        if(s.pendingCue)demoCue(s.pendingCue);
        return;
      }
      sendYear(s);
      if(place)signal(s,'session.thinking.append',destinations[place]);
      if(holdingCard)signal(s,'session.thinking.append',destinations.card);
      if(selected)inspect(selected);
      if(neighborName)neighbor(neighborName);
      if(characterId)signal(s,'session.instructions.append',characterCue(characterId,place==='newyear'?1946:viewYear)+' Wait for the visitor to speak.');
      return;
    }
    if(event.type==='session.delegation.created'){if(!s.demo)delegate(s,event);return;}
    const incoming=event.type==='session.input_transcript.delta';
    if((s.demo && incoming) || (!incoming && event.type!=='session.output_transcript.delta'))return;
    if(typeof event.delta!=='string')return;
    s.lastSpeech=performance.now();
    if(incoming){
      if(s.speaker==='session.output_transcript.delta'){
        s.proposal=invitation(s.guideText||'');
        s.guideText='';
      }
      onSpeechStart();
      updateCommand(s,event);
      s.input.push({delta:event.delta,start_ms:event.start_ms,end_ms:event.end_ms});
      if(s.input.length>180)s.input.shift();
    }else if(s.latestInput && event.start_ms>=s.latestInput.end){
      s.latestInput.answered=true;
      scheduleRoute(s,s.latestInput);
    }
    if(!incoming)s.guideText=((s.guideText||'')+event.delta).slice(-400);
    if(s.speaker!==event.type || event.start_ms-s.lastEnd>2500)s.caption='';
    s.speaker=event.type;s.lastEnd=event.end_ms;
    s.caption=(s.caption+event.delta).slice(-480);
    onCaption((incoming?'You · ':(speaker(characterId)?.name||'AI guide')+' · ')+s.caption);
    if(!s.blocked)onStatus(incoming?'listening':'speaking',incoming?'Listening':s.demo?'Live guide speaking · microphone off':'Guide speaking · you can interrupt');
    clearTimeout(s.captionTimer);
    s.captionTimer=setTimeout(()=>{if(current===s&&!s.blocked)onStatus('listening',s.demo?'Listen-only guided tour · microphone off':'Listening');},2200);
  }
  async function start({demo=false}={}){
    if(current)return;
    const s={audio:new Audio(),abort:new AbortController(),input:[],lastOffset:-1,caption:'',ready:false,demo:demo===true,spokenCues:new Set()};
    s.audio.autoplay=true;s.audio.setAttribute('playsinline','');
    current=s;
    onStatus('connecting',s.demo?'Connecting listen-only live guide…':'Connecting microphone…');
    try{
      if(!window.RTCPeerConnection)throw new Error('This browser does not support live audio. You can still explore the kampong.');
      if(s.demo){
        const AudioClock=window.AudioContext||window.webkitAudioContext;
        if(!AudioClock)throw new Error('Guided audio is unavailable in this browser.');
        // Live advances with timed input RTP. The opt-in guided tour sends the
        // zero-filled samples from Web Audio. No microphone or tone is used.
        s.clock=new AudioClock({sampleRate:48000});
        s.clockOutput=s.clock.createMediaStreamDestination();
        const silence=s.clock.createBufferSource();
        silence.buffer=s.clock.createBuffer(1,4800,48000);
        silence.loop=true;
        silence.connect(s.clockOutput);
        silence.start();
        s.media=s.clockOutput.stream;
        if(s.clock.state==='suspended'){
          s.clock.resume().then(()=>{
            if(current===s && s.audio.srcObject)resumeAudio();
          }).catch(()=>{});
          if(s.clock.state==='suspended'){
            s.blocked=true;
            onStatus('playback-blocked','Tap Hear guide to enable listen-only audio.');
          }
        }
      }else{
        if(!navigator.mediaDevices?.getUserMedia)throw new Error('This browser does not support live microphone access. You can still explore the kampong.');
        const stream=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true,autoGainControl:true}});
        if(current!==s){stream.getTracks().forEach(t=>t.stop());return;}
        s.media=stream;
      }
      const pc=s.pc=new RTCPeerConnection();
      pc.ontrack=({track})=>{
        if(current!==s)return;
        s.audio.srcObject=new MediaStream([track]);
        s.audio.play().then(()=>{
          if(current!==s || s.clock?.state==='suspended')return;
          const wasBlocked=s.blocked;
          s.blocked=false;
          if(wasBlocked && s.ready)onStatus('listening',s.demo?'Listen-only guided tour · microphone off':'Listening');
        }).catch(()=>{
          if(current!==s)return;
          s.blocked=true;
          onStatus('playback-blocked','Tap Hear guide to enable sound.');
        });
      };
      pc.onconnectionstatechange=()=>{
        if(pc.connectionState==='failed')finish(s,'The voice connection dropped. You can reconnect or explore the kampong.');
      };
      s.media.getAudioTracks().forEach(track=>pc.addTrack(track,s.media));
      const channel=s.channel=pc.createDataChannel('oai-events');
      channel.onmessage=({data})=>{let event;try{event=JSON.parse(data);}catch{return;}handle(s,event);};
      channel.onclose=()=>{if(current===s)finish(s,'The voice connection closed. You can reconnect.');};
      const offer=await pc.createOffer();
      await pc.setLocalDescription(offer);
      await waitForIce(pc,s.abort.signal);
      const result=await fetch('/api/session',{
        method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({sdp:pc.localDescription.sdp,entry:place||'bedroom',resume:hasConnected,demo:s.demo,language,character:s.demo?null:characterId,year:place==='newyear'?1946:viewYear}),signal:s.abort.signal
      });
      const data=await result.json().catch(()=>({}));
      if(!result.ok||!data.transport?.sdp)throw new Error(data.error||'The live guide is unavailable. You can still explore the kampong.');
      if(current!==s)return;
      s.openTimer=setTimeout(()=>finish(s,'The voice connection timed out.'),20000);
      await pc.setRemoteDescription({type:'answer',sdp:data.transport.sdp});
    }catch(error){
      finish(s,error.name==='NotAllowedError'?'Microphone permission was denied. You can explore the kampong, or allow microphone access and try again.':error.message);
    }
  }
  return {start,end,inspect,year,location,neighbor,character,card,arrival,resumeAudio,demoCue,setLanguage};
}
