/* Navigasi tampilan: grafik yang bisa diklik, tab, render langkah, auto-play,
dan pintasan keyboard. */
/* Papan analisis: klik untuk memilih, seret untuk memindahkan. Keduanya
   berujung di boardClick(), jadi aturan langkah tetap satu pintu. */
seretPapan($('board'),{
 petak:j=>coord(flipped?63-j:j),
 boleh:k=>{
  const p=positions[current];if(!p)return false;
  const c=new Chess(p.fen).get(k);
  return !!(c&&c.color===p.turn);
 },
 pilih:k=>{if(sel!==k)boardClick(k)},
 jatuh:(dari,ke)=>boardClick(ke),
 klik:k=>boardClick(k)
});
$('liveBtn').onclick=()=>{
 liveOn=!liveOn;
 try{localStorage.setItem('caturlab.live',liveOn?'1':'0')}catch(e){}
 liveBtnPaint();
 if(!liveOn){Live.stop();liveLastFen=null;paintLiveStrip(null)}
 else{liveLastFen=null;liveTick()}
 drawBoard();
};
try{const v=localStorage.getItem('caturlab.live');if(v!==null)liveOn=v==='1'}catch(e){}
liveBtnPaint();paintLiveStrip(null);
function graph(){if($('result').hidden)return;const G=mainGame||{moves,positions};const n=G.moves.length;if(!n)return;
 let el=$('graph'),w=el.clientWidth,h=el.clientHeight,d=devicePixelRatio||1;el.width=w*d;el.height=h*d;let ctx=el.getContext('2d');ctx.scale(d,d);ctx.fillStyle='#354946';ctx.fillRect(0,0,w,h);
 if(bookLine&&bookLine.depth&&!mainSaved){ctx.fillStyle='rgba(255,255,255,.09)';ctx.fillRect(0,0,Math.round(w*bookLine.depth/n),h)}
 ctx.beginPath();G.positions.forEach((q,i)=>ctx.lineTo(w*i/n,h*(1-win(q.cp)/100)));ctx.lineTo(w,h);ctx.lineTo(0,h);ctx.closePath();ctx.fillStyle='#dcece6';ctx.fill();
 const marks=[0,3,4,5];G.moves.forEach((m,i)=>{if(!marks.includes(m.label))return;const x=clamp(w*(i+1)/n,3,w-3),y=clamp(h*(1-win(G.positions[i+1].cp)/100),3,h-3);ctx.beginPath();ctx.arc(x,y,3.2,0,7);ctx.fillStyle=colors[m.label];ctx.fill();ctx.lineWidth=1.3;ctx.strokeStyle='#22332f';ctx.stroke()});
 ctx.fillStyle='#859b93';ctx.fillRect(0,h/2,w,1);
 const cur=mainSaved?(br?br.base:0):current;ctx.fillStyle='#00be8e';ctx.fillRect(clamp(w*cur/n-1.5,0,w-3),0,3,h)
 el.setAttribute('aria-valuemax',String(n));el.setAttribute('aria-valuenow',String(cur))}
/* Grafik yang bisa diklik: posisi x menentukan langkah. Tanpa ini #graph cuma
   dekorasi, padahal kursornya pointer dan aria-label-nya menjanjikan klik. */
$('graph').onclick=e=>{const G=mainGame||{moves};const n=G.moves.length;if(!n)return;const r=e.currentTarget.getBoundingClientRect();if(!r.width)return;go(Math.round(clamp((e.clientX-r.left)/r.width,0,1)*n))};

function tab(stats){$('stats').hidden=!stats;$('moves').hidden=stats;$('statTab').classList.toggle('active',stats);$('moveTab').classList.toggle('active',!stats);if(!stats)scrollMove()}
function scrollMove(){const btn=$('m'+current),list=$('moves');if(btn&&!list.hidden)list.scrollTop+=btn.getBoundingClientRect().top-list.getBoundingClientRect().top-list.clientHeight/2+20}
$('statTab').onclick=()=>tab(true);$('moveTab').onclick=()=>tab(false);
function render(n){const prev=current;$('m'+current)?.classList.remove('active');current=clamp(n,0,moves.length);if(current!==prev&&current>prev)sfxAt(current);$('m'+current)?.classList.add('active');sel=null;legalFrom=[];scrollMove();$('pos').textContent=`${current} / ${moves.length}`;$('first').disabled=$('prev').disabled=!current;$('next').disabled=$('last').disabled=current===moves.length;drawBoard();coach();graph();liveTick()}


function stop(){clearInterval(timer);timer=null;$('play').innerHTML=icon('play');$('play').title='Putar otomatis (Spasi)'}
function go(n){stop();render(n)}$('first').onclick=()=>go(0);$('prev').onclick=()=>go(current-1);$('next').onclick=()=>go(current+1);$('last').onclick=()=>go(moves.length);$('flip').onclick=()=>{flipped=!flipped;drawBoard()};$('play').onclick=()=>{if(timer){stop();return}if(current===moves.length)render(0);$('play').innerHTML=icon('pause');$('play').title='Jeda';timer=setInterval(()=>{render(current+1);if(current===moves.length)stop()},2000)};$('back').onclick=()=>{stop();Live.stop();liveLastFen=null;show('home')};document.addEventListener('keydown',e=>{if($('result').hidden||$('modal').open||e.ctrlKey||e.altKey||e.metaKey)return;
 /* Fokus dapat hak pertama: mengetik di kolom teks, dan Spasi/Enter di tombol
    berarti mengaktifkan tombol itu, bukan memutar otomatis. */
 const t=e.target,tag=t&&t.tagName?t.tagName:'';
 if(tag==='INPUT'||tag==='TEXTAREA'||tag==='SELECT'||(t&&t.isContentEditable))return;
 if((e.key===' '||e.key==='Enter')&&(tag==='BUTTON'||tag==='A'||(t&&t.getAttribute&&t.getAttribute('role')==='button')))return;
 const key={ArrowRight:'next',ArrowLeft:'prev',Home:'first',End:'last',' ':'play',f:'flip',F:'flip',m:'sound',M:'sound',l:'liveBtn',L:'liveBtn'}[e.key];if(key){e.preventDefault();$(key).click()}});
