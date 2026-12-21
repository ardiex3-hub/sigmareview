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
const LIMIT=12,SHOWN=6;
const CAT={materi:'materi',bidak:'struktur bidak',ringan:'bidak ringan',benteng:'benteng',
 raja:'raja',taktik:'taktik',fase:'fase',rencana:'rencana',nilai:'penilaian',
 pelajaran:'pelajaran',teknik:'teknik'};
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
  insufficient:typeof c.insufficient_material==='function'?c.insufficient_material():false,
  draw:typeof c.in_draw==='function'?c.in_draw():false,
  me,other:op
 };
 if(CACHE.size>400)CACHE.clear();
 CACHE.set(key,f);
 return f;
}

/* ---------- perpustakaan catatan ----------
   [id, kategori, bobot 1..5, syarat -> teks ('' berarti tidak berlaku)] */
const CXNOTE=[
/* materi */
['mat-level','materi',3,f=>f.phase!=='opening'&&Math.abs(f.diff)<1
 ?'Materi masih seimbang. Keunggulan sekarang lahir dari bidak yang lebih sehat dan bidak yang lebih bekerja, bukan dari jumlah.':'','balanced'],
['mat-up','materi',4,f=>f.diff>=1&&f.phase!=='opening'
 ?'Anda unggul materi. Tugas berikutnya bukan menyerang, melainkan menukar bidak agar jalan menuju promosi makin sederhana.':'','ahead'],
['mat-down','materi',4,f=>f.diff<=-1&&f.phase!=='opening'
 ?'Materi tertinggal. Jangan menukar tanpa alasan; cari kompensasi berupa inisiatif, garis terbuka, atau raja lawan yang tidak aman.':''],
['mat-queens-off','materi',3,f=>f.queens===0&&f.phase!=='opening'
 ?'Kedua menteri sudah hilang. Papan kini soal geometri: aktifkan raja dan benteng, lalu hitung pion dengan sabar.':''],
['mat-endgame-extra','materi',4,f=>f.phase==='endgame'&&f.diff>=1
 ?'Satu pion lebih di akhir permainan bukan kemenangan otomatis, tapi itu bahan bakunya. Pion bebas jauh lebih berharga daripada pion biasa.':'','ahead'],
['mat-bishop-colors','materi',2,f=>f.phase==='endgame'&&f.type.w.b.length===1&&f.type.b.b.length===1
 ?'Gajah kedua pihak berjalan di warna berbeda. Itu membuat penyerangan lebih mudah sekaligus pertahanan lebih mudah, jadi hasil remis lebih mungkin.':''],
['mat-rook-vs-minor','materi',3,f=>f.phase!=='opening'&&f.heavyMe>f.heavyOp&&f.type[f.me].r.length>f.type[f.op].r.length
 ?'Benteng lebih kuat daripada bidak ringan, terutama saat papan terbuka. Jangan terburu-buru menukarnya dengan kuda atau gajah.':''],

/* struktur bidak */
['bidak-doubled','bidak',3,f=>f.doubled>0
 ?'Pion Anda berganda di satu garis. Kelemahannya sulit maju bersamaan; gunanya, garis di sebelahnya jadi lebih mudah dikuasai.':''],
['bidak-isolated-me','bidak',4,f=>f.isolated.length>0
 ?'Ada pion terisolasi — tidak ada pion kawan di garis sebelahnya. Pion seperti ini butuh penjagaan bidak berat, dan lawan akan menjadikannya sasaran.':'','isolated'],
['bidak-isolated-op','bidak',3,f=>facts(f.fen,f.other).isolated.length>0
 ?'Lawan punya pion terisolasi. Itu sasaran paling jelas: tumpuk tekanan sampai bidak penjaganya kehabisan tugas.':'','isolated'],
['bidak-passed-me','bidak',4,f=>f.passed.length>0
 ?'Anda punya pion bebas, tidak ada pion lawan yang menghadang di jalurnya. Jangan buru-buru memajukannya; dukung dulu dari belakang.':''],
['bidak-passed-op','bidak',4,f=>f.passedOp.length>0
 ?'Lawan punya pion bebas. Blokir dengan bidak di depan pion itu, lalu serang dari dua sisi sebelum ia melaju.':''],
['bidak-islands','bidak',2,f=>f.islands>=4
 ?'Pion Anda terpecah jadi banyak kelompok. Setiap kelompok butuh penjagaan sendiri, jadi usahakan menyatukan atau menukar yang paling lemah.':''],
['bidak-majority','bidak',3,f=>(()=>{const wing=a=>{const left='abcdefgh'.split('').slice(0,4),right='abcdefgh'.split('').slice(4);
  const n=s=>f.pawns[f.me].filter(k=>s.includes(k[0])).length;return {l:n(left),r:n(right)}};
  const m=wing(),o=(()=>{const left='abcdefgh'.split('').slice(0,4),right='abcdefgh'.split('').slice(4);
  const n=s=>f.pawns[f.other].filter(k=>s.includes(k[0])).length;return {l:n(left),r:n(right)}})();
  return m.l-o.l>=2||m.r-o.r>=2})()
 ?'Anda punya mayoritas pion di satu sayap. Di akhir permainan mayoritas itu adalah calon pion bebas — pertahankan, jangan ditukar habis.':''],
['bidak-backward','bidak',2,f=>f.pawns[f.me].some(k=>{const d=f.me==='w'?1:-1;
  const ahead=offset(k,0,d);return ahead&&enemyPawnAttacks(f.c,ahead,f.me)&&!pawnDefends(f.c,k,f.me,d)})
 ?'Ada pion yang tertinggal di belakang teman-temannya dan tidak dijaga pion. Petak di depannya adalah lubang; di situlah lawan akan menekan.':''],
['bidak-space','bidak',3,f=>f.spaceMe-f.spaceOp>=2&&f.phase!=='endgame'
 ?'Anda menguasai lebih banyak ruang. Konsekuensinya: hindari pertukaran yang membuka papan, karena ruang hanya berguna kalau bidak masih banyak.':''],
['bidak-space-less','bidak',3,f=>f.spaceOp-f.spaceMe>=2&&f.phase!=='endgame'
 ?'Ruang Anda lebih sempit. Justru di sinilah pertukaran bidak membantu: makin sederhana papan, makin sedikit masalah ruang.':''],
['bidak-chain','bidak',1,f=>f.num>=10&&f.pawns[f.me].length>=4
 ?'Rantai pion paling kuat di pangkalnya dan paling rapuh di ujungnya. Kalau menyerang rantai lawan, tuju pangkalnya, bukan ujungnya.':''],
['bidak-50','bidak',3,f=>f.half>=40
 ?'Hitungan lima puluh langkah mulai mendekat. Satu langkah pion atau satu tangkapan mengulang hitungannya — cari keduanya kalau ingin menang.':''],

/* bidak ringan & benteng */
['ringan-undeveloped','ringan',4,f=>f.undeveloped>=2&&f.phase!=='endgame'
 ?'Masih ada bidak ringan di garis rumah. Bidak yang diam tidak bekerja, jadi keluarkan dulu sebelum memulai operasi di sayap mana pun.':'','undeveloped'],
['ringan-inactive-many','ringan',2,f=>f.undeveloped>=3&&f.num>=15
 ?'Beberapa bidak masih di tempat awal padahal permainan sudah berjalan. Itu seperti bermain dengan pasukan yang tidak lengkap.':'','undeveloped'],
['ringan-bishop-pair','ringan',3,f=>f.bishopPair&&f.num>=8
 ?'Anda memegang sepasang gajah. Di posisi terbuka, dua gajah bekerja sama lebih baik daripada kuda dan gajah, jadi jangan buru-buru menukar salah satunya.':'','bishop-pair'],
['ringan-bad-bishop','ringan',3,f=>f.badBishop&&f.num>=10
 ?'Gajah ini berjalan di warna yang sama dengan banyak pion Anda sendiri, jadi ia terhalang. Ubah formasi pionnya atau tukar gajah itu.':'','bishop-pair'],
['ringan-outpost','ringan',3,f=>f.outposts>0
 ?'Kuda di petak yang dijaga pion sendiri dan tidak bisa diusir pion lawan adalah kuda yang mengunci posisi. Jangan ijinkan ia ditukar.':''],
['ringan-rim','ringan',2,f=>f.rimKnights>0
 ?'Kuda di tepi papan kehilangan separuh jangkauannya. Cari petak yang lebih dekat pusat, walaupun perlu dua langkah.':''],
['ringan-hanging-me','ringan',5,f=>f.hanging.length>0
 ?'Ada bidak Anda yang sedang diserang dan tidak sepadan penjagaannya. Sebelum berpikir menyerang, selamatkan dulu atau beri balasan yang lebih besar.':''],
['ringan-hanging-op','ringan',4,f=>f.hangingOp.length>0
 ?'Ada bidak lawan yang tidak terjaga. Periksa apakah bisa diambil sambil mengembangkan bidak atau memberi ancaman lain.':''],
['benteng-open','benteng',4,f=>f.rookOpen>0
 ?'Benteng di garis terbuka bisa masuk ke barisan lawan. Dukung dengan menara kedua atau dengan bidak yang mengawal petak masuknya.':'','open-file'],
['benteng-semi','benteng',3,f=>f.rookSemi>0
 ?'Garis setengah terbuka — tidak ada pion Anda di situ, tapi ada pion lawan — adalah jalan masuk menara menuju kelemahan.':''],
['benteng-behind-passer','benteng',3,f=>f.passed.some(k=>f.type[f.me].r.some(r=>fileIdx(r)===fileIdx(k)&&(f.me==='w'?rankIdx(r)<rankIdx(k):rankIdx(r)>rankIdx(k))))
 ?'Benteng di belakang pion bebas adalah penempatan klasik: pion bisa melaju tanpa kehilangan penjagaan.':''],
['benteng-vs-king','benteng',2,f=>f.heavyMe>=2&&f.heavyOp===0&&f.phase==='endgame'
 ?'Lawan tidak punya bidak berat lagi. Dua menara dan raja sudah cukup; yang dibutuhkan hanya kesabaran memotong jalur raja lawan.':'' ],

/* raja */
['raja-center','raja',5,f=>f.phase!=='endgame'&&!f.castled&&f.num>=10
 ?'Raja masih di tengah padahal pembukaan sudah lewat. Itu risiko nyata: satu garis yang terbuka bisa jadi jalan masuk menara lawan.':''],
['raja-castled','raja',3,f=>!!f.castled
 ?'Raja sudah rokade. Jaga formasi pion di depannya — satu langkah pion yang tidak perlu bisa membuka jalan serangan.':'','castle'],
['raja-shield-broken','raja',4,f=>f.castled&&f.shield!==null&&f.shield<2
 ?'Perisai pion di depan raja sudah terbuka. Kalau lawan masih punya menteri, cari cara menutup garis atau menukar penyerangnya.':''],
['raja-line','raja',5,f=>f.kingFileThreat
 ?'Ada benteng atau menteri lawan di garis yang mengarah ke raja Anda. Itu bukan ancaman abstrak, itu jalur masuk — tutup atau tukar.':''],
['raja-endgame','raja',4,f=>f.phase==='endgame'&&f.king&&(f.me==='w'?rankIdx(f.king)<=3:rankIdx(f.king)>=6)
 ?'Di akhir permainan raja adalah bidak penyerang. Bawa raja ke tengah: pion tidak akan menang tanpa dia.':''],
['raja-rights','raja',3,f=>f.phase!=='endgame'&&!f.castled&&(f.me==='w'?/[KQ]/.test(f.fen.split(' ')[2]):/[kq]/.test(f.fen.split(' ')[2]))
 ?'Anda masih punya hak rokade. Jangan menukar hak itu dengan tempo kecil; raja di tengah biasanya lebih mahal harganya.':'','castle'],
['raja-enemy-center','raja',4,f=>f.num>=10&&!!f.kingOp&&f.phase!=='endgame'&&!/[gc]/.test(f.kingOp[0])&&(f.other==='b'?rankIdx(f.kingOp)>=6:rankIdx(f.kingOp)<=3)
 ?'Raja lawan masih di tengah. Membuka garis di tengah sering lebih berharga daripada menang pion di sayap.':'','king-enemy'],
['raja-opposition','raja',3,f=>f.phase==='endgame'&&!!f.king&&!!f.kingOp&&fileIdx(f.king)===fileIdx(f.kingOp)&&Math.abs(rankIdx(f.king)-rankIdx(f.kingOp))===2
 ?'Kedua raja berhadapan dengan satu petak di antaranya. Siapa yang terpaksa melangkah dulu kehilangan oposisi, dan itu sering penentu hasil.':''],

/* taktik: dari motif langkah */
['taktik-mate','taktik',5,(f,ctx)=>ctx.mt.mate
 ?'Raja lawan tidak punya cara legal keluar dari skak. Permainan selesai di sini.':''],
['taktik-stalemate','taktik',5,(f,ctx)=>ctx.mt.stalemate
 ?'Lawan tidak sedang skak tetapi tidak punya langkah sah. Itu pat — hasilnya remis, jadi hati-hati saat sudah unggul besar.':''],
['taktik-double-check','taktik',5,(f,ctx)=>ctx.mt.doubleCheck
 ?'Skak ganda: dua bidak menyerang raja sekaligus, sehingga raja harus bergerak dan skak tidak bisa dihadang.':''],
['taktik-discovered','taktik',5,(f,ctx)=>ctx.mt.discovered
 ?'Skak terbuka: bidak yang bergerak membuka jalur bidak lain yang ikut menyerang raja.':''],
['taktik-fork','taktik',5,(f,ctx)=>ctx.mt.fork
 ?'Satu bidak menyerang dua sasaran sekaligus. Itu garpu: lawan hanya bisa menyelamatkan salah satunya.':''],
['taktik-pin','taktik',4,(f,ctx)=>ctx.mt.pin
 ?'Bidak lawan terpaku karena di belakangnya ada sasaran yang lebih berharga. Selama terpaku, ia tidak bisa bergerak bebas.':''],
['taktik-skewer','taktik',4,(f,ctx)=>ctx.mt.skewer
 ?'Tembus: sasaran berharga di depan terpaksa bergerak, dan yang di belakang jadi korban.':''],
['taktik-backrank','taktik',5,(f,ctx)=>ctx.mt.backRank
 ?'Baris belakang raja lawan hanya dijaga raja. Itu motif skakmat yang paling sering terlewat.':''],
['taktik-battery','taktik',3,(f,ctx)=>ctx.mt.battery
 ?'Dua bidak berat sejajar menuju raja lawan: benteng di depan, menteri di belakang. Baterai seperti ini siap diluncurkan.':''],
['taktik-promo','taktik',5,(f,ctx)=>ctx.m&&ctx.m.promotion
 ?'Pion itu baru saja menjadi bidak baru: materi Anda bertambah permanen. Jangan menukarnya kembali untuk pion lawan, karena semua kerja keras tadi jadi sia-sia.':''],
['taktik-promo-near','taktik',4,(f,ctx)=>ctx.mt.breakthrough&&!(ctx.m&&ctx.m.promotion)
 ?'Pion Anda sudah cukup jauh untuk dipromosikan. Jaga jalurnya tetap bersih dari penjaga lawan.':''],
['taktik-underpromo','taktik',4,(f,ctx)=>ctx.m&&ctx.m.promotion&&ctx.m.promotion!=='q'
 ?'Promosi ke bidak ringan itu pilihan halus: kadang cara itulah yang menghindari pat dan tetap menang.':''],
['taktik-outpost','taktik',3,(f,ctx)=>ctx.mt.outpost
 ?'Kuda mendarat di petak yang tidak bisa diusir pion lawan. Dari situ ia mengawasi banyak petak penting.':''],
['taktik-rook7','taktik',4,(f,ctx)=>ctx.mt.rook7
 ?'Benteng menembus baris ketujuh lawan. Di sana ia memakan pion dan mengurung raja.':''],
['taktik-openfile','taktik',3,(f,ctx)=>ctx.mt.openFile
 ?'Benteng masuk ke garis yang benar-benar kosong dari pion. Petak masuknya perlu dijaga bidak lain.':'','open-file'],
['taktik-storm','taktik',3,(f,ctx)=>ctx.mt.pawnStorm
 ?'Beberapa pion maju di sayap yang sama. Itu badai pion: kuat kalau raja lawan ada di sayap itu, lemah kalau tidak.':''],
['taktik-hand','taktik',2,(f,ctx)=>ctx.mt.fianchetto
 ?'Gajah dipasang di sayap panjang diagonal. Dari situ ia mengawasi pusat tanpa menghalangi pion.':''],
['taktik-king-home','taktik',4,(f,ctx)=>ctx.mt.kingNotCastled
 ?'Raja lawan masih di tempat awal. Selama begitu, membuka garis di tengah adalah rencana yang paling masuk akal.':'','king-enemy'],

/* fase & rencana */
['fase-opening','fase',3,f=>f.num<=10&&f.phase==='opening'
 ?'Di pembukaan urutannya sederhana: kuasai pusat, kembangkan bidak ringan, rokade, lalu hubungkan menara.':'','opening'],
['fase-opening-queen','fase',3,f=>f.phase==='opening'&&f.type[f.me].q.length&&rankIdx(f.type[f.me].q[0])>3
 ?'Menteri keluar lebih dulu daripada bidak ringan. Lawan bisa mengusirnya sambil mengembangkan bidak, dan Anda kehilangan tempo.':'','opening'],
['fase-endgame','fase',3,f=>f.phase==='endgame'
 ?'Akhir permainan hampir selalu soal dua hal: raja yang aktif dan pion bebas yang dijaga.':'' ],
['rencana-worst','rencana',3,f=>f.phase==='middlegame'
 ?'Sebelum menghitung variasi panjang, tanya satu hal: bidak mana yang paling tidak berguna, dan di mana ia akan lebih baik?':''],
['rencana-target','rencana',3,f=>f.phase!=='opening'
 ?'Pilih satu kelemahan lawan — pion terisolasi, petak lemah, atau raja terbuka — lalu arahkan semua bidak ke sana. Serangan tanpa sasaran biasanya berhenti sendiri.':''],
['rencana-simplify','rencana',3,f=>f.diff>=2&&f.phase!=='opening'
 ?'Saat unggul, tukar bidak (bukan pion), hindari membuat kelemahan baru, dan biarkan lawan yang harus mencari jalan.':''],
['rencana-defend','rencana',3,f=>f.diff<=-2&&f.phase!=='opening'
 ?'Saat bertahan, tiga hal yang berguna: tukar penyerang utama, tutup garis yang mengarah ke raja, dan cari serangan balik di titik lain.':''],
['rencana-space','rencana',2,f=>f.phase==='middlegame'&&f.spaceMe>f.spaceOp
 ?'Dengan ruang lebih, jangan buru-buru menukar. Bidak yang banyak butuh tempat, dan Anda punya tempatnya.':''],
['teknik-won','teknik',3,f=>f.phase==='endgame'&&f.diff>=2
 ?'Menang dengan materi lebih butuh kesabaran daripada kecerdikan: majukan pion bebas, aktifkan raja, dan jangan memberi lawan pat.':'','ahead'],
['teknik-draw','teknik',3,f=>(f.insufficient||f.draw)
 ?'Materi di papan tidak cukup untuk memaksa kemenangan, jadi hasil paling realistis di sini adalah remis.':'','draw-likely'],

/* penilaian & kejujuran mesin */
['nilai-even','nilai',2,f=>f.queens===2&&Math.abs(f.diff)<1&&f.phase==='middlegame'
 ?'Posisi seimbang. Jangan memaksakan langkah menyerang tanpa alasan — perbaiki dulu bidak yang paling pasif.':'','balanced'],
['nilai-caveat','nilai',1,f=>rare(f.fen,4)&&true
 ?'Angka mesin hanya penunjuk arah, bukan kebenaran. Yang menentukan hasil adalah rencana dan siapa yang lebih paham posisinya.':'','meta'],

/* pelajaran dari kualitas langkah */
['les-brilliant','pelajaran',5,(f,ctx)=>ctx.lb===0
 ?'Pengorbanan seperti ini bekerja karena semua bidak Anda ikut menyerang. Satu langkah lambat saja, keunggulannya bisa menguap.':''],
['les-best','pelajaran',4,(f,ctx)=>ctx.lb===1
 ?'Ini pilihan terbaik. Perhatikan apa yang didapatnya: bukan hanya menyelesaikan masalah, tetapi juga menyiapkan ancaman berikutnya.':''],
['les-good','pelajaran',3,(f,ctx)=>ctx.lb===2
 ?'Langkah ini tidak merusak apa pun. Kalau ingin naik satu tingkat, cari langkah yang sekaligus menyerang dan memperbaiki posisi.':''],
['les-inaccurate','pelajaran',4,(f,ctx)=>ctx.lb===3
 ?'Bukan bencana, tapi ada yang lebih akurat. Biasanya bedanya soal urutan: langkah yang benar dikerjakan sedikit terlalu cepat.':''],
['les-mistake','pelajaran',5,(f,ctx)=>ctx.lb===4
 ?'Ini kesalahan nyata. Sebelum melangkah, tanyakan dua hal: apa ancaman lawan setelah langkah saya, dan bidak mana yang jadi tidak terjaga?':''],
['les-blunder','pelajaran',5,(f,ctx)=>ctx.lb===5
 ?'Ini blunder. Kebiasaan yang mencegahnya murah: periksa semua skak, semua tangkapan, dan semua ancaman lawan sebelum memilih langkah.':''],
['les-blunder-habit','pelajaran',3,(f,ctx)=>ctx.lb>=4
 ?'Sebelum langkah terakhir: berhenti sebentar. Sebutkan langkah lawan yang paling mengganggu, lalu pastikan jawabannya ada.':''],
['les-train','pelajaran',3,(f,ctx)=>ctx.lb>=3
 ?'Posisi ini kandidat latihan yang bagus: coba temukan langkah terbaiknya tanpa melihat jawaban lebih dulu.':''],
['les-best-capture','pelajaran',3,(f,ctx)=>ctx.lb>=3&&ctx.best&&ctx.best.captured
 ?'Perhatikan bahwa langkah terbaik di sini justru sebuah tangkapan. Materi sering jadi jawaban paling sederhana.':''],
['les-best-check','pelajaran',3,(f,ctx)=>ctx.lb>=3&&ctx.best&&/\+/.test(ctx.best.san||'')
 ?'Langkah terbaiknya ternyata memberi skak. Skak memaksa jawaban, dan paksaan adalah cara termudah memperbaiki posisi.':''],
['teknik-tempo','teknik',1,f=>rare(f.fen,4)&&f.phase!=='endgame'
 ?'Setiap langkah sebaiknya mengerjakan dua hal sekaligus: memperbaiki posisi Anda dan menghalangi rencana lawan. Langkah yang hanya satu arah sering kehilangan tempo.':'','meta'],
['teknik-worst-piece','teknik',1,f=>rare(f.fen,4)&&true
 ?'Aturan praktis yang jarang salah: kalau tidak ada taktik, perbaiki bidak terburuk. Rencana akan muncul dari situ.':'','meta'],
['teknik-queen-idle','teknik',2,f=>f.num>=6&&f.phase!=='endgame'&&f.type[f.me].q.length&&(f.me==='w'?rankIdx(f.type[f.me].q[0])===1:rankIdx(f.type[f.me].q[0])===8)
 ?'Menteri masih di baris pertama, jadi ia hanya menonton. Menempatkannya di garis atau diagonal yang berguna biasanya lebih bernilai daripada satu langkah pion.':''],
['benteng-passive','benteng',2,f=>f.rookOpen===0&&f.open.length>0&&f.type[f.me].r.some(k=>f.me==='w'?rankIdx(k)===1:rankIdx(k)===8)
 ?'Benteng masih di baris pertama padahal ada garis terbuka. Memindahkannya sering lebih berguna daripada langkah pion kecil.':''],
['ringan-endgame-matchup','ringan',2,f=>f.phase==='endgame'&&f.type[f.me].n.length>0&&f.type[f.op].b.length>0&&f.pawns[f.me].length+f.pawns[f.op].length<=10
 ?'Kuda melawan gajah di akhir permainan: kuda lebih baik kalau semua pion di satu sayap, gajah lebih baik kalau pion tersebar di dua sayap.':''],
['bidak-blockade','bidak',3,f=>f.passed.some(k=>{const d=f.me==='w'?1:-1;const ahead=offset(k,0,d);const q=ahead&&f.c.get(ahead);return !!q&&q.color!==f.me})
 ?'Pion bebas Anda diblokir bidak lawan. Pindahkan pengganggu itu, atau ciptakan pion bebas kedua di sayap seberang supaya pertahanan lawan terbelah.':''],
['teknik-last-move','teknik',1,f=>rare(f.fen,4)&&true
 ?'Sebelum memilih langkah, tanyakan maksud langkah terakhir lawan. Menebak niatnya sering lebih berguna daripada menghitung jauh.':'','meta']
];

