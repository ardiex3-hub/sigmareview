/* Kerangka UI: helper DOM, ikon SVG, tema, suara, pembungkus TTS, modal,
dan state awal aplikasi (moves/positions/players/BOOK). */

'use strict';
const $=id=>document.getElementById(id), paths={book:'M12 6Q7 3 2 5v15q5-2 10 1 5-3 10-1V5q-5-2-10 1v15',music:'M9 18V5l12-2v13M9 18a3 3 0 1 1-6 0 3 3 0 0 1 6 0m12-2a3 3 0 1 1-6 0 3 3 0 0 1 6 0',moon:'M21 13A9 9 0 1 1 11 3a7 7 0 0 0 10 10Z',sun:'M17 12a5 5 0 1 1-10 0 5 5 0 0 1 10 0M12 1v2m0 18v2M1 12h2m18 0h2M4 4l1.5 1.5m13 13L20 20M4 20l1.5-1.5m13-13L20 4',cpu:'M5 5h14v14H5zM9 9h6v6H9zM9 2v3m6-3v3M9 19v3m6-3v3M2 9h3m-3 6h3M19 9h3m-3 6h3',file:'M14 2H6q-2 0-2 2v16q0 2 2 2h12q2 0 2-2V8l-6-6v6h6M8 12h8m-8 4h6',wand:'m3 18 12-12 3 3L6 21zM12 9l3 3M6 2v5M3.5 4.5h5M19 14v5m-2.5-2.5h5M20 2v3m-1.5-1.5h3',paste:'M8 4H6q-2 0-2 2v14q0 2 2 2h12q2 0 2-2V6q0-2-2-2h-2M8 2h8v5H8z',trash:'M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7m4-7v7',bolt:'M14 2 3 14h8l-1 8 11-13h-8z',layers:'M2 7l10-5 10 5-10 5zM2 12l10 5 10-5M2 17l10 5 10-5',target:'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0M18 12a6 6 0 1 1-12 0 6 6 0 0 1 12 0M13 12a1 1 0 1 1-2 0 1 1 0 0 1 2 0',right:'M4 12h16m-7-7 7 7-7 7',left:'M20 12H4m7-7-7 7 7 7',shield:'M12 2 3 6v5q0 7 9 11 9-4 9-11V6zM8 12l3 3 5-6',external:'M6 18 18 6M7 6h11v11',cloud:'M7 18a4 4 0 0 1 0-8 6 6 0 0 1 11.4-1.4A4.3 4.3 0 0 1 17.5 18zM12 12v6m-2.5-2.5L12 18l2.5-2.5',x:'M5 5l14 14M5 19 19 5',flip:'M3 8h17l-4-4M21 16H4l4 4',first:'M5 4v16M19 5l-8 7 8 7',last:'M19 4v16M5 5l8 7-8 7',prev:'M16 4l-8 8 8 8',next:'M8 4l8 8-8 8',play:'M6 3v18l14-9z',pause:'M8 4v16m8-16v16',sound:'M11 5 6 9H2v6h4l5 4V5zm4.5 3.5a5 5 0 0 1 0 7M19 5.5a9 9 0 0 1 0 13',mute:'M11 5 6 9H2v6h4l5 4V5zm4 4 5 6m0-6-5 6',menu:'M4 7h16M4 12h16M4 17h16',grid:'M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z'}
const icon=k=>`<svg class="icon" aria-hidden="true" viewBox="0 0 24 24"><path d="${paths[k]}"/></svg>`;
/* Pemberian teks asing (kredit musik, judul trek) tidak boleh masuk sebagai HTML. */
const escHtml=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

/* ---------------- gerak & seret bidak (dipakai papan analisis, puzzle, latihan) ----------------

   Dua hal kecil yang membuat papan terasa hidup:
   1. animasiPindah() — bidak yang baru sampai di petak tujuan digeser dari
      petak asalnya (200 ms), jadi terlihat berjalan, bukan melompat.
   2. seretPapan() — seret-lepas untuk papan apa pun yang tersusun dari petak
      ber-`data-square`. Klik tetap bekerja seperti biasa; seret hanyalah jalan
      pintas yang sama, dan selepas seret klik susulan diabaikan agar tidak
      terhitung dua kali.

   Keduanya menghormati prefers-reduced-motion dan aman di lingkungan tanpa
   Pointer Events / Web Animations (jsdom, peramban lama). */

