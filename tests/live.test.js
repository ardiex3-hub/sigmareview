const {JSDOM}=require('jsdom');
const {Chess}=require('chess.js');
const fs=require('fs');
const html=require('./lib/harness').pageHtml();
const EVALS=new Map();               // fen -> {cp (side to move), best, depth}
let bad=0;
const ok=(c,l,x)=>{console.log((c?'  OK   ':'  FAIL '),l,c?'':JSON.stringify(String(x)).slice(0,300));if(!c)bad++;};
const sleep=ms=>new Promise(r=>setTimeout(r,ms));

let instances=0;
function FakeWorker(){
 this.onmessage=null;this.onerror=null;this.searching=false;this.best='e2e4';instances++;
 setTimeout(()=>this.emit('uciok'),1);
}
FakeWorker.prototype.emit=function(s){this.onmessage&&this.onmessage({data:s})};
FakeWorker.prototype.postMessage=function(msg){
 if(msg==='uci'){this.emit('uciok');return}
 if(msg==='stop'){clearTimeout(this.timer);if(this.searching){this.searching=false;this.emit('bestmove '+this.best)}return}
 if(msg.startsWith('position fen ')){this.fen=msg.slice(13);return}
 if(msg.startsWith('go depth ')){
  const d=+msg.slice(9);this.searching=true;
  const e=EVALS.get(this.fen)||{cp:0,best:'e2e4'};
  this.emit(`info depth ${Math.max(1,d-3)} seldepth 8 score cp ${e.cp} nodes 1000 nps 400000 pv ${e.best}`);
  this.timer=setTimeout(()=>{if(!this.searching)return;
   this.best=e.best;
   this.emit(`info depth ${d} seldepth 14 score cp ${e.cp} nodes 5000 nps 900000 pv ${e.best}`);
   this.searching=false;this.emit('bestmove '+e.best)},6);
 }
};

function makeDom(workerOverride){
 const dom=new JSDOM(html,{runScripts:'dangerously',url:'http://localhost/',pretendToBeVisual:true,
  beforeParse(w){
   w.Chess=Chess;w.Worker=workerOverride||FakeWorker;
   w.matchMedia=()=>({matches:false,addEventListener(){},removeEventListener(){},addListener(){},removeListener(){}});
   if(w.HTMLDialogElement){w.HTMLDialogElement.prototype.showModal=function(){this.open=true};w.HTMLDialogElement.prototype.close=function(){this.open=false}}
   const ctx=new Proxy({},{get:(t,k)=>(k in t?t[k]:()=>{}),set:(t,k,v)=>{t[k]=v;return true}});
   w.HTMLCanvasElement.prototype.getContext=()=>ctx;
   w.HTMLCanvasElement.prototype.getBoundingClientRect=()=>({left:0,top:0,width:600,height:90,right:600,bottom:90});
   Object.defineProperty(w.HTMLElement.prototype,'clientWidth',{configurable:true,get(){return 600}});
   Object.defineProperty(w.HTMLElement.prototype,'clientHeight',{configurable:true,get(){return 90}});
  }});
 return dom.window;
}
function loadFixture(w){
 const ucis=['e2e4','e7e5','g1f3','d7d6','d2d4','c8g4','d4e5','g4f3','d1f3','d6e5','f1c4','g8f6','f3b3','d8e7','b1c3','c7c6','c1g5','b7b5','c3b5','c6b5','c4b5','b8d7','e1c1','a8d8','d1d7','d8d7','h1d1','e7e6','b5d7','f6d7','b3b8','d7b8','d1d8'];
 const cps=[0,10,20,30,35,40,45,50,55,60,70,80,85,90,95,100,105,110,115,120,120,100,500,520,540,560,580,600,620,640,660,680,700,10000];
 w.eval('window.__g='+JSON.stringify({ucis,cps}));
 w.eval(`(()=>{const g=window.__g,ch=new Chess(),pos=[],mvs=[];
  g.ucis.forEach((u,i)=>{
   const alts=ch.moves({verbose:true}).map(x=>x.from+x.to+(x.promotion||'')).filter(a=>a!==u);
   pos.push({fen:ch.fen(),turn:ch.turn(),num:+ch.fen().split(' ')[5],mat:material(ch.fen()),draw:ch.in_draw(),mate:ch.in_checkmate(),cp:g.cps[i],best:alts[0]||u,pv:[alts[0]||u],distance:null});
   const m=ch.move({from:u.slice(0,2),to:u.slice(2,4),promotion:'q'});
   mvs.push({color:m.color,san:m.san,from:m.from,to:m.to,piece:m.piece,captured:m.captured||undefined,promotion:m.promotion,flags:m.flags});
  });
  pos.push({fen:ch.fen(),turn:ch.turn(),num:+ch.fen().split(' ')[5],mat:material(ch.fen()),draw:ch.in_draw(),mate:ch.in_checkmate(),cp:g.cps[33],best:null,pv:[],distance:0});
  moves=mvs;positions=pos;players={w:'Morphy',b:'Duke'};resultTag='1-0';depth=12;})()`);
}
function setEval(fen,whiteCp,best){
 const turn=fen.split(' ')[1];
 EVALS.set(fen,{cp:Math.round(whiteCp*(turn==='w'?1:-1)),best});
}


