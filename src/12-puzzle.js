/* Mode puzzle: latihan taktik dari basis data puzzle Lichess.
   Datanya CC0 (database.lichess.org), diolah jadi puzzles.csv lima kolom:
   PuzzleId,FEN,Moves,Rating,Themes. FEN adalah posisi SEBELUM langkah lawan,
   jadi langkah pertama di Moves dimainkan otomatis, lalu Anda menyelesaikan
   sisanya bergantian dengan lawan — sama seperti di lichess.org/training.

   Di mode ini tidak ada coach: hanya papan, petunjuk, dan hasil. Setelah puzzle
   selesai (atau jawabannya ditampilkan), seluruh langkahnya bisa dibuka di papan
   analisis biasa lewat PGN kecil dengan header FEN, supaya Stockfish dan Maou
   bekerja seperti review game pada umumnya. */

'use strict';
const Puzzle=(()=>{
const BANK='./puzzles.csv';
const DAILY='https://lichess.org/api/puzzle/daily';
const KEY='caturlab.puzzle';
const START_RATING=1200;

/* nama tema dalam bahasa Indonesia; tema lain ditampilkan apa adanya */
const THEME={
 mateIn1:'Skakmat 1 langkah',mateIn2:'Skakmat 2 langkah',mateIn3:'Skakmat 3 langkah',mateIn4:'Skakmat 4 langkah',mateIn5:'Skakmat 5 langkah',
 mate:'Skakmat',backRankMate:'Skakmat baris belakang',smotheredMate:'Skakmat tercekik',arabianMate:'Skakmat arab',
 bodenMate:'Skakmat boden',doubleBishopMate:'Skakmat dua gajah',hookMate:'Skakmat kait',anastasiaMate:'Skakmat anastasia',
 dovetailMate:'Skakmat ekor burung',grecoMate:'Skakmat greco',morphysMate:'Skakmat morphy',pillsburysMate:'Skakmat pillsbury',
 damianosMate:'Skakmat damiano',blackburneMate:'Skakmat blackburne',
 fork:'Serangan ganda',pin:'Ikat',skewer:'Tembus',discoveredAttack:'Serangan terbuka',doubleCheck:'Skak ganda',
 sacrifice:'Korban',deflection:'Alihkan',attraction:'Tarik',clearance:'Bersihkan jalur',interference:'Halangi jalur',
 intermezzo:'Langkah antara',xRayAttack:'Serangan sinar x',zugzwang:'Zugzwang',quietMove:'Langkah tenang',
 defensiveMove:'Langkah bertahan',capturingDefender:'Tangkap penjaga',hangingPiece:'Bidak longgar',
 trappedPiece:'Bidak terkunci',enPassant:'En passant',promotion:'Promosi',underPromotion:'Promosi bawah',
 advancedPawn:'Pion maju',castling:'Rokade',kingsideAttack:'Serang sayap raja',queensideAttack:'Serang sayap menteri',
 attackingF2F7:'Serang f2/f7',mateIn1short:'Skakmat cepat',crushing:'Menghancurkan',advantage:'Keunggulan',
 equality:'Seimbang',opening:'Pembukaan',middlegame:'Permainan tengah',endgame:'Akhir permainan',
 rookEndgame:'Akhir benteng',queenRookEndgame:'Akhir menteri-benteng',pawnEndgame:'Akhir pion',
 bishopEndgame:'Akhir gajah',knightEndgame:'Akhir kuda',queenEndgame:'Akhir menteri',rookVsBishop:'Benteng lawan gajah',
 oneMove:'Satu langkah',short:'Pendek',long:'Panjang',veryLong:'Sangat panjang',
 beginner:'Level pemula',master:'Level master',masterVsMaster:'Master lawan master',superGM:'Super GM',
 exposedKing:'Raja terbuka', kingsideAttack2:'Serang sayap raja'
};
const BANDS=[
 {v:'all',label:'Semua tingkat'},
 {v:'0-1000',label:'Pemula, di bawah 1000'},
 {v:'1000-1400',label:'Mudah, 1000–1400'},
 {v:'1400-1800',label:'Menengah, 1400–1800'},
 {v:'1800-2200',label:'Sulit, 1800–2200'},
 {v:'2200-9999',label:'Sangat sulit, 2200+'}
];
const themeName=t=>THEME[t]||String(t||'').replace(/([A-Z])/g,' $1').replace(/^./,c=>c.toUpperCase()).trim();

/* ---------- data ---------- */
function parseCsv(text){
 const lines=String(text||'').replace(/\r/g,'').split('\n');
 const out=[];
 for(let i=0;i<lines.length;i++){
  const line=lines[i];
  if(!line||line.charAt(0)==='#')continue;
  if(i===0&&/^PuzzleId/i.test(line))continue;
  const cols=line.split(',');
  if(cols.length<5)continue;
  const moves=cols[2].trim();
  if(!moves)continue;
  out.push({id:cols[0].trim(),fen:cols[1].trim(),moves,rating:+cols[3]||null,themes:cols[4].trim().split(/\s+/).filter(Boolean)});
 }
 return out;
}
const uciMove=(c,u)=>u?c.move({from:u.slice(0,2),to:u.slice(2,4),promotion:u[4]||undefined}):null;
function prepare(row){
 const list=String(row.moves||'').trim().split(/\s+/);
 if(list.length<2)throw Error('langkah tidak lengkap');
 const c=new Chess(row.fen);
 const setup=uciMove(c,list[0]);
 if(!setup)throw Error('langkah pembuka tidak sah');
 const line=list.slice(1);
 const check=new Chess(c.fen());
 for(const u of line)if(!uciMove(check,u))throw Error('solusi tidak sah');
 return {id:row.id,fen0:row.fen,setup:list[0],fen:c.fen(),line,turn:c.turn(),
  rating:row.rating,themes:row.themes,url:'https://lichess.org/training/'+row.id};
}
/* jawaban /api/puzzle/daily sudah berupa posisi giliran penyelesai + daftar langkah */
function fromApi(data){
 const p=data&&data.puzzle;
 if(!p||!p.fen||!Array.isArray(p.solution)||!p.solution.length)throw Error('bentuk data tidak dikenal');
 const c=new Chess(p.fen),line=p.solution.slice();
 const probe=new Chess(p.fen);
 for(const u of line)if(!uciMove(probe,u))throw Error('solusi tidak sah');
 return {id:p.id||'harian',fen0:null,setup:null,fen:c.fen(),line,turn:c.turn(),
  rating:p.rating||null,themes:p.themes||[],url:p.id?'https://lichess.org/training/'+p.id:'https://lichess.org/training'};
}
function buildPgn(p){
 const start=p.fen0||p.fen;
 const c=new Chess(start);
 const list=p.fen0&&p.setup?[p.setup].concat(p.line):p.line.slice();
 let num=+String(start).split(' ')[5]||1,turn=String(start).split(' ')[1]||'w',parts=[],any=false;
 for(const u of list){
  const m=uciMove(c,u);
  if(!m)break;
  if(m.color==='w')parts.push(num+'.');
  else if(!any)parts.push(num+'...');
  parts.push(m.san);
  if(m.color==='b')num++;
  any=true;
 }
 const solver=p.turn==='w'?'Putih':'Hitam';
 const head=[
  '[Event "Puzzle Lichess '+p.id+'"]',
  '[Site "'+p.url+'"]',
  '[Date "????.??.??"]',
  '[Round "-"]',
  '[White "'+(solver==='Putih'?'Anda (puzzle)':'Lichess')+'"]',
  '[Black "'+(solver==='Hitam'?'Anda (puzzle)':'Lichess')+'"]',
  '[Result "*"]',
  '[SetUp "1"]',
  '[FEN "'+start+'"]'
 ].join('\n');
 return head+'\n\n'+parts.join(' ')+' *\n';
}

/* ---------- keadaan ---------- */
const load=()=>{try{return JSON.parse(localStorage.getItem(KEY))||{}}catch(e){return{}}};
const save=s=>{try{localStorage.setItem(KEY,JSON.stringify(s))}catch(e){}};
let stats=Object.assign({rating:START_RATING,solved:0,tried:0,streak:0,best:0},load());
let bank=null,pending=null,pool=[],at=-1,cur=null,timer=null,flippedP=false,busy=false;
let sel='',hintSq=null,hintTo=null,promo=null,userColor='w';
let pzFx=null;   /* FEN terakhir yang digambar, untuk animasi langkah */

const board=()=>$('pzBoard');
const pzSay=(html)=>{const el=$('pzMsg');if(el)el.innerHTML=html||''};
function setTitle(){
 $('pzTitle').textContent=cur?'Puzzle '+cur.p.id:'Puzzle';
 $('pzRating').textContent=cur?(cur.p.rating?'Rating '+cur.p.rating+' · ':'')+cur.p.themes.slice(0,2).map(themeName).join(' · '):'';
 $('pzStep').textContent=cur?('Langkah '+Math.min(Math.floor(cur.step/2)+1,Math.ceil(cur.p.line.length/2))+' dari '+Math.ceil(cur.p.line.length/2)):'';
 $('pzWho').textContent=cur?(userColor==='w'?'Anda memainkan Putih':'Anda memainkan Hitam'):'';
 $('pzTurn').innerHTML=cur?`<span class="turnDot" style="background:${cur.chess.turn()==='w'?'white':'#243634'}"></span>${sideName(cur.chess.turn())} melangkah`:'Pilih puzzle dulu';
}
function paintTrack(){
 const el=$('pzTrack');
 if(!el)return;
 el.style.width=cur?Math.round(100*cur.step/cur.p.line.length)+'%':'0%';
}
function paintBoard(){
 if(!cur){board().innerHTML='';return}
 const chess=cur.chess,last=cur.lastMove,check=chess.in_check(),turn=chess.turn();
 let html='';
 for(let j=0;j<64;j++){
  const key=coord(flippedP?63-j:j),piece=chess.get(key),file=j%8,rank=Math.floor(j/8);
  const cls=['sq'];
  if((file+rank)%2)cls.push('darkSquare');
  if(last&&(last.from===key||last.to===key))cls.push('last');
  if(check&&piece&&piece.type==='k'&&piece.color===turn)cls.push('check');
  if(sel===key)cls.push('selected');
  if(hintSq===key||hintTo===key)cls.push('clue');
  html+=`<button type="button" data-square="${key}" class="${cls.join(' ')}" aria-pressed="${sel===key}" ${cur.done?'disabled':''}>`
   +(piece?`<img draggable="false" alt="" src="${pieceUrl(piece.color,piece.type)}">`:'')
   +(file===0?`<span>${key[1]}</span>`:'')+(rank===7?`<em>${key[0]}</em>`:'')+'</button>';
 }
 const isiSebelum=board().children.length;
 board().innerHTML=html;
 /* Bidak berjalan ke petak tujuan bila posisinya benar-benar berubah — berlaku
    untuk langkah pemain maupun balasan lawan (cur.lastMove diperbarui keduanya). */
 const fenBaru=chess.fen();
 if(pzFx&&pzFx!==fenBaru&&last)animasiPindah(board(),last.from,last.to,undefined,last.piece==='n');
 pzFx=fenBaru;
 /* kilat petak, serpihan tangkapan, goyang raja, dan bidak masuk di papan puzzle */
 if(typeof PapanGerak!=='undefined')PapanGerak.sesudah(board(),{isi:isiSebelum,langkah:last,catur:chess});
 paintPromo();
}
function paintPromo(){
 const box=$('pzPromo');
 if(!box)return;
 if(!promo){box.hidden=true;box.replaceChildren();return}
 box.hidden=false;
 box.replaceChildren();
 const label=document.createElement('span');
 label.textContent='Pilih bidak promosi:';
 box.append(label);
 for(const t of ['q','r','b','n']){
  const b=document.createElement('button');
  b.type='button';
  b.dataset.piece=t;
  b.title=names[t];
  b.innerHTML=`<img alt="${names[t]}" src="${pieceUrl(userColor,t)}">`;
  b.onclick=()=>{
   const target=promo;promo=null;
   attempt(target.from,target.to,t,true);
  };
  box.append(b);
 }
 const cancel=document.createElement('button');
 cancel.type='button';
 cancel.className='link';
 cancel.textContent='Batal';
 cancel.onclick=()=>{promo=null;sel='';paintBoard()};
 box.append(cancel);
}

/* ---------- langkah ---------- */
function reset(keep){
 cur.chess=new Chess(cur.p.fen);
 cur.step=0;cur.lastMove=null;sel='';promo=null;hintSq=null;hintTo=null;
 if(!keep){cur.tries=0;cur.hints=0;cur.done=false;cur.shown=false;cur.correct=false}
}
function attempt(from,to,piece,quiet){
 if(!cur||cur.done||busy)return;
 const probe=new Chess(cur.chess.fen());
 const mv=probe.move({from,to,promotion:piece||undefined});
 if(!mv){pzSay('Langkah itu tidak sah untuk bidak tersebut.');return}
 const u=mv.from+mv.to+(mv.promotion||'');
 const expect=cur.p.line[cur.step]||'';
 const last=cur.step===cur.p.line.length-1;
 const mate=probe.in_checkmate();
 if(u!==expect&&!(last&&mate)){
  cur.tries++;
  reset(true);
  Sound.play('wrong');
  const piece2=names[mv.piece]||'bidak';
  pzSay(`<strong>Bukan langkah itu.</strong> ${piece2[0].toUpperCase()+piece2.slice(1)} ke ${mv.to} bukan jawaban puzzle ini. Papan dikembalikan ke posisi awal.`);
  if(cur.tries>=2)hintSq=expect.slice(0,2);
  pzRender();
  return;
 }
 cur.chess.move({from,to,promotion:piece||undefined});
 cur.step++;
 cur.lastMove={from,to};
 sel='';hintSq=null;hintTo=null;
 Sound.play(plySound(mv));
 if(!quiet)pzSay('');
 pzRender();
 if(cur.step>=cur.p.line.length){pzFinish(true);return}
 reply();
}
function reply(){
 if(!cur||cur.step>=cur.p.line.length)return;
 busy=true;
 clearTimeout(timer);
 timer=setTimeout(()=>{
  busy=false;
  if(!cur||cur.done)return;
  const u=cur.p.line[cur.step];
  const mv=uciMove(cur.chess,u);
  if(!mv){pzFinish(false);return}
  cur.step++;
  cur.lastMove={from:mv.from,to:mv.to};
  Sound.play(plySound(mv));
  pzRender();
  if(cur.step>=cur.p.line.length)pzFinish(true);
 },260);
}
function plySound(mv){return mv.san.includes('#')?'mate':mv.san.includes('+')?'check':mv.captured?'capture':'move'}

/* ---------- hasil ---------- */
function pzFinish(solved){
 clearTimeout(timer);busy=false;
 cur.done=true;cur.correct=!!solved;
 stats.tried++;
 if(solved){
  stats.solved++;
  stats.streak++;
  stats.best=Math.max(stats.best||0,stats.streak);
  const exp=1/(1+Math.pow(10,((cur.p.rating||1500)-stats.rating)/400));
  stats.rating=Math.round(stats.rating+32*(1-exp));
  Sound.play('correct');
 }else{
  stats.streak=0;
  const exp=1/(1+Math.pow(10,((cur.p.rating||1500)-stats.rating)/400));
  stats.rating=Math.max(400,Math.round(stats.rating-32*exp));
  Sound.play('wrong');
 }
 save(stats);
 paintStats();
 pzRender();
 const card=$('pzDone');
 card.hidden=false;
 const perfect=solved&&cur.tries===0&&cur.hints===0;
 if(typeof Gerak!=='undefined'&&Gerak.masuk)Gerak.masuk(card);
 $('pzDoneTitle').textContent=solved?(perfect?'Sempurna!':'Berhasil!'):'Jawaban ditampilkan';
 $('pzDoneMeta').innerHTML=`Rating puzzle <b>${cur.p.rating||'—'}</b> · ${cur.p.themes.map(themeName).join(', ')||'tanpa tema'}`
  +`<br><span class="muted">${cur.tries?cur.tries+' percobaan salah · ':'tanpa salah · '}${cur.hints} petunjuk · `
  +`rating latihan Anda sekarang ${stats.rating}</span>`;
 $('pzHintBtn').disabled=true;
 $('pzAnswer').disabled=true;
 $('pzSkip').hidden=true;
 /* percikan kecil di judul kartu hasil; hiasan, dilewati bila kurangi gerak */
 if(solved&&typeof Gerak!=='undefined'&&Gerak.percikan)Gerak.percikan($('pzDoneTitle'),perfect?16:10);
}
function paintStats(){
 const el=$('pzStats');
 if(!el)return;
 el.innerHTML=[['Rating latihan',stats.rating],['Terselesaikan',stats.solved],['Rentetan',stats.streak+'×'],['Rekor rentetan',stats.best+'×']]
  .map(([k,v])=>`<div><strong>${v}</strong>${k}</div>`).join('');
}

/* ---------- render ---------- */
function pzRender(){
 setTitle();
 paintBoard();
 paintTrack();
}

/* ---------- mulai ---------- */
function band(row){
 const v=$('pzBand').value;
 if(!v||v==='all')return true;
 const [a,b]=v.split('-').map(Number);
 return (row.rating||0)>=a&&(row.rating||0)<b;
}
function themed(row){
 const v=$('pzTheme').value;
 return !v||v==='all'||row.themes.indexOf(v)>=0;
}
async function start(fromDaily){
 if(busy)return;
 clearTimeout(timer);
 pzSay('');
 $('pzPromo').hidden=true;
 let p=null;
 if(fromDaily){
  pzSay('Mengambil puzzle harian dari lichess.org…');
  try{
   const r=await fetch(DAILY,{headers:{Accept:'application/json'}});
   if(!r.ok)throw Error('HTTP '+r.status);
   p=fromApi(await r.json());
  }catch(e){
   pzSay('<strong>Puzzle harian tidak bisa diambil.</strong> Butuh koneksi ke lichess.org. Puzzle dari basis data lokal tetap bisa dimainkan.');
   return;
  }
 }else{
  try{await ensureBank()}catch(e){pzSay('<strong>'+e.message+'</strong>');return}
  const rows=bank.filter(r=>themed(r)&&band(r));
  if(!rows.length){pzSay('Tidak ada puzzle untuk pilihan itu. Coba tema atau tingkat lain.');return}
  pool=shuffle(rows);
  at=0;
  p=safePrepare(pool[0]);
  if(!p){pzSay('Puzzle pertama tidak bisa dibaca. Coba mulai lagi.');return}
 }
 if(fromDaily){pool=[];at=-1}
 loadPuzzle(p);
}
function safePrepare(row){
 try{return prepare(row)}catch(e){return null}
}
function loadPuzzle(p){
 cur={p,chess:new Chess(p.fen),step:0,lastMove:null,tries:0,hints:0,done:false,shown:false,correct:false};
 userColor=p.turn;
 flippedP=userColor==='b';
 sel='';promo=null;hintSq=null;hintTo=null;busy=false;
 $('pzDone').hidden=true;
 $('pzHintBtn').disabled=false;
 $('pzHintBtn').innerHTML=icon('wand')+' Petunjuk';
 $('pzAnswer').disabled=false;
 $('pzSkip').hidden=false;
 pzSay(p.rating?`Puzzle ${p.rating} · ${p.themes.slice(0,3).map(themeName).join(' · ')}`:'Puzzle siap.');
 pzRender();
}
function pzNextPuzzle(){
 clearTimeout(timer);busy=false;
 if(!pool.length){start(false);return}
 at=(at+1)%pool.length;
 for(let i=0;i<pool.length;i++){
  const p=safePrepare(pool[(at+i)%pool.length]);
  if(p){at=(at+i)%pool.length;loadPuzzle(p);return}
 }
 pzSay('Tidak ada puzzle yang bisa dibaca dari pilihan ini.');
}
function shuffle(list){
 const a=list.slice();
 for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));const t=a[i];a[i]=a[j];a[j]=t}
 return a;
}
async function ensureBank(){
 if(bank)return bank;
 if(pending)return pending;
 pending=(async()=>{
  let text=null,why='';
  for(const opt of [{},{cache:'no-store'}]){
   try{
    const r=await fetch(BANK,opt);
    if(!r.ok)throw Error('HTTP '+r.status);
    text=await r.text();
    break;
   }catch(e){why=e&&e.message?e.message:'jaringan gagal'}
  }
  if(text===null){
   const bankEl=$('pzBank');
   if(bankEl)bankEl.textContent='basis data gagal dimuat';
   throw Error('Basis data puzzle gagal dimuat ('+why+'). Pastikan puzzles.csv ikut terunggah dan halaman dibuka lewat HTTP(S).');
  }
  const rows=parseCsv(text);
  if(!rows.length)throw Error('puzzles.csv kosong atau rusak.');
  bank=rows;
  fillThemes(rows);
  $('pzBank').textContent=rows.length.toLocaleString('id-ID')+' puzzle · Lichess CC0';
  return bank;
 })().catch(e=>{pending=null;throw e});
 return pending;
}
function fillThemes(rows){
 const selEl=$('pzTheme');
 if(!selEl||selEl.options.length>1)return;
 const count={};
 rows.forEach(r=>r.themes.forEach(t=>{count[t]=(count[t]||0)+1}));
 const names=Object.keys(count).sort((a,b)=>count[b]-count[a]||a.localeCompare(b));
 for(const t of names){
  const o=document.createElement('option');
  o.value=t;o.textContent=themeName(t)+' ('+count[t]+')';
  selEl.append(o);
 }
}