const kurangiGerak=()=>{try{return matchMedia('(prefers-reduced-motion: reduce)').matches}catch(e){return false}};

function animasiPindah(wadah,dari,ke,ms,busur){
 if(!wadah||!dari||!ke||dari===ke||kurangiGerak())return false;
 const a=wadah.querySelector('[data-square="'+dari+'"]'),b=wadah.querySelector('[data-square="'+ke+'"]');
 const img=b&&b.querySelector('img');
 if(!a||!img||typeof img.animate!=='function')return false;
 const ra=a.getBoundingClientRect(),rb=b.getBoundingClientRect();
 if(!ra.width||!rb.width)return false;
 const dx=ra.left-rb.left,dy=ra.top-rb.top;
 /* Kuda melompat: satu bingkai di tengah membuat geraknya melengkung, bukan
    meluncur lurus seperti bidak lain. */
 const kf=busur
  ?[{transform:'translate('+dx+'px,'+dy+'px)'},
    {offset:.5,transform:'translate('+(dx/2)+'px,'+(dy/2-22)+'px) scale(1.07)'},
    {offset:.86,transform:'translate(0,-3%) scale(1.02)'},
    {transform:'none'}]
  :[{transform:'translate('+dx+'px,'+dy+'px)'},
    {offset:.74,transform:'translate(0,0) scale(1.05)'},
    {offset:.9,transform:'translate(0,-2%) scale(1.01)'},
    {transform:'none'}];
 img.animate(kf,{duration:ms||200,easing:'cubic-bezier(.32,.72,0,1)'});
 return true;
}

function seretPapan(wadah,opsi){
 if(!wadah)return {batal(){}};
 opsi=opsi||{};
 let seret=null,hover=null,abaikanKlik=false;
 const petakDi=(x,y)=>{
  const r=wadah.getBoundingClientRect();
  if(!r.width||!r.height)return null;
  const f=Math.floor((x-r.left)/r.width*8),k=Math.floor((y-r.top)/r.height*8);
  if(f<0||f>7||k<0||k>7)return null;
  return opsi.petak?opsi.petak(k*8+f):null;
 };
 const bersih=()=>{
  if(!seret)return;
  if(seret.ghost)seret.ghost.remove();
  if(seret.img)seret.img.style.opacity='';
  if(hover){hover.classList.remove('dragOver');hover=null}
  seret=null;
 };
 wadah.addEventListener('pointerdown',e=>{
  if(e.isPrimary===false)return;
  if(e.button!==undefined&&e.button!==0)return;
  const sq=e.target.closest('[data-square]');
  if(!sq)return;
  const key=sq.dataset.square;
  if(opsi.boleh&&!opsi.boleh(key))return;
  /* Tanpa setPointerCapture: papan sering digambar ulang di tengah seret, dan
     tangkapan pointer yang hilang saat itu akan membuang bidaknya. Gerakan
     cukup diikuti lewat window, jadi seret tetap jalan di luar papan. */
  seret={id:e.pointerId,x:e.clientX,y:e.clientY,key,sq,img:sq.querySelector('img'),ghost:null,jalan:false};
 });
 const gerak=e=>{
  if(!seret)return;
  if(seret.id!==undefined&&e.pointerId!==undefined&&seret.id!==e.pointerId)return;
  if(!seret.img)return;
  if(!seret.jalan){
   if(Math.hypot(seret.x-e.clientX,seret.y-e.clientY)<6)return;
   seret.jalan=true;
   const r=seret.sq.getBoundingClientRect();
   const g=seret.img.cloneNode(true);
   g.className='dragPiece';
   g.removeAttribute('alt');
   if(r.width){g.style.width=r.width+'px';g.style.height=r.height+'px'}
   g.style.left=e.clientX+'px';
   g.style.top=e.clientY+'px';
   document.body.append(g);
   seret.ghost=g;
   seret.img.style.opacity='.22';
   if(opsi.pilih)opsi.pilih(seret.key);
  }
  seret.ghost.style.left=e.clientX+'px';
  seret.ghost.style.top=e.clientY+'px';
  /* bidak sedikit miring mengikuti arah tarikan: terasa diangkat, bukan digeser */
  const langkahX=seret.klikX===undefined?0:e.clientX-seret.klikX;
  seret.klikX=e.clientX;
  seret.ghost.style.setProperty('--kemiringan',Math.max(-11,Math.min(11,langkahX*.7)).toFixed(1)+'deg');
  const t=petakDi(e.clientX,e.clientY);
  const el=t?wadah.querySelector('[data-square="'+t+'"]'):null;
  if(hover&&hover!==el){hover.classList.remove('dragOver');hover=null}
  if(el&&!hover){el.classList.add('dragOver');hover=el}
 };
 const lepas=e=>{
  if(!seret)return;
  if(seret.id!==undefined&&e.pointerId!==undefined&&seret.id!==e.pointerId)return;
  const dari=seret.key,jalan=seret.jalan;
  const ke=jalan?petakDi(e.clientX,e.clientY):null;
  bersih();
  if(!jalan)return;                 /* ketukan biasa: biarkan klik yang mengurus */
  abaikanKlik=true;
  setTimeout(()=>{abaikanKlik=false},350);
  if(ke&&ke!==dari&&opsi.jatuh)opsi.jatuh(dari,ke);
 };
 window.addEventListener('pointermove',gerak);
 window.addEventListener('pointerup',lepas);
 window.addEventListener('pointercancel',bersih);
 window.addEventListener('blur',bersih);
 wadah.addEventListener('click',e=>{
  if(abaikanKlik){abaikanKlik=false;return}
  const sq=e.target.closest('[data-square]');
  if(sq&&opsi.klik)opsi.klik(sq.dataset.square);
 });
 /* Pemanggil bisa membatalkan seret yang sedang berjalan (mis. papan digambar
    ulang atau diputar) tanpa harus menjatuhkan bidak ke petak mana pun. */
 return {batal:bersih};
}

