/* Gerak papan & bidak: cahaya yang mengikuti penunjuk di atas papan, bidak yang
masuk berurutan saat papan pertama kali digambar, kilat di petak asal/tujuan,
serpihan saat bidak tertangkap, raja yang bergoyang saat diskak, cincin promosi,
dan papan yang berguncang pelan saat skakmat.

Semua di sini hiasan: kalau pengguna meminta kurangi gerak, tidak ada ukuran
tata letak (jsdom), atau peramban tidak punya requestAnimationFrame, efeknya
dilewati dan papan tetap berfungsi seperti biasa. CSS-nya ada di bagian
"gerak papan & bidak" pada assets/app.css. */

'use strict';

const PapanGerak=(()=>{
 const halus=()=>typeof kurangiGerak==='function'&&kurangiGerak();
 const raf=cb=>typeof requestAnimationFrame==='function'?requestAnimationFrame(cb):setTimeout(cb,16);
 const PAPAN='.board';
 let aktif=false,tunggu=null,papan=null;

 const petak=(wadah,key)=>{
  if(!wadah||!key||!wadah.querySelector)return null;
  try{return wadah.querySelector('[data-square="'+key+'"]')}catch(e){return null}
 };
 /* Papan yang tahannya: kotak-kotak papan yang seluruhnya tersembunyi dilewati. */
 const hidup=w=>!!w&&!!w.children&&w.children.length>0;

 /* 1. Cahaya mengikuti penunjuk: dua variabel CSS (--bx, --by) dibaca oleh
    gradien radial di .board::after. Satu pembaruan per bingkai. */
 function pendar(e){
  if(halus()||!e||!e.target||!e.target.closest)return;
  const el=e.target.closest(PAPAN);
  if(el!==papan){
   if(papan){papan.style.removeProperty('--bx');papan.style.removeProperty('--by')}
   papan=el;
  }
  if(!el||tunggu)return;
  const x=e.clientX,y=e.clientY;
  tunggu=raf(()=>{
   tunggu=null;
   if(!papan||!papan.getBoundingClientRect)return;
   const r=papan.getBoundingClientRect();
   if(!r.width||!r.height)return;
   papan.style.setProperty('--bx',(100*(x-r.left)/r.width).toFixed(1)+'%');
   papan.style.setProperty('--by',(100*(y-r.top)/r.height).toFixed(1)+'%');
  });
 }

 /* 2. Bidak masuk berurutan (jeda diatur :nth-child di CSS). */
 function masuk(wadah){
  if(halus()||!hidup(wadah)||typeof wadah.offsetWidth!=='number')return false;
  wadah.classList.remove('papanMasuk');
  void wadah.offsetWidth;                  /* paksa tata ulang agar bisa diulang */
  wadah.classList.add('papanMasuk');
  clearTimeout(wadah.__papanMasuk);
  wadah.__papanMasuk=setTimeout(()=>wadah.classList.remove('papanMasuk'),1100);
  return true;
 }

 /* 3. Kilat di petak asal dan tujuan langkah yang baru digambar. */
 function kilat(wadah,dari,ke){
  if(halus())return 0;
  let n=0;
  for(const key of [dari,ke]){
   const sq=petak(wadah,key);
   if(!sq)continue;
   sq.classList.add('kilat');
   setTimeout(()=>sq.classList.remove('kilat'),950);
   n++;
  }
  return n;
 }

 /* 4. Serpihan di petak tujuan saat ada bidak yang tertangkap. */
 function serpih(wadah,key){
  if(halus())return 0;
  const sq=petak(wadah,key);
  if(!sq)return 0;
  const bungkus=document.createElement('span');
  bungkus.className='serpih';
  bungkus.setAttribute('aria-hidden','true');
  for(let i=0;i<8;i++){
   const b=document.createElement('i');
   const sudut=(Math.PI*2*i)/8+Math.random()*.5;
   const jarak=16+Math.random()*22;
   b.style.setProperty('--dx',Math.round(Math.cos(sudut)*jarak)+'%');
   b.style.setProperty('--dy',Math.round(Math.sin(sudut)*jarak)+'%');
   b.style.animationDelay=Math.round(Math.random()*70)+'ms';
   bungkus.append(b);
  }
  sq.append(bungkus);
  setTimeout(()=>{if(bungkus.parentNode)bungkus.remove()},760);
  return 8;
 }

 /* 5. Raja bergoyang saat diskak. */
 function skak(wadah,key){
  if(halus())return null;
  const sq=petak(wadah,key);
  if(!sq)return null;
  sq.classList.remove('goyang');
  void sq.offsetWidth;
  sq.classList.add('goyang');
  setTimeout(()=>sq.classList.remove('goyang'),720);
  return sq;
 }

 /* 6. Cincin promosi + percikan kecil. */
 function promosi(wadah,key){
  if(halus())return null;
  const sq=petak(wadah,key);
  if(!sq)return null;
  sq.classList.add('promosi');
  setTimeout(()=>sq.classList.remove('promosi'),800);
  if(typeof Gerak!=='undefined'&&Gerak.percikan)Gerak.percikan(sq,10);
  return sq;
 }

 /* 7. Guncangan pelan saat skakmat. */
 function mat(wadah){
  if(halus()||!wadah||!wadah.classList)return false;
  wadah.classList.remove('mat');
  void wadah.offsetWidth;
  wadah.classList.add('mat');
  setTimeout(()=>wadah.classList.remove('mat'),950);
  return true;
 }

 /* 8. Letak raja yang sedang berjalan (chess.js 0.10.3 tidak punya .square). */
 function rajaDi(c){
  if(!c||typeof c.board!=='function')return null;
  const b=c.board(),turn=typeof c.turn==='function'?c.turn():null;
  for(let r=0;r<8;r++)for(let f=0;f<8;f++){
   const s=b[r][f];
   if(s&&s.type==='k'&&s.color===turn)return 'abcdefgh'[f]+(8-r);
  }
  return null;
 }

 /* 9. Dipanggil sesudah papan digambar: satu tempat untuk semua reaksi. */
 function sesudah(wadah,info){
  if(!wadah||!info)return null;
  const hasil={masuk:false,kilat:0,serpih:0,skak:false,promosi:false,mat:false,baru:false};
  if(!info.isi)hasil.masuk=masuk(wadah);
  const m=info.langkah;
  /* Papan digambar ulang juga saat bidak sekadar dipilih atau petunjuk
     dinyalakan. Sidik langkah yang sama tidak dipentaskan dua kali supaya
     kilat dan serpihan tidak berkedip tanpa sebab. */
  const sidik=m&&typeof m==='object'?[m.from,m.to,m.promotion||'',m.flags||''].join('|'):'';
  const baru=!!sidik&&sidik!==wadah.__papanSidik;
  if(sidik)wadah.__papanSidik=sidik;
  hasil.baru=baru;
  if(baru){
   if(m.from||m.to)hasil.kilat=kilat(wadah,m.from,m.to);
   if(/[ce]/.test(m.flags||'')&&m.to)hasil.serpih=serpih(wadah,m.to);
   if(m.promotion&&m.to)hasil.promosi=!!promosi(wadah,m.to);
  }
  const c=info.catur;
  if(baru&&c&&typeof c.in_check==='function'&&c.in_check()){
   const raja=rajaDi(c);
   if(raja)hasil.skak=!!skak(wadah,raja);
   if(typeof c.in_checkmate==='function'&&c.in_checkmate())hasil.mat=mat(wadah);
  }
  return hasil;
 }

 /* 10. Pemasangan: satu pendengar untuk semua papan di halaman. */
 function pasang(){
  if(aktif)return aktif;
  aktif=true;
  if(document.addEventListener)document.addEventListener('pointermove',pendar,{passive:true});
  return aktif;
 }

 return {pasang,pendar,masuk,kilat,serpih,skak,promosi,mat,rajaDi,sesudah};
})();
PapanGerak.pasang();

/* Paragraf panduan, mengikuti pola modul lain yang menyisipkan keterangannya
   sendiri ke dialog bantuan. */
if(typeof $==='function'&&$('help')&&$('help').onclick){
 const panduanLama=$('help').onclick;
 $('help').onclick=()=>{
  panduanLama();
  const isi=$('modalBody');
  if(isi&&isi.insertAdjacentHTML)isi.insertAdjacentHTML('beforeend','<p><b>Gerak di papan.</b> Saat papan pertama kali muncul, bidak-bidaknya masuk berurutan dari lajur kiri ke kanan bersama sapuan cahaya. Setiap langkah baru membuat dua petaknya berkilat, langkah kuda melengkung seperti melompat, bidak yang tertangkap memercikkan serpihan, raja bergoyang dan berdenyut merah ketika diskak, promosi memunculkan cincin, dan papan berguncang pelan saat skakmat. Arahkan penunjuk ke papan untuk menyalakan cahaya lembut yang mengikuti kursor; titik langkah sah memantul masuk, dan petak tujuan yang sedang diseret berdenyut. Semua ini hiasan dan padam bila perangkat meminta kurangi gerak.</p>');
 };
}
