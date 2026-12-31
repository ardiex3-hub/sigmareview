/* Mesin komentar coach (Maou).
Membaca posisi setelah langkah, lalu memilih catatan yang benar-benar berlaku:
taktik, struktur bidak, aktivitas bidak, keselamatan raja, rencana, dan pelajaran
dari kualitas langkah itu.

Prinsipnya: catatan menyebut benda nyata di papan — bidak apa, di petak mana,
diserang siapa, berapa pion nilainya. Narasi suara ditransliterasi dulu
(bicara()), tampilan tetap ringkas. Deterministik: posisi sama, catatan sama.

API: coachNotes(ctx) -> {html, say}, CoachLib.catalog/facts/bicara. */

'use strict';
const CoachLib=(()=>{
const LIMIT=10,SHOWN=4;
const CAT={materi:'materi',bidak:'struktur bidak',ringan:'bidak ringan',benteng:'benteng',
 raja:'raja',taktik:'taktik',fase:'fase',rencana:'rencana',nilai:'penilaian',
 pelajaran:'pelajaran',teknik:'teknik',
 sekarang:'perubahan',ancaman:'ancaman',banding:'banding',peta:'peta'};
const CACHE=new Map();
const col=a=>a==='w'?'w':'b', other=a=>a==='w'?'b':'w';
const par=k=>(fileIdx(k)+rankIdx(k))%2;           /* 0 = petak terang */
const val=t=>({p:1,n:3,b:3,r:5,q:9,k:0})[t]||0;

/* ---------- pembaca posisi ---------- */
function facts(fen,me){
 const key=fen+'|'+me, hit=CACHE.get(key);
 if(hit)return hit;
 const c=new Chess(fen), op=other(me), sq={w:[],b:[]}, type={w:{},b:{}}, pawns={w:[],b:[]};
 for(const k of 'pnbrqk'){type.w[k]=[];type.b[k]=[]}
 const board=c.board();
 for(let r=0;r<8;r++)for(let f=0;f<8;f++){
  const p=board[r][f];if(!p)continue;
  const k='abcdefgh'[f]+(8-r);
  sq[p.color].push(k);type[p.color][p.type].push(k);
  if(p.type==='p')pawns[p.color].push(k);
 }
 const matOf=a=>sq[a].reduce((s,k)=>s+val(c.get(k).type),0);
 const filesOf=a=>[...new Set(pawns[a].map(fileIdx))].sort((x,y)=>x-y);
 const files={w:filesOf('w'),b:filesOf('b')};
 const doubledOf=a=>{const n={};pawns[a].forEach(k=>{const f=fileIdx(k);n[f]=(n[f]||0)+1});return Object.values(n).filter(v=>v>1).length};
 const isolatedOf=a=>{const own=new Set(files[a]);return pawns[a].filter(k=>!own.has(fileIdx(k)-1)&&!own.has(fileIdx(k)+1))};
 const passedOf=a=>pawns[a].filter(k=>isPassed(c,k,a));
 const islandsOf=a=>{const f=files[a];let n=0;for(let i=0;i<f.length;i++)if(i===0||f[i]-f[i-1]>1)n++;return n};
 const openAll=[...'abcdefgh'].map((_,i)=>i).filter(f=>!files.w.includes(f)&&!files.b.includes(f));
 const semiOf=a=>files[other(a)].filter(f=>!files[a].includes(f));
 const kingOf=a=>kingSquare(c,a);
 const castledOf=a=>{const k=kingOf(a);if(!k)return null;
  if(k==='g1'&&a==='w')return 'short';if(k==='c1'&&a==='w')return 'long';
  if(k==='g8'&&a==='b')return 'short';if(k==='c8'&&a==='b')return 'long';return null};
 const shieldOf=a=>{const k=kingOf(a),n=castledOf(a);if(!k||!n)return null;
  const f=fileIdx(k),r=rankIdx(k),dir=a==='w'?1:-1;let count=0;
  for(const df of [-1,0,1]){const nf=f+df;if(nf<0||nf>7)continue;
   for(const dr of [1,2]){const nr=r+dir*dr;if(nr<1||nr>8)continue;
    const q=c.get('abcdefgh'[nf]+nr);if(q&&q.type==='p'&&q.color===a){count++;break}}}
  return count};
 const kingFileThreat=a=>{const k=kingOf(a);if(!k)return false;const f=fileIdx(k);
  const line=[...Array(8)].map((_,x)=>'abcdefgh'[f]+(x+1));
  if(line.some(sq=>{const q=c.get(sq);return q&&q.type==='p'}))return false;
  return line.some(sq=>{const q=c.get(sq);return q&&(q.type==='r'||q.type==='q')&&q.color!==a})};
 const hangingOf=a=>{const out=[];
  for(const k of sq[a]){const p=c.get(k);if(!p||p.type==='k')continue;
   const att=attackersOf(c,k,other(a));if(!att.length)continue;
   const def=attackersOf(c,k,a);
   const cheapest=Math.min(...att.map(s=>val(c.get(s).type)));
   if(!def.length||cheapest<val(p.type))out.push(k)}
  return out};
 /* Raja juga pembela yang sah; attackersOf() tidak menghitungnya. */
 const penjaga=(at,sq,color)=>{
  const out=attackersOf(c,sq,color).slice();
  const k=kingOf(color);
  if(k&&k!==sq&&dist(k,sq)<=1)out.push(k);
  return out;
 };
 const hangingDetailOf=a=>{
  const out=[];
  for(const k of sq[a]){
   const p=c.get(k);if(!p||p.type==='k')continue;
   const att=attackersOf(c,k,other(a));if(!att.length)continue;
   const def=penjaga(c,k,a);
   const cheap=att.map(x=>({sq:x,t:c.get(x).type})).sort((x,y)=>val(x.t)-val(y.t))[0];
   const free=!def.length;
   if(!free&&val(cheap.t)>=val(p.type))continue;
   out.push({sq:k,t:p.type,att:cheap,def:def.length?{sq:def[0],t:c.get(def[0]).type}:null,free});
  }
  return out.sort((x,y)=>(y.free-x.free)||(val(y.t)-val(x.t)));
 };
 const kingLineSq=a=>{const k=kingOf(a);if(!k)return null;const fl=fileIdx(k);
  const line=[...Array(8)].map((_,x)=>'abcdefgh'[fl]+(x+1));
  if(line.some(x=>{const q=c.get(x);return q&&q.type==='p'}))return null;
  for(const x of line){const q=c.get(x);if(q&&(q.type==='r'||q.type==='q')&&q.color!==a)return x}
  return null};
 const majuDari=(a,k)=>a==='w'?8-rankIdx(k):rankIdx(k)-1;
 const badBishopOf=a=>{const bs=type[a].b;if(!bs.length)return false;
  return bs.some(b=>pawns[a].filter(p=>par(p)===par(b)).length>=4)};
 const pairBishop=a=>type[a].b.length>=2;
 const rimKnightsOf=a=>type[a].n.filter(k=>k[0]==='a'||k[0]==='h').length;
 const outpostOf=a=>{const dir=a==='w'?1:-1;
  return type[a].n.filter(k=>{const r=rankIdx(k);
   const adv=a==='w'?(r>=4&&r<=6):(r>=3&&r<=5);
   return adv&&pawnDefends(c,k,a,dir)&&!enemyPawnAttacks(c,k,a)}).length};
 const undevelopedOf=a=>{const home=a==='w'?1:8;
  return [...type[a].n,...type[a].b].filter(k=>rankIdx(k)===home).length};
 const spaceOf=a=>{const dir=a==='w';
  return pawns[a].filter(k=>dir?rankIdx(k)>=5:rankIdx(k)<=4).length};
 const heavy=a=>type[a].r.length+type[a].q.length;
 const nonPawn=matOf('w')+matOf('b')-pawns.w.length-pawns.b.length;
 const queens=type.w.q.length+type.b.q.length;
 const num=+(fen.split(' ')[5]||0), half=+(fen.split(' ')[4]||0);
 let phase='middlegame';
 if(queens===0&&nonPawn<=20)phase='endgame';
 else if(nonPawn<=14)phase='endgame';
 else if(num<=12&&queens===2)phase='opening';
 /* indera tambahan: tekanan ke raja, lubang sendiri, ancaman lawan */
 const ringOf=k=>{const o=[];for(const d of [[1,0],[-1,0],[0,1],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1]]){const n=offset(k,d[0],d[1]);if(n)o.push(n)}o.push(k);return o};
 const attackersOn=a=>{const k=kingOf(a);if(!k)return 0;const set=new Set();
  for(const sq of ringOf(k))for(const at of attackersOf(c,sq,other(a)))set.add(at);
  return set.size};
 const holesOf=a=>{const out=[],dir=a==='w'?1:-1,home=a==='w'?2:7;
  for(const p of pawns[a]){
   if(rankIdx(p)===home)continue;              /* pion di garis rumah belum membuka lubang */
   const front=offset(p,0,dir);
   if(!front||c.get(front))continue;
   if(pawnDefends(c,front,a,dir))continue;         /* masih bisa dijaga pion lain */
   if(enemyPawnAttacks(c,front,other(a)))continue; /* dikuasai pion kita */
   out.push(front)}
  return out};
 const f={
  c,op,phase,num,half,queens,fen,
  matMe:matOf(me),matOp:matOf(op),
  diff:matOf(me)-matOf(op),
  pawns,type,files,doubled:doubledOf(me),isolated:isolatedOf(me),
  passed:passedOf(me),passedOp:passedOf(op),islands:islandsOf(me),
  open:openAll,semi:semiOf(me),
  rookOpen:type[me].r.filter(k=>openAll.includes(fileIdx(k))).length,
  rookSemi:type[me].r.filter(k=>semiOf(me).includes(fileIdx(k))).length,
  bishopPair:pairBishop(me),badBishop:badBishopOf(me),
  rimKnights:rimKnightsOf(me),outposts:outpostOf(me),
  undeveloped:undevelopedOf(me),undevelopedOp:undevelopedOf(op),
  king:kingOf(me),kingOp:kingOf(op),
  castled:castledOf(me),shield:shieldOf(me),kingFileThreat:kingFileThreat(me),
  hanging:hangingOf(me),hangingOp:hangingOf(op),
  hangingInfo:hangingDetailOf(me),hangingInfoOp:hangingDetailOf(op),
  kingLineSq:kingLineSq(me),
  isolatedSq:isolatedOf(me)[0]||null,isolatedOpSq:isolatedOf(op)[0]||null,
  passedTop:passedOf(me).slice().sort((x,y)=>majuDari(me,y)-majuDari(me,x))[0]||null,
  passedOpTop:passedOf(op).slice().sort((x,y)=>majuDari(op,y)-majuDari(op,x))[0]||null,
  rookInfo:type[me].r.map(k=>({sq:k,file:'abcdefgh'[fileIdx(k)],open:openAll.includes(fileIdx(k)),semi:semiOf(me).includes(fileIdx(k))})),
  doubledSq:(()=>{const n={};for(const k of pawns[me]){const fl=fileIdx(k);n[fl]=(n[fl]||[]).concat(k)}
   const dua=Object.values(n).filter(v=>v.length>1).sort((x,y)=>y.length-x.length)[0];return dua?dua[1]:null})(),
  spaceMe:spaceOf(me),spaceOp:spaceOf(op),
  heavyMe:heavy(me),heavyOp:heavy(op),
  kingAttackers:attackersOn(me),kingAttackersOp:attackersOn(op),
  holes:holesOf(me),holesOp:holesOf(op),
  insufficient:typeof c.insufficient_material==='function'?c.insufficient_material():false,
  draw:typeof c.in_draw==='function'?c.in_draw():false,
  me,other:op
 };
 /* ancaman lawan dihitung malas: hanya saat ada catatan yang menanyakannya */
 Object.defineProperty(f,'threat',{configurable:true,enumerable:true,get(){
  if(f._th)return f._th;
  f._th={kind:null};
  try{
   const list=c.moves({verbose:true}),free=[];
   for(const mv of list){
    const san=mv.san||'';
    if(san.indexOf('#')>=0){f._th={kind:'mate',piece:mv.piece,to:mv.to};return f._th}
    if(!f._th.ck&&san.indexOf('+')>=0)f._th.ck={kind:'check',piece:mv.piece,to:mv.to};
    if(mv.flags&&mv.flags.indexOf('c')>=0){
     let open=false;
     try{const after=new Chess(fen);after.move(mv);open=!attackersOf(after,mv.to,me).length}catch(e){}
     if(open)free.push({kind:'capture',piece:mv.piece,captured:mv.captured,to:mv.to,v:val(mv.captured)});
    }
   }
   free.sort((x,y)=>y.v-x.v);
   f._th=free.length?free[0]:(f._th.ck||{kind:null});
  }catch(e){f._th={kind:null}}
  return f._th;
 }});
 /* Bidak paling pasif, supaya "bidak terburuk" menyebut bidak dan tujuannya. */
 Object.defineProperty(f,'worst',{configurable:true,enumerable:true,get(){
  if(f._w!==undefined)return f._w;
  f._w=null;
  try{
   /* Giliran ada di tangan lawan; mobilitas kita diukur dengan giliran dibalik. */
   const by={};
   const cs=new Chess(fenUntuk(fen,me));
   for(const mv of cs.moves({verbose:true}))(by[mv.from]=by[mv.from]||[]).push(mv);
   let best=null;
   for(const t of ['n','b','r','q'])for(const k of type[me][t]){
    const list=by[k]||[];
    const skor=list.length-((k[1]==='1'||k[1]==='8')?0.5:0);
    if(!best||skor<best.skor){
     const to=list.length?list.slice().sort((x,y)=>dist(x.to,'d4')-dist(y.to,'d4'))[0].to:null;
     best={t,sq:k,skor,to,langkah:list.length};
    }
   }
   f._w=best;
  }catch(e){f._w=null}
  return f._w;
 }});
 if(CACHE.size>400)CACHE.clear();
 CACHE.set(key,f);
 return f;
}

/* ---------- indera: bahasa untuk hal yang terlihat di papan ---------- */
const NAME={p:'pion',n:'kuda',b:'gajah',r:'benteng',q:'menteri',k:'raja'};
const HURUF={a:'a',b:'be',c:'ce',d:'de',e:'e',f:'ef',g:'ge',h:'ha'};
const ANGKA=['nol','satu','dua','tiga','empat','lima','enam','tujuh','delapan','sembilan'];
const angkaKata=n=>ANGKA[n]||String(n).split('').map(d=>ANGKA[+d]).join(' ');
/* Semua jalur suara lewat sini supaya "c5" dibaca "ce lima" dan "0,4"
   "nol koma empat". */
function bicara(t){
 return String(t||'')
  .replace(/\b([a-h])([1-8])\b/g,(m,f,r)=>HURUF[f]+' '+ANGKA[+r])
  .replace(/\b(\d)[.,](\d)\b/g,(m,a,b)=>ANGKA[+a]+' koma '+ANGKA[+b])
  .replace(/\b(\d+)\b/g,(m,n)=>angkaKata(+n))
  .replace(/\s+/g,' ')
  .trim();
}
const keping=t=>NAME[t]||'bidak';
const daftar=arr=>arr.length<2?(arr[0]||''):arr.slice(0,-1).join(', ')+' dan '+arr[arr.length-1];
const dist=(a,b)=>Math.max(Math.abs(fileIdx(a)-fileIdx(b)),Math.abs(rankIdx(a)-rankIdx(b)));
function zonePlain(sq){const f=fileIdx(sq);return f<=2?'di sayap menteri':f>=5?'di sayap raja':'di tengah'}
function zoneNear(sq,k){if(!k)return zonePlain(sq);return dist(sq,k)<=2?'di dekat raja Anda':zonePlain(sq)}
function classify(mv){
 if(!mv)return {};
 const san=mv.san||'',piece=mv.piece||'p';
 return {
  piece,san,
  capture:!!mv.captured,
  check:san.indexOf('+')>=0||san.indexOf('#')>=0,
  mate:san.indexOf('#')>=0,
  castle:!!(mv.flags&&/[kq]/.test(mv.flags)),
  pawn:piece==='p',
  center:['d4','e4','d5','e5','c4','c5','f4','f5'].indexOf(mv.to)>=0,
  wing:fileIdx(mv.to)<=2?'sayap menteri':fileIdx(mv.to)>=5?'sayap raja':'',
  home:(piece==='n'||piece==='b')&&(rankIdx(mv.from)===1||rankIdx(mv.from)===8)
 };
}
function themeWord(c){
 if(!c||!c.piece)return 'memperbaiki posisi';
 if(c.castle)return 'mengamankan raja';
 if(c.capture)return 'menangkap bidak';
 if(c.check)return 'memberi skak';
 if(c.home)return 'mengembangkan bidak';
 if(c.pawn&&c.center)return 'menguasai pusat';
 if(c.pawn&&c.wing)return 'maju di '+c.wing;
 if(c.center)return 'menguasai pusat';
 if(c.piece==='q')return 'mengaktifkan menteri';
 if(c.piece==='r')return 'memperbaiki menara';
 return 'memperbaiki bidak ringan';
}
/* satu kalimat penutup: keadaan papan dalam bahasa manusia */
function summarize(f){
 const bits=[];
 if(f.diff>=2)bits.push('materi unggul');
 else if(f.diff<=-2)bits.push('materi tertinggal');
 else bits.push('materi seimbang');
 if(f.passedTop)bits.push('pion bebas '+f.passedTop+' perlu dijaga');
 else if(f.passedOpTop)bits.push('pion bebas lawan di '+f.passedOpTop);
 else if(f.hangingInfo.length)bits.push(keping(f.hangingInfo[0].t)+' '+f.hangingInfo[0].sq+' tergantung');
 if(f.kingAttackers>=3)bits.push('raja '+f.king+' ditekan '+f.kingAttackers+' penyerang');
 else if(f.kingAttackersOp>=3)bits.push('raja lawan di '+f.kingOp+' terbuka');
 else if(f.castled)bits.push('raja aman');
 else if(f.phase!=='endgame')bits.push('raja belum aman');
 return bits.slice(0,3).join(' · ');
}

/* Satu catatan: judul pendek yang bisa dipahami sendiri + baris penjelas. */
function splitNote(t){
 const s=String(t||'').trim();
 if(!s)return {head:'',rest:''};
 const cap=x=>x?x.charAt(0).toUpperCase()+x.slice(1):x;
 const dot=s.indexOf('. ');
 let head=dot<0?s:s.slice(0,dot+1);
 let rest=dot<0?'':s.slice(dot+2).trim();
 /* Judul harus terbaca sekali lihat: potong sebelum 70 karakter. */
 if(head.length>70){
  /* Potong di tanda baca, bukan di tengah frasa. */
  let cut=-1,len=0;
  for(const sep of ['; ',': ',' — ']){
   const i=head.lastIndexOf(sep,68);
   if(i>cut&&i>20){cut=i;len=sep.length}
  }
  if(cut>0){
   rest=(head.slice(cut+len).trim()+' '+rest).trim();
   head=head.slice(0,cut).replace(/[;,]$/,'')+'.';
  }else{
   const sp=head.lastIndexOf(' ',68);
   if(sp>24){rest=(head.slice(sp+1).replace(/[.,;:]$/,'')+' '+rest).trim();head=head.slice(0,sp)+'.'}
  }
 }
 const d2=rest.indexOf('. ');
 return {head:cap(head),rest:cap(rest.slice(0,d2>0?d2+1:undefined))};
}

/* Langkah yang baru terjadi, dalam bahasa manusia. */
function langkahKita(ctx){
 const m=ctx&&ctx.m;
 if(!m)return '';
 return NAME[m.piece||'p']+(m.to?' ke '+m.to:'');
}

/* Kerugian sebuah langkah dalam satuan pion, kalau aplikasi punya angkanya. */
function rugi(ctx){
 const l=ctx&&ctx.m?Number(ctx.m.loss):NaN;
 if(!Number.isFinite(l)||l<20)return '';
 return ', sekitar '+(l/100).toFixed(1).replace('.',',')+' pion hilang';
}

/* ---------- pencari taktik ----------
   Semua langkah legal dicoba dan motifnya dibaca: coach MENEMUKAN taktik untuk
   kedua pihak, bukan cuma menilai langkah yang sudah terjadi. */
const TAKTIK_CACHE=new Map();
function fenUntuk(fen,warna){
 const b=fen.split(' ');
 if(b[1]===warna)return fen;
 b[1]=warna;b[3]='-';
 return b.join(' ');
}
/* Swap list sederhana: materi yang didapat penangkap pertama. Menolak
   "taktik" yang sebenarnya hanya menjual bidak. */
function untungTukar(c,sq){
 let kerja,hasil=0,giliran=0,sisi=c.turn();
 try{kerja=new Chess(c.fen())}catch(e){return 0}
 while(giliran++<6){
  const pen=attackersOf(kerja,sq,sisi).slice();
  if(!pen.length)break;
  pen.sort((a,b)=>(vals[(kerja.get(a)||{}).type]||0)-(vals[(kerja.get(b)||{}).type]||0));
  const dari=pen[0],korban=kerja.get(sq);
  hasil+=(giliran%2?1:-1)*(vals[korban?korban.type:0]||0);
  try{
   kerja.remove(sq);
   const pindah=kerja.get(dari);
   if(!pindah)break;
   kerja.remove(dari);
   kerja.put({type:pindah.type,color:pindah.color},sq);
  }catch(e){break}
  sisi=sisi==='w'?'b':'w';
  if(hasil<0&&giliran>1)break;
 }
 return hasil;
}
const LOMPAT=[[1,2],[2,1],[2,-1],[1,-2],[-1,-2],[-2,-1],[-2,1],[-1,2]];
const SINAR=[[1,1],[1,-1],[-1,1],[-1,-1],[1,0],[-1,0],[0,1],[0,-1]];
/* Berapa bidak lawan bernilai >=3 yang diserang bidak di petak itu. */
function sasaranBerat(t,sq,ty){
 let n=0;
 const cek=k=>{const q=k&&t.get(k);if(q&&q.color===t.turn()&&(vals[q.type]||0)>=3)n++};
 if(ty==='n'){for(const [x,y] of LOMPAT)cek(offset(sq,x,y));return n}
 if(ty==='p'){const d=t.turn()==='w'?1:-1;for(const x of [-1,1])cek(offset(sq,x,d));return n}
 const arah=ty==='b'?[0,1,2,3]:ty==='r'?[4,5,6,7]:[0,1,2,3,4,5,6,7];
 for(const i of arah)for(let j=1;j<8;j++){
  const k=offset(sq,SINAR[i][0]*j,SINAR[i][1]*j);
  if(!k)break;
  const q=t.get(k);
  if(q){cek(k);break}
 }
 return n;
}
/* Benteng/menteri masuk baris belakang tempat raja lawan berdiri. */
function barisBelakang(t,mv){
 if(!'rq'.includes(mv.promotion||mv.piece))return false;
 const bar=mv.color==='w'?'8':'1';
 if(mv.to[1]!==bar)return false;
 for(const f of 'abcdefgh'){
  const p=t.get(f+bar);
  if(p&&p.type==='k'&&p.color!==mv.color)return true;
 }
 return false;
}
/* Skak baris belakang baru taktik kalau raja lawan terkunci bidaknya sendiri. */
function terkunci(c,mv,raja){
 try{
  const t=new Chess(c.fen());t.move(mv);
  const kol='abcdefgh'.indexOf(raja[0]),bar=+raja[1],maju=bar===8?-1:1;
  let n=0;
  for(let d=-1;d<2;d++){
   const f=kol+d;
   if(f<0||f>7)continue;
   const p=t.get('abcdefgh'[f]+(bar+maju));
   if(p&&p.color===t.turn())n++;
  }
  return n>=2;
 }catch(e){return false}
}
function taktikCari(fen,warna){
 const kunci=fen+'|'+warna;
 if(TAKTIK_CACHE.has(kunci))return TAKTIK_CACHE.get(kunci);
 let hasil=null;
 try{
  const c=new Chess(fenUntuk(fen,warna));
  let terbaik=null;
  for(const mv of c.moves({verbose:true})){
   let t,mt={};
   try{t=new Chess(c.fen());t.move(mv)}catch(e){continue}
   /* Hanya langkah yang bisa jadi berita yang motifnya dibaca: skak, serangan
      ke dua bidak bernilai, atau masuk baris belakang. Tanpa saringan ini
      puluhan langkah diam ikut diperiksa dan panel terasa lambat. */
   if(!t.in_check()&&sasaranBerat(t,mv.to,mv.promotion||mv.piece)<2&&!barisBelakang(t,mv))continue;
   try{mt=motifs({fen:c.fen()},mv)||{}}catch(e){continue}
   if(mt.mate){terbaik={mv,jenis:'skakmat',nilai:99,obyek:[]};break}
   /* Taktik yang bidaknya langsung dimakan bukan taktik. */
   const bersih=(vals[mv.captured||'']||0)-untungTukar(t,mv.to);
   if(bersih<0)continue;
   let nilai=0,jenis=null,obyek=[];
   const tawar=(n,j,o)=>{if(n>nilai){nilai=n;jenis=j;obyek=o||[]}};
   if(mt.fork&&mt.fork.length>=2){
    const v=mt.fork.reduce((x,t)=>x+(vals[t.type]||0),0);
    /* Garpu gugur kalau sasaran yang diserang bisa memakan penyerang yang
       tidak dijaga: satu langkah itu menjawab dua ancaman sekaligus. */
    const bisa=attackersOf(t,mv.to,t.turn()).some(k=>mt.fork.some(o=>o.key===k));
    if(v>=5&&!(bisa&&!attackersOf(t,mv.to,mv.color).length))tawar(v+1,'garpu',mt.fork);
   }
   if(mt.backRank&&mt.check&&terkunci(c,mv,mt.backRank.king))tawar(6,'baris belakang',[{type:'k',key:mt.backRank.king}]);
   if(mt.doubleCheck)tawar(5.5,'skak ganda',[]);
   if(mt.pin&&mt.check)tawar(5,'skak sambil mengikat',[mt.pin]);
   if(mt.discovered&&mt.check)tawar(4.5,'skak terbuka',[]);
   if(jenis&&(!terbaik||nilai>terbaik.nilai))terbaik={mv,jenis,nilai,obyek};
  }
  hasil=terbaik&&terbaik.nilai>=4?{...terbaik,warna}:null;
 }catch(e){hasil=null}
 if(TAKTIK_CACHE.size>300)TAKTIK_CACHE.clear();
 TAKTIK_CACHE.set(kunci,hasil);
 return hasil;
}
/* Kalimat sasaran: "menteri d5 dan benteng c7". */
function sasaranTeks(t){
 if(!t||!t.obyek||!t.obyek.length)return '';
 return ' menyerang '+daftar(t.obyek.slice(0,2).map(o=>keping(o.type)+' '+o.key));
}

/* ---------- perbandingan ----------
   Berapa pion lebih baik dan ciri apa penyebabnya; dilewati tanpa Penilai. */
function banding(a,best,m){
 if(!best||!a||!a.fen||typeof Penilai==='undefined')return '';
 const hit=mv=>{
  try{
   const t=new Chess(a.fen);t.move(mv);
   const g=Penilai.fitur(t.fen());
   if(!g)return null;
   const w=Penilai.bobotEfektif(g,null);
   return {g,skor:Penilai.KODE.reduce((sum,k,j)=>sum+w[j]*g.x[k],0)};
  }catch(e){return null}
 };
 const B=hit({from:best.from,to:best.to,promotion:best.promotion});
 if(!B)return '';
 const A=(m&&m.from)?hit({from:m.from,to:m.to,promotion:m.promotion}):null;
 const selisih=A?Math.round(B.skor-A.skor)/100:0;
 const alasan=[];
 if(A){
  const wb=Penilai.bobotEfektif(B.g,null),wa=Penilai.bobotEfektif(A.g,null);
  for(const k of Penilai.KODE){
   if(k==='tempo')continue;
   const j=Penilai.KODE.indexOf(k);
   const cp=wb[j]*B.g.x[k]-wa[j]*A.g.x[k];
   if(cp>=18)alasan.push({label:Penilai.NAMA[k],cp});
  }
  alasan.sort((x,y)=>y.cp-x.cp);
 }
 const langkah=NAME[best.piece||'p']+(best.from?' dari '+best.from:'')+' ke '+(best.to||'')
  +(best.captured?' memakan '+NAME[best.captured]:'');
 const angka=selisih>=0.15?selisih.toFixed(1).replace('.',','):'';
 return 'Mesin memilih '+langkah+'.'
  +(angka?' Unggul '+angka+' pion dari langkah Anda':' Hampir setara dengan langkah Anda')
  +(alasan.length?' karena '+daftar(alasan.slice(0,2).map(o=>o.label)):'')+'.';
}

/* ---------- perpustakaan catatan ----------
   [id, kategori, bobot 1..5, syarat -> teks ('' berarti tidak berlaku)] */
const CXNOTE=[
/* materi */
['mat-level','materi',3,f=>f.phase!=='opening'&&Math.abs(f.diff)<1
 ?'Materi seimbang, dan keunggulan lahir dari bidak yang lebih sehat'+(f.worst?'; '+keping(f.worst.t)+' '+f.worst.sq+' masih pasif':'')+'.':'','balanced'],
['mat-up','materi',4,f=>f.diff>=1&&f.phase!=='opening'
 ?'Materi Anda unggul '+(f.diff>=9?'dua bidak ringan':f.diff>=3?'sebidak ringan':'satu-dua pion')+'. Tukar bidak, bukan pion, lalu menangkan dengan pion bebas.':'','ahead'],
['mat-down','materi',4,f=>f.diff<=-1&&f.phase!=='opening'
 ?'Materi tertinggal '+(f.diff<=-9?'dua bidak ringan':f.diff<=-3?'sebidak ringan':'satu-dua pion')+'. Cari kompensasi nyata: pion bebas, raja lawan terbuka, atau bidak yang terikat.':''],
['mat-queens-off','materi',3,f=>f.queens===0&&f.phase!=='opening'
 ?'Kedua menteri hilang; raja '+f.king+' kini ikut bertarung. Papan soal geometri dan raja aktif.':''],
['mat-endgame-extra','materi',4,f=>f.phase==='endgame'&&f.diff>=1
 ?'Satu pion lebih bukan kemenangan otomatis'+(f.passedTop?'; pion bebas '+f.passedTop+' jauh lebih berharga':'; pion bebas jauh lebih berharga')+'.':'','ahead'],
['mat-rook-vs-minor','materi',3,f=>f.phase!=='opening'&&f.heavyMe>f.heavyOp&&f.type[f.me].r.length>f.type[f.op].r.length
 ?'Benteng '+f.type[f.me].r[0]+' lebih kuat daripada bidak ringan lawan. Jangan buru-buru menukarnya.':''],

/* struktur bidak */
['bidak-doubled','bidak',3,f=>f.doubled>0&&f.doubledSq
 ?'Pion berganda di jalur '+f.doubledSq[0]+'. Garis sebelahnya justru jadi milik Anda.':''],
['bidak-isolated-me','bidak',4,f=>f.isolatedSq
 ?'Pion '+f.isolatedSq+' terasing: tidak ada pion di jalur sebelah yang bisa menjaganya. Jaga dengan bidak berat.':'','isolated'],
['bidak-isolated-op','bidak',3,f=>f.isolatedOpSq
 ?'Pion lawan di '+f.isolatedOpSq+' terasing. Tumpuk tekanan di petaknya.':'','isolated'],
['bidak-passed-me','bidak',4,f=>f.passedTop
 ?'Pion bebas '+f.passedTop+' tinggal '+(f.me==='w'?8-rankIdx(f.passedTop):rankIdx(f.passedTop)-1)+' petak dari promosi. Dukung dulu, baru dorong.':''],
['bidak-passed-op','bidak',4,f=>f.passedOpTop
 ?'Pion bebas lawan di '+f.passedOpTop+'. Blokir petak di depannya, lalu serang dari dua sisi.':''],
['bidak-backward','bidak',2,f=>{
  const d=f.me==='w'?1:-1;
  const sqs=f.pawns[f.me].filter(k=>{const ahead=offset(k,0,d);
   return ahead&&enemyPawnAttacks(f.c,ahead,f.me)&&!pawnDefends(f.c,k,f.me,d)});
  return sqs.length?'Pion '+sqs[0]+' tertinggal tanpa penjaga pion; petak di depannya jadi pos bidak lawan.':'';
}],
['bidak-space','bidak',3,f=>f.spaceMe-f.spaceOp>=2&&f.phase!=='endgame'
 ?'Ruang Anda lebih banyak ('+f.spaceMe+' lawan '+f.spaceOp+' pion di depan). Hindari pertukaran yang membuka papan.':''],
['bidak-space-less','bidak',3,f=>f.spaceOp-f.spaceMe>=2&&f.phase!=='endgame'
 ?'Ruang Anda lebih sempit ('+f.spaceMe+' lawan '+f.spaceOp+' pion di depan). Tukar bidak supaya papan sederhana.':''],
/* bidak ringan & benteng */
['ringan-undeveloped','ringan',4,f=>f.undeveloped>=2&&f.phase!=='endgame'
 ?'Masih '+f.undeveloped+' bidak di garis rumah. Keluarkan sebelum menyerang.':'','undeveloped'],
['ringan-bishop-pair','ringan',3,f=>f.bishopPair&&f.num>=8
 ?'Dua gajah Anda di '+daftar(f.type[f.me].b)+' menutup petak terang dan gelap sekaligus. Di papan terbuka keduanya sangat kuat.':'','bishop-pair'],
['ringan-bad-bishop','ringan',3,f=>f.badBishop&&f.num>=10
 ?'Gajah '+f.type[f.me].b[0]+' terhalang pion sendiri. Ubah formasi pion atau tukar gajah itu.':'','bishop-pair'],
['ringan-outpost','ringan',3,f=>{
  if(!f.outposts)return '';
  const k=f.type[f.me].n.filter(x=>{const r=rankIdx(x);
   return (f.me==='w'?(r>=4&&r<=6):(r>=3&&r<=5))&&pawnDefends(f.c,x,f.me,f.me==='w'?1:-1)&&!enemyPawnAttacks(f.c,x,f.me)})[0];
  return k?'Kuda '+k+' duduk di petak yang tak bisa diusir pion lawan. Jaga petak itu.':'';
}],
['ringan-rim','ringan',2,f=>{
  if(!f.rimKnights)return '';
  const k=f.type[f.me].n.filter(x=>x[0]==='a'||x[0]==='h')[0];
  return 'Kuda '+k+' di tepi papan hanya punya sedikit petak. Pindahkan ke tengah.';
}],
['ringan-hanging-me','ringan',5,f=>{
  const h=f.hangingInfo[0];
  if(!h)return '';
  return keping(h.t)+' '+h.sq+(h.free?' tidak dijaga siapa pun dan diserang '+keping(h.att.t)+' '+h.att.sq
   :' hanya dijaga '+keping(h.def.t)+' '+h.def.sq+', sedangkan '+keping(h.att.t)+' '+h.att.sq+' lebih murah')
   +'. Selamatkan atau balas lebih besar.';
}],
['ringan-hanging-op','ringan',4,f=>{
  const h=f.hangingInfoOp[0];
  if(!h)return '';
  return keping(h.t)+' lawan di '+h.sq+(h.free?' tidak dijaga siapa pun':' hanya dijaga '+keping(h.def.t)+' '+h.def.sq)
   +'. Periksa '+keping(h.att.t)+' bisa memakannya aman.';
}],
['benteng-open','benteng',4,f=>{
  const r=f.rookInfo.filter(o=>o.open)[0];
  return r?'Benteng '+r.sq+' memegang jalur '+r.file+' yang kosong dari pion kedua pihak. Itu jalur masuk.':'';
},'open-file'],
['benteng-semi','benteng',3,f=>{
  const r=f.rookInfo.filter(o=>o.semi)[0];
  return r?'Benteng '+r.sq+' di jalur '+r.file+' setengah terbuka: hanya pion lawan yang menghalangi.':'';
}],
['benteng-behind-passer','benteng',3,f=>f.passed.some(k=>f.type[f.me].r.some(r=>fileIdx(r)===fileIdx(k)&&(f.me==='w'?rankIdx(r)<rankIdx(k):rankIdx(r)>rankIdx(k))))
 ?'Menara di belakang pion bebas '+f.passedTop+' itu penempatan klasik; pion bisa melaju dengan aman.':''],
['benteng-vs-king','benteng',2,f=>f.heavyMe>=2&&f.heavyOp===0&&f.phase==='endgame'
 ?'Lawan tanpa bidak berat. Benteng '+f.type[f.me].r[0]+' bisa memotong jalur raja '+f.kingOp+' dengan sabar.':'' ],

/* raja */
['raja-center','raja',5,f=>f.phase!=='endgame'&&!f.castled&&f.num>=10&&f.king
 ?'Raja masih di '+f.king+'. Rokade sebelum membuka garis di tengah.':''],
['raja-castled','raja',3,f=>!!f.castled
 ?'Raja sudah rokade ke '+f.king+' dengan '+f.shield+' pion perisai. Jangan menggerakkan pion di depannya tanpa alasan.':'','castle'],
['raja-shield-broken','raja',4,f=>f.castled&&f.shield!==null&&f.shield<2&&f.king
 ?'Perisai pion raja '+f.king+' tinggal '+f.shield+' pion. Tutup sebelum lawan menumpuk penyerang.':''],
['raja-line','raja',5,f=>f.kingLineSq
 ?'Benteng atau menteri lawan di '+f.kingLineSq+' mengarah ke raja '+f.king+' lewat jalur tanpa pion. Tutup atau tukar penyerangnya.':''],
['raja-endgame','raja',4,f=>f.phase==='endgame'&&f.king&&(f.me==='w'?rankIdx(f.king)<=3:rankIdx(f.king)>=6)
 ?'Raja '+f.king+' masih di sudut. Di akhir permainan raja harus ke tengah; ia bidak penyerang, bukan penonton.':''],
['raja-rights','raja',3,f=>f.phase!=='endgame'&&!f.castled&&(f.me==='w'?/[KQ]/.test(f.fen.split(' ')[2]):/[kq]/.test(f.fen.split(' ')[2]))
 ?'Hak rokade masih ada dan raja masih di '+f.king+'. Jangan ditukar dengan tempo kecil.':'','castle'],
['raja-enemy-center','raja',4,f=>f.num>=10&&!!f.kingOp&&f.phase!=='endgame'&&!/[gc]/.test(f.kingOp[0])&&(f.other==='b'?rankIdx(f.kingOp)>=6:rankIdx(f.kingOp)<=3)
 ?'Raja lawan masih di '+f.kingOp+'. Buka garis di tengah, bukan mengejar pion di sayap.':'','king-enemy'],
['raja-opposition','raja',3,f=>f.phase==='endgame'&&!!f.king&&!!f.kingOp&&fileIdx(f.king)===fileIdx(f.kingOp)&&Math.abs(rankIdx(f.king)-rankIdx(f.kingOp))===2
 ?'Raja '+f.king+' berhadapan dengan raja lawan di '+f.kingOp+' dengan satu petak di antaranya. Yang melangkah dulu kehilangan oposisi.':''],

/* taktik: dari motif langkah */
['taktik-mate','taktik',5,(f,ctx)=>ctx.mt.mate
 ?'Raja lawan tidak punya cara legal keluar dari skak. Permainan selesai di sini.':''],
['taktik-stalemate','taktik',5,(f,ctx)=>ctx.mt.stalemate
 ?'Lawan tidak sedang skak tetapi tidak punya langkah sah. Itu pat — hasilnya remis, jadi hati-hati saat sudah unggul besar.':''],
['taktik-double-check','taktik',5,(f,ctx)=>ctx.mt.doubleCheck
 ?'Skak ganda: dua bidak menyerang raja. Skak tak bisa dihadang, raja harus jalan.':''],
['taktik-discovered','taktik',5,(f,ctx)=>ctx.mt.discovered
 ?'Skak terbuka: bidak yang bergerak membuka jalur bidak lain.':''],
['taktik-fork','taktik',5,(f,ctx)=>ctx.mt.fork
 ?'Satu bidak menyerang dua sasaran sekaligus. Itu garpu: lawan hanya bisa menyelamatkan salah satunya.':''],
['taktik-pin','taktik',4,(f,ctx)=>ctx.mt.pin
 ?'Bidak lawan terpaku: di belakangnya ada sasaran lebih berharga.':''],
['taktik-skewer','taktik',4,(f,ctx)=>ctx.mt.skewer
 ?'Tembus: sasaran depan terpaksa bergerak, yang belakang jadi korban.':''],
['taktik-backrank','taktik',5,(f,ctx)=>ctx.mt.backRank
 ?'Baris belakang raja lawan hanya dijaga raja. Itu motif skakmat yang paling sering terlewat.':''],
['taktik-battery','taktik',3,(f,ctx)=>ctx.mt.battery
 ?'Dua bidak berat sejajar menuju raja lawan. Baterai siap diluncurkan.':''],
['taktik-promo','taktik',5,(f,ctx)=>ctx.m&&ctx.m.promotion
 ?'Pion itu baru saja menjadi bidak baru: materi Anda bertambah permanen. Jangan menukarnya kembali untuk pion lawan, karena semua kerja keras tadi jadi sia-sia.':''],
['taktik-promo-near','taktik',4,(f,ctx)=>ctx.mt.breakthrough&&!(ctx.m&&ctx.m.promotion)
 ?'Pion Anda sudah cukup jauh untuk dipromosikan. Jaga jalurnya tetap bersih dari penjaga lawan.':''],
['taktik-underpromo','taktik',4,(f,ctx)=>ctx.m&&ctx.m.promotion&&ctx.m.promotion!=='q'
 ?'Promosi ke bidak ringan itu pilihan halus. Kadang itu cara menghindari pat.':''],
['taktik-outpost','taktik',3,(f,ctx)=>ctx.mt.outpost
 ?'Kuda mendarat di petak yang tidak bisa diusir pion lawan. Dari situ ia mengawasi banyak petak penting.':''],
['taktik-rook7','taktik',4,(f,ctx)=>ctx.mt.rook7
 ?'Benteng menembus baris ketujuh lawan. Di sana ia memakan pion dan mengurung raja.':''],
['taktik-openfile','taktik',3,(f,ctx)=>ctx.mt.openFile
 ?'Benteng masuk ke garis yang benar-benar kosong dari pion. Petak masuknya perlu dijaga bidak lain.':'','open-file'],
['taktik-storm','taktik',3,(f,ctx)=>ctx.mt.pawnStorm
 ?'Beberapa pion maju di sayap yang sama. Kuat kalau raja lawan ada di sana.':''],
['taktik-hand','taktik',2,(f,ctx)=>ctx.mt.fianchetto
 ?'Gajah dipasang di sayap panjang diagonal. Dari situ ia mengawasi pusat tanpa menghalangi pion.':''],
['taktik-king-home','taktik',4,(f,ctx)=>ctx.mt.kingNotCastled
 ?'Raja lawan masih di tempat awal. Selama begitu, membuka garis di tengah adalah rencana yang paling masuk akal.':'','king-enemy'],

/* fase & rencana */
['fase-opening','fase',3,f=>f.num<=10&&f.phase==='opening'
 ?'Masih pembukaan, langkah '+f.num+', dan '+f.undeveloped+' bidak ringan masih di baris rumah. Keluarkan, kuasai pusat, lalu rokade.':'','opening'],
['fase-opening-queen','fase',3,f=>f.phase==='opening'&&f.type[f.me].q.length&&rankIdx(f.type[f.me].q[0])>3
 ?'Menteri sudah di '+f.type[f.me].q[0]+' sebelum bidak ringan selesai. Lawan mengusirnya sambil berkembang.':'','opening'],
['fase-endgame','fase',3,f=>f.phase==='endgame'
 ?'Akhir permainan dengan raja di '+f.king+': raja aktif dan pion bebas yang dijaga.':'' ],
['rencana-worst','rencana',3,f=>{
  const w=f.worst;
  if(!w||f.phase!=='middlegame')return '';
  return keping(w.t)+' '+w.sq+' paling pasif: hanya '+w.langkah+' langkah'
   +(w.to?', dan '+w.to+' sudah lebih baik':', dan ia belum punya petak bagus')+'.';
}],
['rencana-simplify','rencana',3,f=>f.diff>=2&&f.phase!=='opening'
 ?'Saat unggul '+f.diff+' pion: tukar bidak, jangan pion.':''],
['rencana-defend','rencana',3,f=>f.diff<=-2&&f.phase!=='opening'
 ?'Saat tertinggal '+Math.abs(f.diff)+' pion: tukar penyerang utama, tutup garis, cari serangan balik.':''],
['teknik-won','teknik',3,f=>f.phase==='endgame'&&f.diff>=2
 ?'Menang dengan materi butuh kesabaran'+(f.passedTop?': majukan pion '+f.passedTop+', aktifkan raja '+f.king:'.: majukan pion bebas, aktifkan raja')+'.':'','ahead'],
['teknik-draw','teknik',3,f=>(f.insufficient||f.draw)
 ?'Materi tidak cukup untuk menang ('+f.pawns.w.length+' lawan '+f.pawns.b.length+' pion). Hasil paling realistis: remis.':'','draw-likely'],

/* penilaian & kejujuran mesin */
/* pelajaran dari kualitas langkah */
['les-brilliant','pelajaran',5,(f,ctx)=>ctx.lb===0
 ?langkahKita(ctx)+' adalah pengorbanan yang dibayar lunas: semua bidak ikut menyerang.':''],
['les-best','pelajaran',4,(f,ctx)=>ctx.lb===1
 ?langkahKita(ctx)+' adalah pilihan terbaik di posisi ini. Perhatikan apa lagi yang ikut didapat.':''],
['les-good','pelajaran',3,(f,ctx)=>ctx.lb===2
 ?langkahKita(ctx)+' aman, tetapi belum yang paling tajam. Naik satu tingkat: cari langkah yang sekaligus menyerang.':''],
['les-inaccurate','pelajaran',4,(f,ctx)=>ctx.lb===3
 ?langkahKita(ctx)+' kurang akurat'+rugi(ctx)+'. Biasanya urutan, bukan idenya.':''],
['les-mistake','pelajaran',5,(f,ctx)=>ctx.lb===4
 ?langkahKita(ctx)+' adalah kesalahan nyata'+rugi(ctx)+'. Periksa ancaman lawan sebelum melangkah.':''],
['les-blunder','pelajaran',5,(f,ctx)=>ctx.lb===5
 ?langkahKita(ctx)+' adalah blunder: '+(rugi(ctx)?rugi(ctx).replace(/^, sekitar /,'sekitar '):'posisi langsung memburuk')+'. Periksa semua skak dan tangkapan sebelum melangkah.':''],

['les-train','pelajaran',3,(f,ctx)=>ctx.lb>=3
 ?'Coba temukan sendiri langkah yang memperbaiki '+(f.worst?keping(f.worst.t)+' '+f.worst.sq:'bidak paling pasif')+'.':''],
['les-best-capture','pelajaran',3,(f,ctx)=>ctx.lb>=3&&ctx.best&&ctx.best.captured
 ?'Langkah terbaik di sini justru menangkap '+NAME[ctx.best.captured]+' di '+ctx.best.to+'. Materi sering jadi jawaban paling sederhana.':''],
['les-best-check','pelajaran',3,(f,ctx)=>ctx.lb>=3&&ctx.best&&/\+/.test(ctx.best.san||'')
 ?'Langkah terbaiknya memberi skak ke raja '+f.kingOp+'. Skak memaksa jawaban, dan paksaan adalah cara termudah memperbaiki posisi.':''],


['teknik-queen-idle','teknik',2,f=>f.num>=6&&f.phase!=='endgame'&&f.type[f.me].q.length&&(f.me==='w'?rankIdx(f.type[f.me].q[0])===1:rankIdx(f.type[f.me].q[0])===8)
 ?'Menteri masih di '+f.type[f.me].q[0]+'. Ia baru bekerja di garis terbuka.':''],
['now-open-file','sekarang',5,(f,ctx)=>{
 const p=ctx.prev;if(!p)return '';
 if(!f.open.some(v=>p.open.indexOf(v)<0))return '';
 return f.rookOpen>p.rookOpen?'Garis penuh terbuka dan menara Anda sudah di sana.':'Garis penuh baru terbuka setelah '+langkahKita(ctx)+'. Tempatkan menara di sana.';
}],
['now-passed','sekarang',5,(f,ctx)=>{
 const p=ctx.prev;if(!p)return '';
 if(f.passed.length<=p.passed.length)return '';
 return 'Pion bebas baru lahir di '+f.passedTop+'. Dorong dan dukung dari belakang.';
}],
['now-passed-op','sekarang',5,(f,ctx)=>{
 const p=ctx.prev;if(!p)return '';
 if(f.passedOp.length<=p.passedOp.length)return '';
 return 'Lawan dapat pion bebas di '+f.passedOpTop+'. Blokir petak di depannya.';
}],
['now-king-attack','sekarang',5,(f,ctx)=>{
 const p=ctx.prev;if(!p)return '';
 if(f.kingAttackers<=p.kingAttackers)return '';
 return 'Penyerang raja '+f.king+' kini '+angkaKata(f.kingAttackers)+'. Tambah penjaga dulu.';
}],
['now-king-attack-op','sekarang',5,(f,ctx)=>{
 const p=ctx.prev;if(!p)return '';
 if(f.kingAttackersOp<=p.kingAttackersOp)return '';
 return 'Penyerang raja lawan di '+f.kingOp+' kini '+angkaKata(f.kingAttackersOp)+'. Satu lagi dan ancamannya nyata.';
}],
['now-trade','sekarang',4,(f,ctx)=>{
 const p=ctx.prev;if(!p)return '';
 if(f.matMe+f.matOp>=p.matMe+p.matOp)return '';
 return 'Pertukaran di '+((ctx.m&&ctx.m.to)||'tengah papan')+': sisa bidak sedikit, kelemahan pion lebih terasa.';
}],
['now-material-gain','sekarang',5,(f,ctx)=>{
 const p=ctx.prev;if(!p)return '';
 if(f.diff<=p.diff)return '';
 return 'Materi bertambah setelah '+langkahKita(ctx)+'. Tukar bidak, jangan buru-buru menyerang.';
}],
['now-material-loss','sekarang',5,(f,ctx)=>{
 const p=ctx.prev;if(!p)return '';
 if(f.diff>=p.diff)return '';
 return 'Materi berkurang setelah '+langkahKita(ctx)+'. Cari kompensasi yang konkret.';
}],
['now-doubled','sekarang',4,(f,ctx)=>{
 const p=ctx.prev;if(!p)return '';
 if(f.doubled<=p.doubled)return '';
 return 'Pion bertumpuk di jalur '+((ctx.m&&ctx.m.to)?ctx.m.to[0]:'pion')+'. Garis sebelahnya mudah dikuasai.';
}],
['now-isolated-op','sekarang',4,(f,ctx)=>{
 const p=ctx.prev;if(!p)return '';
 const now=facts(f.fen,f.other).isolated;
 if(now<=0)return '';
 return 'Lawan baru punya pion terasing di '+now[0]+'. Tumpuk tekanan di petaknya.';
}],
['now-outpost','sekarang',4,(f,ctx)=>{
 const p=ctx.prev;if(!p)return '';
 if(f.outposts<=p.outposts)return '';
 return 'Bidak Anda mendarat di '+((ctx.m&&ctx.m.to)||'petak kuat')+' yang tak bisa diusir pion. Jaga petak itu.';
}],
['now-rook-open','sekarang',4,(f,ctx)=>{
 const p=ctx.prev;if(!p)return '';
 if(f.rookOpen<=p.rookOpen)return '';
 return 'Menara di '+((ctx.m&&ctx.m.to)||'garis terbuka')+' memegang jalur terbuka. Itu jalan masuk ke perkemahan lawan.';
}],
['now-hole','sekarang',4,(f,ctx)=>{
 const p=ctx.prev;if(!p)return '';
 if(f.holes.length<=p.holes.length)return '';
 const spot=f.holes.slice().sort((a,b)=>f.king?dist(a,f.king)-dist(b,f.king):0)[0];
 return 'Petak '+spot+' lemah '+zoneNear(spot,f.king)+'. Lawan bisa menaruh bidak di sana permanen.';
} ,'lubang'],
['now-castle','sekarang',5,(f,ctx)=>{
 const p=ctx.prev;if(!p)return '';
 if(!f.castled||p.castled===f.castled)return '';
 return f.shield>=3?'Raja diamankan ke '+f.king+' dan perisai pionnya utuh.':'Raja diamankan ke '+f.king+', tapi perisainya bolong.';
}],
['now-pawn-tension','sekarang',3,(f,ctx)=>{
 const p=ctx.prev;if(!p)return '';
 const m=ctx.m;if(!m||(m.piece||'p')!=='p')return '';
 if(f.spaceMe<=p.spaceMe&&f.open.length<=p.open.length)return '';
 return 'Pion ke '+m.to+' tidak bisa mundur; langkah ini permanen.';
}],

['now-tempo','sekarang',3,(f,ctx)=>{
 const pm=ctx.pm,m=ctx.m;
 if(!pm||!m||!m.piece)return '';
 if(pm.piece!==m.piece)return '';
 if(pm.color!==m.color)return '';             /* hanya langkah berurutan dari pihak yang sama */
 if(m.captured||pm.captured)return '';
 const san=m.san||'';
 if(san.indexOf('+')>=0||san.indexOf('#')>=0)return '';
 return 'Bidak sama melangkah dua kali ke '+((m&&m.to)||'petak baru')+': tempo terbuang.';
},'tempo'],

/* ---- ancaman lawan: apa yang bisa dilakukan pihak lain sekarang ---- */
['taktik-tersedia','taktik',5,(f,ctx)=>{
 const p=ctx.prev;
 if(!p)return '';
 const t=taktikCari(p.fen,p.me);
 if(!t)return '';
 const langkah=keping(t.mv.piece||'p')+' ke '+t.mv.to;
 const dipakai=ctx.m&&t.mv.from===ctx.m.from&&t.mv.to===ctx.m.to;
 if(t.jenis==='skakmat')return (dipakai?'Langkah ini memakai':'Ada')+' skakmat: '+langkah+'.';
 return (dipakai?'Langkah ini memakai ':'Sebelum langkah ini ada ')+t.jenis+': '+langkah+sasaranTeks(t)+'.';
}],
['anc-taktik','ancaman',5,(f)=>{
 const t=taktikCari(f.fen,f.other);
 if(!t||t.nilai<5)return '';
 const langkah=keping(t.mv.piece||'p')+' ke '+t.mv.to;
 if(t.jenis==='skakmat')return 'Lawan punya skakmat: '+langkah+'.';
 return 'Lawan bisa memainkan '+t.jenis+': '+langkah+sasaranTeks(t)+'.';
}],
['anc-mate','ancaman',5,(f)=>{
 const t=f.threat;
 if(!t||t.kind!=='mate')return '';
 return 'Lawan punya skakmat yang belum dicegah. Hentikan sekarang.';
}],
['anc-check','ancaman',4,(f)=>{
 const t=f.threat;
 if(!t||t.kind!=='check')return '';
 return 'Lawan siap memberi skak'+(t.piece?' dengan '+keping(t.piece)+(t.to?' ke '+t.to:''):'')+'. Pastikan raja punya petak pelarian.';
}],
['anc-capture','ancaman',5,(f)=>{
 const t=f.threat;
 if(!t||t.kind!=='capture')return '';
 return 'Lawan bisa memakan '+NAME[t.captured||'p']+' Anda'+(t.to?' di '+t.to:'')+' tanpa penjagaan.';
}],
['anc-quiet','ancaman',2,(f)=>{
 if(f.threat&&f.threat.kind)return '';
 if(!rare(f.fen+'q',3))return '';
 return 'Tidak ada ancaman memaksa; waktu terbaik memperbaiki '+(f.worst?keping(f.worst.t)+' '+f.worst.sq:'bidak terburuk')+'.';
}],

/* ---- banding: apa yang mesin pilih, dan apa yang Anda pilih ---- */
['why-best','banding',5,(f,ctx)=>ctx.lb>=3?(ctx.why||''):''],
['band-miss-capture','banding',5,(f,ctx)=>{
 if(!ctx.best||ctx.lb<3)return '';
 if(!ctx.best.captured)return '';
 if(ctx.m&&ctx.m.captured)return '';
 return 'Mesin menangkap lebih dulu. Urutan itu membuat lawan tak sempat berencana.';
}],
['band-miss-check','banding',4,(f,ctx)=>{
 if(!ctx.best||ctx.lb<3)return '';
 const c=classify(ctx.best);
 if(!c.check)return '';
 return 'Mesin memberi skak lebih dulu. Skak memaksa lawan menjawab.';
}],
['band-saves','banding',5,(f,ctx)=>{
 if(!ctx.best||ctx.lb<3)return '';
 if(!f.hanging.length)return '';
 const saved=f.hanging.some(sq=>ctx.best.from===sq||ctx.best.to===sq);
 if(!saved)return '';
 return 'Bidak Anda sedang diserang. Mesin menyelamatkannya lebih dulu.';
}],
['band-develop','banding',3,(f,ctx)=>{
 if(!ctx.best||ctx.lb<3)return '';
 const c=classify(ctx.best);
 if(!c.home)return '';
 return 'Mesin mengeluarkan bidak yang masih di garis rumah.';
}],

/* ---- peta: keadaan papan yang tidak terlihat dari satu langkah ---- */
['peta-king-zone','peta',5,(f)=>{
 if(f.kingAttackers<3)return '';
 return 'Raja '+f.king+' dikepung '+f.kingAttackers+' penyerang. Tambah penjaga atau tukar penyerangnya.';
}],
['peta-their-king','peta',4,(f)=>{
 if(f.kingAttackersOp<3)return '';
 return 'Raja lawan di '+f.kingOp+' dikepung '+f.kingAttackersOp+' bidak Anda. Cari pengorbanan pembuka jalur.';
}],
['peta-hole','peta',3,(f)=>{
 if(!f.holes.length)return '';
 if(!rare(f.fen+'h',2))return '';
 return 'Petak '+f.holes[0]+' tak bisa dijaga pion Anda. Itu rumah tetap bidak lawan.';
} ,'lubang'],
];

/* ---------- memilih catatan ---------- */
function collect(ctx){
 const f=facts(ctx.b.fen,ctx.m.color),out=[];
 for(const [id,cat,w,fn,topic] of CXNOTE){
  const gate=FRESH[id];
  if(gate&&!gate(f,ctx.prev))continue;
  let text='';
  try{text=fn(f,ctx)||''}catch(e){text=''}
  if(!text)continue;
  let bobot=w;
  /* Aturan yang sudah berlaku sebelum langkah ini bukan berita — turunkan. */
  if(!/ctx/.test(String(fn))&&ctx.prev){
   let sudah=false;
   try{sudah=!!fn(ctx.prev,ctx)}catch(e){sudah=false}
   if(sudah)bobot=Math.max(1,w-2);
  }
  out.push({id,cat,w:bobot,t:text,i:out.length,tp:topic||id});
 }
 return {f,out};
}
/* Fakta statis hanya menarik saat baru berubah. */
const FRESH={
 'raja-castled':(f,p)=>!p||p.castled!==f.castled,
 'ringan-bishop-pair':(f,p)=>!p||p.bishopPair!==f.bishopPair,
 'raja-rights':(f,p)=>!p||rare(f.fen,3),
 'teknik-queen-idle':(f,p)=>!p||rare(f.fen,3),
 'ringan-undeveloped':(f,p)=>!p||p.undeveloped>f.undeveloped
};
/* Nasihat umum tidak muncul di setiap langkah. */
function rare(seed,n){
 let h=0;for(let i=0;i<seed.length;i++)h=(h*31+seed.charCodeAt(i))|0;
 return Math.abs(h)%n===0;
}
function choose(list,limit){
 const sorted=list.slice().sort((x,y)=>y.w-x.w||x.i-y.i);
 const per={},topic={},out=[];
 for(const n of sorted){
  if(out.length>=limit)break;
  if(topic[n.tp])continue;                /* satu catatan per topik, tidak mengulang */
  const k=per[n.cat]||0;
  if(k>=2)continue;
  per[n.cat]=k+1;topic[n.tp]=1;out.push(n);
 }
 return out;
}
function item(n){
 const par=splitNote(n.t);
 return `<li class="maouNote" data-note="${n.id}" data-cat="${n.cat}"><span class="maouNoteCat">${CAT[n.cat]||n.cat}</span>`
  +`<span class="maouNoteHead">${par.head}</span>`
  +(par.rest?`<span class="maouNoteRest">${par.rest}</span>`:'')+'</li>';
}
/* Narasi suara: petak dan angka diterjemahkan ("c5" -> "ce lima"). */
function plain(t){return bicara(t)}

/* ---------- API ---------- */
function cxCoachNotes(ctx){
 if(!ctx||!ctx.b||!ctx.m)return {html:'',say:[]};
 let data;
 let best=null;
 try{if(ctx.a&&ctx.a.best)best=moveU(new Chess(ctx.a.fen),ctx.a.best)}catch(e){best=null}
 let prev=null;
 try{prev=facts(ctx.a.fen,ctx.m&&ctx.m.color?ctx.m.color:'w')}catch(e){prev=null}
 let mt={};
 try{mt=safeMotifs(ctx.a,ctx.m)}catch(e){mt={}}
 let why='';
 try{why=banding(ctx.a,best,ctx.m)}catch(e){why=''}
 try{data=collect({...ctx,mt,best,prev,why})}catch(e){return {html:'',say:[]}}
 let pool=data.out;
 if(mt.mate)pool=pool.filter(n=>/^(taktik|pelajaran|nilai)$/.test(n.cat));
 else if(mt.stalemate)pool=pool.filter(n=>/^(taktik|nilai|pelajaran)$/.test(n.cat));
 let limit=ctx.theory?4:LIMIT;
 if(mt.mate||mt.stalemate)limit=4;
 const picked=choose(pool,limit);
 if(!picked.length)return {html:'',say:[]};
 /* kalimat penutup: keadaan papan dalam satu tarikan napas */
 if(!mt.mate&&!mt.stalemate){
  if(picked.length>=limit)picked.pop();
  picked.push({id:'ringkas',cat:'nilai',w:2,t:'Ringkasnya: '+summarize(data.f),i:999,tp:'ringkas'});
 }
 const sum=picked.filter(n=>n.id==='ringkas')[0],body=picked.filter(n=>n.id!=='ringkas');
 const shown=body.slice(0,Math.min(SHOWN,body.length)),rest=body.slice(SHOWN);
 let html='<div class="maouNotes" aria-live="off"><p class="maouNotesTitle">Catatan Maou <span>'+body.length+'</span></p><ul>'
  +shown.map(item).join('')+'</ul>';
 if(rest.length)html+='<ul id="maouMore" hidden>'+rest.map(item).join('')+'</ul>'
  +`<button type="button" class="link maouMoreBtn" id="moreNotes">Lihat ${rest.length} catatan lain ${icon('right')}</button>`;
 if(sum)html+='<p class="maouSum">'+sum.t+'</p>';
 html+='</div>';
 const baca=n=>{const q=splitNote(n.t);return plain(q.head+' '+(q.rest||''))};
 const kuat=picked.filter(n=>n.w>=4).map(baca).filter(Boolean);
 const say=kuat.length?kuat.slice(0,1):[plain('Ringkasnya, '+summarize(data.f).replace(/ · /g,', '))].filter(Boolean);
 return {html,say};
}
function safeMotifs(a,m){
 try{
  if(typeof motifs!=='function'||!a||!m||!a.fen)return {};
  let mv=m;
  if(!mv.piece||!mv.color){                    /* objek langkah minimal tetap bisa dibaca */
   const c=new Chess(a.fen),p=c.get(mv.from);
   if(p)mv={...mv,piece:p.type,color:mv.color||p.color};
  }
  return motifs(a,mv)||{};
 }catch(e){return {}}
}
function wireCoach(){
 const box=document.getElementById('coach');
 if(!box||box.dataset.maouWired)return;
 box.dataset.maouWired='1';
 box.addEventListener('click',e=>{
  const b=e.target.closest&&e.target.closest('#moreNotes');
  if(!b)return;
  const more=document.getElementById('maouMore');
  if(more){more.hidden=false;b.remove()}
 });
}
return {notes:cxCoachNotes,wireCoach,bicara,
 catalog:CXNOTE.map(([id,cat,w])=>({id,cat,weight:w})),
 facts:fen=>{try{return facts(fen,'w')}catch(e){return null}}};
})();
window.CoachLib=CoachLib;
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',()=>CoachLib.wireCoach());
else CoachLib.wireCoach();
/* dipanggil dari coach() di 03-board.js */
function coachNotes(ctx){try{return CoachLib.notes(ctx)}catch(e){return {html:'',say:[]}}}
/* Dipasang setelah HTML dimasukkan; coach() memanggilnya di baris berikutnya. */
function wireCoachNotes(){try{CoachLib.wireCoach()}catch(e){}}
