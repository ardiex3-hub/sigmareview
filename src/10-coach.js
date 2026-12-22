/* Mesin komentar coach (Maou).
Membaca posisi setelah langkah, lalu memilih catatan yang benar-benar berlaku —
taktik, struktur bidak, aktivitas bidak, keselamatan raja, rencana, dan pelajaran
dari kualitas langkah itu. Semua catatan ditulis tanpa angka dan tanpa notasi
SAN supaya aman dibacakan sebagai suara, dan sengaja deterministik: posisi yang
sama selalu memberi catatan yang sama.

API publik: coachNotes(ctx) -> {html, say} (dipanggil 03-board.js), plus
CoachLib.catalog dan CoachLib.facts untuk tes. */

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
 /* indera tambahan: tekanan ke raja, lubang di perkemahan sendiri, ancaman lawan */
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
 if(CACHE.size>400)CACHE.clear();
 CACHE.set(key,f);
 return f;
}

/* ---------- indera: bahasa untuk hal yang terlihat di papan ---------- */
const NAME={p:'pion',n:'kuda',b:'gajah',r:'benteng',q:'menteri',k:'raja'};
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
 if(f.passed.length)bits.push('pion bebas perlu dijaga');
 else if(f.passedOp.length)bits.push('pion bebas lawan');
 if(f.kingAttackers>=3)bits.push('raja ditekan');
 else if(f.kingAttackersOp>=3)bits.push('raja lawan terbuka');
 else if(f.castled)bits.push('raja aman');
 else if(f.phase!=='endgame')bits.push('raja belum aman');
 return bits.slice(0,3).join(' · ');
}

/* Satu catatan dipecah jadi judul pendek dan satu baris penjelas. Judul harus
   bisa dipahami sendiri; penjelas hanya menambah alasan. */
function splitNote(t){
 const s=String(t||'').trim();
 if(!s)return {head:'',rest:''};
 const cap=x=>x?x.charAt(0).toUpperCase()+x.slice(1):x;
 const dot=s.indexOf('. ');
 if(dot<0)return {head:s,rest:''};
 const head=s.slice(0,dot+1),rest=s.slice(dot+2).trim();
 const d2=rest.indexOf('. ');
 return {head:cap(head),rest:cap(rest.slice(0,d2>0?d2+1:undefined))};
}

/* ---------- perpustakaan catatan ----------
   [id, kategori, bobot 1..5, syarat -> teks ('' berarti tidak berlaku)] */
