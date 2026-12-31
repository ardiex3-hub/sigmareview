/* Penilai posisi — model nilai yang bisa menjelaskan dirinya sendiri.

   Kenapa bukan jaringan saraf baru?
   Stockfish 19 Lite sudah menjalankan NNUE, jaringan saraf yang dilatih pada
   puluhan juta posisi. Menambahkan jaringan kedua di peramban akan (a) lebih
   lemah daripada mesin yang sudah ada, (b) menambah unduhan model dan memakan
   anggaran jalur kritis yang tinggal ~1 KB, dan (c) tetap kotak-hitam: tidak
   bisa menjawab "kenapa posisi ini dinilai begitu".

   Jadi "neuron" di sini adalah satu lapis bobot (perceptron) di atas 17 ciri
   posisi yang bisa dibaca manusia. Bobot awalnya berisi pengetahuan catur,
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
 'mobilitas','ruang','rajaAman','bentengJalur','gajahBaik','outpost','kudaTepi','tergantung','pin','tempo'];
const NAMA={materi:'materi',pst:'penempatan bidak',pionGanda:'pion ganda',pionTersendiri:'pion terasing',
 pionBebas:'pion bebas',pionTerbelakang:'pion terbelakang',pulauPion:'pulau pion',mobilitas:'kebebasan bidak',
 ruang:'ruang',rajaAman:'keamanan raja',bentengJalur:'benteng di jalur',gajahBaik:'pasangan gajah',
 outpost:'kuda di titik kuat',kudaTepi:'kuda di tepi',tergantung:'bidak tergantung',pin:'bidak terikat',
 tempo:'giliran'};
/* Bobot awal (centipawn per satuan ciri) — pengetahuan catur, bukan hasil
   latihan. Menjadi cadangan saat data mesin belum cukup untuk melatih. */
const AWAL={materi:100,pst:100,pionGanda:-14,pionTersendiri:-16,pionBebas:100,pionTerbelakang:-11,
 pulauPion:-7,mobilitas:45,ruang:100,rajaAman:100,bentengJalur:15,gajahBaik:15,outpost:17,
 kudaTepi:-12,tergantung:100,pin:100,tempo:8};
const NILAI={p:1,n:3.2,b:3.3,r:5,q:9,k:0};
const FEN_CACHE=new Map(), NILAI_CACHE=new Map();
const DIR8=[[1,1],[1,-1],[-1,1],[-1,-1],[1,0],[-1,0],[0,1],[0,-1]];

