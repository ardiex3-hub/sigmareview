const {JSDOM}=require('jsdom');
const {Chess}=require('chess.js');
const fs=require('fs');
const html=require('./lib/harness').pageHtml();
let bad=0;
const ok=(c,l,x)=>{const s=x&&typeof x==='object'?JSON.stringify(x):String(x);console.log((c?'  OK   ':'  FAIL '),l,c?'':s.slice(0,300));if(!c)bad++};

function makeDom(){
 return new JSDOM(html,{runScripts:'dangerously',url:'http://localhost/',pretendToBeVisual:true,
  beforeParse(w){
   w.Chess=Chess;
   w.Worker=function(){this.postMessage=()=>{};this.terminate=()=>{}};
   w.matchMedia=()=>({matches:false,addEventListener(){},removeEventListener(){},addListener(){},removeListener(){}});
   if(w.HTMLDialogElement){w.HTMLDialogElement.prototype.showModal=function(){this.open=true};w.HTMLDialogElement.prototype.close=function(){this.open=false}}
   const ctx=new Proxy({},{get:(t,k)=>(k in t?t[k]:()=>{}),set:(t,k,v)=>{t[k]=v;return true}});
   w.HTMLCanvasElement.prototype.getContext=()=>ctx;
   w.HTMLCanvasElement.prototype.getBoundingClientRect=()=>({left:0,top:0,width:600,height:90,right:600,bottom:90});
   Object.defineProperty(w.HTMLElement.prototype,'clientWidth',{configurable:true,get(){return 600}});
   Object.defineProperty(w.HTMLElement.prototype,'clientHeight',{configurable:true,get(){return 90}});
   w.fetch=()=>Promise.reject(new Error('no book'));
  }}).window;
}
const w=makeDom();
const doc=w.document;

// Build one move + two positions and grade it. pvAfter = opponent replies.
function trial(name,o){
 w.eval(`(()=>{
  const fenBefore=${JSON.stringify(o.fen)},mv=${JSON.stringify(o.move)},best=${JSON.stringify(o.best!=null?o.best:o.move)};
  const c=new Chess(fenBefore),m=c.move({from:mv.slice(0,2),to:mv.slice(2,4),promotion:'q'});
  const fenAfter=c.fen();
  positions=[{fen:fenBefore,cp:${o.cpBefore},best:best,pv:${JSON.stringify(o.pv)},mate:false,draw:false,distance:${o.distBefore!=null?o.distBefore:'null'},turn:fenBefore.split(' ')[1],num:+fenBefore.split(' ')[5],mat:material(fenBefore)},
             {fen:fenAfter,cp:${o.cpAfter},best:${JSON.stringify((o.pv&&o.pv[1])||o.bestAfter||'')},pv:${JSON.stringify(o.pvAfter||[])},mate:${o.mateAfter?'true':'false'},draw:false,distance:${o.distAfter!=null?o.distAfter:'null'},turn:fenAfter.split(' ')[1],num:+fenAfter.split(' ')[5],mat:material(fenAfter)}];
  moves=[{color:m.color,san:m.san,from:m.from,to:m.to,piece:m.piece,captured:m.captured||undefined,promotion:m.promotion,flags:m.flags,book:false}];
  grade(moves[0],0);
 })()`);
 return w.eval('JSON.stringify({label:moves[0].label,brill:moves[0].brill})');
}
const SAC='r1bqkb1r/pppp1ppp/5n2/6N1/4P3/8/PPPP1PPP/RNBQK2R w KQkq - 0 1';   // Nxf7 Kxf7 = -2
const HANG='3r2k1/2p5/8/3Q4/8/5N2/5PPP/6K1 w - - 0 1';                      // Ne5+, Rxd5 = -9 (queen already hanging)
const TRADE='2kr4/8/8/8/8/8/8/3R2K1 w - - 0 1';                             // Rxd8+ Kxd8 = 0
const PAWN='4r1k1/8/8/8/4P3/8/6K1/8 w - - 0 1';                             // e5, Rxe5 = -1
const FORCED='7k/8/8/8/8/3p4/4nPPP/3Q1NKR w - - 0 1';                       // only move: Qxe2 dxe2 = -6

console.log('--- kriteria brilian (chess.com-style) ---');
let r=JSON.parse(trial('knight sac',{fen:SAC,move:'g5f7',cpBefore:30,cpAfter:20,pv:['g5f7','e8f7']}));
ok(r.label===0,'pengorbanan kuda yang tetap terbaik = Brilliant',r);
ok(r.brill&&r.brill.points===2,'materi yang diserahkan tercatat 2 poin',r.brill);
ok(r.brill&&r.brill.piece==='n','bidak yang dikorbankan dikenali (kuda)',r.brill);