const CXNOTE=[
/* materi */
['mat-level','materi',3,f=>f.phase!=='opening'&&Math.abs(f.diff)<1
 ?'Materi masih seimbang. Keunggulan lahir dari bidak yang lebih sehat.':'','balanced'],
['mat-up','materi',4,f=>f.diff>=1&&f.phase!=='opening'
 ?'Materi Anda unggul. Tukar bidak, lalu menangkan dengan pion bebas.':'','ahead'],
['mat-down','materi',4,f=>f.diff<=-1&&f.phase!=='opening'
 ?'Materi tertinggal. Cari kompensasi nyata, bukan harapan.':''],
['mat-queens-off','materi',3,f=>f.queens===0&&f.phase!=='opening'
 ?'Kedua menteri hilang. Papan kini soal geometri dan raja aktif.':''],
['mat-endgame-extra','materi',4,f=>f.phase==='endgame'&&f.diff>=1
 ?'Satu pion lebih bukan kemenangan otomatis. Pion bebas jauh lebih berharga.':'','ahead'],
['mat-bishop-colors','materi',2,f=>f.phase==='endgame'&&f.type.w.b.length===1&&f.type.b.b.length===1
 ?'Gajah berlainan warna. Serangan dan pertahanan sama mudah, remis lebih mungkin.':''],
['mat-rook-vs-minor','materi',3,f=>f.phase!=='opening'&&f.heavyMe>f.heavyOp&&f.type[f.me].r.length>f.type[f.op].r.length
 ?'Benteng lebih kuat daripada bidak ringan. Jangan buru-buru menukarnya.':''],

/* struktur bidak */
['bidak-doubled','bidak',3,f=>f.doubled>0
 ?'Pion berganda sulit maju. Garis sebelahnya justru jadi milik Anda.':''],
['bidak-isolated-me','bidak',4,f=>f.isolated.length>0
 ?'Pion terisolasi tak bisa ditolong pion lain. Jaga dengan bidak berat.':'','isolated'],
['bidak-isolated-op','bidak',3,f=>facts(f.fen,f.other).isolated.length>0
 ?'Pion terisolasi lawan sasaran empuk. Tumpuk tekanan di sana.':'','isolated'],
['bidak-passed-me','bidak',4,f=>f.passed.length>0
 ?'Ada pion bebas tanpa penghadang di jalurnya. Dukung dulu, baru dorong.':''],
['bidak-passed-op','bidak',4,f=>f.passedOp.length>0
 ?'Lawan punya pion bebas. Blokir di depannya, lalu serang dari dua sisi.':''],
['bidak-islands','bidak',2,f=>f.islands>=4
 ?'Pion Anda terpecah jadi banyak kelompok. Satukan atau tukar yang paling lemah.':''],
['bidak-majority','bidak',3,f=>(()=>{const wing=a=>{const left='abcdefgh'.split('').slice(0,4),right='abcdefgh'.split('').slice(4);
  const n=s=>f.pawns[f.me].filter(k=>s.includes(k[0])).length;return {l:n(left),r:n(right)}};
  const m=wing(),o=(()=>{const left='abcdefgh'.split('').slice(0,4),right='abcdefgh'.split('').slice(4);
  const n=s=>f.pawns[f.other].filter(k=>s.includes(k[0])).length;return {l:n(left),r:n(right)}})();
  return m.l-o.l>=2||m.r-o.r>=2})()
 ?'Mayoritas pion di satu sayap. Itu calon pion bebas, jangan ditukar habis.':''],
['bidak-backward','bidak',2,f=>f.pawns[f.me].some(k=>{const d=f.me==='w'?1:-1;
  const ahead=offset(k,0,d);return ahead&&enemyPawnAttacks(f.c,ahead,f.me)&&!pawnDefends(f.c,k,f.me,d)})
 ?'Ada pion tertinggal tanpa penjaga pion. Petak di depannya jadi sasaran.':''],
['bidak-space','bidak',3,f=>f.spaceMe-f.spaceOp>=2&&f.phase!=='endgame'
 ?'Ruang Anda lebih banyak. Hindari pertukaran yang membuka papan.':''],
['bidak-space-less','bidak',3,f=>f.spaceOp-f.spaceMe>=2&&f.phase!=='endgame'
 ?'Ruang Anda lebih sempit. Tukar bidak supaya papan lebih sederhana.':''],
['bidak-chain','bidak',1,f=>f.num>=10&&f.pawns[f.me].length>=4
 ?'Serang pangkal rantai pion, bukan ujungnya. Di situ pertahanannya paling tipis.':''],
['bidak-50','bidak',3,f=>f.half>=40
 ?'Hitungan lima puluh langkah mendekat. Satu langkah pion atau tangkapan mengulangnya.':''],

/* bidak ringan & benteng */
['ringan-undeveloped','ringan',4,f=>f.undeveloped>=2&&f.phase!=='endgame'
 ?'Masih ada bidak di garis rumah. Keluarkan sebelum menyerang.':'','undeveloped'],
['ringan-inactive-many','ringan',2,f=>f.undeveloped>=3&&f.num>=15
 ?'Beberapa bidak masih di rumah. Itu pasukan yang tidak lengkap.':'','undeveloped'],
['ringan-bishop-pair','ringan',3,f=>f.bishopPair&&f.num>=8
 ?'Anda punya sepasang gajah. Di papan terbuka keduanya sangat kuat.':'','bishop-pair'],
['ringan-bad-bishop','ringan',3,f=>f.badBishop&&f.num>=10
 ?'Gajah Anda terhalang pion sendiri. Ubah formasi pion atau tukar gajah itu.':'','bishop-pair'],
['ringan-outpost','ringan',3,f=>f.outposts>0
 ?'Kuda di outpost tak bisa diusir pion. Itu posisi ideal bidak ringan.':''],
['ringan-rim','ringan',2,f=>f.rimKnights>0
 ?'Kuda di tepi papan hampir tidak berguna. Pindahkan ke tengah.':''],
['ringan-hanging-me','ringan',5,f=>f.hanging.length>0
 ?'Ada bidak Anda yang tidak sepadan penjaganya. Selamatkan atau balas lebih besar.':''],
['ringan-hanging-op','ringan',4,f=>f.hangingOp.length>0
 ?'Bidak lawan tidak terjaga. Periksa apakah bisa diambil dengan aman.':''],
['benteng-open','benteng',4,f=>f.rookOpen>0
 ?'Menara di garis terbuka punya jalur masuk. Gunakan itu.':'','open-file'],
['benteng-semi','benteng',3,f=>f.rookSemi>0
 ?'Garis setengah terbuka: tanpa pion Anda, ada pion lawan. Jalan masuk menara.':''],
['benteng-behind-passer','benteng',3,f=>f.passed.some(k=>f.type[f.me].r.some(r=>fileIdx(r)===fileIdx(k)&&(f.me==='w'?rankIdx(r)<rankIdx(k):rankIdx(r)>rankIdx(k))))
 ?'Menara di belakang pion bebas itu penempatan klasik. Pion bisa melaju dengan aman.':''],
['benteng-vs-king','benteng',2,f=>f.heavyMe>=2&&f.heavyOp===0&&f.phase==='endgame'
 ?'Lawan tanpa bidak berat. Potong jalur raja lawannya dengan sabar.':'' ],

/* raja */
['raja-center','raja',5,f=>f.phase!=='endgame'&&!f.castled&&f.num>=10
 ?'Raja masih di tengah. Amankan dengan rokade sebelum membuka garis.':''],
['raja-castled','raja',3,f=>!!f.castled
 ?'Raja sudah rokade. Jangan menggerakkan pion di depannya tanpa alasan.':'','castle'],
['raja-shield-broken','raja',4,f=>f.castled&&f.shield!==null&&f.shield<2
 ?'Perisai pion raja Anda bocor. Tutup sebelum lawan menumpuk penyerang.':''],
['raja-line','raja',5,f=>f.kingFileThreat
 ?'Benteng atau menteri lawan mengarah ke raja Anda. Tutup atau tukar.':''],
['raja-endgame','raja',4,f=>f.phase==='endgame'&&f.king&&(f.me==='w'?rankIdx(f.king)<=3:rankIdx(f.king)>=6)
 ?'Di akhir permainan raja ikut menyerang. Bawa ke tengah.':''],
['raja-rights','raja',3,f=>f.phase!=='endgame'&&!f.castled&&(f.me==='w'?/[KQ]/.test(f.fen.split(' ')[2]):/[kq]/.test(f.fen.split(' ')[2]))
 ?'Hak rokade masih ada. Jangan ditukar dengan tempo kecil.':'','castle'],
['raja-enemy-center','raja',4,f=>f.num>=10&&!!f.kingOp&&f.phase!=='endgame'&&!/[gc]/.test(f.kingOp[0])&&(f.other==='b'?rankIdx(f.kingOp)>=6:rankIdx(f.kingOp)<=3)
 ?'Raja lawan masih di tengah. Buka garis di tengah, bukan mengejar pion.':'','king-enemy'],
['raja-opposition','raja',3,f=>f.phase==='endgame'&&!!f.king&&!!f.kingOp&&fileIdx(f.king)===fileIdx(f.kingOp)&&Math.abs(rankIdx(f.king)-rankIdx(f.kingOp))===2
 ?'Kedua raja berhadapan dengan satu petak. Yang melangkah dulu kehilangan oposisi.':''],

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
 ?'Pembukaan punya urutan sederhana. Kuasai pusat, kembangkan bidak, lalu rokade.':'','opening'],
