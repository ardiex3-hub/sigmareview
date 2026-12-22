/* Suara natural di perangkat sendiri (Piper).
   Berkas ini hanya mengurus status, antrean teks, dan pemutaran audio. Mesin
   neuralnya dipasang terpisah oleh src/14-voice-piper.mjs (modul ES yang baru
   dimuat saat peramban mendukung), supaya logika di sini bisa diuji di jsdom
   tanpa WebAssembly. Selama mesin belum siap, Tts.say() tetap memakai suara
   bawaan peramban — jadi tidak ada jalur yang menjadi bisu. */

'use strict';
const NaturalVoice=(()=>{
 const VOICE='id_ID-news_tts-medium',LABEL='Piper id_ID · news_tts',SIZE=63*1024*1024;
 const KEY='caturlab.naturalvoice',CHUNK=180,MAXPART=12;
 let engine=null,phase='none',progress=0,error='',installed=false,enabled=read();
 let session=null,warming=null,running=false,queue=[],audio=null,token=0;
 const subs=new Set();
 function read(){try{return localStorage.getItem(KEY)==='on'}catch(e){return false}}
 function save(){try{localStorage.setItem(KEY,enabled?'on':'off')}catch(e){}}
 function human(e){const m=e&&e.message?String(e.message):'';return m?m.replace(/^TTS Session initialization failed:\s*/,'').slice(0,160):'tidak diketahui'}
 function status(){return{phase,progress,error,label:LABEL,size:SIZE,voice:VOICE,enabled,installed,engine:!!engine,ready:!!session}}
 function emit(){const st=status();for(const f of subs){try{f(st)}catch(e){}}}
 function on(fn){if(typeof fn!=='function')return()=>{};subs.add(fn);return()=>subs.delete(fn)}
 function fail(e){phase='error';error=human(e);progress=0;emit()}
 function step(p){
  if(!p||!p.total)return;
  const pct=Math.max(0,Math.min(1,p.loaded/p.total));
  if(pct-progress<0.01&&pct<1)return;
  progress=pct;emit();
 }
 /* potong teks panjang di batas kalimat supaya tiap inferensi tetap ringan */
 function chunks(text){
  const clean=String(text==null?'':text).replace(/\s+/g,' ').replace(/\s*([.!?…])\s*/g,'$1 ').trim();
  if(!clean)return[];
  const out=[];let buf='';
  for(const piece of clean.split(/(?<=[.!?…])\s+/)){
   const s=piece.trim();if(!s)continue;
   if(buf&&(buf+' '+s).length>CHUNK){out.push(buf);buf=s}
   else buf=buf?buf+' '+s:s;
  }
  if(buf)out.push(buf);
  return out.slice(0,MAXPART);
 }
 function play(blob){
  if(engine&&typeof engine.play==='function')return Promise.resolve(engine.play(blob));
  return new Promise(res=>{
   const done=()=>{if(audio){audio.onended=null;audio.onerror=null}res()};
   try{
    if(!audio)audio=new Audio();
    const url=URL.createObjectURL(blob);
    const finish=()=>{try{URL.revokeObjectURL(url)}catch(e){}done()};
    audio.onended=finish;audio.onerror=finish;
    audio.src=url;
    const p=audio.play();
    if(p&&typeof p.catch==='function')p.catch(finish);
   }catch(e){done()}
  });
 }
 function pump(){
  if(running||!queue.length||!session)return;
  running=true;
  const mine=++token;
  (async()=>{
   try{
    while(queue.length&&session&&mine===token){
     const t=queue.shift(),sess=session;
     let blob=null;
     try{blob=await sess.predict(t)}catch(e){fail(e);break}
     if(mine!==token)break;
     if(blob)await play(blob);
    }
   }finally{running=false}
  })();
 }
 function warm(){
  if(session)return Promise.resolve(true);
  if(warming)return warming;
  if(!engine)return Promise.resolve(false);
  phase='loading';emit();
  warming=Promise.resolve().then(()=>engine.create(step)).then(sess=>{
   session=sess;installed=true;phase='ready';progress=1;error='';emit();return true;
  }).catch(e=>{fail(e);return false}).finally(()=>{warming=null});
  return warming;
 }
 /* Sambungkan lebih dulu ke CDN mesin suara, baru minta model. Preconnect
    ditambahkan di sini — bukan di <head> — supaya pengguna yang tidak pernah
    memakai suara natural tidak membayar DNS/TLS ke origin itu. */
 function sambungCdn(){
  try{
   if(document.querySelector('link[data-preconnect="voice"]'))return;
   for(const [href,ro] of [['https://cdn.jsdelivr.net','anonymous'],['https://huggingface.co','anonymous']]){
    const l=document.createElement('link');l.rel='preconnect';l.href=href;l.crossOrigin=ro;l.dataset.preconnect='voice';document.head.append(l);
   }
  }catch(e){}
 }
 async function install(){
  if(!engine||phase==='downloading'||phase==='loading')return false;
  sambungCdn();
  phase='downloading';progress=0;error='';emit();
  try{await engine.download(step);installed=true}
  catch(e){fail(e);return false}
  const ok=await warm();
  if(ok){enabled=true;save();emit()}
  return ok;
 }
 function setEnabled(v){
  const next=!!v;
  if(next===enabled)return enabled;
  enabled=next;save();
  if(!enabled)stop();else if(installed)warm();
  emit();return enabled;
 }
 function speak(text){
  if(!enabled)return false;
  if(!session||!engine){
   if(enabled&&installed&&engine&&phase!=='error'&&phase!=='downloading')warm();
   return false;
  }
  const parts=chunks(text);
  if(!parts.length)return false;
  for(const p of parts)queue.push(p);
  pump();
  return true;
 }
 function stop(){
  queue.length=0;token++;
  if(audio){try{audio.pause();audio.currentTime=0;audio.src=''}catch(e){}}
 }
 async function forget(){
  stop();session=null;installed=false;enabled=false;save();progress=0;
  phase=engine?'idle':'none';
  try{if(engine&&typeof engine.remove==='function')await engine.remove()}catch(e){}
  emit();return true;
 }
 /* dipanggil oleh modul mesin (src/14-voice-piper.mjs) */
 function attach(eng){
  if(!eng||engine)return false;
  engine=eng;phase='idle';emit();
  if(typeof eng.cached==='function'){
   Promise.resolve().then(()=>eng.cached()).then(has=>{
    if(has&&phase==='idle'&&!installed){installed=true;emit()}
   }).catch(()=>{});
  }
  return true;
 }
 /* muat modul mesin hanya bila peramban punya penyimpanan OPFS untuk cache model */
 function boot(){
  try{
   if(typeof document==='undefined'||typeof navigator==='undefined')return;
   if(!navigator.storage||typeof navigator.storage.getDirectory!=='function')return;
   if(document.querySelector('script[data-naturalvoice]'))return;
   const s=document.createElement('script');
   s.type='module';s.src='./src/14-voice-piper.mjs';s.dataset.naturalvoice='1';
   document.head.appendChild(s);
  }catch(e){}
 }
 boot();
 return{
  VOICE,LABEL,SIZE,status,on,attach,install,setEnabled,forget,stop,speak,
  get enabled(){return enabled},
  available(){return !!engine},
  __test:{chunks,status}
 };
})();
/* nama ini juga dipasang di window supaya modul mesin (skrip terpisah) dan
   konsol peramban bisa memeriksa statusnya. */
if(typeof window!=='undefined')window.NaturalVoice=NaturalVoice;
