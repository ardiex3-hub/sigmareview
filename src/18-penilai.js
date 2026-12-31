/* Penilai posisi — model nilai yang bisa menjelaskan dirinya sendiri.

   Kenapa bukan jaringan saraf baru?
   Stockfish 19 Lite sudah menjalankan NNUE, jaringan saraf yang dilatih pada
   puluhan juta posisi. Menambahkan jaringan kedua di peramban akan (a) lebih
   lemah daripada mesin yang sudah ada, (b) menambah unduhan model dan memakan
   anggaran jalur kritis yang tinggal ~1 KB, dan (c) tetap kotak-hitam: tidak
   bisa menjawab "kenapa posisi ini dinilai begitu".

   Jadi "neuron" di sini adalah satu lapis bobot (perceptron) di atas 18 ciri
   posisi yang bisa dibaca manusia, dan bobotnya menyusut/menguat sesuai fase
   (evaluasi bertahap: keamanan raja penting di tengah, pion bebas di akhir). Bobot awalnya berisi pengetahuan catur,
   lalu DILATIH di peramban dengan kuadrat terkecil ber-regularisasi (ridge)
   memakai penilaian NNUE Stockfish untuk posisi-posisi game yang sedang
   ditinjau. Hasilnya angka yang bisa dipecah: materi, pion bebas, raja
   terbuka, bidak tergantung, dan seterusnya — plus skor kecocokan dengan
   mesin, jadi pembaca tahu seberapa besar ia boleh percaya.

   Sifat yang dijaga tes:
   - simetris warna: nilai(posisi cermin) === -nilai(posisi asal)
   - total === jumlah seluruh kontribusi ciri (tanpa sisa tersembunyi)
   - tanpa data mesin, model tetap memberi angka yang masuk akal

   API publik:
     Penilai.fitur(fen)            -> {x, ciri, fase} | null
     Penilai.nilai(fen, bobot)     -> {total, faktor, ancaman, rencana, …} | null
     Penilai.latih(daftar)         -> {bobot, n, rmse, r} | null
     Penilai.bobotAwal()           -> bobot dari pengetahuan catur
     Penilai.NAMA / Penilai.KODE   -> nama ciri untuk tampilan dan tes
   paintPenilai() dipanggil dari drawBoard() di 03-board.js. */

