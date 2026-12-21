const {JSDOM}=require('jsdom');
const {Chess}=require('chess.js');
const fs=require('fs');
const html=require('./lib/harness').pageHtml();
const REAL_BOOK=fs.readFileSync(require('path').join(require('./lib/harness').ROOT,'openings.txt'),'utf8');
const SMALL_BOOK='# test book\nC41|Philidor Defense|e2e4 e7e5 g1f3 d7d6\nC41|Philidor Defense: Test Line|e2e4 e7e5 g1f3 d7d6 d2d4\n';
let bad=0;
const ok=(c,l,x)=>{console.log((c?'  OK   ':'  FAIL '),l,c?'':JSON.stringify(String(x)).slice(0,300));if(!c)bad++;};
const sleep=ms=>new Promise(r=>setTimeout(r,ms));

const EVALS=new Map();
function FakeWorker(){this.onmessage=null;this.searching=false;this.best='e2e4';setTimeout(()=>this.emit('uciok'),1)}
FakeWorker.prototype.emit=function(s){this.onmessage&&this.onmessage({data:s})};
FakeWorker.prototype.postMessage=function(msg){
 if(msg==='uci'){this.emit('uciok');return}
 if(msg==='stop'){clearTimeout(this.timer);if(this.searching){this.searching=false;this.emit('bestmove '+this.best)}return}
 if(msg.startsWith('position fen ')){this.fen=msg.slice(13);return}
 if(msg.startsWith('go depth ')){
  const d=+msg.slice(9);this.searching=true;const e=EVALS.get(this.fen)||{cp:0,best:'e2e4'};
  this.timer=setTimeout(()=>{if(!this.searching)return;this.best=e.best;
   this.emit(`info depth ${d} seldepth 12 score cp ${e.cp} nodes 4000 nps 800000 pv ${e.best}`);
   this.searching=false;this.emit('bestmove '+e.best)},5);
 }
};

