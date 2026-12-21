const H=require('./lib/harness');
const driver=`
const FULL='rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w - - 0 1', BARE='2k5/8/8/8/8/8/8/2K5 w - - 0 1';
globalThis.depth=12;
function build(cps,opt){
  opt=opt||{};
  const n=cps.length-1;
  globalThis.positions=cps.map((cp,i)=>({fen:(opt.fen?opt.fen(i):FULL),turn:i%2?'b':'w',num:Math.floor(i/2)+1,mat:0,
    draw:!(i===n?!opt.draw:true),mate:(i===n&&opt.mate)?true:false,cp}));
  globalThis.moves=[];
  for(let i=1;i<=n;i++)globalThis.moves.push({color:i%2?'w':'b',san:'x'+i,from:'a1',to:'a2',piece:'p',captured:null,promotion:undefined,flags:'n',acc:opt.acc||90,label:1,loss:0});
  globalThis.resultTag=opt.result||'';
  (opt.blunders||[]).forEach(b=>{const m=globalThis.moves[b.i-1];if(m){m.label=b.label;m.loss=b.loss;if(b.captured)m.captured=b.captured;if(b.promotion)m.promotion=b.promotion}});
  return {n};
}
let bad=0;
function ok(cond,label,extra){console.log((cond?'  OK   ':'  FAIL '),label,cond?'':(extra===undefined?'':JSON.stringify(String(extra)).slice(0,300)));if(!cond)bad++;}

// ---- 1. ACPL math on a 2-move game ----
build([0,0,300]);
let s=gameStats();
ok(s.rows.w.cpl===0,'white ACPL 0 (no loss)',s.rows.w.cpl);
ok(s.rows.b.cpl===300,'black ACPL 300 (threw 300cp)',s.rows.b.cpl);

// ---- 2. full game: white wins by mate, opening advantage, blunder, conversion ----
const cps=[0,0,10,10,20,20,30,30,50,50,70,70,90,90,110,110,120,120,130,130,150,150,520,520,560,560,600,600,700,10000];
build(cps,{mate:true,fen:i=>i>=25?BARE:FULL,blunders:[{i:22,label:5,loss:45.8},{i:26,label:4,loss:12.4,captured:'q'}]});
s=gameStats();
ok(s.n===29,'29 plies',s.n);
ok(s.open===20,'opening window = 20 plies',s.open);
ok(s.end===25,'endgame starts at ply 25',s.end);
ok(s.winner==='w','winner derived from mate','w/'+s.winner);
ok(s.decisive===22,'decisive ply 22',s.decisive);
ok(s.rows.w.ph.every(p=>p.acc!==null),'white has moves in all three phases');
ok(s.rows.b.ph[0].acc!==null&&s.rows.b.ph[2].acc!==null,'black has opening + endgame');
let r=gameReport(s);
ok(r.includes('Laporan permainan'),'report heading');
ok(r.includes('<b>Pembukaan</b>'),'opening advantage line shown');
ok(r.includes('keunggulan jelas'),'opening strength word');
ok(r.includes('Titik balik'),'turning point line');
ok(r.includes('Konversi'),'conversion line');
ok(r.replace(/\\s/g,'').includes('langkah'),'conversion mentions a move number');
ok((r.match(/data-ply="/g)||[]).length>0,'clickable jump buttons');
ok(r.includes('ACPL')&&r.includes('Skor performa'),'ACPL + performance rows');
ok(/Pembukaan<\\/td><td>[^<]/.test(r),'phase table has opening values');
ok(!/undefined|NaN/.test(r),'no undefined/NaN in report',(r.match(/.{40}(undefined|NaN).{40}/)||[''])[0]);

// ---- 3. equal opening must NOT be reported ----
const flat=[0,5,-5,10,-10,15,-15,20,-20,10,-10,5,-5,0,5,-5,10,-10,15,-15,20,25,-40,-60,-90,-120,-150,-200,-300,-400];
build(flat,{result:'0-1',fen:i=>i>=26?BARE:FULL});
s=gameStats(); r=gameReport(s);
ok(!r.includes('<b>Pembukaan</b>'),'equal opening is hidden');
ok(s.winner==='b','winner from PGN result tag','b/'+s.winner);

// ---- 4. draw that threw away a win ----
const drawCps=[0,20,40,60,80,120,180,240,300,300,300,280,240,200,160,120,80,40,20,0,0,-10,-20,-30,-40,-50,0];
build(drawCps,{draw:true,result:'1/2-1/2',fen:()=>FULL});
s=gameStats(); r=gameReport(s);
ok(s.winner==='draw','draw detected','/'+s.winner);
ok(r.includes('remis'),'verdict says remis');
ok(r.includes('tidak dikonversi'),'mentions the advantage was not converted');

// ---- 5. very short game (all opening, no endgame) ----
build([0,10,20,30,40,6,7,8,9,10,11].map((v,i)=>i%2?v:v),{fen:()=>FULL});
s=gameStats(); r=gameReport(s);
ok(s.open===10,'short game opening window clamps to 10',s.open);
ok(s.end===null,'no endgame in a short game',s.end);
ok(r.includes('—'),'empty phases render as a dash');
ok(!/undefined|NaN/.test(r),'no undefined/NaN in short report');

// ---- 6. performance score bounds ----
['w','b'].forEach(c=>ok(s.rows[c].perf>=0&&s.rows[c].perf<=100,'perf in 0..100 ('+c+')',s.rows[c].perf));
console.log('\\n  RESULT:',bad?bad+' failing':'all report checks passed');
if(bad)process.exitCode=1;
`;
const w=H.makeDom();
w.eval(driver.replace(/globalThis\./g,'').replace(/if\(bad\)process\.exitCode=1;/g,'globalThis.__bad=bad;'));
if(w.__errors.length)console.log('  (galat halaman)',w.__errors);
process.exitCode=w.__bad?1:0;