document.querySelectorAll('[data-i]').forEach(e=>e.outerHTML=icon(e.dataset.i));
/* Tema: pengguna bisa memaksa terang/gelap, dan pilihannya disimpan. Selama
   belum memilih, tema mengikuti sistem lewat `media` (didefinisikan skrip di
   <head> agar tidak berkedip saat halaman dimuat). */
const TEMA_KEY='caturlab.theme',WARNA_TEMA={terang:'#f6f9f8',gelap:'#101c1c'};
const metasTema=[...document.querySelectorAll('meta[name="theme-color"]')].map(m=>({m,media:m.getAttribute('media'),warna:m.content}));
function temaPilihan(){try{const v=localStorage.getItem(TEMA_KEY);return v==='dark'||v==='light'?v:null}catch(e){return null}}
let temaTetap=temaPilihan();
function theme(d,simpan){
 document.documentElement.classList.toggle('dark',d);
 const b=$('theme');if(b){b.innerHTML=icon(d?'sun':'moon');b.setAttribute('aria-pressed',d?'true':'false')}
 if(simpan){temaTetap=d?'dark':'light';try{localStorage.setItem(TEMA_KEY,temaTetap)}catch(e){}}
 /* <meta theme-color> bawaan terikat prefers-color-scheme; kalau tema dipaksa,
    bilah peramban (Android/iOS) bisa tetap warna tema sistem. */
 for(const t of metasTema){
  if(temaTetap){t.m.removeAttribute('media');t.m.content=d?WARNA_TEMA.gelap:WARNA_TEMA.terang}
  else{if(t.media==null)t.m.removeAttribute('media');else t.m.setAttribute('media',t.media);t.m.content=t.warna}
 }
}
theme(temaTetap?temaTetap==='dark':media.matches);
media.onchange=e=>{if(!temaTetap)theme(e.matches)}; /* mode sistem berubah: hanya bila pengguna belum memilih */
$('theme').onclick=()=>theme(!document.documentElement.classList.contains('dark'),true);
const Sound=(()=>{
 let ac=null,last=0,on=true,buffers={},loading=null;
 try{on=localStorage.getItem('caturlab.sound')!=='off'}catch(e){}
 const ctx=()=>{if(!ac){const C=window.AudioContext||window.webkitAudioContext;if(!C)return null;try{ac=new C()}catch(e){return null}}if(ac.state==='suspended')ac.resume();return ac};
 /* Rekaman asli bidak (lihat assets/sfx/CREDITS.md): dimuat sekali, lalu
    diputar dari memori. Bunyi sintetis di bawah hanya jaring pengaman. */
 const SFX=['move','capture','castle','check','promote','mate','correct','wrong'];
 function load(){
  if(loading)return loading;
  const c=ctx();
  if(!c||typeof c.decodeAudioData!=='function'||typeof fetch!=='function'){loading=Promise.resolve(0);return loading}
  loading=Promise.all(SFX.map(k=>fetch('./assets/sfx/'+k+'.wav')
   .then(r=>{if(!r.ok)throw Error('HTTP '+r.status);return r.arrayBuffer()})
   .then(b=>new Promise((res,rej)=>c.decodeAudioData(b,res,rej)))
   .then(buf=>{buffers[k]=buf})
   .catch(()=>{})))
   .then(()=>Object.keys(buffers).length);
  return loading;
 }
 function sample(k){
  const c=ctx(),buf=buffers[k];
  if(!c||!buf||typeof c.createBufferSource!=='function')return false;
  const t=c.currentTime,src=c.createBufferSource(),g=c.createGain();
  src.buffer=buf;
  /* variasi kecil supaya langkah berulang tidak terdengar seperti mesin */
  src.playbackRate.value=k==='move'||k==='capture'?0.96+Math.random()*0.08:1;
  g.gain.value=k==='move'?0.86+Math.random()*0.12:1;
  src.connect(g).connect(c.destination);
  src.start(t);
  return true;
 }
 function tone(f0,f1,dur,type,vol,delay){const c=ctx();if(!c)return;const t=c.currentTime+(delay||0),o=c.createOscillator(),g=c.createGain();o.type=type||'sine';o.frequency.setValueAtTime(f0,t);if(f1&&f1!==f0)o.frequency.exponentialRampToValueAtTime(f1,t+dur);g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(vol,t+.006);g.gain.exponentialRampToValueAtTime(.0001,t+dur);o.connect(g).connect(c.destination);o.start(t);o.stop(t+dur+.02)}
 function knock(freq,vol,dur,delay){const c=ctx();if(!c)return;const t=c.currentTime+(delay||0),n=Math.max(1,Math.floor(c.sampleRate*dur)),buf=c.createBuffer(1,n,c.sampleRate),d=buf.getChannelData(0);for(let i=0;i<n;i++)d[i]=(Math.random()*2-1)*Math.pow(1-i/n,2.4);const s=c.createBufferSource();s.buffer=buf;const f=c.createBiquadFilter();f.type='bandpass';f.frequency.value=freq;f.Q.value=1.1;const g=c.createGain();g.gain.value=vol;s.connect(f).connect(g).connect(c.destination);s.start(t)}
 const kinds={
  move:()=>{knock(1150,.5,.05);tone(170,120,.07,'sine',.16)},
  capture:()=>{knock(760,.62,.07);tone(140,95,.1,'triangle',.2)},
  check:()=>{tone(880,880,.09,'triangle',.16);tone(1175,1175,.11,'triangle',.13,.09)},
  castle:()=>{knock(1000,.45,.045);knock(1000,.4,.045,.07)},
  promote:()=>{tone(660,990,.12,'sine',.14);tone(990,1320,.14,'sine',.12,.11)},
  mate:()=>{tone(660,330,.22,'sine',.18);tone(440,220,.3,'sine',.14,.12)},
  correct:()=>{tone(700,1050,.13,'sine',.16);tone(1050,1400,.16,'sine',.13,.12)},
  wrong:()=>{tone(190,120,.16,'square',.12)}
 };
 return{
  get on(){return on},
  get ready(){return Object.keys(buffers).length},
  warm(){if(ctx())load()},
  toggle(){on=!on;try{localStorage.setItem('caturlab.sound',on?'on':'off')}catch(e){}if(on&&ctx())load();return on},
  play(k){
   if(!on||!kinds[k])return;
   const now=performance.now();
   if(now-last<60)return;
   last=now;
   try{if(sample(k))return}catch(e){}
   try{kinds[k]()}catch(e){}
  },
  __test:{load,buffers}
 };
})();
/* dipasang di window untuk konsol/uji browser; nama lexically scoped tetap sama */
if(typeof window!=='undefined')window.Sound=Sound;
function soundBtn(){const b=$('sound');if(!b)return;b.innerHTML=icon(Sound.on?'sound':'mute');b.setAttribute('aria-pressed',String(Sound.on));b.title=(Sound.on?'Matikan':'Nyalakan')+' suara (M)'}
$('sound').onclick=()=>{const on=Sound.toggle();soundBtn();if(on)Sound.play('move')};
soundBtn();
addEventListener('pointerdown',()=>Sound.warm(),{once:true,passive:true});
addEventListener('keydown',()=>Sound.warm(),{once:true});
function sfxAt(ply){const m=moves[ply-1];if(!m)return;Sound.play(m.san.includes('#')?'mate':m.san.includes('+')?'check':m.captured?'capture':(m.flags.includes('q')||m.flags.includes('k'))?'castle':m.promotion?'promote':'move')}
const Tts=(()=>{
 const supported=typeof window!=='undefined'&&'speechSynthesis' in window&&typeof SpeechSynthesisUtterance!=='undefined';
 let on=false;try{on=localStorage.getItem('caturlab.tts')==='on'}catch(e){}
 function stop(){NaturalVoice.stop();if(!supported)return;try{speechSynthesis.cancel()}catch(e){}}
 /* Pilih suara bawaan terbaik: utamakan suara neural/online (jauh lebih halus
  daripada eSpeak/Pico yang sering menjadi bawaan di Linux). */
 function voiceScore(v){const n=(v.name||'')+' '+(v.voiceURI||'');let s=0;
  if(/^(id|in)([-_]|$)/i.test(v.lang||''))s+=10;else if(/indones/i.test(n))s+=8;else return -1;
  if(/natural|neural|wavenet|studio|online|premium/i.test(n))s+=6;
  if(/google/i.test(n))s+=3;
  if(/espeak|compact|pico|festival|flite/i.test(n))s-=6;
  if(v.localService===false)s+=1;
  return s}
 function pick(){try{let best=null,bs=0;for(const v of speechSynthesis.getVoices()||[]){const sc=voiceScore(v);if(sc>bs){bs=sc;best=v}}return best}catch(e){return null}}
 return{
  supported,
  get on(){return on},
  toggle(){on=!on;try{localStorage.setItem('caturlab.tts',on?'on':'off')}catch(e){}if(!on)stop();return on},
  say(text){if(!on||!text)return;if(NaturalVoice.speak(text))return;if(!supported)return;try{speechSynthesis.cancel();const u=new SpeechSynthesisUtterance(text),v=pick();if(v)u.voice=v;u.lang=(v&&v.lang)||'id-ID';u.rate=1;u.pitch=1;speechSynthesis.speak(u)}catch(e){}},
  stop(){NaturalVoice.stop();if(!supported)return;try{speechSynthesis.cancel()}catch(e){}}
 };
})();
function maouHead(){return `<div class="maouHead"><img class="maouAvatar" src="./assets/maou.svg" alt="" width="46" height="46" decoding="async"><span class="maouName"><b>Maou</b><small>pelatih</small></span></div>`}
/* Baris suara: sakelar TTS + tombol suara natural (Piper) yang baru muncul
   setelah modul mesin selesai dimuat. `paintVoice()` memperbarui keduanya di
   tempat, karena panel coach digambar ulang setiap langkah. */