function makeDom(bookText){
 const dom=new JSDOM(html,{runScripts:'dangerously',url:'http://localhost/',pretendToBeVisual:true,
  beforeParse(w){
   w.Chess=Chess;w.Worker=FakeWorker;
   w.matchMedia=()=>({matches:false,addEventListener(){},removeEventListener(){},addListener(){},removeListener(){}});
   if(w.HTMLDialogElement){w.HTMLDialogElement.prototype.showModal=function(){this.open=true};w.HTMLDialogElement.prototype.close=function(){this.open=false}}
   const ctx=new Proxy({},{get:(t,k)=>(k in t?t[k]:()=>{}),set:(t,k,v)=>{t[k]=v;return true}});
   w.HTMLCanvasElement.prototype.getContext=()=>ctx;
   w.HTMLCanvasElement.prototype.getBoundingClientRect=()=>({left:0,top:0,width:600,height:90,right:600,bottom:90});
   Object.defineProperty(w.HTMLElement.prototype,'clientWidth',{configurable:true,get(){return 600}});
   Object.defineProperty(w.HTMLElement.prototype,'clientHeight',{configurable:true,get(){return 90}});
   w.fetch=url=>String(url).includes('openings.txt')
     ? Promise.resolve({ok:true,text:()=>Promise.resolve(bookText)})
     : Promise.reject(new Error('404'));
  }});
 return dom.window;
}
const UCIS=['e2e4','e7e5','g1f3','d7d6','d2d4','c8g4','d4e5','g4f3','d1f3','d6e5','f1c4','g8f6','f3b3','d8e7','b1c3','c7c6','c1g5','b7b5','c3b5','c6b5','c4b5','b8d7','e1c1','a8d8','d1d7','d8d7','h1d1','e7e6','b5d7','f6d7','b3b8','d7b8','d1d8'];
const CPS=[0,10,20,30,35,40,45,50,55,60,70,80,85,90,95,100,105,110,115,120,120,100,500,520,540,560,580,600,620,640,660,680,700,10000];
function loadFixture(w,cps){
 w.eval('window.__g='+JSON.stringify({ucis:UCIS,cps:cps||CPS}));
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

(async()=>{
 // ============ 1. book detection with a small book ============
 {
  const w=makeDom(SMALL_BOOK);loadFixture(w);
  w.eval('finish()');
  await sleep(120);
  const doc=w.document;
  ok(w.eval('!!BOOK')===true,'book data loaded');
  ok(w.eval('bookLine.depth')===5,'book depth is 5 plies',w.eval('bookLine.depth'));
  ok(/Philidor Defense: Test Line/.test(w.eval('bookLine.name')),'deepest matching line names the opening',w.eval('bookLine.name'));
  ok(w.eval('bookLine.eco')==='C41','ECO code kept',w.eval('bookLine.eco'));
  ok(w.eval('moves.slice(0,5).every(m=>m.book)')===true,'first five plies flagged as theory');
  ok(w.eval('moves[5].book')===false,'first non-theory move is not flagged');
  ok(w.eval('moves.filter(m=>m.book).length')===5,'exactly five book moves',w.eval('moves.filter(m=>m.book).length'));
  ok((doc.getElementById('moves').innerHTML.match(/bookMark/g)||[]).length===5,'move list shows five book pills',(doc.getElementById('moves').innerHTML.match(/bookMark/g)||[]).length);
  ok(/buku/.test(doc.getElementById('players').innerHTML),'player cards count the book moves');
  w.eval('moves[0].label=0;moves[0].brill={points:3,piece:"n"};markBook()');
  ok(w.eval('moves[0].label')===1,'a book move is never labelled Brilliant',w.eval('moves[0].label'));
  ok(w.eval('moves[0].brill')===null,'book move keeps no sacrifice data');
  ok(/Teori/.test(doc.getElementById('gameReport').innerHTML),'report has a theory line');
  ok(/Philidor/.test(doc.getElementById('gameReport').innerHTML),'report names the opening');
  ok(!!doc.getElementById('countBook'),'report offers the count-book toggle');
  ok(doc.getElementById('countBook').checked===false,'toggle starts unchecked');
  doc.getElementById('credits').click();
  ok(/chess-openings/.test(doc.getElementById('modalBody').textContent),'credits name the CC0 opening data');
  ok(/CC0-1\.0/.test(doc.getElementById('modalBody').textContent),'credits state the licence');
  doc.getElementById('help').click();
  ok(/Langkah buku/.test(doc.getElementById('modalBody').textContent),'help explains book moves');
 }

 // ============ 2. statistics exclude book moves ============
 {
  const w=makeDom(SMALL_BOOK);
  // plies 1-5 (theory) lose nothing; afterwards the eval swings every move
  const swing=[0,0,0,0,0,0,120,40,160,30,200,20,240,10,280,0,320,-10,360,-20,400,-30,440,-40,480,-50,520,-60,560,-70,600,-80,640,-90,680];
  loadFixture(w,swing);
  w.eval('finish()');
  await sleep(120);
  const noBook=w.eval('JSON.stringify({acc:gameStats().rows.w.acc,cpl:gameStats().rows.w.cpl,book:gameStats().rows.b.acc})');
  w.eval('countBook=true');
  const withBook=w.eval('JSON.stringify({acc:gameStats().rows.w.acc,cpl:gameStats().rows.w.cpl,book:gameStats().rows.b.acc})');
  ok(noBook!==withBook,'accuracy/ACPL change when book moves are included',noBook+' vs '+withBook);
  ok(JSON.parse(withBook).cpl<JSON.parse(noBook).cpl,'ACPL drops when the free book moves are counted',noBook+' vs '+withBook);
  // toggling through the UI
  const doc=w.document;
  w.eval('countBook=false;paintReview()');
  ok(doc.getElementById('countBook').checked===false,'toggle reflects the setting');
  doc.getElementById('countBook').click();
  await sleep(40);
  ok(w.eval('countBook')===true,'clicking the toggle includes book moves');
  ok((doc.getElementById('moves').innerHTML.match(/bookMark/g)||[]).length===0,'book pills disappear once counted',(doc.getElementById('moves').innerHTML.match(/bookMark/g)||[]).length);
  ok(!/buku/.test(doc.getElementById('players').innerHTML),'card book counter disappears too');
  ok(w.eval('localStorage.getItem("caturlab.countbook")')==='1','preference persisted');
  doc.getElementById('countBook').click();
  await sleep(40);
  ok(w.eval('countBook')===false,'toggle works both ways');
 }

 // ============ 3. coach speaks theory, live does not judge it ============
 {
  const w=makeDom(SMALL_BOOK);loadFixture(w);
  w.eval('finish()');
  await sleep(120);
  const doc=w.document;
  w.eval('go(3)');
  await sleep(30);
  ok(/langkah teori/.test(doc.getElementById('coach').innerHTML),'coach calls it a theory move',doc.getElementById('coach').textContent.slice(0,80));
  ok(/buku/.test(doc.getElementById('coach').innerHTML),'coach shows the book pill');
  ok(/Philidor/.test(doc.getElementById('coach').innerHTML),'coach names the opening');
  const before=w.eval('moves[2].label+"/"+moves[3].label');
  const fen3=w.eval('positions[3].fen');
  EVALS.set(fen3,{cp:-800,best:'d7d6'});          // a live score that would wreck the labels
  w.eval('liveLastFen=null;liveTick()');
  await sleep(140);
  ok(w.eval('moves[2].label+"/"+moves[3].label')===before,'live analysis does not re-grade theory moves',w.eval('moves[2].label+"/"+moves[3].label'));
 }

 // ============ 4. a branch that stays in theory ============
 {
  const w=makeDom(SMALL_BOOK);loadFixture(w);
  w.eval('finish()');
  await sleep(120);
  const doc=w.document;
  w.eval('go(3)');
  await sleep(40);
  w.eval(`boardClick('d7');boardClick('d6')`);
  await sleep(80);
  ok(w.eval('!!mainSaved')===true,'branch opened');
  ok(w.eval('moves[0].book')===true,'branch move that follows theory is marked book',w.eval('moves[0]&&moves[0].book'));
  ok(/masih teori/.test(doc.getElementById('branchBar').textContent),'banner says the branch is still theory',doc.getElementById('branchBar').textContent);
  w.eval(`boardClick('d2');boardClick('d4')`);
  await sleep(80);
  ok(w.eval('moves[1].book')===true,'fifth theory ply still marked',w.eval('moves[1]&&moves[1].book'));
  ok(/masih teori/.test(doc.getElementById('branchBar').textContent),'banner still says theory at 5 plies');
  w.eval(`boardClick('c8');boardClick('g4')`);
  await sleep(80);
  ok(w.eval('moves.length')===3,'third branch move added',w.eval('moves.length'));
  ok(w.eval('moves[2].book')===false,'leaving theory clears the mark',w.eval('moves[2]&&moves[2].book'));
  ok(!/masih teori/.test(doc.getElementById('branchBar').textContent),'banner drops the theory note');
  doc.getElementById('branchBack').click();
  await sleep(80);
  ok(w.eval('moves.length')===33,'original game untouched',w.eval('moves.length'));
  ok(w.eval('moves.filter(m=>m.book).length')===5,'original book flags restored',w.eval('moves.filter(m=>m.book).length'));
 }

 // ============ 5. the real shipped book ============
 {
  const w=makeDom(REAL_BOOK);loadFixture(w);
  w.eval('finish()');
  await sleep(300);
  ok(w.eval('!!BOOK')===true,'real openings.txt loads');
  ok(w.eval('BOOK.names.length')>3000,'real book has thousands of lines',w.eval('BOOK.names.length'));
  ok(w.eval('bookLine.depth')===7,'Opera game is theory through 7 plies (prefix index beats full-line matching)',w.eval('bookLine.depth'));
  ok(/Philidor/.test(w.eval('bookLine.name')),'real book names it Philidor',w.eval('bookLine.name'));
  ok(/Albin-Blackburne|Philidor/.test(w.eval('bookLine.name')),'real book reaches the deep Philidor line',w.eval('bookLine.name'));
  ok(w.eval('moves.slice(0,7).every(m=>m.book)&&!moves[7].book')===true,'seven book plies, then a real move');
  // a known deep line
  ok(/Ruy Lopez/.test(w.eval(`(()=>{const k='e2e4 e7e5 g1f3 b8c6 f1b5';const hit=lookupBook(k);return hit?hit.name:'none'})()`)),'Ruy Lopez resolvable');
  w.eval('go(3)');await sleep(30);
  ok(/King's Knight Opening/.test(w.document.getElementById('coach').innerHTML),'coach names the opening of that very move',w.document.getElementById('coach').textContent.slice(0,90));
  w.eval('go(4)');await sleep(30);
  ok(/Philidor Defense/.test(w.document.getElementById('coach').innerHTML),'name follows the move',w.document.getElementById('coach').textContent.slice(0,90));
 }

 console.log('\n  RESULT:',bad?bad+' failing':'all book checks passed');
 process.exit(bad?1:0);
})();
