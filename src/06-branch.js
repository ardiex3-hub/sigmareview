/* ---------------- cabang percobaan sendiri ---------------- */
function paintBranch(){
 const bar=$('branchBar'),inB=!!mainSaved;
 if(!br){bar.hidden=true}
 else{
  bar.hidden=false;
  const n=(inB?moves.length:(br.moves||[]).length);
  const theory=inB&&moves.length&&moves[moves.length-1].book;
  bar.innerHTML=inB
   ?`<span><b>Cabang</b> dari langkah ${br.baseNum} · ${n} langkah${theory?' · masih teori':''}</span><span class="row" style="gap:6px"><button type="button" id="branchBack">Kembali ke game</button><button type="button" id="branchClear">Hapus</button></span>`
   :`<span><b>Cabang tersimpan</b> dari langkah ${br.baseNum} · ${n} langkah</span><span class="row" style="gap:6px"><button type="button" id="branchResume">Lanjutkan</button><button type="button" id="branchClear">Hapus</button></span>`;
  if($('branchBack'))$('branchBack').onclick=exitBranch;
  if($('branchResume'))$('branchResume').onclick=resumeBranch;
  if($('branchClear'))$('branchClear').onclick=dropBranch;
 }
 $('tryHint').hidden=inB;
 $('summary').textContent=inB?`Cabang percobaan · depth ${liveDepthNow()}`:`Stockfish 19 Lite · Depth ${depth}`;
 if(inB){
  $('moves').innerHTML='';
  if(!moves.length){$('moves').innerHTML='<p class="muted" style="font-size:13px;padding:8px 2px">Belum ada langkah. Klik atau seret bidak ke petak tujuan untuk mulai bercabang.</p>';return}
  let row;
  moves.forEach((m,i)=>{if(!row||m.color==='w'){row=document.createElement('div');row.className='moveRow';row.innerHTML=`<span>${positions[i].num}.</span>`+(m.color==='b'?'<span>…</span>':'')+'<span class="muted" style="font-size:11px;margin-left:4px">cabang</span>';$('moves').append(row)}const btn=document.createElement('button');btn.id='m'+(i+1);btn.innerHTML=moveBtn(m);btn.onclick=()=>go(i+1);row.append(btn)});
 }
}
function beginBranch(){
 const key=(BOOK&&bookLine&&current<=bookLine.depth)?moves.slice(0,current).map(uci).join(' '):null;
 mainSaved={moves,positions,current};
 moves=[];positions=[Object.assign({},mainSaved.positions[current])];current=0;   // clone: branch analysis must never rewrite the original review
 br={base:mainSaved.current,baseNum:mainSaved.positions[mainSaved.current].num,moves,positions,current:0,key};
 sel=null;legalFrom=[];liveLastFen=null;
 papanFx={current:0,moves};   // cabang mulai dari posisi nol: langkah pertamanya tetap beranimasi
 paintBranch();
}
function commitMove(from,to,promo){
 if(!mainSaved)beginBranch();
 const p=positions[current];if(!p)return;
 const c=new Chess(p.fen),m=c.move({from,to,promotion:promo||'q'});
 sel=null;legalFrom=[];
 if(!m){drawBoard();return}
 if(current<moves.length){moves.length=current;positions.length=current+1}
 moves.push(m);
 positions.push({fen:c.fen(),turn:c.turn(),num:+c.fen().split(' ')[5],mat:material(c.fen()),draw:c.in_draw(),mate:c.in_checkmate(),cp:null,best:null,pv:[],distance:null,branch:true});
 current=moves.length;br.current=current;
 {const hit=BOOK&&br.key?lookupBook(br.key+' '+uci(m)):null;m.book=!!hit;m.bookName=hit?hit.name:null;if(BOOK&&br.key)br.key=hit?br.key+' '+uci(m):null}
 paintBranch();render(current);
}
function exitBranch(){
 if(!mainSaved)return;
 br.moves=moves;br.positions=positions;br.current=current;
 const back=br.base;
 moves=mainSaved.moves;positions=mainSaved.positions;current=mainSaved.current;
 mainSaved=null;sel=null;legalFrom=[];liveLastFen=null;papanFx=null;   // papan berganti daftar langkah: jangan animasi
 markBook();paintReview();paintBranch();render(Math.min(back,moves.length));
}
function resumeBranch(){
 if(!br||mainSaved||!br.moves)return;
 mainSaved={moves,positions,current};
 moves=br.moves;positions=br.positions;current=br.current||moves.length;
 sel=null;legalFrom=[];liveLastFen=null;papanFx=null;
 paintBranch();render(current);
}
function dropBranch(){
 if(mainSaved){moves=mainSaved.moves;positions=mainSaved.positions;current=mainSaved.current;mainSaved=null}
 br=null;sel=null;legalFrom=[];liveLastFen=null;papanFx=null;
 paintReview();paintBranch();render(current);
}
function promoPick(color,cb){
 $('promoOptions').replaceChildren();
 for(const t of ['q','r','b','n']){
  const b=document.createElement('button');
  b.innerHTML=`<img src="${pieceUrl(color,t)}" alt="">${names[t]}`;
  b.onclick=()=>{$('promo').close();cb(t)};
  $('promoOptions').append(b);
 }
 $('promo').showModal();
}
function boardClick(key){
 if($('result').hidden||!key)return;
 const p=positions[current];if(!p)return;
 if(sel){
  const cands=legalFrom.filter(x=>x.to===key);
  if(cands.length){
   const from=sel;sel=null;legalFrom=[];drawBoard();
   if(cands.length>1&&cands[0].promotion)promoPick(p.turn,t=>commitMove(from,key,t));
   else commitMove(from,key,cands[0].promotion||null);
   return;
  }
 }
 const c=new Chess(p.fen),piece=c.get(key);
 if(piece&&piece.color===p.turn){sel=(sel===key?null:key);legalFrom=sel?c.moves({square:key,verbose:true}):[];drawBoard();return}
 if(sel){sel=null;legalFrom=[];drawBoard()}
}
