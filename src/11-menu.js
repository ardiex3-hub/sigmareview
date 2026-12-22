/* Menu utama di kepala halaman.
   Di layar lebar tampil sebagai deretan tombol di antara logo dan alat;
   di layar sempit berubah menjadi tombol burger + panel lipat di bawah header.
   Tidak ada rute baru: setiap tombol hanya memindahkan tampilan yang sudah ada
   (review, latihan, laporan, impor) atau membuka panduan. */

'use strict';
const SiteMenu=(()=>{
  const nav=$('siteMenu'),trigger=$('menuBtn');
  const header=nav&&nav.closest?nav.closest('header'):null;
  const items=nav?Array.from(nav.querySelectorAll('button[data-go]')):[];
  const calm=()=>!!(window.matchMedia&&matchMedia('(prefers-reduced-motion:reduce)').matches);
  let scrim=null;

  const scrollTo=el=>{
    if(!el||typeof el.scrollIntoView!=='function')return;
    el.scrollIntoView({behavior:calm()?'auto':'smooth',block:'center'});
  };
  const isOpen=()=>!!(header&&header.classList.contains('menuOpen'));
  const hasGame=()=>typeof moves!=='undefined'&&Array.isArray(moves)&&moves.length>1;

  /* --- buka / tutup panel --- */
  function ensureScrim(){
    if(scrim)return scrim;
    scrim=document.createElement('div');
    scrim.className='menuScrim';
    scrim.hidden=true;
    scrim.addEventListener('click',()=>close(true));
    document.body.appendChild(scrim);
    return scrim;
  }
  function open(){
    if(!header||!trigger||isOpen())return;
    ensureScrim().hidden=false;
    header.classList.add('menuOpen');
    trigger.setAttribute('aria-expanded','true');
    document.addEventListener('keydown',onKey,true);
    if(items[0]&&items[0].focus)items[0].focus({preventScroll:true});
  }
  function close(refocus){
    if(!isOpen()){
      if(trigger)trigger.setAttribute('aria-expanded','false');
      if(scrim)scrim.hidden=true;
      return;
    }
    header.classList.remove('menuOpen');
    trigger.setAttribute('aria-expanded','false');
    if(scrim)scrim.hidden=true;
    document.removeEventListener('keydown',onKey,true);
    if(refocus&&trigger)trigger.focus({preventScroll:true});
  }

  /* --- papan tombol: Esc menutup, panah berpindah butir --- */
  function onKey(e){
    if(e.key==='Escape'){e.preventDefault();close(true);return}
    if(!['ArrowDown','ArrowUp','Home','End'].includes(e.key))return;
    const list=items.filter(b=>!b.disabled);
    if(!list.length)return;
    const at=list.indexOf(document.activeElement);
    let next=at;
    if(e.key==='ArrowDown')next=(at+1)%list.length;
    else if(e.key==='ArrowUp')next=(at-1+list.length)%list.length;
    else if(e.key==='Home')next=0;
    else next=list.length-1;
    e.preventDefault();
    list[next].focus({preventScroll:true});
  }

  /* --- keadaan halaman --- */
  function state(){
    const box=$('training'),result=$('result'),puzzle=$('puzzles');
    if(puzzle&&!puzzle.hidden)return 'puzzle';
    if(box&&!box.hidden)return 'train';
    if(result&&!result.hidden)return 'review';
    return 'import';
  }
  function sync(){
    const cur=state();
    for(const b of items)b.setAttribute('aria-current',b.dataset.go===cur?'page':'false');
  }
  function hint(message){
    const box=$('importMsg')||$('error');
    if(box)box.textContent=message;
  }
  function leaveTraining(){
    const box=$('training');
    if(box)box.hidden=true;
  }
  function leavePuzzle(){
    const box=$('puzzles');
    if(box)box.hidden=true;
  }

  /* --- tujuan tiap butir --- */
  function go(target){
    close(false);
    if(target==='guide'){
      const help=$('help');
      if(help)help.click();
      sync();
      return;
    }
    if(target==='puzzle'){
      leaveTraining();
      if(window.Puzzle&&typeof window.Puzzle.open==='function')window.Puzzle.open();
      else hint('Mode puzzle tidak tersedia di halaman ini.');
      sync();
      return;
    }
    if(target==='train'){
      leavePuzzle();
      if(!hasGame()){
        hint('Analisis satu game dulu — setelah itu menu Latihan bisa dibuka.');
        leaveTraining();show('home');
      }else{
        const box=$('training'),puzzle=$('puzzle');
        if(box&&!box.hidden&&puzzle&&!puzzle.hidden){scrollTo(box);return sync()} /* sesi jalan: jangan diulang dari awal */
        if(typeof setupPractice==='function')setupPractice();
      }
      sync();
      return;
    }
    if(target==='report'||target==='review'){
      leavePuzzle();
      if(!hasGame()){
        hint('Belum ada game yang direview. Tempel PGN, lalu tekan Review game.');
        leaveTraining();show('home');
        sync();
        return;
      }
      leaveTraining();show('result');
      if(target==='report')scrollTo($('gameReport'));
      sync();
      return;
    }
    /* impor: kembali ke beranda dan siapkan kolom PGN */
    leaveTraining();leavePuzzle();show('home');
    const field=$('pgn');
    if(field)setTimeout(()=>{
      if(field.focus)field.focus({preventScroll:true});
      scrollTo(field.parentElement||field);
    },60);
    sync();
  }

  /* --- pemasangan --- */
  if(trigger)trigger.addEventListener('click',()=>{
    if(isOpen())close(true);else open();
  });
  for(const b of items)b.addEventListener('click',()=>go(b.dataset.go));

  /* keadaan aktif mengikuti bagian yang benar-benar terlihat */
  if(typeof MutationObserver==='function'){
    const mo=new MutationObserver(sync);
    for(const id of ['home','result','training','puzzles']){
      const el=$(id);
      if(el)mo.observe(el,{attributes:true,attributeFilter:['hidden']});
    }
  }
  if(window.matchMedia){
    const wide=matchMedia('(min-width:960px)');
    if(wide.addEventListener)wide.addEventListener('change',e=>{if(e.matches)close(false)});
  }
  sync();

  return {open,close,sync,go,state,isOpen};
})();
window.SiteMenu=SiteMenu;