function nvLabel(nv){
 if(nv.phase==='downloading')return 'Unduh suara natural '+Math.round(nv.progress*100)+'%';
 if(nv.phase==='loading')return 'Menyiapkan suara natural…';
 if(nv.phase==='error')return 'Suara natural gagal — coba lagi';
 if(nv.phase==='ready')return 'Suara natural: '+(nv.enabled?'aktif':'nonaktif');
 return nv.installed?'Suara natural: siap':'Suara natural · unduh 63 MB';
}
function voiceTip(nv){
 if(nv.phase==='error')return 'Gagal menyiapkan suara natural: '+nv.error+'. Suara bawaan peramban tetap dipakai.';
 if(nv.phase==='ready')return nv.enabled?'Suara natural aktif. Klik untuk kembali ke suara bawaan peramban.':'Pakai suara natural (Piper, tanpa server).';
 if(nv.installed)return 'Suara natural sudah tersimpan di perangkat. Klik untuk menyalakan.';
 return 'Suara neural Piper (id_ID, MIT). Diunduh sekali ±63 MB, disimpan di perangkat, lalu jalan tanpa internet.';
}
function paintVoice(){
 const b=$('nvBtn'),p=$('nvProg');
 if(!b||!p)return;
 const nv=NaturalVoice.status(),cl=$('nvClear');
 b.hidden=!nv.engine;
 p.hidden=true;
 if(cl)cl.hidden=!nv.engine||!nv.installed;
 if(!nv.engine)return;
 const busy=nv.phase==='downloading'||nv.phase==='loading';
 b.disabled=busy;
 b.dataset.nv=nv.phase;
 b.setAttribute('aria-pressed',String(nv.phase==='ready'&&nv.enabled));
 b.title=voiceTip(nv);
 const label=b.querySelector('span');
 if(label)label.textContent=nvLabel(nv);
 if(!busy)return;
 p.hidden=false;
 const fill=p.querySelector('i'),txt=p.querySelector('span'),pct=Math.round(nv.progress*100);
 if(fill)fill.style.width=(nv.phase==='downloading'?pct:100)+'%';
 if(txt)txt.textContent=nv.phase==='downloading'?(pct+'% · ±63 MB, sekali saja, lalu tersimpan di perangkat'):'menyiapkan mesin suara (sekali per sesi)…';
}
function ttsBtn(){
 const on=Tts.on;
 return `<div class="voiceRow"><button id="ttsBtn" class="ttsToggle" type="button" aria-pressed="${on}" title="${on?'Matikan':'Nyalakan'} suara coach (TTS)">${icon(on?'sound':'mute')}<span>Suara coach: ${on?'On':'Off'}</span></button><button id="nvBtn" class="ttsToggle" type="button" data-nv="none" aria-pressed="false" hidden>${icon('wand')}<span>Suara natural</span></button><button id="nvClear" class="ttsToggle" type="button" title="Hapus model suara dari perangkat" hidden>${icon('trash')}<span>Hapus</span></button></div><div id="nvProg" class="nvProg" hidden role="status"><i></i><span></span></div>`;
}
let voiceWatched=false;
function wireTts(){
 const b=$('ttsBtn');
 if(b)b.onclick=()=>{Tts.toggle();coach()};
 const n=$('nvBtn');
 if(n)n.onclick=()=>{
  const nv=NaturalVoice.status();
  if(nv.phase==='downloading'||nv.phase==='loading')return;
  if(!nv.installed)NaturalVoice.install();else NaturalVoice.setEnabled(!nv.enabled);
 };
 const c=$('nvClear');
 if(c)c.onclick=()=>{if(!NaturalVoice.status().installed)return;NaturalVoice.forget()};
 paintVoice();
 if(!voiceWatched){voiceWatched=true;NaturalVoice.on(paintVoice)}
}

