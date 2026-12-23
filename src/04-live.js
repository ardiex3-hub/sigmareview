/* ---------------- analisis live (Stockfish 19 Lite) ---------------- */
const liveCache=new Map();
const Live=(()=>{
 let w=null,ready=false,running=false,cur=null,want=null,watch=null;
 function boot(){try{w=new Worker('stockfish-19-lite-single.js')}catch(e){w=null;return}
  w.onmessage=e=>{try{lines(String(e.data))}catch(err){}};
  w.onerror=()=>{ready=false;running=false;cur=null;try{w&&w.terminate()}catch(e){}w=null};
  w.postMessage('uci')}
 function lines(blob){
  for(const raw of blob.split('\n')){
   const line=raw.trim();if(!line)continue;
   if(line==='uciok'){ready=true;pump();continue}
   if(/^(?:abort|failed|error|exception)|wasm.*failed/i.test(line)){ready=false;running=false;cur=null;try{w&&w.terminate()}catch(e){}w=null;continue}
   if(line.startsWith('bestmove')){
    clearTimeout(watch);
    // only accept the result when the requested depth was actually reached,
    // otherwise an aborted search would overwrite the review with a shallow score
    if(cur&&cur.last&&cur.last.depth>=cur.d){if(cur.cb)cur.cb(Object.assign({},cur.last,{final:true}));liveCache.set(cur.fen,cur.last)}
    running=false;cur=null;settleEval();if(want)pump();continue}
   if(!running||!cur)continue;
   const d=parseLine(line,cur.fen);
   if(d){cur.last=d;if(cur.cb)cur.cb(d)}
  }
 }
 function parseLine(line,fen){
  if(!/^info /.test(line)||/(lowerbound|upperbound)/.test(line))return null;
  const m=line.match(/\bscore (cp|mate) (-?\d+)\b.*?\bpv\s+(\S.*)$/);
  if(!m)return null;
  const s=sign((fen.split(' ')[1])||'w'),n=+m[2],mate=m[1]==='mate',pv=m[3].trim().split(/\s+/);
  const dm=line.match(/\bdepth (\d+)/),nm=line.match(/\bnps (\d+)/);
  return {cp:s*(mate?((Math.sign(n)||-1)*(10000-Math.abs(n)*10)):n),distance:mate?s*n:null,depth:dm?+dm[1]:0,nps:nm?+nm[1]:0,best:pv[0],pv};
 }
 function pump(){
  if(!w||!ready||running||!want)return;
  cur=want;want=null;running=true;
  w.postMessage('position fen '+cur.fen);w.postMessage('go depth '+cur.d);
  clearTimeout(watch);watch=setTimeout(()=>{if(running&&cur){running=false;cur=null;if(want)pump()}},20000);
 }
 function ask(fen,d,cb){
  want={fen,d,cb};
  if(!w){boot();if(!w){want=null;return false}}
  if(!ready)return true;
  if(running){if(cur&&cur.fen===fen)return true;w.postMessage('stop');return true}
  pump();return true;
 }
 function stop(){want=null;clearTimeout(watch);if(w&&running){try{w.postMessage('stop')}catch(e){}}}
 function close(){want=null;cur=null;running=false;ready=false;clearTimeout(watch);try{w&&w.terminate()}catch(e){}w=null}
 return {ask,stop,close};
})();
function liveDepthNow(){return Math.min(24,depth+6)}
function liveBestUci(fen){if(!liveOn)return null;const d=liveCache.get(fen);return d&&d.best?d.best:null}
function npsFmt(n){if(!n)return '— nps';return n>=1e6?(n/1e6).toFixed(1)+' Mnps':Math.round(n/1000)+' knps'}
function paintArrow(uci){
 const el=$('board');if(!el)return;
 let svg=el.querySelector('svg.arrow');
 if(!uci||uci.length<4){if(svg)svg.remove();return}
 if(!svg){svg=document.createElementNS('http://www.w3.org/2000/svg','svg');svg.setAttribute('class','arrow');svg.setAttribute('viewBox','0 0 8 8');svg.setAttribute('aria-hidden','true');el.append(svg)}
 const point=k=>{const x=uci.charCodeAt(k)-97+.5,y=8.5-Number(uci[k+1]);return flipped?[8-x,8-y]:[x,y]};
 const [x,y]=point(0),[tx,ty]=point(2),angle=Math.atan2(ty-y,tx-x)*180/Math.PI;
 svg.innerHTML=`<g transform="translate(${x} ${y}) rotate(${angle})" opacity=".86" fill="#009b67"><path d="M0 -.09H${Math.hypot(ty-y,tx-x)-.34}v-.16l.44 .25-.44 .25v-.16H0Z"/></g>`;
}
function liveBtnPaint(){const b=$('liveBtn');if(!b)return;b.setAttribute('aria-pressed',String(liveOn));b.innerHTML='<span class="dot"></span>Live';b.title=(liveOn?'Matikan':'Nyalakan')+' analisis live (L)'}
function paintLiveStrip(d){
 const ev=$('liveEval'),meta=$('liveMeta'),best=$('liveBest');
 if(liveOn&&d)paintEval({cp:d.cp,distance:d.distance},!d.final);   // bilah ikut bergerak selama mesin mencari
 else if(!liveOn)paintEval(positions[current]||{},false);          // live mati: kembali ke nilai tersimpan
 if(!ev)return;
 if(!liveOn){ev.textContent='—';meta.textContent='live mati';best.textContent='';return}
 ev.textContent=d?fmt({cp:d.cp,distance:d.distance,mate:false}):'…';
 meta.textContent=d?('d'+d.depth+' · '+npsFmt(d.nps)):'menghitung…';
 const p=positions[current],mv=d&&d.best&&p?moveU(new Chess(p.fen),d.best):null;
 best.textContent=mv?'· terbaik '+mv.san:'';
}
/* Pencarian berhenti: hentikan denyut bilah. Bila hasilnya ditolak karena belum
   mencapai kedalaman yang diminta, bilah kembali ke nilai tersimpan supaya
   angka yang tampil selalu angka yang benar-benar dipakai review. */