['fase-opening-queen','fase',3,f=>f.phase==='opening'&&f.type[f.me].q.length&&rankIdx(f.type[f.me].q[0])>3
 ?'Menteri keluar sebelum bidak ringan. Lawan mengusirnya sambil berkembang.':'','opening'],
['fase-endgame','fase',3,f=>f.phase==='endgame'
 ?'Akhir permainan: raja aktif dan pion bebas yang dijaga.':'' ],
['rencana-worst','rencana',3,f=>f.phase==='middlegame'
 ?'Perbaiki bidak terburuk dulu. Rencana muncul dari situ.':''],
['rencana-target','rencana',3,f=>f.phase!=='opening'
 ?'Pilih satu kelemahan lawan. Arahkan semua bidak ke sana.':''],
['rencana-simplify','rencana',3,f=>f.diff>=2&&f.phase!=='opening'
 ?'Saat unggul: tukar bidak, bukan pion.':''],
['rencana-defend','rencana',3,f=>f.diff<=-2&&f.phase!=='opening'
 ?'Saat bertahan: tukar penyerang utama. Tutup garis, cari serangan balik.':''],
['rencana-space','rencana',2,f=>f.phase==='middlegame'&&f.spaceMe>f.spaceOp
 ?'Dengan ruang lebih, jangan buru-buru menukar. Bidak yang banyak butuh tempat, dan Anda punya tempatnya.':''],