/* ---------- memilih catatan ---------- */
function collect(ctx){
 const f=facts(ctx.b.fen,ctx.m.color),out=[];
 for(const [id,cat,w,fn,topic] of CXNOTE){
  const gate=FRESH[id];
  if(gate&&!gate(f,ctx.prev))continue;
  let text='';
  try{text=fn(f,ctx)||''}catch(e){text=''}
  if(text)out.push({id,cat,w,t:text,i:out.length,tp:topic||id});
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
 return `<li class="maouNote" data-note="${n.id}" data-cat="${n.cat}"><span class="maouNoteCat">${CAT[n.cat]||n.cat}</span>${n.t}</li>`;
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
 const shown=picked.slice(0,Math.min(SHOWN,picked.length)),rest=picked.slice(SHOWN);
 let html='<div class="maouNotes" aria-live="off"><p class="maouNotesTitle">Catatan Maou <span>'+picked.length+'</span></p><ul>'
  +shown.map(item).join('')+'</ul>';
 if(rest.length)html+='<ul id="maouMore" hidden>'+rest.map(item).join('')+'</ul>'
  +`<button type="button" class="link maouMoreBtn" id="moreNotes">Lihat ${rest.length} catatan lain ${icon('right')}</button>`;
 html+='</div>';
 const say=picked.filter(n=>n.w>=4).slice(0,1).map(n=>plain(n.t)).filter(Boolean);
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