function modal(title,body){stop();$('modalTitle').textContent=title;$('modalBody').innerHTML=body;$('modal').showModal()}
$('close').onclick=()=>$('modal').close();$('help').onclick=()=>modal('Panduan review',`<p><b>1. Salin PGN.</b> Buka permainan yang sudah selesai. Di Chess.com, cari Bagikan → PGN. Di Lichess, buka Analisis → FEN & PGN. Salin notasinya, bukan tautan game.</p><p><b>2. Tempel dan pilih kedalaman.</b> Coba “Pakai contoh” untuk Opera Game (Paris, 1858). Depth 10 paling cepat; depth 16 memerlukan waktu lebih lama.</p><p><b>3. Review game.</b> Setelah selesai, Maou — kucing putih pelatih di panel kanan — menjelaskan tiap langkah dengan bahasa manusia. Pilih langkah atau klik grafik. Nilai positif berarti Putih unggul. Panah hijau menunjukkan saran Stockfish. Label Brilliant mengikuti gagasan chess.com: langkah yang benar-benar menyerahkan materi (menteri, benteng, atau bidak — dihitung setelah balasan terbaik lawan, jadi tukar-menukar setara tidak dihitung), asalkan nilainya tidak turun sampai \"kurang akurat\" — boleh hanya \"Bagus\", tidak harus puncak mesin. Korban yang memaksa skakmat selalu dihitung, termasuk bila itu satu-satunya langkah legal atau posisinya sudah menang. Di luar itu, posisi harus belum diputuskan. Tetap perkiraan mesin, bukan jaminan.</p><p>Keyboard: ← / → pindah langkah, Home / End ke awal / akhir, F putar papan, Spasi putar otomatis.</p>`);
/* Kredit musik soundtrack ditambahkan saat trek benar-benar ada (manifest
   assets/music/manifest.json), jadi tidak ada baris kredit kosong. */