/* Mesin lambat: beberapa kedalaman dengan jeda, supaya bilah evaluasi bisa
   diperiksa saat mesin MASIH mencari (bukan hanya setelah bestmove). */
function SlowWorker(){
 this.onmessage=null;this.onerror=null;this.searching=false;this.fen='';
 setTimeout(()=>this.emit('uciok'),1);
}
SlowWorker.prototype.emit=function(s){this.onmessage&&this.onmessage({data:s})};
SlowWorker.prototype.postMessage=function(msg){
 if(msg==='uci'){this.emit('uciok');return}
 if(msg==='stop'){clearTimeout(this.timer);this.searching=false;this.emit('bestmove e2e4');return}
 if(msg.startsWith('position fen ')){this.fen=msg.slice(13);return}
 if(msg.startsWith('go depth ')){
  const d=+msg.slice(9),turn=this.fen.split(' ')[1],urutan=[120,260,480,700];
  let i=0;this.searching=true;
  const step=()=>{
   if(!this.searching)return;
   if(i<urutan.length){
    this.emit(`info depth ${Math.min(d,d-3+i)} seldepth 22 score cp ${(turn==='w'?1:-1)*urutan[i]} nodes 2000 nps 800000 pv e2e4`);
    i++;this.timer=setTimeout(step,30);return
   }
   this.searching=false;this.emit('bestmove e2e4');
  };
  step();
 }
};