/* ---------- analisis ---------- */
function analyseCurrent(){
 if(!cur)return;
 const text=buildPgn(cur.p);
 close();
 const field=$('pgn');
 field.value=text;
 if(field.oninput)field.oninput();
 show('home');
 const form=$('form');
 if(form&&typeof form.onsubmit==='function')form.dispatchEvent(new Event('submit',{cancelable:true,bubbles:true}));
}

/* ---------- tampil / sembunyi ---------- */
function close(){
 clearTimeout(timer);busy=false;
 const box=$('puzzles');
 if(box)box.hidden=true;
}
function open(){
 try{if(typeof Tts!=='undefined')Tts.stop();if(typeof Live!=='undefined')Live.stop()}catch(e){}
 const box=$('puzzles');
 if(!box)return;
 $('training').hidden=true;
 for(const id of ['home','progress','result']){const el=$(id);if(el)el.hidden=true}
 box.hidden=false;
 paintStats();
 if(!cur)loadPuzzleFallback();
}
/* papan kosong dengan penjelasan singkat sebelum puzzle pertama */
function loadPuzzleFallback(){
 cur=null;
 board().innerHTML='';
 $('pzTitle').textContent='Belum ada puzzle';
 $('pzRating').textContent='';
 $('pzStep').textContent='';
 $('pzWho').textContent='';
 $('pzTurn').textContent='Pilih tema lalu mulai';
 $('pzDone').hidden=true;
}

