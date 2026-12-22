/* Soundtrack latar (opsional).

   Berkas musik ditaruh pemilik repo di assets/music/, lalu
   `node tools/build-music.js` menulis assets/music/manifest.json. Modul ini
   membaca manifest itu, dan:

   - tanpa trek: tidak melakukan apa pun — tidak ada tombol, tidak ada elemen
     audio, tidak ada permintaan jaringan tambahan (hanya satu GET manifest
     kecil yang hasilnya kosong);
   - dengan trek: menambah tombol ♪ di kepala halaman dengan on/off, memutar
     trek berurutan, mengingat pilihan di peramban, dan tidak pernah berbunyi
     sendiri saat halaman dibuka — peramban memblokirnya, dan tiba-tiba
     bersuara memang tidak sopan.

   Audio baru diunduh saat tombol dinyalakan pertama kali (`preload="none"`),
   dan volume latar sengaja pelan supaya tidak menutupi suara bidak. */

const Music=(()=>{
 const KEY='caturlab.music', KEY_TRACK='caturlab.music.track';
 const VOL=.3, FADE=window.MUSIC_FADE_MS||700;
 const SAH=/^[^/\\]+\.(mp3|m4a|ogg)$/i;
 let tracks=[],au=null,btn=null,i=0,on=false,want=false,loading=null,fadeTimer=null;
 try{want=localStorage.getItem(KEY)==='on';i=+localStorage.getItem(KEY_TRACK)||0}catch(e){}

 const src=t=>'./assets/music/'+encodeURIComponent(t.file);
 function simpan(){try{localStorage.setItem(KEY,on?'on':'off');localStorage.setItem(KEY_TRACK,String(i))}catch(e){}}
 function peint(){
  if(!btn)return;
  btn.setAttribute('aria-pressed',on?'true':'false');
  const t=tracks[i];
  btn.title=t?(on?'Soundtrack · '+t.title+' (klik untuk mematikan)':'Soundtrack · '+t.title):'Soundtrack';
  btn.setAttribute('aria-label',btn.title);
 }
 /* Naik-turun halus: tidak ada hentakan volume saat dinyalakan/dimatikan. */
 function pudar(target,selesai){
  if(!au){selesai&&selesai();return}
  clearInterval(fadeTimer);
  const dari=au.volume||0,t0=Date.now();
  if(!FADE){try{au.volume=target}catch(e){}selesai&&selesai();return}
  fadeTimer=setInterval(()=>{
   const k=Math.min(1,(Date.now()-t0)/FADE);
   try{au.volume=Math.max(0,Math.min(1,dari+(target-dari)*k))}catch(e){}
   if(k>=1){clearInterval(fadeTimer);selesai&&selesai()}
  },40);
 }
 function mulai(){
  if(!au||!tracks.length)return false;
  on=true;i=Math.max(0,Math.min(i,tracks.length-1));
  au.src=src(tracks[i]);
  let p=null;
  try{p=au.play()}catch(e){}
  if(p&&typeof p.catch==='function')p.catch(()=>{on=false;simpan();peint()});
  peint();simpan();pudar(VOL);
  return true;
 }
 function berhenti(){
  if(!au)return;
  on=false;peint();simpan();
  pudar(0,()=>{try{au.pause()}catch(e){}});
 }
 function berikut(){
  if(!tracks.length)return;
  const jalan=on;
  i=(i+1)%tracks.length;
  if(jalan)mulai();else peint();
 }
 function toggle(){
  if(!au||!tracks.length)return false;
  if(on)berhenti();else mulai();
  return on;
 }
 /* Trek berikutnya otomatis, termasuk setelah trek terakhir (kembali ke awal). */
 function pasang(){
  if(!tracks.length)return false;
  const tools=document.querySelector('header .tools')||document.querySelector('.tools');
  if(!tools)return false;
  au=new Audio();
  au.preload='none';
  au.volume=0;
  au.addEventListener('ended',berikut);
  au.addEventListener('error',()=>{if(on)berikut()});
  btn=document.createElement('button');
  btn.type='button';
  btn.id='music';
  btn.innerHTML=icon('music');
  btn.onclick=toggle;
  const snd=document.getElementById('sound');
  tools.insertBefore(btn,snd&&snd.parentNode===tools?snd:null);
  peint();
  /* Pilihan lama dihormati bila peramban mengizinkannya; kalau diblokir,
     tombol kembali mati dengan sendirinya (tanpa pesan galat). */
  const hemat=!!(navigator.connection&&navigator.connection.saveData);
  if(want&&!hemat)mulai();
  return true;
 }
 function muat(){
  if(loading)return loading;
  loading=(typeof fetch==='function'?fetch('./assets/music/manifest.json',{cache:'no-cache'}):Promise.reject())
   .then(r=>{if(!r.ok)throw Error('HTTP '+r.status);return r.json()})
   .then(m=>{
    tracks=(m&&Array.isArray(m.tracks)?m.tracks:[]).filter(t=>t&&typeof t.file==='string'&&SAH.test(t.file))
     .map(t=>({file:t.file,title:String(t.title||t.file).slice(0,120),credit:t.credit?String(t.credit).slice(0,160):''}));
    if(i>=tracks.length)i=0;
    return pasang();
   })
   .catch(()=>false);
  return loading;
 }
 if(document.readyState==='complete')setTimeout(muat,0);
 else addEventListener('load',muat,{once:true});

 return{
  muat,
  toggle,
  berikut,
  get on(){return on},
  get siap(){return !!au},
  get tracks(){return tracks.slice()},
  get judul(){return tracks[i]?tracks[i].title:''}
 };
})();
