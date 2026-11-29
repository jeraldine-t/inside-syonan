export const guideLanguage = {
  'en-SG':'Use warm, contemporary Singapore English with its natural rhythm and pronunciation. Keep sentences intelligible to international visitors. Do not force local particles or imitate a caricature.',
  'zh-SG':'Speak natural Singapore Mandarin, with clear local pronunciation. Do not force English or translate local proper names unless helpful.',
  'ms-SG':'Speak natural Singapore Malay, with clear local pronunciation; avoid Indonesian localization.',
  'ta-SG':'Speak natural Singapore Tamil, clear and conversational rather than formal literary Tamil.'
};
export const alternateTourLines = {
  'zh-SG':{bedroom:'你在战时新加坡的一间甘榜卧室醒来。',kitchen:'就算有一张十元纸币，也不一定买得到多一点米。',card:'这张配给卡记录了每户人家有权购买的配给物资。',lane:'林美提着篮子来到长凳旁，阿米娜递出一个包裹。',school:'学生证显示，戴维·切利亚曾学习日语。',home:'伊斯迈尔回忆，他家把木薯切碎拌进米里，好让米吃得久一点。',return:'我们回到了卧室。'},
  'ms-SG':{bedroom:'Anda terjaga di bilik sebuah rumah kampung di Singapura pada zaman perang.',kitchen:'Walaupun ada wang sepuluh dolar, belum tentu anda dapat membeli lebih banyak beras.',card:'Kad ini merekodkan bekalan catuan yang boleh dibeli oleh isi rumah.',lane:'Lin Mei membawa bakul ke bangku. Amina menghulurkan sebuah bungkusan.',school:'Pas pelajar David Chelliah menunjukkan bahawa beliau belajar bahasa Jepun.',home:'Ismail bin Zain mengenang bagaimana keluarganya mencampurkan ubi kayu yang dicincang halus dengan beras supaya bekalan beras tahan lebih lama.',return:'Kita kembali ke bilik tidur.'},
  'ta-SG':{bedroom:'போர்க்கால சிங்கப்பூரில், ஒரு கம்பத்து வீட்டின் படுக்கையறையில் நீங்கள் கண்விழிக்கிறீர்கள்.',kitchen:'பத்து டாலர் நோட்டு இருந்தாலும் கூடுதலாக அரிசி வாங்க முடியும் என்று உறுதியில்லை.',card:'ஒரு குடும்பம் வாங்க உரிமையுள்ள பங்கீட்டுப் பொருட்களை இந்த அட்டை பதிவு செய்தது.',lane:'லின் மெய் ஒரு கூடையுடன் உட்காரும் பலகை அருகே வருகிறார். அமினா ஒரு பொட்டலத்தைக் கொடுக்கிறார்.',school:'டேவிட் செல்லையாவின் மாணவர் அட்டை அவர் ஜப்பானிய மொழி படித்ததைக் காட்டுகிறது.',home:'அரிசி கூடுதல் நாட்களுக்குப் போதுமாறு, தமது குடும்பம் மரவள்ளிக்கிழங்கைப் பொடியாக நறுக்கி அரிசியுடன் கலந்ததை இஸ்மாயில் பின் ஜைன் நினைவுகூர்ந்தார்.',return:'நாம் மீண்டும் படுக்கையறைக்கு வந்துவிட்டோம்.'}
};
export function localizedMove(text){
  const q=text.trim().replace(/[.。!！]+$/u,'');
  if(/[?？]/u.test(q)||/为什么|為什麼|从前|以前|如何|怎么走|怎麼走|\b(?:jangan|dulu|kenapa|mengapa|apakah|bagaimana)\b|எப்படி|ஏன்|வேண்டாம்/iu.test(q))return null;
  if(/^(?:请|請|可以|能不能|麻煩|麻烦|我们|我們|我要|我想)?\s*(?:把我|带我|帶我|领我|領我|送我|走|去|回|前往|到|打开|打開|拿起|拾起|看看)/u.test(q)){
    if(/卧室|臥室|睡房/u.test(q))return 'bedroom';if(/厨房|廚房/u.test(q))return 'kitchen';
    if(/学校|學校|课室|課室|教室/u.test(q))return 'school';if(/粮店|糧店|杂货店|雜貨店|市場|市场|配给店|配給店/u.test(q))return 'market';
    if(/菜园|菜園|花园|花園|园子|園子/u.test(q))return 'garden';if(/大门|大門|门外|門外|出门|出門|屋外/u.test(q))return 'door';
    if(/回家|送我回去|带我回家|帶我回家/u.test(q))return 'home';if(/(?:拿起|拾起|看看).*(?:配给卡|配給卡)/u.test(q))return 'card';
  }
  if(/^(?:boleh\s+(?:kita\s+)?|sila\s+|tolong\s+|mari\s+|jom\s+|saya mahu\s+)?(?:bawa|pergi|balik|pulang|jalan|buka|ambil|lihat)\b/iu.test(q)){
    if(/bilik tidur/iu.test(q))return 'bedroom';if(/dapur/iu.test(q))return 'kitchen';if(/sekolah|bilik darjah/iu.test(q))return 'school';
    if(/kedai|pasar|tempat catuan/iu.test(q))return 'market';if(/kebun|taman|lorong kebun/iu.test(q))return 'garden';
    if(/pintu depan|luar/iu.test(q))return 'door';if(/(?:balik|pulang|bawa).*(?:rumah|makan malam)/iu.test(q))return 'home';if(/ambil.*kad catuan/iu.test(q))return 'card';
  }
  if(/கூட்டிச்?\s*செல்|அழைத்துச்?\s*செல்|கொண்டுபோ|போகலாம்|போவோம்|போகவேண்டும்|திற|எடு|திரும்பு/iu.test(q)){
    if(/படுக்கையறை/u.test(q))return 'bedroom';if(/சமையலறை/u.test(q))return 'kitchen';if(/பள்ளி/u.test(q))return 'school';
    if(/கடை|சந்தை/u.test(q))return 'market';if(/தோட்ட/u.test(q))return 'garden';if(/கதவு|வெளியே/u.test(q))return 'door';
    if(/வீடு|வீட்டுக்கு|வீட்டிற்க/u.test(q))return 'home';if(/அட்டை/u.test(q))return 'card';
  }
  return null;
}