/* ---------- pemasangan ---------- */
function pzTap(key){
 if(!key||!cur||cur.done||busy)return;
 const piece=cur.chess.get(key);
 if(sel===key){sel='';paintBoard();return}
 if(sel){
  const from=sel;
  const moving=cur.chess.get(from);
  if(piece&&piece.color===userColor){sel=key;paintBoard();return}
  if(moving&&(moving.type==='p'?key[1]===(userColor==='w'?'8':'1'):false)){
   promo={from,to:key};sel=from;paintBoard();return;
  }
  sel='';
  attempt(from,key,null);
  return;
 }
 if(piece&&piece.color===userColor){sel=key;paintBoard()}
}
/* Klik dan seret sama-sama berakhir di pzTap(); seret hanya mengisi `sel`
   lebih dulu lalu menjatuhkan bidaknya di petak tujuan. */
seretPapan(board(),{
 petak:j=>coord(flippedP?63-j:j),
 boleh:k=>{
  if(!cur||cur.done||busy)return false;
  const p=cur.chess.get(k);
  return !!(p&&p.color===userColor);
 },
 pilih:k=>{if(sel!==k){sel=k;paintBoard()}},
 jatuh:(dari,ke)=>{if(sel!==dari){sel=dari}if(ke!==dari)pzTap(ke)},
 klik:k=>pzTap(k)
});
$('pzFlip').onclick=()=>{flippedP=!flippedP;paintBoard()};
$('pzHintBtn').onclick=()=>{
 if(!cur||cur.done)return;
 const expect=cur.p.line[cur.step]||'';
 if(!expect)return;
 cur.hints++;
 if(cur.hints===1){hintSq=expect.slice(0,2);pzSay('Petunjuk 1: bidak yang harus bergerak sudah ditandai.')}
 else{hintSq=expect.slice(0,2);hintTo=expect.slice(2,4);pzSay('Petunjuk 2: petak tujuan sudah ditandai.')}
 if(cur.hints>=2){$('pzHintBtn').disabled=true;$('pzHintBtn').innerHTML=icon('wand')+' Petunjuk habis'}
 else $('pzHintBtn').innerHTML=icon('wand')+' Petunjuk '+cur.hints+'/2';
 paintBoard();
};
$('pzRetry').onclick=()=>{
 if(!cur)return;
 clearTimeout(timer);busy=false;
 reset(false);
 $('pzDone').hidden=true;
 $('pzHintBtn').disabled=false;
 $('pzHintBtn').innerHTML=icon('wand')+' Petunjuk';
 $('pzAnswer').disabled=false;
 $('pzSkip').hidden=false;
 pzSay('Puzzle diulang dari awal.');
 pzRender();
};
$('pzAnswer').onclick=()=>{
 if(!cur||cur.done)return;
 cur.shown=true;
 $('pzAnswer').disabled=true;
 pzSay('Jawaban ditampilkan langkah demi langkah.');
 playRemaining();
};
function playRemaining(){
 if(!cur)return;
 if(cur.step>=cur.p.line.length){pzFinish(false);return}
 const u=cur.p.line[cur.step];
 const mv=uciMove(cur.chess,u);
 if(!mv){pzFinish(false);return}
 cur.step++;
 cur.lastMove={from:mv.from,to:mv.to};
 Sound.play(plySound(mv));
 pzRender();
 if(cur.step>=cur.p.line.length){pzFinish(false);return}
 clearTimeout(timer);
 timer=setTimeout(playRemaining,420);
}
/* lewati tanpa membocorkan jawaban: dicatat gagal, lalu puzzle berikutnya */
function pzGiveUp(){
 if(!cur)return;
 clearTimeout(timer);busy=false;
 stats.tried++;
 stats.streak=0;
 const exp=1/(1+Math.pow(10,((cur.p.rating||1500)-stats.rating)/400));
 stats.rating=Math.max(400,Math.round(stats.rating-32*exp));
 save(stats);
 paintStats();
 pzNextPuzzle();
}
$('pzSkip').onclick=()=>pzGiveUp();
$('pzStart').onclick=()=>start(false);
$('pzDaily').onclick=()=>start(true);
$('pzNext').onclick=()=>pzNextPuzzle();
$('pzAnalyse').onclick=()=>analyseCurrent();
$('pzAgain').onclick=()=>{
 if(!cur)return;
 reset(false);
 $('pzDone').hidden=true;
 $('pzHintBtn').disabled=false;
 $('pzHintBtn').innerHTML=icon('wand')+' Petunjuk';
 $('pzAnswer').disabled=false;
 $('pzSkip').hidden=false;
 pzSay('');
 pzRender();
};
(function fillBands(){
 const el=$('pzBand');
 if(!el||el.options.length)return;
 for(const b of BANDS){const o=document.createElement('option');o.value=b.v;o.textContent=b.label;el.append(o)}
})();
/* panduan singkat: menempel setelah panduan latihan yang sudah ada */
const prevHelp=$('help').onclick;
$('help').onclick=()=>{
 prevHelp();
 const body=$('modalBody');
 if(body)body.insertAdjacentHTML('beforeend','<p><b>Puzzle.</b> Menu Puzzle berisi 9.000 puzzle taktik dari basis data Lichess (CC0). Pilih tema dan tingkat kesulitan, lalu Anda memainkan sisi penyerang; lawan menjawab sendiri. Tidak ada komentar coach di mode ini. Setelah selesai — atau setelah menekan Lihat jawaban — tombol <b>Buka papan analisis</b> memuat seluruh langkah puzzle sebagai PGN, jadi Stockfish dan Maou bekerja seperti review biasa. Tombol <b>Puzzle harian</b> mengambil puzzle hari ini langsung dari lichess.org, jadi butuh koneksi internet. Ketuk bidak lalu petak tujuan untuk melangkah.</p>');
};

paintStats();
loadPuzzleFallback();

return {
 open,close,start,next:nextPuzzle,analyse:analyseCurrent,
 get current(){return cur},
 get bank(){return bank},
 load:ensureBank,
 __test:{parseCsv,prepare,fromApi,buildPgn,stats:()=>stats}
};
})();
window.Puzzle=Puzzle;