const bobotAwal=()=>KODE.map(k=>AWAL[k]);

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
 let fase='tengah',ph=1;
 if(ratu===0&&nonPion<=20){fase='akhir';ph=0}
 else if(nonPion<=14){fase='akhir';ph=0.15}
 else if(+fen.split(' ')[5]<=12&&ratu===2){fase='pembukaan';ph=1}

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
  return s+(0.12+0.13*maju)*(ph?1:1.5);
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
  if(!ph)s+=0.10*(3.5-tengah({f,r}));                  /* akhir permainan: raja aktif itu baik */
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
  let s=0;
  for(const p of milik(col)){
   if(p.t!=='n'&&p.t!=='b'&&p.t!=='r'&&p.t!=='q')continue;
   const att=attackersOf(c,p.k,op);
   if(!att.length)continue;
   att.sort((x,y)=>(NILAI[c.get(x).type]||0)-(NILAI[c.get(y).type]||0));
   const termurah=c.get(att[0]).type;
   let gratis=!attackersOf(c,p.k,col).length;             /* tanpa pembela: apa pun penyerangnya, hilang */
   if(!gratis){
    if(NILAI[termurah]>=NILAI[p.t])continue;             /* ditukar dengan bidak sama/mahal: bukan kerugian */
    try{
     const t=new Chess(fen);
     t.move({from:att[0],to:p.k});
     gratis=!attackersOf(t,p.k,col).length;
    }catch(e){gratis=false}
   }
   if(gratis)s-=NILAI[p.t]*0.5;
  }
  return s;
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
  bentengJalur:bentengOf('w')-bentengOf('b'),
  gajahBaik:gajahOf('w')-gajahOf('b'),
  outpost:outpostOf('w')-outpostOf('b'),
  kudaTepi:kudaTepiOf('b')-kudaTepiOf('w'),
  tergantung:tergantungOf('w')-tergantungOf('b'),
  pin:pinOf('w')-pinOf('b'),
  tempo:c.turn()==='w'?1:-1
 };
 const ciri={keping,milik,fase,ph,turn:c.turn(),
  bebas:{w:bebas('w'),b:bebas('b')},
  jalurTerbuka:[...'abcdefgh'].map((_,i)=>i).filter(i=>!fw.has(i)&&!fb.has(i)).map(i=>'abcdefgh'[i]),
  jalurSetengah:[...filesOf('w')].filter(i=>!fb.has(i)).map(i=>'abcdefgh'[i]),
  raja:{w:kingSquare(c,'w'),b:kingSquare(c,'b')},
  mob:{w:mob('w'),b:mob('b')},
  mat:{w:matOf('w'),b:matOf('b')}};
 const hasil={fen,x,ciri,fase,ph};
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
  const bela=attackersOf(c,p.k,aku);
  let gratis=!bela.length;
  if(!gratis){
   if(NILAI[termurah]>=NILAI[p.t])continue;
   try{
    const t=new Chess(fen);
    t.move({from:att[0],to:p.k});
    gratis=!attackersOf(t,p.k,aku);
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

/* ---------- rencana: kalimat singkat dari ciri posisi ---------- */
function rencana(f,enginePos){
 const aku=f.ciri.turn,out=[];
 const bebas=f.ciri.bebas[aku];
 if(bebas.length){
  const p=bebas[0];
  out.push('dorong pion bebas di '+p.k);
 }
 const bentengKu=f.ciri.keping.filter(p=>p.c===aku&&p.t==='r').map(p=>'abcdefgh'[p.f]);
 const jalur=bentengKu.filter(fc=>f.ciri.jalurTerbuka.includes(fc)||f.ciri.jalurSetengah.includes(fc));
 if(jalur.length&&!out.length)out.push('kuasai jalur '+jalur[0]+' dengan benteng');
 if(out.length<2){
  const kuda=f.ciri.keping.filter(p=>p.c===aku&&p.t==='n');
  if(kuda.length&&f.ph)out.push('cari titik kuat untuk kuda sebelum bidak ringan habis');
  else if(f.fase==='akhir')out.push('aktifkan raja: di akhir permainan raja ikut bertarung');
 }
 if(enginePos&&enginePos.pv&&enginePos.pv.length){
  const c=new Chess(f.fen),san=[];
  for(const u of enginePos.pv.slice(0,4)){
   try{const m=moveU(c,u);if(!m)break;san.push(m.san);c.move(m)}catch(e){break}
  }
  if(san.length)out.push('garis mesin: '+san.join(' '));
 }
 return out.slice(0,2);
}

/* ---------- nilai ---------- */
function nilai(fen,bobot){
 const f=fitur(fen);
 if(!f)return null;
 const w=(bobot&&bobot.length===KODE.length)?bobot:bobotAwal();
 const kunci=fen+'|'+w.map(v=>Math.round(v)).join(',');
 const hit=NILAI_CACHE.get(kunci);
 if(hit)return hit;
 let total=0;
 const faktor=[];
 for(let j=0;j<KODE.length;j++){
  const cp=w[j]*f.x[KODE[j]];
  total+=cp;
  if(Math.abs(cp)>=2)faktor.push({kode:KODE[j],label:NAMA[KODE[j]],cp});
 }
 faktor.sort((a,b)=>Math.abs(b.cp)-Math.abs(a.cp));
 const bulat=clamp(total,-15000,15000);
 const hasil={fen,fase:f.fase,total:Math.sign(bulat)*Math.round(Math.abs(bulat)),faktor:faktor.slice(0,6),
  ancaman:ancaman(fen,f),rencana:rencana(f,null),mob:f.ciri.mob,ciri:f.ciri};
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
 const sisa=rows.map(d=>({x:d.x,y:d.y-100*d.x[iMat]}));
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
 const pred=d=>d.x.reduce((s,n,j)=>s+n*bobot[j],0);
 let se=0,sy=0;
 const rata=rows.reduce((s,d)=>s+d.y,0)/rows.length;
 for(const d of rows){const e=pred(d)-d.y;se+=e*e;sy+=(d.y-rata)*(d.y-rata)}
 const rmse=Math.sqrt(se/rows.length);
 const r2=sy?1-se/sy:0;
 if(rmse>320||r2<0.5)return null;                      /* tidak lebih baik dari tebakan: tolak */
 return {bobot,n:rows.length,rmse:Math.round(rmse),r:+Math.sqrt(Math.max(0,r2)).toFixed(2)};
}
return {KODE,NAMA,fitur,nilai,latih,bobotAwal,ancaman,rencana};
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
   .map(p=>{const f=Penilai.fitur(p.fen);return f?{x:Penilai.KODE.map(k=>f.x[k]),y:p.cp}:null})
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
 const w=(bobot&&bobot.length===Penilai.KODE.length)?bobot:Penilai.bobotAwal();
 const delta=Penilai.KODE.filter(k=>k!=='tempo').map(k=>({label:Penilai.NAMA[k],cp:w[Penilai.KODE.indexOf(k)]*(fb.x[k]-fa.x[k])}))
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
  '<p class="nilaiFase">'+escHtml(fase)+' · '+escHtml(materiTeks)+' · '+f.ciri.mob.w+' lawan '+f.ciri.mob.b+' langkah</p>'+
  (faktor?'<div class="faktorList">'+faktor+'</div>':'')+
  '<p class="nilaiCatatan"><b>Ancaman</b> '+ancamanTeks+'</p>'+
  '<p class="nilaiCatatan"><b>Rencana</b> '+escHtml(rencanaTeks)+'</p>'+
  (perubahan?'<p class="nilaiCatatan muted">'+escHtml(perubahan)+'</p>':'');
 box.hidden=false;
}