'use strict';
const Penilai=(()=>{
const KODE=['materi','pst','pionGanda','pionTersendiri','pionBebas','pionTerbelakang','pulauPion',
 'mobilitas','ruang','rajaAman','rajaAktif','bentengJalur','gajahBaik','outpost','kudaTepi','tergantung','pin','tempo'];
const NAMA={materi:'materi',pst:'penempatan bidak',pionGanda:'pion ganda',pionTersendiri:'pion terasing',
 pionBebas:'pion bebas',pionTerbelakang:'pion terbelakang',pulauPion:'pulau pion',mobilitas:'kebebasan bidak',
 ruang:'ruang',rajaAman:'keamanan raja',rajaAktif:'raja aktif',bentengJalur:'benteng di jalur',gajahBaik:'pasangan gajah',
 outpost:'kuda di titik kuat',kudaTepi:'kuda di tepi',tergantung:'bidak tergantung',pin:'bidak terikat',
 tempo:'giliran'};
/* Bobot awal (centipawn per satuan ciri) — pengetahuan catur, bukan hasil
   latihan. Menjadi cadangan saat data mesin belum cukup untuk melatih. */
const AWAL={materi:100,pst:100,pionGanda:-14,pionTersendiri:-16,pionBebas:100,pionTerbelakang:-11,
 pulauPion:-7,mobilitas:45,ruang:100,rajaAman:100,rajaAktif:40,bentengJalur:15,gajahBaik:15,
 outpost:17,kudaTepi:-12,tergantung:100,pin:100,tempo:8};
/* Evaluasi bertahap: pengali bobot di akhir permainan. Bukan selera — ini yang
   membedakan penilai catur dari penjumlah ciri. Keamanan raja hampir tak berarti
   saat menteri sudah habis; pion bebas justru berlipat; mobilitas kalah penting
   ketika papan kosong; raja yang aktif baru berguna di akhir. */
const TAJAM={materi:1,pst:0.9,pionGanda:1.15,pionTersendiri:1.25,pionBebas:1.6,pionTerbelakang:1.1,
 pulauPion:1.1,mobilitas:0.7,ruang:0.55,rajaAman:0.2,rajaAktif:2.2,bentengJalur:1.3,gajahBaik:1,
 outpost:1.15,kudaTepi:1.25,tergantung:1,pin:0.9,tempo:0.5};
const NILAI={p:1,n:3.2,b:3.3,r:5,q:9,k:0};
const FEN_CACHE=new Map(), NILAI_CACHE=new Map();
const DIR8=[[1,1],[1,-1],[-1,1],[-1,-1],[1,0],[-1,0],[0,1],[0,-1]];
/* attackersOf() di 08-training.js sengaja tidak menghitung raja (dipakai untuk
   motif taktik). Untuk menilai "apakah bidak ini benar-benar hilang", raja
   adalah pembela yang sah — tanpa ini, bidak yang dijaga raja dilaporkan
   tergantung dan saran langkah jadi salah (mis. 1.Nxc6 dianggap menang
   menteri karena Qd8 'tanpa pembela'). */
function pembelaOf(c,sq,color){
 const out=attackersOf(c,sq,color);
 const k=kingSquare(c,color);
 if(k&&k!==sq){
  const df=Math.abs('abcdefgh'.indexOf(k[0])-'abcdefgh'.indexOf(sq[0]));
  const dr=Math.abs(Number(k[1])-Number(sq[1]));
  if(df<=1&&dr<=1)out.push(k);
 }
 return out;
}

const bobotAwal=()=>KODE.map(k=>AWAL[k]);
/* Bobot setelah disesuaikan fase. Total tetap bisa dipecah per ciri karena
   setiap kontribusi memakai bobot efektif yang sama. */
function bobotEfektif(f,bobot){
 const w=(bobot&&bobot.length===KODE.length)?bobot:bobotAwal();
 const t=1-(f&&Number.isFinite(f.az)?f.az:1);
 return w.map((v,j)=>v*(1+(TAJAM[KODE[j]]-1)*t));
}

/* ---------- pembaca papan ---------- */
function fitur(fen){
 const hit=FEN_CACHE.get(fen);
 if(hit)return hit;
 let c;
 try{c=new Chess(fen)}catch(e){return null}
 if(!c||typeof c.board!=='function')return null;
 const b=c.board(),keping=[];
 for(let r=0;r<8;r++)for(let f=0;f<8;f++){
  const p=b[r][f];
  if(p)keping.push({t:p.type,c:p.color,k:'abcdefgh'[f]+(8-r),f,r:8-r});
 }
 const milik=(col,t)=>keping.filter(p=>p.c===col&&(!t||p.t===t));
 const matOf=col=>milik(col).reduce((s,p)=>s+NILAI[p.t],0);
 const tengah=p=>Math.max(Math.abs(p.f-3.5),Math.abs(p.r-4.5));      /* 0.5 = pusat, 3.5 = pojok */
 const nonPion=matOf('w')+matOf('b')-milik('w','p').length-milik('b','p').length;
 const ratu=milik('w','q').length+milik('b','q').length;
 /* Berat fase 0..1 (1 = tengah/pembukaan, 0 = akhir): skala bidak standar
    N=B=1, R=2, M=4, maksimum 24 untuk kedua pihak. */
 const unitOf=col=>milik(col).reduce((n,p)=>n+({n:1,b:1,r:2,q:4}[p.t]||0),0);
 const az=Math.max(0,Math.min(1,(unitOf('w')+unitOf('b'))/24));
 const ph=az<0.34?0:1;
 let fase='tengah';
 if(az<0.34)fase='akhir';
 else if(+fen.split(' ')[5]<=12&&az>0.85)fase='pembukaan';

 /* nilai posisi bidak: rumus, bukan tabel 64 angka, supaya berkas tetap kecil */
 const pstOf=p=>{
  const pusat=tengah(p);
  if(p.t==='p'){
   const maju=(p.c==='w'?p.r-2:7-p.r);
   return 0.055*maju+(p.f>=3&&p.f<=4?0.04:0)+(maju>=4?0.05:0);
  }
  if(p.t==='n')return 0.085*(3.5-pusat);
  if(p.t==='b')return 0.05*(3.5-pusat);
  if(p.t==='r')return 0.02*(3.5-pusat)+((p.c==='w'?p.r===7:p.r===2)?0.16:0);
  if(p.t==='q')return 0.025*(3.5-pusat);
  return 0;
 };

 const filesOf=col=>new Set(milik(col,'p').map(p=>p.f));
 const fw=filesOf('w'),fb=filesOf('b');
 const ganda=col=>{const n={};milik(col,'p').forEach(p=>{n[p.f]=(n[p.f]||0)+1});return Object.values(n).reduce((s,v)=>s+Math.max(0,v-1),0)};
 const terasing=col=>{const own=filesOf(col);return milik(col,'p').filter(p=>!own.has(p.f-1)&&!own.has(p.f+1)).length};
 const pulau=col=>{const f=[...filesOf(col)].sort((x,y)=>x-y);let n=0;for(let i=0;i<f.length;i++)if(i===0||f[i]-f[i-1]>1)n++;return n};
 const bebas=col=>milik(col,'p').filter(p=>isPassed(c,p.k,col));
 const nilaiBebas=col=>bebas(col).reduce((s,p)=>{
  const maju=(col==='w'?p.r-2:7-p.r);                 /* 0..5 dari garis sendiri */
  return s+0.12+0.13*maju;                            /* pengali akhir ada di TAJAM */
 },0);
 const terbelakang=col=>milik(col,'p').filter(p=>{
  const maju=col==='w'?1:-1,depan=offset(p.k,0,maju);
  if(!depan||c.get(depan))return false;                /* bukan petak kosong di depan */
  const tetangga=milik(col,'p').filter(q=>Math.abs(q.f-p.f)===1);
  if(tetangga.some(q=>(col==='w'?q.r>=p.r:q.r<=p.r)))return false;  /* ada pendukung sebaris */
  return enemyPawnAttacks(c,depan,col);
}).length;

 const mob=col=>{                                     /* langkah legal yang tersedia */
  try{
   if(c.turn()===col)return c.moves().length;
   const bagian=fen.split(' ');
   bagian[1]=col;bagian[3]='-';
   return new Chess(bagian.join(' ')).moves().length;
  }catch(e){return 0}
 };
 const ruangOf=col=>milik(col,'p').filter(p=>col==='w'?p.r>=5:p.r<=4).length;

 const rajaOf=col=>{
  const k=kingSquare(c,col);
  if(!k)return 0;
  const op=col==='w'?'b':'w',dir=col==='w'?1:-1,f=fileIdx(k),r=rankIdx(k);
  let s=0;
  const bentengkan=col==='w'?(k==='g1'||k==='c1'):(k==='g8'||k==='c8');
  if(bentengkan)s+=0.28;
  for(const df of [-1,0,1]){
   const depan=offset(k,df,dir),dua=offset(k,df,dir*2);
   for(const sq of [depan,dua]){
    if(!sq)continue;
    const q=c.get(sq);
    if(q&&q.type==='p'&&q.color===col){s+=sq===depan?0.11:0.06;break}
   }
  }
  if(!pionDiDepan(col,f,r,dir))s-=0.18;               /* tidak ada pion di depan raja */
  let serang=0;
  const ring=[k];
  for(const [x,y] of DIR8){const n=offset(k,x,y);if(n)ring.push(n)}
  for(const sq of ring)for(const a of attackersOf(c,sq,op))serang+=NILAI[c.get(a).type]||0;
  s-=0.018*serang;
  return s;
 };
 /* Ada pion sendiri di depan raja? (diukur dari petak raja, satu-dua petak ke depan) */
 function pionDiDepan(col,f,r,dir){
  for(let nr=r+dir;nr>=1&&nr<=8;nr+=dir){
   for(const df of [-1,0,1]){
    const nf=f+df;
    if(nf<0||nf>7)continue;
    const q=c.get('abcdefgh'[nf]+nr);
    if(q&&q.type==='p'&&q.color===col)return true;
   }
  }
  return false;
 }

 /* Raja aktif: jarak ke pusat + kedekatan dengan pion bebas sendiri (mengawal
    promosi). Hanya berarti di akhir permainan, jadi bobotnya dinaikkan TAJAM. */
 const rajaAktifOf=col=>{
  const k=kingSquare(c,col);
  if(!k)return 0;
  const f='abcdefgh'.indexOf(k[0]),r=Number(k[1]);
  let s=0.55*(3.5-tengah({f,r}))/3.5;
  for(const pb of bebas(col)){
   const d=Math.max(Math.abs(f-pb.f),Math.abs(r-pb.r));
   s+=d<=2?0.12:d<=4?0.05:0;
  }
  return s;
 };
 const bentengOf=col=>{
  let s=0;
  for(const p of milik(col,'r')){
   const ownCol=filesOf(col),opCol=filesOf(col==='w'?'b':'w');
   if(!ownCol.has(p.f)&&!opCol.has(p.f))s+=0.18;        /* jalur terbuka */
   else if(!ownCol.has(p.f))s+=0.09;                    /* jalur setengah terbuka */
   if(col==='w'?p.r===7:p.r===2)s+=0.20;                /* benteng di garis ke-7 */
  }
  return s;
 };
 const gajahOf=col=>{
  const bs=milik(col,'b');
  if(!bs.length)return 0;
  let s=bs.length>=2?0.28:0;
  const pion=milik(col,'p');
  for(const bb of bs){
   const same=pion.filter(p=>(p.f+p.r)%2===(bb.f+bb.r)%2).length;
   if(same>=4)s-=0.16;                                 /* gajah buruk: pion sendiri menutup diagonal */
  }
  return s;
 };
 const outpostOf=col=>{
  const dir=col==='w'?1:-1;
  return milik(col,'n').filter(p=>{
   const maju=col==='w'?(p.r>=4&&p.r<=6):(p.r>=3&&p.r<=5);
   return maju&&pawnDefends(c,p.k,col,dir)&&!enemyPawnAttacks(c,p.k,col);
  }).length;
 };
 const kudaTepiOf=col=>milik(col,'n').filter(p=>p.f===0||p.f===7).length;
 /* Bidak ringan ke atas yang bisa dimakan tanpa balasan. Pion sengaja tidak
    dihitung: serangan ke pion sering hanya menggoda (2.Nf3 vs e5), dan tanpa
    pencarian langkah hal itu lebih banyak menyesatkan daripada membantu. */
 const tergantungOf=col=>{
  const op=col==='w'?'b':'w';
  let s=0,daftar=[];
  for(const p of milik(col)){
   if(p.t!=='n'&&p.t!=='b'&&p.t!=='r'&&p.t!=='q')continue;
   const att=attackersOf(c,p.k,op);
   if(!att.length)continue;
   att.sort((x,y)=>(NILAI[c.get(x).type]||0)-(NILAI[c.get(y).type]||0));
   const termurah=c.get(att[0]).type;
   let gratis=!pembelaOf(c,p.k,col).length;              /* tanpa pembela: apa pun penyerangnya, hilang */
   if(!gratis){
    if(NILAI[termurah]>=NILAI[p.t])continue;             /* ditukar dengan bidak sama/mahal: bukan kerugian */
    try{
     const t=new Chess(fen);
     t.move({from:att[0],to:p.k});
     gratis=!pembelaOf(t,p.k,col).length;
    }catch(e){gratis=false}
   }
   if(gratis){s-=NILAI[p.t]*0.5;daftar.push({petak:p.k,bidak:p.t,nilai:NILAI[p.t]})}
  }
  return {s,daftar};
 };
 const pinOf=col=>{
  const k=kingSquare(c,col);
  if(!k)return 0;
  const op=col==='w'?'b':'w';
  let s=0;
  for(const [x,y] of DIR8){
   const dekat=firstOn(c,k,x,y);
   if(!dekat||dekat.color!==col||dekat.type==='k')continue;
   const jauh=firstOn(c,dekat.key,x,y);
   if(!jauh||jauh.color!==op)continue;
   const diagonal=x!==0&&y!==0;
   if(jauh.type==='q'||(diagonal&&jauh.type==='b')||(!diagonal&&jauh.type==='r'))s-=NILAI[dekat.type]*0.15;
  }
  return s;
 };

 const x={
  materi:matOf('w')-matOf('b'),
  pst:keping.reduce((s,p)=>s+(p.c==='w'?1:-1)*pstOf(p),0),
  pionGanda:ganda('b')-ganda('w'),
  pionTersendiri:terasing('b')-terasing('w'),
  pionBebas:nilaiBebas('w')-nilaiBebas('b'),
  pionTerbelakang:terbelakang('b')-terbelakang('w'),
  pulauPion:pulau('b')-pulau('w'),
  mobilitas:(mob('w')-mob('b'))/10,
  ruang:(ruangOf('w')-ruangOf('b'))/10,
  rajaAman:rajaOf('w')-rajaOf('b'),
  rajaAktif:rajaAktifOf('w')-rajaAktifOf('b'),
  bentengJalur:bentengOf('w')-bentengOf('b'),
  gajahBaik:gajahOf('w')-gajahOf('b'),
  outpost:outpostOf('w')-outpostOf('b'),
  kudaTepi:kudaTepiOf('b')-kudaTepiOf('w'),
  tergantung:tergantungOf('w').s-tergantungOf('b').s,
  pin:pinOf('w')-pinOf('b'),
  tempo:c.turn()==='w'?1:-1
 };
 const ciri={keping,milik,fase,ph,az,turn:c.turn(),
  bebas:{w:bebas('w'),b:bebas('b')},
  jalurTerbuka:[...'abcdefgh'].map((_,i)=>i).filter(i=>!fw.has(i)&&!fb.has(i)).map(i=>'abcdefgh'[i]),
  jalurSetengah:[...filesOf('w')].filter(i=>!fb.has(i)).map(i=>'abcdefgh'[i]),
  raja:{w:kingSquare(c,'w'),b:kingSquare(c,'b')},
  mob:{w:mob('w'),b:mob('b')},
  mat:{w:matOf('w'),b:matOf('b')},
  tergantung:{w:tergantungOf('w').daftar,b:tergantungOf('b').daftar}};
 const hasil={fen,x,ciri,fase,ph,az};
 if(FEN_CACHE.size>300)FEN_CACHE.clear();
 FEN_CACHE.set(fen,hasil);
 return hasil;
}

/* ---------- ancaman: apa yang bisa dilakukan pihak lain sekarang ---------- */
function ancaman(fen,f){
 const c=new Chess(fen),aku=c.turn(),lawan=aku==='w'?'b':'w',out=[];
 for(const p of f.ciri.keping){
  if(p.c!==aku)continue;
  if(p.t!=='n'&&p.t!=='b'&&p.t!=='r'&&p.t!=='q')continue;   /* bidak ringan ke atas saja */
  const att=attackersOf(c,p.k,lawan);
  if(!att.length)continue;
  att.sort((x,y)=>(NILAI[c.get(x).type]||0)-(NILAI[c.get(y).type]||0));
  const termurah=c.get(att[0]).type;
  const bela=pembelaOf(c,p.k,aku);
  let gratis=!bela.length;
  if(!gratis){
   if(NILAI[termurah]>=NILAI[p.t])continue;
   try{
    const t=new Chess(fen);
    t.move({from:att[0],to:p.k});
    gratis=!pembelaOf(t,p.k,aku);
   }catch(e){gratis=false}
  }
  if(gratis)out.push({jenis:'tergantung',petak:p.k,bidak:p.t,nilai:NILAI[p.t]});
  else if(termurah&&NILAI[termurah]<NILAI[p.t]*0.6)out.push({jenis:'kurang terjaga',petak:p.k,bidak:p.t,nilai:NILAI[p.t]*0.5});
 }
 out.sort((a,b)=>b.nilai-a.nilai);
 /* skakmat satu langkah untuk lawan */
 let mati=null;
 try{
  const bagian=fen.split(' ');
  bagian[1]=lawan;bagian[3]='-';
  const flip=new Chess(bagian.join(' '));
  const mv=flip.moves({verbose:true}).find(m=>(m.san||'').indexOf('#')>=0);
  if(mv)mati={dari:mv.from,ke:mv.to,san:mv.san};
 }catch(e){}
 return {tergantung:out.slice(0,2),mati,butuh:out.length>0||!!mati};
}

/* Kalau struktur tidak punya nama, rencananya tetap bukan kalimat template:
   diambil dari ciri yang paling merugikan pihak yang bergerak — diagnosis dari
   model itu sendiri. */
const DIAGNOSA={rajaAman:'amankan raja: selesaikan benteng dan tutup jalur menuju raja',
 tergantung:'selamatkan bidak yang bisa dimakan sebelum lawan sempat mengambilnya',
 mobilitas:'buka ruang: aktifkan bidak yang masih terkunci',
 pionBebas:'hentikan pion bebas lawan sebelum sampai ke garis promosi',
 bentengJalur:'tempatkan benteng di jalur terbuka sebelum bidak ringan habis',
 kudaTepi:'kembalikan kuda dari tepi ke pusat',
 pionTersendiri:'rapikan pion: jangan menambah petak lemah di sekitar pion terasing',
 pionGanda:'hindari menumpuk pion di satu jalur',
 pionTerbelakang:'lindungi pion terbelakang atau tukarkan',
 pulauPion:'satukan pulau pion supaya tidak mudah diserang',
 ruang:'rebut lebih banyak ruang di pusat',
 pin:'lepaskan bidak yang terikat atau pakai jalur lain',
 outpost:'cari titik kuat kuda sebelum bidak ringan habis',
 gajahBaik:'buka diagonal untuk gajah yang terkunci pion sendiri'};

/* ---------- rencana: kalimat singkat dari ciri posisi ---------- */
function rencana(f,enginePos){
 const aku=f.ciri.turn,out=[];
 const st=struktur(f);
 /* 'terbuka' dan 'tertutup' hanya label umum; kalau ada, diagnosis ciri yang
    paling merugikan lebih berguna daripada kalimat umum itu. */
 const lemah=st&&(st.kode==='terbuka'||st.kode==='tertutup');
 if(st&&!lemah)out.push(st.rencana);
 const bebas=f.ciri.bebas[aku];
 if(bebas.length&&out.length<2){
  const p=bebas[0];
  out.push('dorong pion bebas di '+p.k);
 }
 const bentengKu=f.ciri.keping.filter(p=>p.c===aku&&p.t==='r').map(p=>'abcdefgh'[p.f]);
 const jalur=bentengKu.filter(fc=>f.ciri.jalurTerbuka.includes(fc)||f.ciri.jalurSetengah.includes(fc));
 if(jalur.length&&!out.length)out.push('kuasai jalur '+jalur[0]+' dengan benteng');
 if(out.length<2&&(!st||lemah)){
  const w=bobotEfektif(f,null);
  const kandidat=KODE.map((k,j)=>({k,cp:w[j]*f.x[k]}))
   .filter(o=>DIAGNOSA[o.k])
   .sort((a,b)=>a.cp-b.cp);
  /* utamakan ciri yang benar-benar merugikan; kalau posisi sedang baik,
     sebutkan ciri yang paling lemah — tetap sesuatu yang bisa dikerjakan */
  const buruk=kandidat.filter(o=>o.cp<-8)[0];
  if(buruk)out.push(DIAGNOSA[buruk.k]);
  else if(f.fase==='akhir')out.push('aktifkan raja: di akhir permainan raja ikut bertarung');
  else out.push('aktifkan bidak yang paling pasif ke petak yang lebih aktif');
 }
 if(enginePos&&enginePos.pv&&enginePos.pv.length){
  const c=new Chess(f.fen),san=[];
  for(const u of enginePos.pv.slice(0,4)){
   try{const m=moveU(c,u);if(!m)break;san.push(m.san);c.move(m)}catch(e){break}
  }
  if(san.length)out.push('garis mesin: '+san.join(' '));
 }
 return out.slice(0,3);
}

/* ---------- nilai ---------- */
function nilai(fen,bobot){
 const f=fitur(fen);
 if(!f)return null;
 const w=bobotEfektif(f,bobot);
 const kunci=fen+'|'+(bobot?bobot.map(v=>Math.round(v)).join(','):'awal');
 const hit=NILAI_CACHE.get(kunci);
 if(hit)return hit;
 let total=0;
 const faktor=[];
 for(let j=0;j<KODE.length;j++){
  const cp=w[j]*f.x[KODE[j]];
  total+=cp;
  /* 'giliran' tetap masuk total, tapi tidak ditampilkan sebagai alasan posisi:
     hak langkah bukan sifat posisi yang bisa diperbaiki pemain. */
  if(Math.abs(cp)>=2&&KODE[j]!=='tempo')faktor.push({kode:KODE[j],label:NAMA[KODE[j]],cp});
 }
 faktor.sort((a,b)=>Math.abs(b.cp)-Math.abs(a.cp));
 const bulat=clamp(total,-15000,15000);
 const hasil={fen,fase:f.fase,total:Math.sign(bulat)*Math.round(Math.abs(bulat)),faktor:faktor.slice(0,6),
  ancaman:ancaman(fen,f),rencana:rencana(f,null),struktur:struktur(f),mob:f.ciri.mob,ciri:f.ciri};
 if(NILAI_CACHE.size>300)NILAI_CACHE.clear();
 NILAI_CACHE.set(kunci,hasil);
 return hasil;
}

/* ---------- pelatihan: satu lapis bobot, kuadrat terkecil ber-regularisasi ---------- */
function selesaikan(A,y){
 const n=y.length,M=A.map((row,i)=>row.concat([y[i]]));
 for(let i=0;i<n;i++){
  let p=i;
  for(let r=i+1;r<n;r++)if(Math.abs(M[r][i])>Math.abs(M[p][i]))p=r;
  if(Math.abs(M[p][i])<1e-9)return null;
  if(p!==i){const t=M[i];M[i]=M[p];M[p]=t}
  const d=M[i][i];
  for(let j=i;j<=n;j++)M[i][j]/=d;
  for(let r=0;r<n;r++){
   if(r===i)continue;
   const f=M[r][i];
   if(!f)continue;
   for(let j=i;j<=n;j++)M[r][j]-=f*M[i][j];
  }
 }
 return M.map(row=>row[n]);
}
function latih(daftar){
 if(!daftar||!daftar.length)return null;
 const K=KODE.length,iMat=KODE.indexOf('materi');
 const rows=daftar.filter(d=>d&&d.x&&d.x.length===K&&Number.isFinite(d.y));
 if(rows.length<12)return null;
 if(new Set(rows.map(d=>d.x.join(','))).size<6)return null;
 /* Materi tidak dipelajari: nilainya fakta catur (100 cp per pion), dan
    membiarkannya dicari bebas membuat kalibrasi hanyut karena ciri lain ikut
    membawa sebagian sinyal materi. Sisa penilaian mesin dipakai untuk belajar
    bobot posisional. */
 const susun=d=>{
  const t=1-(Number.isFinite(d.az)?d.az:1);
  return d.x.map((v,j)=>v*(1+(TAJAM[KODE[j]]-1)*t));
 };
 const sisa=rows.map(d=>{const xs=susun(d);return {x:xs,y:d.y-100*xs[iMat]}});
 const skala=new Array(K).fill(0);
 for(const d of sisa)for(let j=0;j<K;j++)skala[j]+=d.x[j]*d.x[j];
 for(let j=0;j<K;j++)skala[j]=Math.sqrt(skala[j])||1;
 const A=Array.from({length:K},()=>new Array(K).fill(0)),y=new Array(K).fill(0);
 for(let i=0;i<K;i++)A[i][i]=0.2;                     /* ridge: menghukum bobot liar */
 for(const d of sisa){
  const z=d.x.map((v,j)=>v/skala[j]);
  for(let i=0;i<K;i++){
   if(!z[i])continue;
   y[i]+=z[i]*d.y;
   for(let j=i;j<K;j++)if(z[j])A[i][j]+=z[i]*z[j];
  }
 }
 /* kolom materi dikunci di nol; bobotnya diisi 100 setelah selesai */
 for(let j=0;j<K;j++){A[iMat][j]=0;A[j][iMat]=0}
 A[iMat][iMat]=1;y[iMat]=0;
 for(let i=0;i<K;i++)for(let j=0;j<i;j++)A[i][j]=A[j][i];
 const v=selesaikan(A,y);
 if(!v)return null;
 const bobot=v.map((nil,j)=>j===iMat?100:clamp(nil/skala[j],-250,250));
 if(bobot.some(n=>!Number.isFinite(n)))return null;
 const pred=d=>susun(d).reduce((s,n,j)=>s+n*bobot[j],0);
 let se=0,sy=0;
 const rata=rows.reduce((s,d)=>s+d.y,0)/rows.length;
 for(const d of rows){const e=pred(d)-d.y;se+=e*e;sy+=(d.y-rata)*(d.y-rata)}
 const rmse=Math.sqrt(se/rows.length);
 const r2=sy?1-se/sy:0;
 if(rmse>320||r2<0.5)return null;                      /* tidak lebih baik dari tebakan: tolak */
 return {bobot,n:rows.length,rmse:Math.round(rmse),r:+Math.sqrt(Math.max(0,r2)).toFixed(2)};
}
/* ---------- struktur pion: memberi nama, bukan sekadar menghitung ----------
   Rencana selalu ditulis untuk pihak yang sedang bergerak, karena itulah yang
   dibutuhkan pemain. Nama struktur adalah kosakata pelatih, dan setiap nama
   membawa serta rencana yang memang lahir dari struktur itu. */
function struktur(f){
 if(!f||!f.ciri)return null;
 const pion=f.ciri.keping.filter(p=>p.t==='p');
 const ada=(col,k)=>pion.some(p=>p.c===col&&p.k===k);
 const fileAda=(col,i)=>pion.some(p=>p.c===col&&p.f===i);
 const aku=f.ciri.turn;
 const buat=(kode,nama,rencana)=>({kode,nama,rencana:rencana[aku]});

 /* landak (hedgehog): pion hitam a6-b6-d6, putih biasanya punya e4 */
 if(ada('b','a6')&&ada('b','b6')&&ada('b','d6'))
  return buat('landak','landak',{w:'batasi landak: a4 dan e5, jangan beri petak c5/b5',
   b:'tekan pusat dengan b5/c5, lalu aktifkan bidak dari dua baris pertama'});
 /* Carlsbad: c3-d4-e3 melawan c6-d5-e6 */
 if(ada('w','c3')&&ada('w','d4')&&ada('w','e3')&&ada('b','c6')&&ada('b','d5')&&ada('b','e6'))
  return buat('carlsbad','Carlsbad',{w:'serangan minoritas b4-b5 untuk membuka jalur c',
   b:'kuasai e5, tukar bidak ringan yang pasif, dan jaga petak c4'});
 /* rantai Prancis: d4-e5 melawan d5-e6 */
 if(ada('w','d4')&&ada('w','e5')&&ada('b','d5')&&ada('b','e6'))
  return buat('rantai','rantai Prancis',{w:'serang basis rantai e6 dengan f4-f5, bukan puncaknya',
   b:'tekan puncak e5 dengan c5 dan f6 sebelum Putih menutup sayap raja'});
 /* India Raja: d4-e4 melawan c5-d6-e5 */
 if(ada('w','d4')&&ada('w','e4')&&ada('b','c5')&&ada('b','d6')&&ada('b','e5'))
  return buat('kid','India Raja',{w:'tutup pusat lalu serang sayap raja dengan f4-f5-g4',
   b:'serang pusat dengan c5 dan f5, sebelum Putih menyelesaikan gempuran sayap raja'});
 /* Sisilia (Dragon/Yugoslav): e4-d4-f3 melawan a6-d6-e6 */
 if(ada('w','e4')&&ada('w','d4')&&ada('w','f3')&&ada('b','a6')&&ada('b','d6')&&ada('b','e6'))
  return buat('sisilia','Sisilia',{w:'gempur sayap raja dengan g4-h4-h5, tukar gajah gelap lawan',
   b:'serang pusat dengan d5/e5 dan tekan pion d4 sebelum gempuran datang'});
 /* Stonewall: c6-d5-e6-f5 */
 if(ada('b','c6')&&ada('b','d5')&&ada('b','e6')&&ada('b','f5'))
  return buat('stonewall','tembok batu (stonewall)',{w:'tukar gajah gelap dan pakai petak e5 sebelum tembok mengeras',
   b:'kunci pusat, lalu serang sayap raja lewat jalur e/h yang setengah terbuka'});
 /* IQP: pion d terasing milik satu pihak */
 const iw=fileAda('w',3)&&!fileAda('w',2)&&!fileAda('w',4);
 const ib=fileAda('b',3)&&!fileAda('b',2)&&!fileAda('b',4);
 if(iw!==ib)return buat('iqp','IQP '+(iw?'Putih':'Hitam'),iw
  ?{w:'jaga pion d4, aktifkan bidak ringan, jangan tukar terlalu banyak',
    b:'tukar bidak ringan, kuasai d5, dan serang pion d4 yang terasing'}
  :{w:'tukar bidak ringan, kuasai d4, dan serang pion d5 yang terasing',
    b:'jaga pion d5, aktifkan bidak ringan, jangan tukar terlalu banyak'});
 /* simetris: setiap pion putih punya kembaran hitam yang bercermin */
 const cermin=pion.filter(q=>q.c==='w').every(q=>pion.some(o=>o.c==='b'&&o.f===q.f&&o.r===9-q.r));
 if(cermin&&pion.length>=8)
  return buat('simetris','simetris',{w:'buka jalur, dahulukan bidak aktif, jangan tukar bidak yang menyerang lebih dulu',
   b:'buka jalur, dahulukan bidak aktif, jangan tukar bidak yang menyerang lebih dulu'});
 if(pion.length<=8)
  return buat('terbuka','terbuka',{w:'posisi terbuka: raja dan bidak aktif ikut bertarung',b:'posisi terbuka: raja dan bidak aktif ikut bertarung'});
 if(f.ciri.jalurTerbuka.length===0&&pion.length>=12)
  return buat('tertutup','tertutup',{w:'perbaiki bidak terlemah dan siapkan terobosan pion',
   b:'perbaiki bidak terlemah dan siapkan terobosan pion'});
 return null;
}

/* ---------- saran: satu langkah dicari dengan model itu sendiri ----------
   Ini yang membuat coach bisa memberi tahu, bukan cuma menilai. Semua langkah
   legal dicoba satu per satu, dinilai ulang dengan bobot yang sama, lalu
   diambil yang terbaik untuk pihak yang bergerak — beserta ciri yang berubah.
   Kedalaman satu langkah dengan sengaja: ini saran, bukan pengganti mesin, dan
   panel selalu menyebut bahwa mesin tetap punya jawaban sendiri. */
const SARAN_CACHE=new Map();
function saran(fen,bobot){
 const f=fitur(fen);
 if(!f)return null;
 const kunci=fen+'|'+(bobot?bobot.map(v=>Math.round(v)).join(','):'awal');
 if(SARAN_CACHE.has(kunci))return SARAN_CACHE.get(kunci);
 const aku=f.ciri.turn,sgn=aku==='w'?1:-1,w=bobotEfektif(f,bobot);
 const nilaiX=(g,wj)=>sgn*KODE.reduce((t,k,j)=>t+wj[j]*g.x[k],0);
 const dasar=nilaiX(f,w);
 let daftar;
 try{daftar=new Chess(fen).moves({verbose:true})}catch(e){return null}
 if(daftar.length>80)return null;
 let best=null;
 for(const m of daftar){
  let g=null;
  try{
   const t=new Chess(fen);
   t.move({from:m.from,to:m.to,promotion:m.promotion});
   g=fitur(t.fen());
  }catch(e){continue}
  if(!g)continue;
  /* Koreksi taktis: ciri 'tergantung' hanya memotong setengah nilai bidak
     (karena di posisi biasa bidak masih bisa diselamatkan). Di posisi anak
     giliran lawan, bidak itu benar-benar hilang — jadi sisa setengahnya
     dipotong di sini, supaya saran tidak merekomendasikan langkah yang
     membuang bidak (mis. Nxc6 yang dibalas bxc6). */
  const hang=(g.ciri.tergantung[aku]||[]).reduce((t,o)=>t+o.nilai,0);
  const skor=nilaiX(g,bobotEfektif(g,bobot))-100*hang;
  if(!best||skor>best.skor)best={skor,g,san:m.san,dari:m.from,ke:m.to};
 }
 if(!best)return null;
 const wb=bobotEfektif(best.g,bobot);
 /* Alasan selalu dari sudut pandang pihak yang bergerak: ciri yang membaik
    bernilai positif, apa pun warnanya. */
 const alasan=KODE.filter(k=>k!=='tempo')
  .map(k=>{const j=KODE.indexOf(k);return {label:NAMA[k],cp:sgn*(wb[j]*best.g.x[k]-w[j]*f.x[k])}})
  .filter(o=>o.cp>=12)
  .sort((a,b)=>b.cp-a.cp)
  .slice(0,2);
 const hasil={san:best.san,dari:best.dari,ke:best.ke,untung:Math.round(best.skor-dasar),alasan,cakupan:daftar.length};
 if(SARAN_CACHE.size>200)SARAN_CACHE.clear();
 SARAN_CACHE.set(kunci,hasil);
 return hasil;
}

return {KODE,NAMA,TAJAM,fitur,nilai,latih,bobotAwal,bobotEfektif,ancaman,rencana,struktur,saran};
})();