['teknik-won','teknik',3,f=>f.phase==='endgame'&&f.diff>=2
 ?'Menang dengan materi butuh kesabaran. Majukan pion bebas, aktifkan raja.':'','ahead'],
['teknik-draw','teknik',3,f=>(f.insufficient||f.draw)
 ?'Materi tidak cukup untuk menang. Hasil paling realistis: remis.':'','draw-likely'],

/* penilaian & kejujuran mesin */
['nilai-even','nilai',2,f=>f.queens===2&&Math.abs(f.diff)<1&&f.phase==='middlegame'
 ?'Posisi masih seimbang. Perbaiki dulu bidak yang paling pasif.':'','balanced'],
['nilai-caveat','nilai',1,f=>rare(f.fen,4)&&true
 ?'Angka mesin hanya penunjuk arah. Rencana Anda yang menentukan.':'','meta'],

/* pelajaran dari kualitas langkah */
['les-brilliant','pelajaran',5,(f,ctx)=>ctx.lb===0
 ?'Pengorbanan ini bekerja karena semua bidak ikut menyerang.':''],
['les-best','pelajaran',4,(f,ctx)=>ctx.lb===1
 ?'Ini pilihan terbaik. Perhatikan apa lagi yang didapat langkah ini.':''],
['les-good','pelajaran',3,(f,ctx)=>ctx.lb===2
 ?'Langkah ini aman. Naik satu tingkat: cari yang sekaligus menyerang.':''],
['les-inaccurate','pelajaran',4,(f,ctx)=>ctx.lb===3
 ?'Ada yang lebih akurat. Biasanya soal urutan, bukan ide.':''],
['les-mistake','pelajaran',5,(f,ctx)=>ctx.lb===4
 ?'Ini kesalahan nyata. Periksa ancaman lawan sebelum melangkah.':''],
['les-blunder','pelajaran',5,(f,ctx)=>ctx.lb===5
 ?'Ini blunder. Periksa semua skak dan tangkapan sebelum melangkah.':''],
['les-blunder-habit','pelajaran',3,(f,ctx)=>ctx.lb>=4
 ?'Berhenti sebentar sebelum melangkah. Sebutkan ancaman lawan yang paling mengganggu.':''],
['les-train','pelajaran',3,(f,ctx)=>ctx.lb>=3
 ?'Coba temukan langkah terbaiknya sendiri dulu.':''],
['les-best-capture','pelajaran',3,(f,ctx)=>ctx.lb>=3&&ctx.best&&ctx.best.captured
 ?'Perhatikan bahwa langkah terbaik di sini justru sebuah tangkapan. Materi sering jadi jawaban paling sederhana.':''],
['les-best-check','pelajaran',3,(f,ctx)=>ctx.lb>=3&&ctx.best&&/\+/.test(ctx.best.san||'')
 ?'Langkah terbaiknya ternyata memberi skak. Skak memaksa jawaban, dan paksaan adalah cara termudah memperbaiki posisi.':''],
['teknik-tempo','teknik',1,f=>rare(f.fen,4)&&f.phase!=='endgame'
 ?'Satu langkah, dua tugas: memperbaiki posisi dan menghalangi lawan.':'','meta'],
['teknik-worst-piece','teknik',1,f=>rare(f.fen,4)&&true
 ?'Kalau tidak ada taktik, perbaiki bidak terburuk.':'','meta'],