$('credits').onclick=()=>{let musik='';try{
 const d=(typeof Music!=='undefined'&&Music.tracks)||[],c=d.filter(x=>x.credit);
 if(c.length)musik='<p>Soundtrack latar: '+c.map(x=>'<b>'+escHtml(x.title)+'</b> — '+escHtml(x.credit)).join(' · ')+'.</p>';
}catch(e){}
modal('Kredit & lisensi',`<p><a href="https://github.com/nmrugg/stockfish.js/tree/v19.0.1">Stockfish.js 19 Lite Single</a> — tim Stockfish dan Nathan Rugg, <a href="https://www.gnu.org/licenses/gpl-3.0.html">GPLv3</a>.</p><p><a href="https://github.com/jhlywa/chess.js/tree/v0.10.3">chess.js 0.10.3</a> — Jeff Hlywa, BSD-2-Clause, disertakan di <code>vendor/</code>.</p><p>Data pembukaan <a href="https://github.com/lichess-org/chess-openings">lichess-org/chess-openings</a> — CC0-1.0, diolah menjadi <code>openings.txt</code>.</p><p>Puzzle taktik dari <a href="https://database.lichess.org/#puzzles">basis data Lichess</a> — CC0-1.0, diolah menjadi <code>puzzles.csv</code> (9.000 puzzle, 72 tema).</p><p>Suara bidak dari rekaman asli: <a href="https://github.com/paldegoldo/chessing">paldegoldo/chessing</a> (MIT) dan set CC0 di <a href="https://github.com/flawchess/flawchess">flawchess/flawchess</a>, diolah ulang menjadi delapan berkas WAV kecil (rincian di <code>assets/sfx/CREDITS.md</code>). Kalau gagal dimuat, aplikasi kembali ke bunyi sintetis lama.</p><p>Suara natural <a href="https://github.com/OHF-Voice/piper1-gpl">Piper</a> oleh OHF-Voice; model <code>id_ID-news_tts-medium</code> dari <a href="https://huggingface.co/rhasspy/piper-voices">rhasspy/piper-voices</a> (MIT). Pustaka peramban <a href="https://github.com/therealtimex/piper-tts-web">piper-tts-web</a>, <a href="https://github.com/microsoft/onnxruntime">onnxruntime-web</a>, dan <a href="https://github.com/diffusionstudio/piper-wasm">piper-wasm</a> (MIT). Model diunduh sekali ke perangkat Anda, tidak ke server mana pun.</p><p>Bidak <a href="https://github.com/lichess-org/lila/tree/master/public/piece/cburnett">Cburnett</a> — Colin M. L. Burnett, <a href="https://github.com/lichess-org/lila/blob/master/COPYING.md">GPLv2+</a> via Lichess. Warna logo diubah.</p><p>Pola papan dan koordinat diadaptasi dari <a href="https://github.com/oakmac/chessboardjs">chessboard.js</a> © Chris Oakman, <a href="https://github.com/oakmac/chessboardjs/blob/master/LICENSE.md">MIT</a>, warna disesuaikan.</p><p>Dibuat oleh <b>Ardi</b>.</p>`+musik)};
const pgn=$('pgn'),err=$('error');let depth=12;
function show(id){if(id!=='result'){Tts.stop();Live.stop();liveLastFen=null}for(const x of ['home','progress','result'])$(x).hidden=x!==id;window.scrollTo(0,0);if(typeof paintPenilai==='function')paintPenilai()}
function changed(){if(http)err.textContent='';$('clear').hidden=!pgn.value}
pgn.oninput=changed;
$('example').onclick=()=>{pgn.value=`[Event "Opera Game"]
[Site "Paris FRA"]
[Date "1858.??.??"]
[White "Paul Morphy"]
[Black "Duke Karl / Count Isouard"]
[Result "1-0"]

1. e4 e5 2. Nf3 d6 3. d4 Bg4 4. dxe5 Bxf3 5. Qxf3 dxe5 6. Bc4 Nf6 7. Qb3 Qe7 8. Nc3 c6 9. Bg5 b5 10. Nxb5 cxb5 11. Bxb5+ Nbd7 12. O-O-O Rd8 13. Rxd7 Rxd7 14. Rd1 Qe6 15. Bxd7+ Nxd7 16. Qb8+ Nxb8 17. Rd8# 1-0`;changed();pgn.scrollTop=0};
$('clear').onclick=()=>{pgn.value='';changed();pgn.focus()};$('paste').onclick=async()=>{try{pgn.value=await navigator.clipboard.readText();changed();if(!pgn.value)throw Error()}catch{pgn.focus();err.textContent='Clipboard tidak dapat dibaca. Tempel langsung di kotak PGN (Ctrl+V atau tekan lama).'}};
const depthButtons=document.querySelectorAll('[data-d]');depthButtons.forEach(b=>b.onclick=()=>{depth=+b.dataset.d;depthButtons.forEach(x=>x.setAttribute('aria-pressed',x===b))});
/* Service worker hanya di HTTPS: kunjungan kedua instan dan situs tetap terbuka
   saat luring. Di http://localhost (tes browser) tidak didaftarkan supaya
   cache tidak menutupi berkas yang sedang diuji. */