/* ---------- panel "Penilai posisi" ---------- */
let penilaiModel=null,penilaiUntuk=-1;
function penilaiBobot(){
 if(!positions||!positions.length)return {bobot:null,info:null};
 const sidik=positions.length+':'+positions.reduce((s,p)=>s+Math.round(p&&Number.isFinite(p.cp)?p.cp:0),0);
 if(penilaiUntuk===sidik)return penilaiModel;
 penilaiUntuk=sidik;
 penilaiModel={bobot:null,info:null};
 try{
  const sampel=positions.filter(p=>p&&Number.isFinite(p.cp)&&!p.mate&&Math.abs(p.cp)<1200)
   .map(p=>{const f=Penilai.fitur(p.fen);return f?{x:Penilai.KODE.map(k=>f.x[k]),az:f.az,y:p.cp}:null})
   .filter(Boolean);
  const hasil=Penilai.latih(sampel);
  if(hasil)penilaiModel={bobot:hasil.bobot,info:hasil};
 }catch(e){}
 return penilaiModel;
}
const penilaiAngka=cp=>(cp>0?'+':cp<0?'\u2212':'')+(Math.abs(cp)/100).toFixed(2).replace('.',',');
function penilaiPutusan(cp){
 const a=Math.abs(cp),siapa=cp>0?'Putih':'Hitam';
 if(a>9000)return siapa+' punya skakmat paksa';
 if(a<25)return 'seimbang';
 if(a<70)return siapa+' sedikit lebih baik';
 if(a<160)return siapa+' lebih baik';
 if(a<450)return siapa+' unggul';
 return siapa+' menang besar';
}
/* Apa yang berubah karena langkah terakhir — dijelaskan dengan satuan cp. */
function penilaiPerubahan(bobot){
 if(current<1||!positions[current-1])return '';
 const fa=Penilai.fitur(positions[current-1].fen),fb=Penilai.fitur(positions[current].fen);
 if(!fa||!fb)return '';
 const wa=Penilai.bobotEfektif(fa,bobot),wb=Penilai.bobotEfektif(fb,bobot);
 const delta=Penilai.KODE.filter(k=>k!=='tempo').map(k=>{
  const j=Penilai.KODE.indexOf(k);
  return {label:Penilai.NAMA[k],cp:wb[j]*fb.x[k]-wa[j]*fa.x[k]};
 })
  .filter(o=>Math.abs(o.cp)>=14)
  .sort((a,b)=>Math.abs(b.cp)-Math.abs(a.cp))
  .slice(0,2);
 if(!delta.length)return '';
 const m=moves[current-1];
 const pembuka=m?(m.color==='w'?'Putih':'Hitam')+' '+m.san+' mengubah':'langkah ini mengubah';
 return pembuka+': '+delta.map(o=>penilaiAngka(o.cp)+' '+o.label).join(', ');
}
function paintPenilai(){
 const box=$('penilai');
 if(!box)return;
 if($('result').hidden||!positions.length){box.hidden=true;return}
 const p=positions[current];
 if(!p)return;
 const {bobot,info}=penilaiBobot();
 const n=Penilai.nilai(p.fen,bobot);
 const f=Penilai.fitur(p.fen);
 if(!n||!f){box.hidden=true;return}
 const mesin=Number.isFinite(p.cp)?Math.round(p.cp):null;
 const total=p.mate?0:(mesin==null?n.total:mesin);
 const kunci=[p.fen,info?info.r:'0',current,Math.round(total/20)].join('|');
 if(box.__kunci===kunci&&!box.hidden)return;
 box.__kunci=kunci;

 const skor=Math.max(0,Math.min(1,win(total)));
 const asal=mesin==null
  ?(info?'model belajar dari '+info.n+' posisi':'model statis')
  :(info?'mesin + model belajar (r='+String(info.r).replace('.',',')+')':'mesin');
 const beda=mesin==null?null:Math.abs(mesin-n.total);
 const faktor=n.faktor.map(o=>{
  const lebar=Math.min(100,Math.abs(o.cp)/3);
  return '<div class="faktor"><span>'+escHtml(o.label)+'</span>'+
   '<i class="'+(o.cp>=0?'up':'down')+'" style="--lebar:'+lebar.toFixed(0)+'%"></i>'+
   '<b>'+penilaiAngka(o.cp)+'</b></div>';
 }).join('');
 const anc=n.ancaman;
 let ancamanTeks='tidak ada bidak yang bisa dimakan gratis';
 if(anc.mati)ancamanTeks='lawan punya skakmat dalam satu langkah ('+escHtml(anc.mati.san)+')';
 else if(anc.tergantung.length){
  ancamanTeks=anc.tergantung.map(o=>(names[o.bidak]||'bidak')+' '+o.petak+' '+o.jenis).join(' · ')+' — lawan bisa memanfaatkannya';
 }
 const plans=Penilai.rencana(f,p);
 const st=n.struktur;
 const rencanaTeks=plans.length?plans.join(' · '):'jaga keseimbangan dan perbaiki bidak terlemah';
 const perubahan=penilaiPerubahan(bobot);
 const fase={pembukaan:'pembukaan',tengah:'permainan tengah',akhir:'akhir permainan'}[n.fase]||n.fase;
 const selisih=Math.round(material(p.fen));
 const materiTeks=selisih===0?'materi seimbang':(selisih>0?'Putih +':'Hitam +')+Math.abs(selisih);
 const posisiPutih=(skor*100).toFixed(0);
 box.innerHTML=
  '<div class="between"><h3>Penilai posisi</h3><span class="muted">'+escHtml(asal)+'</span></div>'+
  '<div class="nilaiBar" role="img" aria-label="Peluang Putih '+posisiPutih+' persen"><i style="width:'+posisiPutih+'%"></i></div>'+
  '<p class="nilaiUtama"><b>'+(p.mate?'#':penilaiAngka(total))+'</b> '+escHtml(p.mate?'skakmat — permainan sudah selesai':penilaiPutusan(total))+
  (beda!=null&&beda>12?' <span class="muted">· model '+penilaiAngka(n.total)+' (beda '+beda+' cp)</span>':'')+'</p>'+
  '<p class="nilaiFase">'+escHtml(fase)+(st?' · struktur '+escHtml(st.nama):'')+' · '+escHtml(materiTeks)+' · '+f.ciri.mob.w+' lawan '+f.ciri.mob.b+' langkah</p>'+
  (faktor?'<div class="faktorList">'+faktor+'</div>':'')+
  '<p class="nilaiCatatan"><b>Ancaman</b> '+ancamanTeks+'</p>'+
  '<p class="nilaiCatatan"><b>Rencana</b> '+escHtml(rencanaTeks)+'</p>'+
  '<p class="nilaiCatatan" data-peran="saran"><b>Saran</b> <span class="muted">mencari langkah terbaik…</span></p>'+
  (perubahan?'<p class="nilaiCatatan muted">'+escHtml(perubahan)+'</p>':'')+
  (info?'<p class="nilaiCatatan muted">model vs mesin: rata-rata selisih '+info.rmse+' cp dari '+info.n+' posisi</p>':'');
 box.hidden=false;

 /* Saran dihitung setelah panel tampil: satu langkah pencarian dengan model
    sendiri bisa makan ~100 ms pada posisi ramai, dan itu tidak boleh menahan
    gambar papan. Hasilnya diisi ke baris yang sudah ada. */
 box.__saranKunci=kunci;
 clearTimeout(box.__saranTimer);
 box.__saranTimer=setTimeout(()=>{
  if(box.__saranKunci!==kunci)return;
  const el=box.querySelector('[data-peran="saran"]');
  if(!el)return;
  let teks='tidak ada perbaikan yang jelas';
  const s=Penilai.saran(p.fen,bobot);
  if(s){
   teks=s.san+' ('+penilaiAngka(s.untung)+' cp'+(s.alasan.length?' · '+s.alasan.map(o=>penilaiAngka(o.cp)+' '+o.label).join(', '):'')+')';
   if(p.best&&p.best.length>=4&&p.best!==s.dari+s.ke){
    try{
     const c=new Chess(p.fen),m=moveU(c,p.best);
     if(m&&m.san)teks+=' · mesin memilih '+m.san;
    }catch(e){}
   }
  }
  el.innerHTML='<b>Saran</b> '+escHtml(teks);
 },0);
}