['teknik-queen-idle','teknik',2,f=>f.num>=6&&f.phase!=='endgame'&&f.type[f.me].q.length&&(f.me==='w'?rankIdx(f.type[f.me].q[0])===1:rankIdx(f.type[f.me].q[0])===8)
 ?'Menteri masih di baris pertama. Ia baru bekerja di garis terbuka.':''],
['benteng-passive','benteng',2,f=>f.rookOpen===0&&f.open.length>0&&f.type[f.me].r.some(k=>f.me==='w'?rankIdx(k)===1:rankIdx(k)===8)
 ?'Benteng masih di baris pertama padahal ada garis terbuka. Memindahkannya sering lebih berguna daripada langkah pion kecil.':''],
['ringan-endgame-matchup','ringan',2,f=>f.phase==='endgame'&&f.type[f.me].n.length>0&&f.type[f.op].b.length>0&&f.pawns[f.me].length+f.pawns[f.op].length<=10
 ?'Kuda lawan gajah di akhir permainan. Kuda unggul kalau pion di satu sayap.':''],
['bidak-blockade','bidak',3,f=>f.passed.some(k=>{const d=f.me==='w'?1:-1;const ahead=offset(k,0,d);const q=ahead&&f.c.get(ahead);return !!q&&q.color!==f.me})
 ?'Pion bebas Anda diblokir. Usir pengganggunya atau ciptakan pion bebas kedua.':''],
['teknik-last-move','teknik',1,f=>rare(f.fen,4)&&true
 ?'Tanyakan dulu maksud langkah terakhir lawan.':'','meta'],