if(location.protocol==='https:'&&'serviceWorker' in navigator){
 addEventListener('load',()=>{navigator.serviceWorker.register('./sw.js').catch(()=>{})},{once:true})}
const http=/^https?:$/.test(location.protocol);if(!http){err.textContent='Buka halaman melalui HTTP atau HTTPS, bukan file://. Jalankan server lokal atau gunakan GitHub Pages.';$('submit').disabled=true;pgn.oninput=null}
const vals={p:1,n:3,b:3,r:5,q:9,k:0},names={p:'pion',b:'gajah',n:'kuda',r:'benteng',q:'menteri',k:'raja'},sign=c=>c==='w'?1:-1,clamp=(x,a,b)=>Math.min(b,Math.max(a,x)),material=fen=>[...fen.split(' ')[0]].reduce((s,t)=>s+(vals[t.toLowerCase()]||0)*(t===t.toUpperCase()?1:-1),0),uci=m=>m.from+m.to+(m.promotion||''),win=cp=>100/(1+Math.exp(-.00368208*cp));
let moves=[],positions=[],players={},resultTag='',current=0,flipped=false,timer=null,worker=null,timeout;
let liveOn=true,mainGame=null,mainSaved=null,br=null,sel=null,legalFrom=[],liveLastFen=null;
let BOOK=null,bookLoading=false,bookLine=null,countBook=false;
try{countBook=localStorage.getItem('caturlab.countbook')==='1'}catch(e){}
