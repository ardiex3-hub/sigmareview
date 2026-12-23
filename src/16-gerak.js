/* Gerak antarmuka: sorot yang mengikuti jari/kursor, riak saat tombol ditekan,
percikan saat sesuatu berhasil, dan animasi masuk untuk tiap halaman.

Semua di sini hiasan. Kalau peramban tidak punya requestAnimationFrame, elemen
tidak punya ukuran (jsdom), atau pengguna meminta kurangi gerak, efeknya
dilewati — alur aplikasi tidak pernah bergantung pada berkas ini. CSS-nya ada
di bagian "gerak antarmuka" pada assets/app.css. */

'use strict';

const Gerak=(()=>{
 const halus=()=>typeof kurangiGerak==='function'&&kurangiGerak();
 const raf=cb=>typeof requestAnimationFrame==='function'?requestAnimationFrame(cb):setTimeout(cb,16);
 let aktif=false,nunggu=null,hover=null;

 /* Aturan tombol sasaran: petak papan (.sq) tidak ikut — papan punya geraknya
    sendiri (seret, angkat bidak, cincin tujuan) dan riak di sana justru ramai. */
 const SASARAN='button:not(.sq),a.link,[data-sorot]';

 /* 1. Sorot mengikuti penunjuk. Dua variabel CSS (--mx, --my) dibaca oleh
    gradien radial di CSS, jadi tidak ada elemen tambahan per tombol. */
 function sorot(e){
  if(halus())return;                       /* kurangi gerak: tanpa sorot mengikuti */
  const el=e.target&&e.target.closest?e.target.closest(SASARAN):null;
  if(el!==hover){
   if(hover){hover.style.removeProperty('--mx');hover.style.removeProperty('--my')}
   hover=el;
  }
  if(!el)return;
  const x=e.clientX,y=e.clientY;
  if(nunggu)return;                        /* satu pembaruan per bingkai */
  nunggu=raf(()=>{
   nunggu=null;
   if(!hover||!hover.getBoundingClientRect)return;
   const r=hover.getBoundingClientRect();
   if(!r.width||!r.height)return;
   hover.style.setProperty('--mx',Math.round(x-r.left)+'px');
   hover.style.setProperty('--my',Math.round(y-r.top)+'px');
  });
 }

 /* 2. Riak di titik tekan. */
 function riak(e){
  if(halus()||!e.target||!e.target.closest)return null;
  const btn=e.target.closest('button:not(.sq)');
  if(!btn||btn.disabled)return null;
  const r=btn.getBoundingClientRect();
  if(!r.width||!r.height)return null;
  const titikX=typeof e.clientX==='number'&&e.clientX?e.clientX:r.left+r.width/2;
  const titikY=typeof e.clientY==='number'&&e.clientY?e.clientY:r.top+r.height/2;
  const s=document.createElement('span');
  s.className='riak';
  s.setAttribute('aria-hidden','true');
  s.style.left=Math.round(titikX-r.left)+'px';
  s.style.top=Math.round(titikY-r.top)+'px';
  btn.append(s);
  const buang=()=>{if(s.parentNode)s.parentNode.removeChild(s)};
  s.addEventListener('animationend',buang,{once:true});
  setTimeout(buang,700);                   /* jaring pengaman bila animationend tidak datang */
  return s;
 }

 /* 3. Percikan saat berhasil (puzzle selesai, jawaban latihan benar). */
 function percikan(el,jumlah){
  if(halus()||!el||!el.getBoundingClientRect)return 0;
  const r=el.getBoundingClientRect();
  if(!r.width||!r.height)return 0;         /* tanpa ukuran, tidak ada yang bisa dipercikkan */
  const n=Math.max(6,Math.min(18,jumlah||12));
  const wadah=document.createElement('div');
  wadah.className='percikan';
  wadah.setAttribute('aria-hidden','true');
  wadah.style.left=Math.round(r.left+r.width/2)+'px';
  wadah.style.top=Math.round(r.top+r.height/2)+'px';
  for(let i=0;i<n;i++){
   const b=document.createElement('i');
   const sudut=(Math.PI*2*i)/n+Math.random()*.6;
   const jarak=34+Math.random()*46;
   b.style.setProperty('--dx',Math.round(Math.cos(sudut)*jarak)+'px');
   b.style.setProperty('--dy',Math.round(Math.sin(sudut)*jarak)+'px');
   b.style.animationDelay=Math.round(Math.random()*90)+'ms';
   wadah.append(b);
  }
  document.body.append(wadah);
  setTimeout(()=>{if(wadah.parentNode)wadah.parentNode.removeChild(wadah)},1200);
  return n;
 }

 /* 4. Halaman masuk: bagian yang baru tampil diberi kelas `masuk`, lalu
    anak-anaknya menyusul satu per satu. Jedanya ditulis inline supaya aturan
    animasi bawaan (#home>.panel dan sejenisnya) tidak perlu ditimpa dengan
    !important — yang justru akan mengalahkan matinya gerak saat pengguna
    memilih prefers-reduced-motion. */
 function masuk(sec){
  if(!sec||halus()||typeof sec.offsetWidth!=='number'||!sec.children)return false;
  const anak=[...sec.children].slice(0,8);
  sec.classList.remove('masuk');
  void sec.offsetWidth;                    /* paksa tata ulang agar animasi bisa diulang */
  anak.forEach((el,i)=>{el.style.animation='naikMasuk .52s var(--ease) '+(i*55)+'ms both'});
  sec.classList.add('masuk');
  clearTimeout(sec.__masukTimer);           /* satu pewaktu per bagian */
  sec.__masukTimer=setTimeout(()=>{
   for(const el of anak)el.style.removeProperty('animation');
   sec.classList.remove('masuk');
  },1400);
  return true;
 }

 /* 5. Garis kemajuan gulir di kepala halaman, plus bayangan begitu halaman
    mulai bergulir. Dua pendengar pasif, satu pembaruan per bingkai. */
 function gulir(){
  const bar=document.getElementById('gulir'),kepala=document.querySelector('header');
  if(!bar||!kepala||typeof addEventListener!=='function')return false;
  let nungguBingkai=false;
  const hitung=()=>{
   nungguBingkai=false;
   const akar=document.documentElement||{};
   const puncak=Math.max(1,(akar.scrollHeight||0)-(akar.clientHeight||0));
   const y=Math.min(puncak,Math.max(0,akar.scrollTop||window.pageYOffset||0));
   bar.style.transform='scaleX('+(y/puncak).toFixed(4)+')';
   if(kepala.classList)kepala.classList.toggle('scrolled',y>10);
  };
  const minta=()=>{if(nungguBingkai)return;nungguBingkai=true;raf(hitung)};
  addEventListener('scroll',minta,{passive:true});
  addEventListener('resize',minta,{passive:true});
  hitung();
  return true;
 }

 /* 6. Pemasangan: satu pendengar untuk seluruh halaman. */
 function pasang(){
  if(aktif)return aktif;
  aktif=true;
  if(document.addEventListener){
   document.addEventListener('pointermove',sorot,{passive:true});
   document.addEventListener('pointerdown',riak,{passive:true});
  }
  gulir();
  /* Halaman mana pun yang berubah dari tersembunyi menjadi tampil ikut
     beranimasi — termasuk yang dibuka lewat menu, yang tidak memanggil show(). */
  if(typeof MutationObserver==='function'){
   const mo=new MutationObserver(daftar=>{
    for(const ubah of daftar){
     const el=ubah.target;
     if(el&&!el.hidden&&el.tagName==='SECTION')masuk(el);
    }
   });
   for(const id of ['home','progress','result','training','puzzles']){
    const el=$(id);
    if(el)mo.observe(el,{attributes:true,attributeFilter:['hidden']});
   }
  }
  /* beranda saat pertama dibuka tidak diputar ulang: aturan `rise` bawaan
     sudah mengurus animasi masuk pertama */
  return aktif;
 }

 const api={pasang,sorot,riak,percikan,masuk,gulir};
 return api;
})();
Gerak.pasang();

/* Satu paragraf tambahan di panduan, mengikuti pola modul lain yang menyisipkan
   keterangannya sendiri ke dialog bantuan. */
if(typeof $==='function'&&$('help')&&$('help').onclick){
 const panduanLama=$('help').onclick;
 $('help').onclick=()=>{
  panduanLama();
  const isi=$('modalBody');
  if(isi&&isi.insertAdjacentHTML)isi.insertAdjacentHTML('beforeend','<p><b>Gerak antarmuka.</b> Tombol dan tautan memberi sorot yang mengikuti kursor atau jari, riak di titik tekan, dan tombol utama melepas kilau saat ditunjuk. Petak papan menyala pelan saat dilewati. Setiap halaman masuk dengan bagian-bagiannya menyusul berurutan, dan percikan kecil muncul saat puzzle atau latihan berhasil. Semua hiasan ini padam bila perangkat meminta kurangi gerak (prefers-reduced-motion).</p>');
 };
}