(async()=>{
 // ============ 1. live strip, arrow, depth + nps ============
 {
  const w=makeDom();loadFixture(w);
  const f1=w.eval('positions[1].fen');
  const best1=new Chess(f1).moves({verbose:true})[0]; const bu=best1.from+best1.to;
  setEval(f1,45,bu);
  w.eval('finish()');
  await sleep(140);
  const doc=w.document;
  ok(w.eval('liveOn')===true,'live is on by default');
  ok(/^\+0\.45$|^\+0\.4\d$/.test(doc.getElementById('liveEval').textContent),'live eval shown (+0.45)',doc.getElementById('liveEval').textContent);
  ok(/^d\d+ · .*nps$/.test(doc.getElementById('liveMeta').textContent),'live depth + nps shown',doc.getElementById('liveMeta').textContent);
  ok(/terbaik/.test(doc.getElementById('liveBest').textContent),'best move name shown',doc.getElementById('liveBest').textContent);
  ok(!!doc.querySelector('#board svg.arrow'),'exactly one engine arrow drawn');
  ok(doc.querySelectorAll('#board svg.arrow').length===1,'arrow count is 1',doc.querySelectorAll('#board svg.arrow').length);
  ok(w.eval('liveDepthNow()')===18,'live depth = review depth + 6',w.eval('liveDepthNow()'));
  ok(doc.getElementById('liveBtn').getAttribute('aria-pressed')==='true','live button reflects on');
 }

 // ============ 2. live re-grades the label and marks it ============
 {
  const w=makeDom();loadFixture(w);
  w.eval('finish()');
  await sleep(60);
  const doc=w.document;
  const fen=w.eval('positions[14].fen');
  const legal=new Chess(fen).moves({verbose:true})[0];
  setEval(fen,900,legal.from+legal.to);          // live says white is winning big here
  const beforeLabel=w.eval('moves[13].label'), beforeStats=doc.getElementById('stats').innerHTML;
  w.eval('go(14)');
  await sleep(160);
  const afterLabel=w.eval('moves[13].label');
  ok(afterLabel!==beforeLabel,'label changed after live analysis ('+beforeLabel+' -> '+afterLabel+')');
  ok(w.eval('moves[13].liveChanged')===true,'changed move is flagged live');
  ok(/liveMark/.test(doc.getElementById('moves').innerHTML),'move list shows the live badge');
  ok(doc.getElementById('stats').innerHTML!==beforeStats,'stats/report numbers refreshed');
  ok(/^\+9\.00$/.test(doc.getElementById('liveEval').textContent),'live eval reads +9.00',doc.getElementById('liveEval').textContent);
 }

 // ============ 3. aborted (shallow) search must not touch the review ============
 {
  const w=makeDom();loadFixture(w);
  const f0=w.eval('positions[0].fen'), cp0=w.eval('positions[0].cp');
  setEval(f0,-500,'e2e4');
  w.eval('finish()');
  w.eval(`Live.ask(${JSON.stringify(f0)},20,()=>{})`);   // start a search, then walk away
  w.eval('go(5)');
  await sleep(120);
  ok(w.eval('positions[0].cp')===cp0,'aborted shallow result did not overwrite the review eval',w.eval('positions[0].cp'));
 }

 // ============ 4. branching ============
 {
  const w=makeDom();loadFixture(w);
  w.eval('finish()');
  await sleep(60);
  const doc=w.document;
  const mainLen=w.eval('moves.length');
  {const f10=w.eval('positions[10].fen'),lm=new Chess(f10).moves({verbose:true})[0];setEval(f10,120,lm.from+lm.to);}  // live agrees with the review here
  w.eval('go(10)');
  await sleep(120);
  const mainReport=doc.getElementById('gameReport').innerHTML, mainStats=doc.getElementById('stats').innerHTML;
  const fen=w.eval('positions[10].fen');
  const mv=new Chess(fen).moves({verbose:true}).find(m=>!m.promotion)||new Chess(fen).moves({verbose:true})[0];
  w.eval(`boardClick(${JSON.stringify(mv.from)})`);
  ok(w.eval('sel')===mv.from,'clicking own piece selects it');
  ok(doc.querySelectorAll('#board .sq.legal').length>0,'legal target squares highlighted',doc.querySelectorAll('#board .sq.legal').length);
  w.eval(`boardClick(${JSON.stringify(mv.to)})`);
  await sleep(90);
  ok(w.eval('!!mainSaved')===true,'branch mode entered');
  ok(w.eval('moves.length')===1,'branch starts with one move',w.eval('moves.length'));
  ok(w.eval('positions[1].fen')!==fen,'branch board moved on');
  ok(doc.getElementById('branchBar').hidden===false,'branch banner visible');
  ok(/Cabang/.test(doc.getElementById('branchBar').textContent),'banner labels the branch',doc.getElementById('branchBar').textContent);
  ok(/cabang/.test(doc.getElementById('moves').textContent),'branch move list is marked');
  ok(doc.getElementById('gameReport').innerHTML===mainReport,'report still shows the original game');
  ok(doc.getElementById('stats').innerHTML===mainStats,'stats still show the original game');
  ok(doc.getElementById('tryHint').hidden===true,'main-line hint hidden while branching');
  // continue the branch
  const fen2=w.eval('positions[1].fen');
  const mv2=new Chess(fen2).moves({verbose:true})[0];
  w.eval(`boardClick(${JSON.stringify(mv2.from)});boardClick(${JSON.stringify(mv2.to)})`);
  await sleep(90);
  ok(w.eval('moves.length')===2,'branch extends',w.eval('moves.length'));
  // back to the game
  doc.getElementById('branchBack').click();
  await sleep(80);
  ok(w.eval('mainSaved===null')&&w.eval('br!==null'),'back to game keeps the branch');
  ok(w.eval('moves.length')===mainLen,'original game restored',w.eval('moves.length'));
  ok(w.eval('current')===10,'back at the branch point',w.eval('current'));
  ok(/Cabang tersimpan/.test(doc.getElementById('branchBar').textContent),'saved-branch banner',doc.getElementById('branchBar').textContent);
  {const now=doc.getElementById('gameReport').innerHTML;if(now!==mainReport){let i=0;while(i<now.length&&i<mainReport.length&&now[i]===mainReport[i])i++;console.log('   DIFF at',i,'\n   before:',JSON.stringify(mainReport.slice(Math.max(0,i-90),i+90)),'\n   after :',JSON.stringify(now.slice(Math.max(0,i-90),i+90)));}
   ok(now===mainReport,'report restored unchanged');}
  // resume
  doc.getElementById('branchResume').click();
  await sleep(80);
  ok(w.eval('moves.length')===2,'resume brings the branch back',w.eval('moves.length'));
  // drop
  doc.getElementById('branchClear').click();
  await sleep(60);
  ok(w.eval('br===null')&&w.eval('mainSaved===null'),'branch dropped');
  ok(w.eval('moves.length')===mainLen,'main line intact after dropping');
  ok(doc.getElementById('branchBar').hidden===true,'banner hidden after dropping');
 }

 // ============ 5. toggling live off ============
 {
  const w=makeDom();loadFixture(w);
  w.eval('finish()');
  await sleep(80);
  const doc=w.document;
  doc.getElementById('liveBtn').click();
  await sleep(40);
  ok(w.eval('liveOn')===false,'live toggled off');
  ok(doc.getElementById('liveEval').textContent==='—','strip cleared when off',doc.getElementById('liveEval').textContent);
  ok(doc.getElementById('liveMeta').textContent==='live mati','strip says live is off',doc.getElementById('liveMeta').textContent);
  ok(!doc.querySelector('#board svg.arrow')||w.eval('moves[current-1]&&moves[current-1].label>=3'),'no live arrow while off');
  ok(w.eval('localStorage.getItem("caturlab.live")')==='0','live setting persisted');
  doc.getElementById('liveBtn').click();
  await sleep(80);
  ok(w.eval('liveOn')===true,'live toggled back on');
  ok(/d\d+/.test(doc.getElementById('liveMeta').textContent),'live resumes after re-enable',doc.getElementById('liveMeta').textContent);
 }


 // ============ 6. engine that refuses to start ============
 {
  const w=makeDom(function(){throw new Error('worker diblokir')});loadFixture(w);
  w.eval('finish()');
  await sleep(80);
  const doc=w.document;
  ok(doc.getElementById('liveMeta').textContent==='engine tidak tersedia','engine failure is reported',doc.getElementById('liveMeta').textContent);
  ok(doc.getElementById('liveEval').textContent==='—','strip stays blank when engine fails');
  ok(doc.getElementById('board').querySelectorAll('.sq').length===64,'board still works without live engine');
 }

 // ============ 7. promotion inside a branch ============
 {
  const w=makeDom();loadFixture(w);
  w.eval('finish()');
  await sleep(60);
  const doc=w.document;
  w.eval(`(()=>{moves=[];positions=[{fen:'8/1P2k3/8/8/8/8/8/4K3 w - - 0 1',turn:'w',num:1,mat:1,draw:false,mate:false,cp:0,best:null,pv:[],distance:null}];current=0;br=null;mainSaved=null;render(0)})()`);
  w.eval(`boardClick('b7')`);
  ok(w.eval('sel')==='b7','pawn selected on the promotion square');
  w.eval(`boardClick('b8')`);
  await sleep(40);
  const opts=doc.getElementById('promoOptions').children.length;
  ok(opts===4,'promotion dialog offers four pieces',opts);
  const btn=doc.getElementById('promoOptions').children[0];
  ok(btn&&/menteri/.test(btn.textContent),'first option is the queen',btn&&btn.textContent);
  if(btn)btn.click();
  await sleep(40);
  ok(w.eval("moves.length===1&&moves[0].promotion==='q'"),'branch move promoted to queen',w.eval("moves[0]&&moves[0].promotion"));
  ok(/Q/.test(w.eval('positions[1].fen').split(' ')[0]),'queen on the board after promotion',w.eval('positions[1].fen').split(' ')[0]);
  ok(w.eval('!!mainSaved')===true,'promotion happened inside the branch line');
 }

 // ============ 8. bilah evaluasi: transform, tanpa NaN, sadar orientasi ============
 {
  const w=makeDom();loadFixture(w);
  const doc=w.document,bar=doc.getElementById('whitebar'),chip=doc.getElementById('score'),meter=bar.parentElement;
  const skala=()=>{const m=/scaleY\(([\d.]+)\)/.exec(bar.getAttribute('style')||'');return m?+m[1]:NaN};
  const jadi=()=>sleep(40);

  w.eval('paintEval({cp:0})');await jadi();
  ok(Math.abs(skala()-.5)<.001,'nilai seimbang: bilah tepat separuh',bar.getAttribute('style'));
  ok(chip.textContent==='0.00','label seimbang 0.00',chip.textContent);
  ok(!/height/.test(bar.getAttribute('style')||''),'bilah digeser dengan transform, bukan tinggi (tanpa layout)');

  w.eval('paintEval({cp:400})');await jadi();
  ok(skala()>.8,'+4.00 mendorong bilah ke atas',bar.getAttribute('style'));
  ok(chip.textContent==='+4.00','label +4.00',chip.textContent);
  ok(/unggul Putih/.test(meter.getAttribute('aria-label')||''),'label aksesibel menyebut sisi yang unggul',meter.getAttribute('aria-label'));

  w.eval('paintEval({cp:-900})');await jadi();
  ok(skala()<.2,'−9.00 menurunkan bilah',bar.getAttribute('style'));

  w.eval('paintEval({cp:null})');await jadi();
  ok(chip.textContent==='—','tanpa nilai: tanda pisah, bukan angka palsu',chip.textContent);
  ok(!/NaN/.test(bar.getAttribute('style')+chip.textContent),'tidak ada NaN di bilah',bar.getAttribute('style'));

  w.eval('flipped=true;paintEval({cp:400})');await jadi();
  ok(bar.style.transformOrigin==='top','papan dibalik: bilah tumbuh dari atas',bar.style.transformOrigin);
  w.eval('flipped=false;paintEval({cp:400})');await jadi();
  ok(bar.style.transformOrigin==='bottom','papan normal: bilah tumbuh dari bawah',bar.style.transformOrigin);

  w.eval('paintEval({cp:-10000,mate:true})');await jadi();
  ok(/scaleY\(0\.0000\)/.test(bar.getAttribute('style')||''),'skakmat untuk Hitam: bilah kosong',bar.getAttribute('style'));
  ok(/Skakmat untuk Hitam/.test(meter.getAttribute('aria-label')||''),'skakmat disebut di label aksesibel',meter.getAttribute('aria-label'));
 }

 // ============ 9. bilah ikut bergerak selama mesin masih mencari ============
 {
  const w=makeDom(SlowWorker);loadFixture(w);
  const doc=w.document,bar=doc.getElementById('whitebar'),chip=doc.getElementById('score'),meter=bar.parentElement;
  const skala=()=>{const m=/scaleY\(([\d.]+)\)/.exec(bar.getAttribute('style')||'');return m?+m[1]:NaN};
  w.eval('finish()');
  await sleep(50);
  const awal=skala();
  ok(/^d\d+ · .*nps$/.test(doc.getElementById('liveMeta').textContent),'strip live sudah melaporkan kedalaman',doc.getElementById('liveMeta').textContent);
  ok(meter.dataset.live==='1','bilah menandai dirinya sedang live',meter.dataset.live);
  await sleep(60);
  const lanjut=skala();
  ok(lanjut>awal,'bilah bergerak sementara mesin masih mencari',awal+' -> '+lanjut);
  await sleep(240);
  ok(meter.dataset.live==='0','denyut berhenti setelah bestmove',meter.dataset.live);
  ok(chip.textContent==='+7.00','nilai final tinggal di bilah',chip.textContent);
  ok(w.eval('positions[1].cp')===700,'nilai final tersimpan di posisi',w.eval('positions[1].cp'));
 }

 console.log('\n  RESULT:',bad?bad+' failing':'all live/branch checks passed');
 process.exit(bad?1:0);
})();
