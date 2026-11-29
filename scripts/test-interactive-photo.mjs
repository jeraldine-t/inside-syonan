import assert from 'node:assert/strict';
import {requestedAction,createGuide} from '../public/voice.js';
import {pictureFor} from '../public/photo-visit.js';
import {createCardLedger} from '../public/ration-card.js';
import worker from '../worker/index.js';
for(const [input,expected] of [
 ['Can you look behind me?', 'look-behind'],['Look left.','look-left'],['看后面','look-behind'],
 ['Look at the rice jar','inspect:jar'],['Show me the milk flask','inspect:flask'],
 ['Look closer at the chalkboard','detail:chalkboard'],['Show me the cassava leaves','detail:cassava'],
 ['Could I talk to the householder?','talk:householder'],['Talk to Amina','talk:amina'],
 ['Switch back to the AI guide','guide'],['Open the air raid memory','shelter'],
 ['Show me the soldiers','patrol'],['Show the finished dish','show-meal'],['Stamp my ration card','stamp-card'],['Visit Chinese New Year','newyear'],['Inspect the kampong chicken','chicken'],
 ['Why did they use a rice jar?',null],["Don't turn left",null],['What did they cook?',null]
]){
 assert.equal(requestedAction(input),expected,input);
}
assert.deepEqual([1942,1943,1944,1945].map(year=>pictureFor({place:'kitchen',year})),['kitchen','kitchen-1943','kitchen-1944','kitchen-late']);
assert.equal(pictureFor({place:'kitchen',homeSupper:true,meal:true}),'meal');
assert.equal(pictureFor({place:'kitchen',homeSupper:true,character:'householder'}),'home-listen');
assert.equal(pictureFor({place:'market',year:1942,patrol:true}),'patrol');
assert.equal(pictureFor({place:'market',year:1944,patrol:true}),'market-later');
assert.equal(pictureFor({place:'newyear',year:1945}),'newyear');
const card=createCardLedger();
assert.deepEqual([1942,1943,1944,1945].map(card.count),[4,3,2,1]);
assert.deepEqual(card.stamp(1945),{marked:true,left:0});
assert.deepEqual(card.stamp(1945),{marked:false,left:0});
assert.equal(card.count(1942),4);
const sent=[], actions=[], captions=[];
let dc, captured;
class AudioStub {setAttribute(){} play(){return Promise.resolve()} pause(){} remove(){} }
class Peer {
  iceGatheringState='complete';
  addEventListener(){}
  removeEventListener(){}
  addTrack(){}
  createDataChannel(){dc={readyState:'open',send:v=>sent.push(JSON.parse(v)),close(){}};return dc;}
  createOffer(){return Promise.resolve({sdp:'v=0\nm=audio'});}
  async setLocalDescription(x){this.localDescription=x;}
  async setRemoteDescription(){}
  close(){}
}
Object.defineProperty(globalThis,'navigator',{value:{mediaDevices:{getUserMedia:async()=>({getAudioTracks:()=>[{}],getTracks:()=>[{stop(){}}]})}},configurable:true});
globalThis.Audio=AudioStub;globalThis.RTCPeerConnection=Peer;
globalThis.window={RTCPeerConnection:Peer};
globalThis.document={body:{appendChild(){}}};
globalThis.fetch=async(_u,o)=>{captured=JSON.parse(o.body);return Response.json({transport:{sdp:'v=0'}})};
const guide=createGuide({onAction:a=>{actions.push(a);return true;},onCaption:t=>captions.push(t)});
guide.character('householder');guide.location('home');guide.year(1944);await guide.start();
assert.equal(captured.character,'householder');assert.equal(captured.year,1944);
const evt=o=>dc.onmessage({data:JSON.stringify(o)});
evt({type:'session.started'});
assert.ok(sent.some(e=>e.type==='session.instructions.append'&&e.content.includes('fictional character')&&e.content.includes('1944')));
evt({type:'session.input_transcript.delta',delta:'Look behind me.',start_ms:0,end_ms:600});
evt({type:'session.delegation.created',offset_ms:600,delegation:{target:'client',id:'turn'}});
assert.deepEqual(actions,['look-behind']);
evt({type:'session.output_transcript.delta',start_ms:630,end_ms:810,delta:'The shutters are behind us.'});
assert.ok(captions.some(t=>t.startsWith('The householder')));
guide.character(null);
assert.ok(sent.some(e=>e.type==='session.instructions.append'&&e.content.includes('present-day AI guide')));
evt({type:'session.closed'});
const u='https://example.invalid';
globalThis.fetch=async(_u,o)=>{const s=JSON.parse(o.body).session;assert.ok(s.instructions.includes('Current mode: fictional character The householder in the selected year 1943'));assert.ok(s.input[0].content[0].text.includes('visitor tapped'));return Response.json({session:{id:'test'},transport:{sdp:'test-answer'}});};
const res=await worker.fetch(new Request(u+'/api/session',{method:'POST',headers:{origin:u,'content-type':'application/json'},body:JSON.stringify({sdp:'v=0\nm=audio',character:'householder',year:1943})}),{OPENAI_API_KEY:'test-key',OPENAI_LIVE_MODEL:'gpt-live-1.1'});
assert.equal(res.status,201);
console.log('Visual voice intents, year states, fictional persona, and the live transport contract verified.');
