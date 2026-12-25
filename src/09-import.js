/* Impor permainan dari akun Lichess atau Chess.com.
Mengambil game terbaru lewat API publik langsung dari browser (tanpa server
perantara), menampilkan daftar singkat, lalu memuat PGN pilihan ke kolom utama
dan langsung menjalankan review seperti PGN yang ditempel manual.

Catatan jujur soal Chess.com: API publiknya kadang tidak mengirim header CORS,
sehingga browser boleh memblokir jawabannya. Kalau itu terjadi, tampilkan jalan
mundur: buka halaman arsip pemain dan tempel PGN-nya. Tidak ada permintaan yang
dilewatkan proxy pihak ketiga — data tetap antara browser dan sumbernya. */

'use strict';
const Importer=(()=>{
const N=10,MAXMS=15000;
const esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const tag=(text,name)=>{const m=String(text||'').match(new RegExp('\\['+name+' "([^"]*)"\\]'));return m?m[1]:''};
const cleanDate=s=>{const t=String(s||'').replace(/\?/g,'');return /^\d{4}\.\d{2}\.\d{2}$/.test(t)?t.replace(/\./g,'-'):''};
const SITES={
 lichess:{label:'Lichess',
  valid:/^[a-zA-Z0-9_-]{2,30}$/,
  url:u=>`https://lichess.org/api/games/user/${encodeURIComponent(u)}?max=${N}&tags=true&clocks=false&evals=false&opening=true`,
  archive:u=>`https://lichess.org/@/${encodeURIComponent(u)}/all`},
 chesscom:{label:'Chess.com',
  valid:/^[a-zA-Z0-9_.-]{3,25}$/,
  base:u=>`https://api.chess.com/pub/player/${encodeURIComponent(u.toLowerCase())}`,
  archive:u=>`https://www.chess.com/games/archive/${encodeURIComponent(u)}`}
};
function impFail(code,msg){const e=new Error(msg||code);e.code=code;return e}
async function json(url,signal){
 const r=await fetch(url,{signal,headers:{Accept:'application/json'}});
 if(r.status===404)throw impFail('not-found');
 if(r.status===429)throw impFail('rate');
 if(!r.ok)throw impFail('http','HTTP '+r.status);
 return r.json();
}

/* PGN teks dari Lichess: beberapa permainan dipisah baris kosong. */
function parseLichess(text){
 return String(text||'').trim().split(/\n\s*\n(?=\[)/).filter(b=>/\[Event /.test(b)).map(p=>{
  const site=tag(p,'Site');
  return {pgn:p.trim(),white:tag(p,'White')||'Putih',black:tag(p,'Black')||'Hitam',
   result:tag(p,'Result')||'*',date:cleanDate(tag(p,'Date')),eco:tag(p,'ECO'),
   opening:tag(p,'Opening'),tc:tag(p,'TimeControl'),
   url:/^https:\/\/lichess\.org\/[A-Za-z0-9]{8}$/.test(site)?site:''};
 }).filter(g=>g.pgn);
}

/* Satu arsip bulanan Chess.com: {games:[{pgn,white:{...},black:{...},...}]} */
function parseChessCom(obj){
 const games=(obj&&obj.games)||[];
 return games.filter(g=>g&&g.pgn&&(!g.rules||g.rules==='chess')).map(g=>{
  const w=g.white||{},b=g.black||{};
  const result=w.result==='win'&&b.result==='win'?'1/2-1/2':w.result==='win'?'1-0':b.result==='win'?'0-1':'1/2-1/2';
  const slug=String(tag(g.pgn,'ECOUrl')).split('/').filter(Boolean).pop()||'';
  const url=String(g.url||'');
  return {pgn:g.pgn,white:w.username||'Putih',black:b.username||'Hitam',result,
   date:g.end_time?new Date(g.end_time*1000).toISOString().slice(0,10):cleanDate(tag(g.pgn,'Date')),
   eco:tag(g.pgn,'ECO'),opening:slug?slug.replace(/-/g,' '):tag(g.pgn,'Opening'),
   tc:g.time_class||'',
   ts:Number(g.end_time)||0,   /* urutan pasti, tidak bergantung urutan larik API */
   url:/^https:\/\/www\.chess\.com\/game\/\d+$/.test(url)?url:''};
 });
}

/* Ambil permainan terbaru. Melempar Error berkode: not-found, rate, http, net. */
async function load(site,user,signal){
 if(site==='lichess'){
  const r=await fetch(SITES.lichess.url(user),{signal,headers:{Accept:'application/x-chess-pgn'}});
  if(r.status===404)throw impFail('not-found');
  if(r.status===429)throw impFail('rate');
  if(!r.ok)throw impFail('http','HTTP '+r.status);
  return parseLichess(await r.text()).slice(0,N);
 }
 const base=SITES.chesscom.base(user);
 const arch=await json(base+'/games/archives',signal);
 const months=((arch&&arch.archives)||[]).slice(-3).reverse();
 let all=[];
 for(const m of months){
  if(all.length>=N)break;
  try{all=all.concat(parseChessCom(await json(m,signal)))}
  catch(e){if(!all.length)throw e;break}
 }
 /* Gabungan arsip = bulan terbaru dulu, isi tiap bulan lama->baru. Dulu dipotong
    slice(-N).reverse(): bila bulan terbaru belum memenuhi N, potongan jatuh di
    bulan LAMA sehingga permainan terbaru hilang. Urutkan waktu selesai, dulu. */
 all.sort((a,b)=>(b.ts||0)-(a.ts||0));
 return all.slice(0,N);
}

/* ---------- lapisan tampilan ---------- */
let site='lichess',games=[],busy=false;
const CACHE_MS=60000,cache=new Map(); /* cegah klik berulang menembak API lagi */
const el=id=>document.getElementById(id);
function say(text,kind,link){
 const m=el('importMsg');if(!m)return;
 m.className='impMsg'+(kind?' '+kind:'');
 m.textContent=text||'';
 if(link){/* tautan dibuat lewat DOM, bukan innerHTML, agar aman */}
 if(link){
  m.appendChild(document.createTextNode(' '));
  const a=document.createElement('a');
  a.href=link.href;a.textContent=link.label;a.className='impLink';
  a.target='_blank';a.rel='noopener';
  m.appendChild(a);
 }
}
function hint(s){
 if(s==='lichess')return 'Lichess mengirim header CORS, jadi impor biasanya langsung jalan.';
 return 'Chess.com kadang memblokir akses dari browser. Kalau gagal, unduh PGN di halaman arsip lalu tempel di kolom atas.';
}
function impRender(list){
 const box=el('importList');
 if(!box)return;
 if(!list.length){box.innerHTML='';say('Belum ada permainan publik untuk akun ini.','warn');return}
 games=list;
 box.innerHTML=list.map((g,i)=>`<div class="impItem"><button type="button" class="impGame" data-k="${i}"><span class="impNames">${esc(g.white)} <i>vs</i> ${esc(g.black)}</span><small class="impMeta">${esc(g.result)} · ${esc(g.date||'—')}${g.opening||g.eco?' · '+esc(g.opening||g.eco):''}${g.tc?' · '+esc(g.tc):''}</small></button>${g.url?`<a class="impOpen" href="${esc(g.url)}" target="_blank" rel="noopener" aria-label="Buka permainan di ${SITES[site].label}">${icon('external')}</a>`:''}</div>`).join('');
 say(list.length+' permainan terbaru dari '+SITES[site].label+'. Pilih satu untuk dianalisis.','ok');
}
async function fetchGames(){
 if(busy)return;
 const input=el('importUser'),go=el('importGo'),name=String(input&&input.value||'').trim();
 if(!name){say('Tulis username dulu.','warn');if(input)input.focus();return}
 if(!SITES[site].valid.test(name)){say('Username tidak valid. Contoh: DrNykterstein atau hikaru.','warn');if(input)input.focus();return}
 const key=site+':'+name.toLowerCase(),hit=cache.get(key);
 if(hit&&Date.now()-hit.at<CACHE_MS){
  impRender(hit.games);
  say(hit.games.length+' permainan dari '+SITES[site].label+' (sudah diambil sebentar lalu, tanpa permintaan baru).','ok');
  return;
 }
 busy=true;if(go){go.disabled=true;go.setAttribute('aria-busy','true')}
 if(el('importList'))el('importList').innerHTML='';
 say('Mengambil permainan dari '+SITES[site].label+'…');
 const ctrl=typeof AbortController==='function'?new AbortController():null;
 const timer=ctrl?setTimeout(()=>ctrl.abort(),MAXMS):null;
 try{
  const list=await load(site,name,ctrl?ctrl.signal:undefined);
  cache.set(key,{at:Date.now(),games:list});
  impRender(list);
 }catch(e){
  const code=e&&e.code;
  if(code==='not-found')say('Username “'+name+'” tidak ditemukan di '+SITES[site].label+'.','error');
  else if(code==='rate')say(SITES[site].label+' sedang membatasi permintaan. Coba lagi sekitar satu menit.','error');
  else if(code==='http')say('Server '+SITES[site].label+' menolak permintaan ('+e.message+').','error');
  else if(e&&e.name==='AbortError')say('Permintaan terlalu lama. Periksa koneksi lalu coba lagi.','error');
  else if(site==='chesscom')say('Tidak bisa menghubungi Chess.com dari browser (biasanya karena CORS). Unduh PGN di halaman arsip akun Anda, lalu tempel di kolom atas.','error',{href:SITES.chesscom.archive(name),label:'Buka halaman arsip Chess.com'});
  else say('Tidak bisa menghubungi Lichess dari browser. Periksa koneksi, lalu coba lagi atau tempel PGN manual.','error',{href:SITES.lichess.archive(name),label:'Buka permainan di Lichess'});
 }finally{
  if(timer)clearTimeout(timer);
  busy=false;if(go){go.disabled=false;go.removeAttribute('aria-busy')}
 }
}
function pick(i){
 if(busy)return;
 const g=games[i];
 if(!g)return;
 if(worker){say('Tunggu review yang sedang berjalan selesai dulu, lalu pilih permainan ini.','warn');return}
 const area=el('pgn');
 if(area){area.value=g.pgn;area.dispatchEvent(new Event('input'))}
 say('Memuat '+g.white+' vs '+g.black+' — review dimulai.','ok');
 const go=el('submit');
 if(go&&!go.disabled)go.click();
}
function setSite(next){
 if(!SITES[next]||next===site)return;
 site=next;games=[];
 document.querySelectorAll('#importSite button').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.site===next)));
 if(el('importList'))el('importList').innerHTML='';
 say(hint(next));
 const input=el('importUser');
 if(input){input.placeholder=next==='lichess'?'Username Lichess':'Username Chess.com'}
}
function wire(){
 const bar=el('importSite'),go=el('importGo'),input=el('importUser'),list=el('importList');
 if(!bar||!go||!input||!list)return;
 bar.addEventListener('click',e=>{const b=e.target.closest('[data-site]');if(b)setSite(b.dataset.site)});
 go.addEventListener('click',fetchGames);
 input.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();fetchGames()}});
 list.addEventListener('click',e=>{const b=e.target.closest('.impGame');if(b)pick(+b.dataset.k)});
 say(hint(site));
}
return {parseLichess,parseChessCom,load,wire,fetchGames,pick,setSite,get site(){return site},get games(){return games}};
})();
window.Importer=Importer; /* const tidak menjadi properti window, jadi ditautkan eksplisit */
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',()=>Importer.wire());
else Importer.wire();