r=JSON.parse(trial('queen hanging elsewhere',{fen:HANG,move:'f3e5',cpBefore:40,cpAfter:10,pv:['f3e5','d8d5']}));
ok(r.label===0,'pengorbanan yang diambil di petak lain juga Brilliant (dulu tidak)',r);
ok(r.brill&&r.brill.points===9&&r.brill.piece==='q','menteri yang menggantung terdeteksi',r.brill);

r=JSON.parse(trial('equal trade',{fen:TRADE,move:'d1d8',cpBefore:20,cpAfter:-10,pv:['d1d8','c8d8']}));
ok(r.label===1,'tukar-menukar setara bukan Brilliant',r);

r=JSON.parse(trial('pawn sac',{fen:PAWN,move:'e4e5',cpBefore:30,cpAfter:25,pv:['e4e5','e8e5']}));
ok(r.label===0,'pengorbanan pion tetap boleh Brilliant',r);

r=JSON.parse(trial('forced move',{fen:FORCED,move:'d1e2',cpBefore:10,cpAfter:5,pv:['d1e2','d3e2']}));
ok(r.label===1,'langkah terpaksa (satu-satunya legal) bukan Brilliant',r);

console.log('--- penjaga lain ---');
r=JSON.parse(trial('already winning',{fen:SAC,move:'g5f7',cpBefore:1400,cpAfter:1200,pv:['g5f7','e8f7']}));
ok(r.label===1,'tidak ada Brilliant saat posisi sudah menang total',r);
r=JSON.parse(trial('hopeless',{fen:SAC,move:'g5f7',cpBefore:-1200,cpAfter:-1200,pv:['g5f7','e8f7']}));
ok(r.label===1,'tidak ada Brilliant saat posisi sudah kalah total',r);
r=JSON.parse(trial('defensive sac',{fen:SAC,move:'g5f7',cpBefore:-380,cpAfter:-180,pv:['g5f7','e8f7']}));
ok(r.label===0,'korban penyelamat saat masih ada peluang tetap Brilliant',r);
r=JSON.parse(trial('result losing',{fen:SAC,move:'g5f7',cpBefore:30,cpAfter:-400,pv:['g5f7','e8f7']}));
ok(r.label===1,'pengorbanan yang membuat posisi kalah bukan Brilliant',r);
r=JSON.parse(trial('mate',{fen:SAC,move:'g5f7',cpBefore:30,cpAfter:0,mateAfter:true,pv:['g5f7']}));
ok(r.label===1,'skakmat langsung hanya Terbaik',r);
r=JSON.parse(trial('near-best sac',{fen:SAC,move:'g5f7',best:'e4e5',cpBefore:20,cpAfter:18,pv:['g5f7','e8f7']}));
ok(r.label===0,'korban setingkat "Bagus" tetap Brilliant (tidak harus puncak mesin)',r);
r=JSON.parse(trial('inaccurate sac',{fen:SAC,move:'g5f7',best:'e4e5',cpBefore:200,cpAfter:60,pv:['g5f7','e8f7']}));
ok(r.label>=3&&!r.brill,'korban yang sudah jadi kurang akurat atau lebih buruk bukan Brilliant',r);
r=JSON.parse(trial('declined sac',{fen:SAC,move:'g5f7',cpBefore:30,cpAfter:20,pv:['g5f7','d8e7']}));
ok(r.label===1,'kalau lawan tidak menerima korban, bukan Brilliant',r);
r=JSON.parse(trial('unknown reply',{fen:SAC,move:'g5f7',cpBefore:30,cpAfter:20,pv:['g5f7']}));
ok(r.label===1,'tanpa balasan terbaik lawan, korban tidak diklaim',r);

console.log('--- korban yang memaksa skakmat ---');
r=JSON.parse(trial('mating sac, already won',{fen:SAC,move:'g5f7',cpBefore:9970,cpAfter:9980,distBefore:3,distAfter:2,pv:['g5f7','e8f7']}));
ok(r.label===0,'korban penentu skakmat tetap Brilliant meski posisi sudah menang',r);
r=JSON.parse(trial('forced mating sac',{fen:FORCED,move:'d1e2',cpBefore:9970,cpAfter:9980,distBefore:3,distAfter:2,pv:['d1e2','d3e2']}));
ok(r.label===0,'korban satu-satunya jalan menuju skakmat tetap Brilliant',r);
r=JSON.parse(trial('mate for opponent',{fen:SAC,move:'g5f7',cpBefore:30,cpAfter:-9970,distAfter:-2,pv:['g5f7','e8f7']}));
ok(r.label!==0,'skakmat untuk lawan bukan Brilliant',r);