/* ---- sekarang: apa yang benar-benar berubah karena langkah ini ---- */
['now-open-file','sekarang',5,(f,ctx)=>{
 const p=ctx.prev;if(!p)return '';
 if(!f.open.some(v=>p.open.indexOf(v)<0))return '';
 return f.rookOpen>p.rookOpen?'Garis penuh terbuka dan menara Anda sudah di sana.':'Garis penuh baru terbuka. Tempatkan menara di sana.';
}],
['now-passed','sekarang',5,(f,ctx)=>{
 const p=ctx.prev;if(!p)return '';
 if(f.passed.length<=p.passed.length)return '';
 return 'Pion bebas baru lahir. Dorong dan dukung dari belakang.';
}],
['now-passed-op','sekarang',5,(f,ctx)=>{
 const p=ctx.prev;if(!p)return '';
 if(f.passedOp.length<=p.passedOp.length)return '';
 return 'Lawan dapat pion bebas. Blokir petak di depannya.';
}],
['now-king-attack','sekarang',5,(f,ctx)=>{
 const p=ctx.prev;if(!p)return '';
 if(f.kingAttackers<=p.kingAttackers)return '';
 return 'Bidak lawan yang mengarah ke raja Anda bertambah. Tambah penjaga dulu.';
}],
['now-king-attack-op','sekarang',5,(f,ctx)=>{
 const p=ctx.prev;if(!p)return '';
 if(f.kingAttackersOp<=p.kingAttackersOp)return '';
 return 'Bidak Anda yang mengarah ke raja lawan bertambah. Satu lagi dan ancamannya nyata.';
}],
['now-trade','sekarang',4,(f,ctx)=>{
 const p=ctx.prev;if(!p)return '';
 if(f.matMe+f.matOp>=p.matMe+p.matOp)return '';
 return 'Terjadi pertukaran. Sisa bidak sedikit, kelemahan pion lebih terasa.';
}],
['now-material-gain','sekarang',5,(f,ctx)=>{
 const p=ctx.prev;if(!p)return '';
 if(f.diff<=p.diff)return '';
 return 'Materi Anda bertambah. Tukar bidak, jangan buru-buru menyerang.';
}],
['now-material-loss','sekarang',5,(f,ctx)=>{
 const p=ctx.prev;if(!p)return '';
 if(f.diff>=p.diff)return '';
 return 'Materi berkurang. Cari kompensasi yang konkret.';
}],
['now-doubled','sekarang',4,(f,ctx)=>{
 const p=ctx.prev;if(!p)return '';
 if(f.doubled<=p.doubled)return '';
 return 'Pion Anda bertumpuk. Garis sebelahnya kini mudah dikuasai.';
}],
['now-isolated-op','sekarang',4,(f,ctx)=>{
 const p=ctx.prev;if(!p)return '';
 const now=facts(f.fen,f.other).isolated.length;
 if(now<=0)return '';
 return 'Lawan baru punya pion terisolasi. Tumpuk tekanan di sana.';
}],
['now-outpost','sekarang',4,(f,ctx)=>{
 const p=ctx.prev;if(!p)return '';
 if(f.outposts<=p.outposts)return '';
 return 'Bidak Anda di petak yang tak bisa diusir pion. Jaga petak itu.';
}],
['now-space','sekarang',3,(f,ctx)=>{
 const p=ctx.prev;if(!p)return '';
 if(f.spaceMe<=p.spaceMe)return '';
 return 'Ruang Anda bertambah. Bidak lebih bebas berpindah sayap.';
}],
['now-rook-open','sekarang',4,(f,ctx)=>{
 const p=ctx.prev;if(!p)return '';
 if(f.rookOpen<=p.rookOpen)return '';
 return 'Menara Anda di garis terbuka. Itu jalur masuk ke perkemahan lawan.';
}],
['now-hole','sekarang',4,(f,ctx)=>{
 const p=ctx.prev;if(!p)return '';
 if(f.holes.length<=p.holes.length)return '';
 const spot=f.holes.slice().sort((a,b)=>f.king?dist(a,f.king)-dist(b,f.king):0)[0];
 return 'Ada petak lemah '+zoneNear(spot,f.king)+'. Lawan bisa menaruh bidak di sana.';
} ,'lubang'],
['now-develop','sekarang',3,(f,ctx)=>{
 const p=ctx.prev;if(!p)return '';
 if(f.undeveloped>=p.undeveloped)return '';
 return 'Satu bidak lagi keluar dari garis rumah. Ancaman plus pengembangan itu tempo gratis.';
}],
['now-castle','sekarang',5,(f,ctx)=>{
 const p=ctx.prev;if(!p)return '';
 if(!f.castled||p.castled===f.castled)return '';
 return f.shield>=3?'Raja diamankan dan perisai pionnya utuh.':'Raja diamankan, tapi perisai pionnya bolong.';
}],
['now-queen-active','sekarang',3,(f,ctx)=>{
 const p=ctx.prev;if(!p)return '';
 const home=f.me==='w'?1:8;
 const was=f.type[f.me].q.length&&rankIdx(f.type[f.me].q[0])===home;
 if(!was)return '';
 const m=ctx.m;if(!m||m.piece!=='q')return '';
 return 'Menteri keluar dari garis rumah. Pastikan ia punya jalan pulang.';
}],
['now-pawn-tension','sekarang',3,(f,ctx)=>{
 const p=ctx.prev;if(!p)return '';
 const m=ctx.m;if(!m||(m.piece||'p')!=='p')return '';
 if(f.spaceMe<=p.spaceMe&&f.open.length<=p.open.length)return '';
 return 'Langkah pion ini permanen. Pion tidak bisa mundur.';
}],

['now-tempo','sekarang',3,(f,ctx)=>{
 const pm=ctx.pm,m=ctx.m;
 if(!pm||!m||!m.piece)return '';
 if(pm.piece!==m.piece)return '';
 if(pm.color!==m.color)return '';             /* hanya langkah berurutan dari pihak yang sama */
 if(m.captured||pm.captured)return '';
 const san=m.san||'';
 if(san.indexOf('+')>=0||san.indexOf('#')>=0)return '';
 return 'Bidak yang sama melangkah dua kali. Tanpa ancaman baru, itu tempo gratis.';
},'tempo'],

/* ---- ancaman lawan: apa yang bisa dilakukan pihak lain sekarang ---- */
['anc-mate','ancaman',5,(f)=>{
 const t=f.threat;
 if(!t||t.kind!=='mate')return '';
 return 'Lawan punya skakmat yang belum dicegah. Hentikan sekarang.';
}],
['anc-check','ancaman',4,(f)=>{
 const t=f.threat;
 if(!t||t.kind!=='check')return '';
 return 'Lawan siap memberi skak. Pastikan raja punya petak pelarian.';
}],
['anc-capture','ancaman',5,(f)=>{
 const t=f.threat;
 if(!t||t.kind!=='capture')return '';
 return 'Lawan bisa memakan '+NAME[t.captured||'p']+' Anda tanpa penjagaan.';
}],
['anc-quiet','ancaman',2,(f)=>{
 if(f.threat&&f.threat.kind)return '';
 if(!rare(f.fen+'q',3))return '';
 return 'Tidak ada ancaman memaksa. Waktu terbaik memperbaiki bidak terburuk.';
}],

