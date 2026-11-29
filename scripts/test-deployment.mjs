import worker from '../dist/server/index.js';
import assert from 'node:assert/strict';
import {scenes,pictureFor} from '../public/photo-visit.js';
const origin='https://example.invalid';
const req = path => worker.fetch(new Request(origin+path),{});
for(const path of ['/','/demo','/app.js','/photo-visit.js','/characters.js','/ration-card.js','/voice.js','/guide-language.js','/style.css','/sounds/footsteps.wav','/sounds/air-raid-memory.wav']){
 const response=await req(path);
 assert.equal(response.status,200,path);
 const payload=await response.text();assert.ok(payload.length>100,path);
 if(path==='/'||path==='/demo')assert.doesNotMatch(payload,/<video|vignette-toggle|Dramatized reconstruction/i);
 if(path==='/app.js')assert.doesNotMatch(payload,/import\('\/scene\.js/);
}
for(const [id,picture] of Object.entries(scenes)){
 const url=picture.file.startsWith('/')?picture.file:'/assets/photo/'+picture.file;
 const r=await req(url);
 assert.equal(r.status,200,id);assert.equal(r.headers.get('content-type'),'image/webp');
 const bytes=Buffer.from(await r.arrayBuffer());
 assert.ok(bytes.length>40000,id);assert.equal(bytes.toString('ascii',8,12),'WEBP');
 for(const p of picture.points)assert.ok(p.x>0&&p.x<1&&p.y>0&&p.y<1,id+p.label);
}
for(const path of ['/scene.js','/assets/kitchen.glb','/assets/full-cast.js'])assert.equal((await req(path)).status,200,path);
for(const absent of ['/assets/photo/milk-last-drop.webp','/assets/story/provisions-1942.mp4']){
 assert.equal((await req(absent)).status,404,absent+' is not part of the photo edition');
}
for(const name of ['shelter','newyear']){
 const response=await req('/assets/photo/pano-'+name+'.webp');
 assert.equal(response.status,200,name);
 const b=Buffer.from(await response.arrayBuffer());
 assert.ok(b.length>40000);assert.equal(b.toString('ascii',8,12),'WEBP');
}
assert.equal(pictureFor({place:'kitchen',year:1942}),'kitchen');
assert.equal(pictureFor({place:'kitchen',year:1945}),'kitchen-late');
assert.equal(pictureFor({place:'market',year:1942}),'market');
assert.equal(pictureFor({place:'market',year:1944}),'market-later');
assert.equal(pictureFor({place:'kitchen',homeSupper:true,year:1945}),'home');
assert.equal(pictureFor({place:'kitchen',shelter:true,year:1945}),'shelter');
console.log('Photographic states, memory and epilogue panoramas, year variants, and visitor assets served. Walkable scene and cast available.');