console.log('--- tampilan ---');
ok(!/[\d]/.test(w.eval('labelSay[0]'))&&!/[NBRQK][a-h]?[1-8]/.test(w.eval('labelSay[0]')),'kalimat label bebas angka dan SAN',w.eval('labelSay[0]'));
ok(/menyerahkan materi/.test(w.eval('labelSay[0]')),'kalimat label menyebut pengorbanan materi',w.eval('labelSay[0]'));
w.eval(`(()=>{players={w:'Uji',b:'Lawan'};resultTag='*';depth=12;
 positions=[{fen:'r1bqkb1r/pppp1ppp/5n2/6N1/4P3/8/PPPP1PPP/RNBQK2R w KQkq - 0 1',cp:30,best:'g5f7',pv:['g5f7','e8f7'],mate:false,draw:false,distance:null,turn:'w',num:5,mat:material('r1bqkb1r/pppp1ppp/5n2/6N1/4P3/8/PPPP1PPP/RNBQK2R w KQkq - 0 1')},
  {fen:'r1bqkb1r/pppp1ppp/5n2/8/4P3/8/PPPP1PPP/RNBQK2R b KQkq - 0 1',cp:20,best:'e8f7',pv:[],mate:false,draw:false,distance:null,turn:'b',num:5,mat:0}];
 const c=new Chess(positions[0].fen),mm=c.move({from:'g5',to:'f7'});
 moves=[{color:'w',san:mm.san,from:mm.from,to:mm.to,piece:mm.piece,captured:mm.captured,flags:mm.flags,book:false}];
 positions[1].fen=c.fen();positions[1].mat=material(c.fen());
 grade(moves[0],0);current=1;paintReview();go(1)})()`);
ok(w.eval('moves[0].label')===0,'langkah uji dinilai Brilliant',w.eval('moves[0].label'));
ok(/!!/.test(doc.getElementById('moves').innerHTML),'daftar langkah menampilkan simbol !!',doc.getElementById('moves').innerHTML.slice(0,120));
ok(/Kenapa brilian/.test(doc.getElementById('coach').innerHTML),'coach menjelaskan alasan brilian',doc.getElementById('coach').textContent.slice(0,120));
ok(/menyerahkan kuda/.test(doc.getElementById('coach').innerHTML),'coach menyebut bidak yang dikorbankan',doc.getElementById('coach').textContent.slice(0,120));
ok(/Brilliant/.test(doc.getElementById('players').innerHTML),'kartu pemain menghitung label Brilliant');

console.log('--- satu game penuh lewat finish() ---');
w.eval(`(()=>{
 const start='r1bqkb1r/pppp1ppp/5n2/6N1/4P3/8/PPPP1PPP/RNBQK2R w KQkq - 0 1';
 const c=new Chess(start);
 const m1=c.move({from:'g5',to:'f7'});const fen1=c.fen();
 const m2=c.move({from:'e8',to:'f7'});const fen2=c.fen();
 positions=[
  {fen:start,cp:30,best:'g5f7',pv:['g5f7','e8f7'],mate:false,draw:false,distance:null,turn:'w',num:5,mat:material(start)},
  {fen:fen1,cp:20,best:'e8f7',pv:['e8f7'],mate:false,draw:false,distance:null,turn:'b',num:5,mat:material(fen1)},
  {fen:fen2,cp:35,best:'d1f3',pv:[],mate:false,draw:false,distance:null,turn:'w',num:6,mat:material(fen2)}
 ];
 const mk=(m)=>({color:m.color,san:m.san,from:m.from,to:m.to,piece:m.piece,captured:m.captured||undefined,promotion:m.promotion,flags:m.flags});
 moves=[mk(m1),mk(m2)];players={w:'Uji',b:'Lawan'};resultTag='*';depth=12;mainSaved=null;br=null;
 finish();
})()`);
ok(w.eval('moves[0].label')===0,'finish() mempertahankan label Brilliant',w.eval('moves[0].label'));
ok(w.eval('moves[0].brill&&moves[0].brill.piece')==='n','data korban bertahan setelah finish()',w.eval('JSON.stringify(moves[0].brill)'));
ok(/Langkah brilian/.test(doc.getElementById('gameReport').innerHTML),'laporan mencantumkan langkah brilian');
ok(/menyerahkan kuda/.test(doc.getElementById('gameReport').innerHTML),'laporan menyebut kuda yang dikorbankan',doc.getElementById('gameReport').innerHTML.match(/Langkah brilian[^<]*/));
ok(/!!/.test(doc.getElementById('moves').innerHTML),'daftar langkah menampilkan !!');
ok(w.eval('moves.length')===2,'panjang game tidak berubah');

doc.getElementById('help').click();
ok(/gagasan chess\.com/.test(doc.getElementById('modalBody').textContent),'panduan menjelaskan kriteria brilian',doc.getElementById('modalBody').textContent.match(/Label Brilliant[^.]*\./));
console.log('\n  RESULT:',bad?bad+' failing':'all brilliant checks passed');
process.exit(bad?1:0);