/* ---- banding: apa yang mesin pilih, dan apa yang Anda pilih ---- */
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
['band-theme','banding',4,(f,ctx)=>{
 if(!ctx.best||ctx.lb<3)return '';
 const mine=classify(ctx.m),theirs=classify(ctx.best);
 if(!mine.piece||!theirs.piece)return '';
 if(theirs.capture)return '';                 /* sudah dibahas catatan tangkapan */
 const a=themeWord(mine),b=themeWord(theirs);
 if(a===b)return '';
 return 'Anda memilih '+a+', mesin '+b+'. Yang mendesak dikerjakan lebih dulu.';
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
 return 'Raja Anda dikelilingi penyerang. Tambah penjaga atau tukar penyerangnya.';
}],
['peta-their-king','peta',4,(f)=>{
 if(f.kingAttackersOp<3)return '';
 return 'Raja lawan dikelilingi bidak Anda. Cari pengorbanan pembuka jalur.';
}],
['peta-hole','peta',3,(f)=>{
 if(!f.holes.length)return '';
 if(!rare(f.fen+'h',2))return '';
 return 'Ada petak yang tak bisa dijaga pion Anda. Itu rumah tetap bidak lawan.';
} ,'lubang'],
['peta-worst','peta',2,(f)=>{
 if(!rare(f.fen+'w',3))return '';
 if(f.rimKnights)return 'Kuda di tepi papan hampir tidak berguna. Pindahkan ke tengah.';
 if(f.heavyMe&&f.rookOpen===0&&f.rookSemi===0)return 'Menara Anda belum punya garis. Bukalah satu.';
 return '';
},'worst-piece'],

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
  /* Aturan yang hanya membaca keadaan (tidak menyentuh ctx) sudah berlaku juga
     sebelum langkah ini? Maka ia bukan berita — turunkan supaya yang baru muncul. */
  if(!/ctx/.test(String(fn))&&ctx.prev){
   let sudah=false;
   try{sudah=!!fn(ctx.prev,ctx)}catch(e){sudah=false}
   if(sudah)bobot=Math.max(1,w-2);
  }
  out.push({id,cat,w:bobot,t:text,i:out.length,tp:topic||id});
 }
 return {f,out};
}
/* Fakta statis (rokade, sepasang gajah, bidak belum keluar) hanya menarik saat
   baru berubah. Tanpa ini catatan yang sama terngiang di setiap langkah. */
const FRESH={
 'raja-castled':(f,p)=>!p||p.castled!==f.castled,
 'ringan-bishop-pair':(f,p)=>!p||p.bishopPair!==f.bishopPair,
 'raja-rights':(f,p)=>!p||rare(f.fen,3),
 'teknik-queen-idle':(f,p)=>!p||rare(f.fen,3),
 'ringan-undeveloped':(f,p)=>!p||p.undeveloped>f.undeveloped
};
/* Nasihat umum tidak boleh muncul di setiap langkah: pilih berkala menurut posisi. */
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
function plain(t){return /[0-9]/.test(t)||/[a-h][1-8]/.test(t)?'':t}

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
 try{data=collect({...ctx,mt,best,prev})}catch(e){return {html:'',say:[]}}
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
return {notes:cxCoachNotes,wireCoach,
 catalog:CXNOTE.map(([id,cat,w])=>({id,cat,weight:w})),
 facts:fen=>{try{return facts(fen,'w')}catch(e){return null}}};
})();
window.CoachLib=CoachLib;
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',()=>CoachLib.wireCoach());
else CoachLib.wireCoach();
/* dipanggil dari coach() di 03-board.js */
function coachNotes(ctx){try{return CoachLib.notes(ctx)}catch(e){return {html:'',say:[]}}}
/* Dipasang setelah HTML dimasukkan, jadi <code>coach()</code> memanggilnya di baris berikutnya. */
function wireCoachNotes(){try{CoachLib.wireCoach()}catch(e){}}
