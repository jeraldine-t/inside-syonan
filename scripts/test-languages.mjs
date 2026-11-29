import assert from 'node:assert/strict';
import {guideLanguage,alternateTourLines,localizedMove} from '../public/guide-language.js';
import worker from '../worker/index.js';
assert.equal(localizedMove('带我去厨房。'),'kitchen');
assert.equal(localizedMove('带我去菜园。'),'garden');
assert.equal(localizedMove('带我回家。'),'home');
assert.equal(localizedMove('Bawa saya ke dapur.'),'kitchen');
assert.equal(localizedMove('Mari pergi ke kebun'),'garden');
assert.equal(localizedMove('சமையலறைக்கு அழைத்துச் செல்லுங்கள்'),'kitchen');
assert.equal(localizedMove('为什么他们去厨房？'),null);
assert.equal(localizedMove('Jangan bawa saya ke dapur'),null);
assert.equal(localizedMove('Bagaimana mereka pergi ke sekolah?'),null);
for(const lang of ['zh-SG','ms-SG','ta-SG'])assert.equal(Object.keys(alternateTourLines[lang]).length,7);
const liveFetch=globalThis.fetch;
try {
  for(const [language,needle] of [['en-SG','Singapore English'],['zh-SG','Singapore Mandarin'],['ms-SG','Singapore Malay'],['ta-SG','Singapore Tamil'],['unsafe','Singapore English']]) {
    for(const demo of [false,true]){
      globalThis.fetch=async(url,o)=>{
        assert.match(url,/openai\.com/);const x=JSON.parse(o.body);assert.equal(x.session.model,'gpt-live-1.1');
        assert.ok(x.session.instructions.includes(needle), language);
        return Response.json({session:{id:'test'},transport:{sdp:'test-answer'}});
      };
      const u='https://example.invalid';
      const result=await worker.fetch(new Request(u+'/api/session',{method:'POST',headers:{origin:u,'content-type':'application/json'},body:JSON.stringify({sdp:'v=0\nm=audio',language,demo})}),{OPENAI_API_KEY:'test-key',OPENAI_LIVE_MODEL:'gpt-live-1.1'});
      assert.equal(result.status,201);
    }
  }
} finally {globalThis.fetch=liveFetch;}
console.log('Four language requests reach GPT-Live configuration; translated demo cues and localized movement commands pass.');
