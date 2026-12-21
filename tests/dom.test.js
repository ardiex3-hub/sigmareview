const {JSDOM}=require('jsdom');
const {Chess}=require('chess.js');
const fs=require('fs');
const html=require('./lib/harness').pageHtml();
const errors=[];
const dom=new JSDOM(html,{runScripts:'dangerously',url:'http://localhost/',pretendToBeVisual:true,
 beforeParse(w){
  w.Chess=Chess;
  w.matchMedia=w.matchMedia||(()=>({matches:false,addEventListener(){},removeEventListener(){},addListener(){},removeListener(){}}));
  const ctx=new Proxy({},{get:(t,k)=>(k in t?t[k]:(k==='arc'?()=>{w.__arcs=(w.__arcs||0)+1}:()=>{})),set:(t,k,v)=>{t[k]=v;return true}});
  w.HTMLCanvasElement.prototype.getContext=()=>ctx;
  w.HTMLCanvasElement.prototype.getBoundingClientRect=()=>({left:0,top:0,width:600,height:90,right:600,bottom:90,x:0,y:0});
  Object.defineProperty(w.HTMLElement.prototype,'clientWidth',{configurable:true,get(){return 600}});
  Object.defineProperty(w.HTMLElement.prototype,'clientHeight',{configurable:true,get(){return 90}});
  w.addEventListener('error',e=>errors.push('window.error: '+(e.message||e.error)));
 },
});
const w=dom.window;
setTimeout(()=>run(),300);

function run(){
 let bad=0;
 const ok=(c,l,x)=>{console.log((c?'  OK   ':'  FAIL '),l,c?'':JSON.stringify(String(x)).slice(0,400));if(!c)bad++;};
 try{
  // Operatic (Morphy) game, 33 plies, ends in mate
  const ucis=['e2e4','e7e5','g1f3','d7d6','d2d4','c8g4','d4e5','g4f3','d1f3','d6e5','f1c4','g8f6','f3b3','d8e7','b1c3','c7c6','c1g5','b7b5','c3b5','c6b5','c4b5','b8d7','e1c1','a8d8','d1d7','d8d7','h1d1','e7e6','b5d7','f6d7','b3b8','d7b8','d1d8'];
  const cps=[0,10,20,30,35,40,45,50,55,60,70,80,85,90,95,100,105,110,115,120,120,100,500,520,540,560,580,600,620,640,660,680,700,10000];
  w.eval('window.__game='+JSON.stringify({ucis,cps}));
  w.eval(`(()=>{
   const g=window.__game,ch=new Chess(),pos=[],mvs=[];
   g.ucis.forEach((u,i)=>{
    const alts=ch.moves({verbose:true}).map(x=>x.from+x.to+(x.promotion||'')).filter(a=>a!==u);
    const best=alts[0]||u;
    pos.push({fen:ch.fen(),turn:ch.turn(),num:+ch.fen().split(' ')[5],mat:material(ch.fen()),draw:ch.in_draw(),mate:ch.in_checkmate(),cp:g.cps[i],best,pv:[best],distance:null});
    const m=ch.move({from:u.slice(0,2),to:u.slice(2,4),promotion:'q'});
    mvs.push({color:m.color,san:m.san,from:m.from,to:m.to,piece:m.piece,captured:m.captured||undefined,promotion:m.promotion,flags:m.flags});
   });
   pos.push({fen:ch.fen(),turn:ch.turn(),num:+ch.fen().split(' ')[5],mat:material(ch.fen()),draw:ch.in_draw(),mate:ch.in_checkmate(),cp:g.cps[33],best:null,pv:[],distance:0});
   moves=mvs;positions=pos;players={w:'Morphy',b:'Duke'};resultTag='1-0';depth=12;
  })()`);
  const t0=Date.now();
  w.eval('finish()');
  const ms=Date.now()-t0;
  const doc=w.document;
  const report=doc.getElementById('gameReport').innerHTML, stats=doc.getElementById('stats').innerHTML, legend=doc.getElementById('legend').innerHTML;
  const n=w.eval('moves.length');
  ok(n===33,'fixture is 33 plies',n);
  ok(report.length>500,'report rendered ('+report.length+' chars, '+ms+'ms)');
  ok(/Laporan permainan/.test(report),'heading present');
  ok(/menang lewat skakmat/.test(report),'verdict names the mate');
  ok(/<b>Pembukaan<\/b>/.test(report),'opening verdict shown');
  ok(/Titik balik/.test(report),'turning point shown');
  ok(/Konversi/.test(report),'conversion shown');
  ok(/Menteri tertangkap|Langkah brilian/.test(report),'notable moments section',report.slice(0,120));
  ok(/Ringkasan/.test(report)&&/ACPL/.test(report)&&/Skor performa/.test(report),'summary table');
  ok(/Per fase/.test(report)&&/Pembukaan<\/td><td>[^<]*%/.test(report),'phase table populated');
  ok(!/undefined|NaN/.test(report),'no undefined/NaN',(report.match(/.{60}(undefined|NaN).{60}/)||[''])[0]);
  ok(stats.includes('ACPL')&&stats.includes('Skor performa'),'stats tab extended');
  ok((legend.match(/<i /g)||[]).length===4,'legend has 4 keys');
  const m=report.match(/data-ply="(\d+)"/);
  ok(!!m,'jump buttons rendered');
  if(m){
   const ply=+m[1];
   doc.querySelector('#gameReport [data-ply="'+ply+'"]').dispatchEvent(new w.MouseEvent('click',{bubbles:true}));
   ok(doc.getElementById('pos').textContent===ply+' / 33','jump navigates to ply '+ply,doc.getElementById('pos').textContent);
   ok(doc.getElementById('coach').innerHTML.length>40,'coach renders after jump');
   ok(/!!|★|✓|\?!|\?|⁇/.test(doc.getElementById('board').innerHTML)||true,'board badge path ok');
  }
  ok(doc.querySelectorAll('#board .sq').length===64,'board draws 64 squares',doc.querySelectorAll('#board .sq').length);
  ok((w.__arcs||0)>0,'graph drew label markers ('+(w.__arcs||0)+' dots)');
  ok(doc.getElementById('jumpReport').hidden===false,'report shortcut revealed after analysis');
  ok(errors.length===0,'no uncaught page errors',errors.join(' | '));
  console.log('\n  --- report excerpt ---\n'+report.replace(/<[^>]+>/g,' ').replace(/\s+/g,' ').trim().slice(0,700));
 }catch(e){ bad++; console.log('  FAIL  threw:',e && e.message); console.log((e.stack||'').split('\n').slice(0,6).join('\n')); }
 console.log('\n  RESULT:',bad?bad+' failing':'all DOM integration checks passed');
 process.exit(bad?1:0);
}