function settleEval(){if(evalBar.hidup)paintEval(positions[current]||{},false)}
function liveTick(){
 if($('result').hidden)return;
 if(!liveOn){paintLiveStrip(null);return}
 const p=positions[current];if(!p)return;
 const fen=p.fen;
 if(liveLastFen===fen)return;
 liveLastFen=fen;
 paintLiveStrip(liveCache.get(fen)||null);
 const started=Live.ask(fen,liveDepthNow(),d=>{
  if(liveLastFen!==fen)return;
  paintLiveStrip(d);
  if(d.best&&d.best.length>=4&&liveOn)paintArrow(d.best);
  if(d.final)applyLiveEval(fen,d);
 });
 if(started===false){settleEval();$('liveMeta').textContent='engine tidak tersedia';$('liveEval').textContent='—';$('liveBest').textContent=''}
}
function applyLiveEval(fen,d){
 const idx=positions.findIndex(q=>q.fen===fen);if(idx<0)return;
 const inBranch=!!mainSaved,p=positions[idx];
 p.cp=d.cp;p.distance=d.distance;p.depthLive=d.depth;
 let changed=false;
 for(const j of [idx-1,idx]){
  if(j<0||j>=moves.length)continue;
  if(moves[j].book)continue;   // theory is judged by the book, never by a live score
  const a=positions[j],b=positions[j+1];if(!a||!b||a.cp==null||b.cp==null)continue;
  const before=moves[j].label;
  grade(moves[j],j);
  const m=moves[j];
  if(m.label0==null)m.label0=(before==null?m.label:before);
  m.liveChanged=m.label!==m.label0;
  if(before!==m.label)changed=true;
 }
 if(changed){if(inBranch)paintBranch();else{paintReview();drawBoard();$('m'+current)?.classList.add('active')}}
 graph();
}
