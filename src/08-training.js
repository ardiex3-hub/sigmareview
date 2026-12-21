/* Mode latihan: pemilihan posisi, papan latihan, motif taktik (tacticalIdea),
umpan balik, dan narasi coach bertahap. */

'use strict';
// Alur latihan memakai posisi dan evaluasi review, tanpa mengubah permainan asli.
const pieceUrl=(c,t)=>`https://cdn.jsdelivr.net/gh/lichess-org/lila@master/public/piece/cburnett/${c+t.toUpperCase()}.svg`;
const sideName=c=>c==='w'?'Putih':'Hitam';
const prefix=p=>p.num+(p.turn==='w'?'. ':'... ');
const modeBar=document.createElement('div');modeBar.className='switcher';modeBar.innerHTML=`<button type="button" id="reviewMode" aria-pressed="true">${icon('file')}Review game</button><button type="button" id="trainMode" aria-pressed="false">${icon('target')}Latih kesalahan</button>`;
$('form').prepend(modeBar);$('form').querySelector('.row').hidden=true;
const heading=document.querySelector('.intro h1'),introText=document.querySelector('.intro>p'),originalTitle=heading.innerHTML,originalText=introText.textContent;
let direct=false;
function changeMode(training){direct=training;$('reviewMode').setAttribute('aria-pressed',!direct);$('trainMode').setAttribute('aria-pressed',direct);heading.innerHTML=direct?'Belajar dari <br><span>kesalahan.</span>':originalTitle;introText.textContent=direct?'Temukan langkah yang lebih baik dari permainan Anda sendiri. Coba di papan, minta petunjuk, lalu bandingkan dengan Stockfish.':originalText;$('submit').innerHTML=(direct?'Analisis & mulai latihan ':'Review game ')+icon('right')}
$('trainMode').onclick=()=>changeMode(true);$('reviewMode').onclick=()=>changeMode(false);
$('players').insertAdjacentHTML('beforebegin','<button id="trainReview" class="primary"></button>');
document.querySelector('footer .row').insertAdjacentHTML('afterbegin','<a download="index.html" href="./index.html">Unduh index.html</a> · ');
const oldHelp=$('help').onclick;$('help').onclick=()=>{oldHelp();$('modalBody').insertAdjacentHTML('beforeend',`<p><b>Latih kesalahan.</b> Pilih sisi setelah analisis. Ketuk bidak dan petak tujuan, seret bidak, atau gunakan tombol panah dan Enter di papan. Gunakan Esc untuk batal memilih. Petunjuk bertahap menunjukkan ide, bidak, lalu petak tujuan.</p><p>Langkah terbaik selalu diterima. Alternatif harus memperbaiki langkah asli dan kehilangan kurang dari 1 poin persentase peluang menang pada kedalaman yang dipilih. Jika ada mat paksa untuk Anda, alternatif juga harus menjaga mat. Skor pertama menghitung jawaban benar tanpa bantuan pada percobaan pertama. Hasil bersifat perkiraan mesin.</p><p><b>Analisis live.</b> Setelah analisis selesai, Stockfish terus menganalisis posisi yang sedang Anda lihat — lebih dalam dari analisa awal. Kedalaman dan NPS tampil di atas grafik, satu panah hijau menunjukkan rekomendasi engine, dan label langkah yang berubah diberi tanda <b>live</b>. Matikan dengan tombol Live atau tombol L.</p><p><b>Cabang percobaan.</b> Klik bidak di papan lalu klik petak tujuan: langkah itu tidak mengubah game asli, tetapi membuka garis cabang sendiri. Lanjutkan sesuka Anda, kembali ke game kapan saja, atau hapus cabangnya. Statistik dan laporan tetap milik game asli. Selama cabang masih mengikuti teori, banner menandai "masih teori".</p><p><b>Langkah buku.</b> Langkah yang mengikuti teori pembukaan (data lichess, CC0) diberi tanda <b>buku</b> dan nama pembukaannya disebut di laporan serta coach. Langkah buku otomatis tidak dihitung dalam akurasi, ACPL, dan skor performa — centang "Hitung langkah buku" di laporan bila ingin memasukkannya. Analisis live tidak pernah menilai ulang langkah teori.</p><p><b>Laporan permainan.</b> Setelah analisis, panel di bawah papan merangkum siapa yang unggul saat keluar dari pembukaan, titik balik, kesalahan terbesar, cara keunggulan dikonversi, akurasi dan ACPL per fase, serta skor performa. Klik nomor langkah di laporan atau titik berwarna di grafik untuk melompat ke posisinya.</p>`)};
const practiceBoard=$('practiceBoard');
let eligible=[],side='all',queue=[],records=[],entry=null,rotated=false,selected='',legal=[],positionChess=null,preview=null,drag=null,focusKey='',cache=new Map();
function prepareTraining(){
 cache.clear();eligible=[];
 moves.forEach((m,i)=>{const p=positions[i];if(m.label>=3&&!p.draw&&!p.mate&&moveU(new Chess(p.fen),p.best))eligible.push(i)});
 $('majorOnly').checked=false;side='all';$('trainReview').innerHTML=`${icon('target')} Latih kesalahan · ${eligible.length} posisi`;
 $('trainReview').onclick=setupPractice;if(direct)setupPractice();
}
function stage(id){for(const x of ['setup','puzzle','report'])$(x).hidden=x!==id;window.scrollTo(0,0)}
function setupPractice(){stop();show('training');$('training').hidden=false;stage('setup');updateChoices()}
function chosen(c){return eligible.filter(i=>(c==='all'||moves[i].color===c)&&(!$('majorOnly').checked||moves[i].label>=4))}
function updateChoices(){
 $('sides').replaceChildren();
 for(const s of ['w','b','all']){const el=document.createElement('button'),n=chosen(s).length;el.setAttribute('aria-pressed',side===s);el.innerHTML=`<span>${s==='w'?'○':s==='b'?'●':'◐'}</span><span>${s==='all'?'Kedua sisi':sideName(s)}<small></small></span><b>${n} posisi</b>`;el.querySelector('small').textContent=s==='all'?'Bergantian sesuai urutan game':players[s];el.onclick=()=>{side=s;updateChoices();$('sides').querySelector('[aria-pressed=true]').focus()};$('sides').append(el)}
 const n=chosen(side).length;$('begin').disabled=!n;$('queueInfo').textContent=n?`${n} posisi untuk dilatih · Depth ${depth}`:!eligible.length?'Tidak ada langkah kurang akurat, kesalahan, atau blunder yang bisa dilatih pada game ini.':'Tidak ada posisi untuk pilihan ini. Coba sisi atau filter lain.';
}
$('majorOnly').onchange=updateChoices;
function leaveTraining(){endWorker();cancelDrag();$('training').hidden=true;show('result');render(current)}
$('exitTrain').onclick=leaveTraining;
$('begin').onclick=()=>startSession(chosen(side));
function startSession(indices){if(!indices.length)return;queue=indices.slice();records=[];nextPuzzle()}
function nextPuzzle(){
 if(records.length===queue.length){summary();return}
 stage('puzzle');const i=queue[records.length],p=positions[i];
 entry={i,p,attempts:0,hints:0,state:'open',candidate:null,answer:moveU(new Chess(p.fen),p.best)};
 selected='';rotated=p.turn==='b';positionChess=new Chess(p.fen);legal=positionChess.moves({verbose:true});preview=null;focusKey=entry.p.turn==='w'?'e2':'e7';
 $('question').hidden=false;$('answer').hidden=true;$('hintBtn').disabled=false;$('hintBtn').innerHTML=icon('wand')+' Petunjuk 1/3';$('clue').hidden=true;$('feedback').replaceChildren();$('giveUp').disabled=false;$('skip').disabled=false;
 $('who').textContent=players[p.turn];$('stepNumber').textContent='Langkah '+p.num;
 $('instruction').textContent=positionChess.in_check()?'Raja Anda sedang skak. Cari cara terbaik untuk menangkisnya.':'Ketuk atau seret bidak untuk memainkan langkah Anda.';
 updateProgress();paintPractice();
}
function updateProgress(){let done=records.length;$('exerciseNo').textContent=`Posisi ${Math.min(queue.length,done+(entry.state==='resolved'?0:1))} dari ${queue.length}`;$('solvedCount').textContent=records.filter(x=>x.correct).length+' benar';$('doneTrack').style.width=100*done/queue.length+'%'}
function cell(k){return practiceBoard.querySelector(`[data-square="${k}"]`)}
function paintPractice(){
 const frame=preview?.frames[preview.index];const board=frame?new Chess(frame.fen):positionChess,active=entry.state==='open',last=frame?.move;
 const check=board.in_check(),turn=board.turn();let html='';
 $('turnLabel').innerHTML=`<span class="turnDot" style="background:${turn==='w'?'white':'#243634'}"></span>${sideName(turn)} ${board.in_checkmate()?'skakmat':board.in_stalemate()?'pat':'melangkah'}${check&&!board.in_checkmate()?' · Skak':''}`;
 for(let j=0;j<64;j++){
  const key=coord(rotated?63-j:j),piece=board.get(key),file=j%8,rank=Math.floor(j/8),name=key+(piece?' '+names[piece.type]+' '+sideName(piece.color):' kosong');
  const cls=['sq'];if((file+rank)%2)cls.push('darkSquare');if(last&&(last.from===key||last.to===key))cls.push('last');if(check&&piece?.type==='k'&&piece.color===turn)cls.push('check');
  html+=`<button data-square="${key}" class="${cls.join(' ')}" aria-label="${name}" tabindex="${key===focusKey?0:-1}" ${active?'':'disabled'}>${piece?`<img draggable="false" alt="" src="${pieceUrl(piece.color,piece.type)}">`:''}${file===0?`<span>${key[1]}</span>`:''}${rank===7?`<em>${key[0]}</em>`:''}</button>`;
 }
 practiceBoard.innerHTML=html;markSquares();
}
function markSquares(){
 const active=entry.state==='open';for(const el of practiceBoard.children){const k=el.dataset.square;const target=active&&selected&&legal.find(m=>m.from===selected&&m.to===k);el.classList.toggle('selected',active&&selected===k);el.classList.toggle('legal',!!target);el.classList.toggle('capture',!!target?.captured);el.classList.toggle('clue',active&&((entry.hints>=2&&entry.answer.from===k)||(entry.hints>=3&&entry.answer.to===k)));el.setAttribute('aria-pressed',String(active&&selected===k));el.tabIndex=k===focusKey?0:-1}
}
$('rotatePuzzle').onclick=()=>{cancelDrag();rotated=!rotated;paintPractice()};
function chooseSquare(k){if(!k||entry.state!=='open')return;focusKey=k;
 const options=legal.filter(m=>m.from===selected&&m.to===k);
 if(options.length){selected='';markSquares();if(options.length>1)promote(options);else tryMove(options[0]);return}
 if(selected===k)selected='';else if(legal.some(m=>m.from===k))selected=k;else if(selected){$('instruction').textContent='Petak itu bukan tujuan yang sah. Pilih salah satu petak bertanda.'}else $('instruction').textContent='Pilih bidak '+sideName(entry.p.turn)+' yang dapat bergerak.';markSquares()
}
practiceBoard.onkeydown=e=>{if(entry.state!=='open')return;const k=e.target.dataset.square;if(!k)return;const delta={ArrowUp:-8,ArrowDown:8,ArrowLeft:-1,ArrowRight:1}[e.key];if(e.key==='Escape'){selected='';markSquares()}if(!delta)return;e.preventDefault();const j=Array.from(practiceBoard.children).indexOf(e.target);if((delta===1&&j%8===7)||(delta===-1&&j%8===0))return;const next=practiceBoard.children[j+delta];if(next){focusKey=next.dataset.square;markSquares();next.focus({preventScroll:true})}};
practiceBoard.onclick=e=>{if(e.detail===0)chooseSquare(e.target.closest('[data-square]')?.dataset.square)};
practiceBoard.onpointerdown=e=>{
 if(!e.isPrimary||e.button!==0||entry.state!=='open')return;const sq=e.target.closest('[data-square]');if(!sq)return;e.preventDefault();cancelDrag();const key=sq.dataset.square;drag={id:e.pointerId,x:e.clientX,y:e.clientY,key,sq,can:legal.some(m=>m.from===key)};practiceBoard.setPointerCapture(e.pointerId);
};
practiceBoard.onpointermove=e=>{if(!drag||drag.id!==e.pointerId||!drag.can)return;
 if(!drag.ghost&&Math.hypot(drag.x-e.clientX,drag.y-e.clientY)>7){selected=drag.key;markSquares();const img=drag.sq.querySelector('img');drag.ghost=img.cloneNode();drag.ghost.className='dragPiece';drag.ghost.style.width=drag.sq.clientWidth+'px';img.style.opacity='.25';document.body.append(drag.ghost)}
 if(drag.ghost){drag.ghost.style.left=e.clientX+'px';drag.ghost.style.top=e.clientY+'px'}
};
function cancelDrag(){if(!drag)return;drag.ghost?.remove();const img=drag.sq.querySelector('img');if(img)img.style.opacity='';drag=null}
practiceBoard.onpointercancel=practiceBoard.onlostpointercapture=cancelDrag;
practiceBoard.onpointerup=e=>{if(!drag||drag.id!==e.pointerId)return;const dest=document.elementFromPoint(e.clientX,e.clientY)?.closest('[data-square]')?.dataset.square,src=drag.key,wasDrag=!!drag.ghost;cancelDrag();if(dest&&(!wasDrag||src!==dest))chooseSquare(dest)};
function promote(options){$('promoOptions').replaceChildren();for(const m of options){let b=document.createElement('button');b.innerHTML=`<img src="${pieceUrl(m.color,m.promotion)}" alt="">${names[m.promotion]}`;b.onclick=()=>{$('promo').close();tryMove(m)};$('promoOptions').append(b)}$('promo').showModal()}
$('cancelPromo').onclick=()=>$('promo').close();
// Deteksi geometri hanya dipakai untuk petunjuk. Akibat konkret berasal dari langkah legal di PV.
function offset(k,dx,dy){const x=k.charCodeAt(0)-97+dx,y=Number(k[1])+dy;return x>=0&&x<8&&y>=1&&y<=8?'abcdefgh'[x]+y:null}
const fileIdx=s=>s.charCodeAt(0)-97,rankIdx=s=>Number(s[1]);
function isPassed(c,sq,color){const f=fileIdx(sq),r=rankIdx(sq),d=color==='w'?1:-1;for(let df=-1;df<=1;df++){const nf=f+df;if(nf<0||nf>7)continue;for(let nr=r+d;nr>=1&&nr<=8;nr+=d){const q=c.get('abcdefgh'[nf]+nr);if(q&&q.type==='p'&&q.color!==color)return false}}return true}
function rayLen(c,sq,dx,dy){let n=0;const f=fileIdx(sq),r=rankIdx(sq);for(let i=1;i<8;i++){const nf=f+dx*i,nr=r+dy*i;if(nf<0||nf>7||nr<1||nr>8)break;if(c.get('abcdefgh'[nf]+nr))break;n++}return n}
function firstOn(c,from,dx,dy){for(let i=1;i<8;i++){const k=offset(from,dx*i,dy*i);if(!k)return null;const q=c.get(k);if(q)return{...q,key:k}}return null}
function discoveredBy(c,from,color){const D=[[1,1],[-1,-1],[1,-1],[-1,1],[1,0],[-1,0],[0,1],[0,-1]];for(const [x,y] of D){const behind=firstOn(c,from,-x,-y),ahead=firstOn(c,from,x,y);if(!behind||!ahead)continue;if(behind.color!==color||!'brq'.includes(behind.type))continue;const dg=x!==0&&y!==0;if(dg&&behind.type==='r')continue;if(!dg&&behind.type==='b')continue;if(ahead.color===color)continue;if(ahead.type==='k'||vals[ahead.type]>=3)return{piece:behind,target:ahead}}return null}
function skewerBy(c,from,type,color){if(!'brq'.includes(type))return null;const dg=[[1,1],[1,-1],[-1,1],[-1,-1]],st=[[1,0],[-1,0],[0,1],[0,-1]],D=type==='b'?dg:type==='r'?st:[...dg,...st];for(const [x,y] of D){let king=null;for(let i=1;i<8;i++){const k=offset(from,x*i,y*i);if(!k)break;const pc=c.get(k);if(!pc)continue;if(pc.color===color)break;if(!king){if(pc.type==='k'){king=k;continue}break}if(vals[pc.type]>=5&&vals[type]<vals[pc.type])return{kingSq:king,target:{...pc,key:k}};break}}return null}
function pawnDefends(c,sq,color,dir){for(const df of [-1,1]){const k=offset(sq,df,-dir);if(!k)continue;const q=c.get(k);if(q&&q.type==='p'&&q.color===color)return true}return false}
function enemyPawnAttacks(c,sq,color){const enemyDir=color==='w'?-1:1;for(const df of [-1,1]){const k=offset(sq,df,-enemyDir);if(!k)continue;const q=c.get(k);if(q&&q.type==='p'&&q.color!==color)return true}return false}
function kingSquare(c,color){const b=c.board();for(let r=0;r<8;r++)for(let f=0;f<8;f++){const p=b[r][f];if(p&&p.type==='k'&&p.color===color)return 'abcdefgh'[f]+(8-r)}return null}
function attackersOf(c,sq,color){const out=[],D=[[1,1],[1,-1],[-1,1],[-1,-1],[1,0],[-1,0],[0,1],[0,-1]];
 for(const [x,y] of D){const dg=x!==0&&y!==0;for(let i=1;i<8;i++){const k=offset(sq,x*i,y*i);if(!k)break;const q=c.get(k);if(!q)continue;if(q.color===color&&(q.type==='q'||(dg&&q.type==='b')||(!dg&&q.type==='r')))out.push(k);break}}
 for(const [x,y] of [[1,2],[2,1],[-1,2],[-2,1],[1,-2],[2,-1],[-1,-2],[-2,-1]]){const k=offset(sq,x,y),q=k&&c.get(k);if(q&&q.color===color&&q.type==='n')out.push(k)}
 const dir=color==='w'?1:-1;for(const df of [-1,1]){const k=offset(sq,df,-dir),q=k&&c.get(k);if(q&&q.color===color&&q.type==='p')out.push(k)}
 return out}
function doubleCheckBy(c,color){const ks=kingSquare(c,color==='w'?'b':'w');if(!ks)return false;return attackersOf(c,ks,color).length>=2}
function batteryOn(c,color){const ks=kingSquare(c,color==='w'?'b':'w');if(!ks)return null;const D=[[1,1],[1,-1],[-1,1],[-1,-1],[1,0],[-1,0],[0,1],[0,-1]];for(const [x,y] of D){const a=firstOn(c,ks,x,y);if(!a||a.color!==color)continue;const dg=x!==0&&y!==0;if(!(a.type==='q'||(dg&&a.type==='b')||(!dg&&a.type==='r')))continue;const b2=firstOn(c,a.key,x,y);if(b2&&b2.color===color&&(b2.type==='q'||(dg&&b2.type==='b')||(!dg&&b2.type==='r')))return{front:a,back:b2}}return null}
function motifs(p,m){
 const c=new Chess(p.fen);if(!c.move(m))return {};
 const type=m.promotion||m.piece,targets=[];let pin=null;const dir=m.color==='w'?1:-1;
 const diagonals=[[1,1],[1,-1],[-1,1],[-1,-1]],straight=[[1,0],[-1,0],[0,1],[0,-1]];
 const rays={p:[[1,dir],[-1,dir]],k:[...diagonals,...straight],n:[[1,2],[2,1],[-1,2],[-2,1],[1,-2],[2,-1],[-1,-2],[-2,-1]],b:diagonals,r:straight,q:[...diagonals,...straight]};
 for(const [x,y] of rays[type]){let blocker=null;for(let n=1;n<=('brq'.includes(type)?7:1);n++){
 const k=offset(m.to,x*n,y*n);if(!k)break;const piece=c.get(k);if(!piece)continue;if(piece.color===m.color)break;
 if(blocker){if(piece.type==='k'&&blocker.type!=='k')pin=blocker;break}
 blocker={...piece,key:k};if(piece.type==='k'||vals[piece.type]>=3)targets.push(blocker);
 }}
 const isPawn=type==='p',rk=rankIdx(m.to),advanced=m.color==='w'?(rk>=4&&rk<=6):(rk>=3&&rk<=5);
 const check=c.in_check(),enemyKing=kingSquare(c,m.color==='w'?'b':'w'),enemyBack=m.color==='w'?8:1;
 const passed=isPawn&&isPassed(c,m.to,m.color);
 const breakthrough=isPawn&&!m.captured&&((m.color==='w'&&rk>=5)||(m.color==='b'&&rk<=4))&&passed;
 const filePawns=(()=>{let own=0,enemy=0;for(let r=1;r<=8;r++){const q=c.get(m.to[0]+r);if(q&&q.type==='p'){q.color===m.color?own++:enemy++}}return{own,enemy}})();
 const sameFilePawn=(()=>{for(let r=1;r<=8;r++){const sq=m.to[0]+r;if(sq===m.to)continue;const q=c.get(sq);if(q&&q.type==='p'&&q.color===m.color)return true}return false})();
 const adjacentPawn=(()=>{const f=fileIdx(m.to);for(const df of [-1,1]){const nf=f+df;if(nf<0||nf>7)continue;for(let r=1;r<=8;r++){const q=c.get('abcdefgh'[nf]+r);if(q&&q.type==='p'&&q.color===m.color)return true}}return false})();
 const advRank=m.color==='w'?5:4;
 const wingPawns=(()=>{const wing=m.to[0]<='c'?'q':'k';let n=0;for(let f=0;f<8;f++){const file='abcdefgh'[f];if((file<='c'?'q':'k')!==wing)continue;for(let r=1;r<=8;r++){const q=c.get(file+r);if(q&&q.type==='p'&&q.color===m.color&&(m.color==='w'?r>=advRank:r<=advRank))n++}}return n})();
 const castlingAfter=c.fen().split(' ')[2]||'',fullmove=Number(c.fen().split(' ')[5])||0;
 const homeKing=c.get(m.color==='w'?'e1':'e8');
 const longDiag='bq'.includes(type)?Math.max(rayLen(c,m.to,1,1),rayLen(c,m.to,1,-1),rayLen(c,m.to,-1,1),rayLen(c,m.to,-1,-1)):0;
 const fianchetto=type==='b'&&['b2','g2','b7','g7'].includes(m.to)&&['c1','f1','c8','f8'].includes(m.from);
 const openFile=type==='r'&&[...'abcdefgh'].every(f=>{for(let r=1;r<=8;r++){const q=c.get(f+r);if(q&&q.type==='p')return false}return true});
 return {pin,fork:targets.length>=2?targets:null,check,mate:c.in_checkmate(),stalemate:c.in_stalemate(),
  fianchetto,fianchettoPrep:isPawn&&!m.captured&&['b3','g3','b6','g6'].includes(m.to),
  wing:isPawn&&!m.captured&&(m.to[0]==='a'||m.to[0]==='h'),
  diagonal:longDiag>=4&&!fianchetto,openFile,
  semiOpen:type==='r'&&filePawns.enemy>0&&filePawns.own===0,
  outpost:type==='n'&&advanced&&pawnDefends(c,m.to,m.color,m.color==='w'?1:-1)&&!enemyPawnAttacks(c,m.to,m.color),
  breakthrough,passedPawn:isPawn&&passed&&!breakthrough,
  rook7:type==='r'&&rk===(m.color==='w'?7:2),
  pawnStorm:isPawn&&!m.captured&&(m.color==='w'?rk>=advRank:rk<=advRank)&&wingPawns>=2,
  isolated:isPawn&&!adjacentPawn,doubled:isPawn&&sameFilePawn,
  knightRim:type==='n'&&(m.to[0]==='a'||m.to[0]==='h'),
  kingNotCastled:fullmove>=8&&!!homeKing&&homeKing.type==='k'&&homeKing.color===m.color&&(m.color==='w'?/[KQ]/.test(castlingAfter):/[kq]/.test(castlingAfter)),
  underpromo:!!m.promotion&&m.promotion!=='q',
  discovered:discoveredBy(c,m.from,m.color),skewer:skewerBy(c,m.to,type,m.color),
  doubleCheck:check?doubleCheckBy(c,m.color):false,battery:batteryOn(c,m.color),
  backRank:'rq'.includes(type)&&rk===enemyBack&&!!enemyKing&&rankIdx(enemyKing)===enemyBack?{king:enemyKing}:null}
}
function tacticalIdea(p,m){
 const a=motifs(p,m),t=m.promotion||m.piece;if(a.mate)return 'Raja lawan tidak punya cara legal untuk keluar dari skak.';
 if(a.stalemate)return 'Lawan tidak sedang skak tetapi tidak bisa bergerak. Posisi ini pat dan berakhir remis.';
 if(a.doubleCheck)return 'Skak ganda: dua bidak menyerang raja lawan sekaligus, jadi raja harus bergerak dan skak tidak bisa dihadang.';
 if(a.discovered&&a.discovered.target.type==='k')return `Skak terbuka: ${names[a.discovered.piece.type]} di ${a.discovered.piece.key} ikut memberi skak karena jalurnya baru terbuka.`;
 if(a.fork)return `Serangan ganda: ${names[t]} di ${m.to} mengarah ke ${a.fork.map(x=>names[x.type]+' di '+x.key).join(' dan ')}.`;
 if(a.discovered)return `Serangan terbuka: ${names[a.discovered.piece.type]} di ${a.discovered.piece.key} jadi ikut mengarah ke ${names[a.discovered.target.type]} di ${a.discovered.target.key} karena petak di depannya sudah kosong.`;
 if(a.skewer)return `Tusukan: raja di ${a.skewer.kingSq} terpaksa menyingkir, dan ${names[a.skewer.target.type]} di ${a.skewer.target.key} di belakangnya ikut terkena.`;
 if(a.backRank)return `Baris belakang lawan mulai terbuka: ${names[t]} di ${m.to} menekan raja di ${a.backRank.king}.`;
 if(a.pin)return `${names[a.pin.type]} di ${a.pin.key} terikat pada rajanya. Bergerak keluar dari garis itu akan membuka skak.`;
 if(a.battery)return `Baterai: ${names[a.battery.front.type]} di ${a.battery.front.key} dan ${names[a.battery.back.type]} di ${a.battery.back.key} sejajar menuju raja lawan.`;
 if(a.check)return 'Lawan harus menjawab skak sebelum dapat menjalankan rencananya.';
 if(a.underpromo)return `Promosi menjadi ${names[m.promotion]}, bukan menteri. Pilihan langka, tetapi kadang justru paling tepat.`;
 if(a.outpost)return `Kuda menempati pos luar di ${m.to}: dilindungi pion sendiri dan tidak bisa diusir pion lawan.`;
 if(a.breakthrough)return `Terobosan pion: pion di ${m.to} sudah lewat dan tidak ada pion lawan yang bisa menghadangnya.`;
 if(a.passedPawn)return `Pion di ${m.to} menjadi pion bebas: tidak ada pion lawan yang bisa menghadang di lajurnya.`;
 if(a.rook7)return `Benteng masuk baris ketujuh di ${m.to}, siap memakan pion dan mengurung raja.`;
 if(a.pawnStorm)return `Badai pion: beberapa pion di sayap ${m.to[0]<='c'?'kiri':'kanan'} maju berlapis untuk membuka pertahanan raja.`;
 if(a.fianchetto)return `Fianchetto: gajah ditaruh di ${m.to} pada diagonal panjang, mengawasi pusat dari jarak aman.`;
 if(a.fianchettoPrep)return `Pion digeser ke ${m.to} untuk menyiapkan fianchetto bagi gajah.`;
 if(a.diagonal)return `${names[t]} menguasai diagonal panjang dari ${m.to}, mengawasi banyak petak sekaligus.`;
 if(a.openFile)return `Benteng menempati lajur terbuka di ${m.to}, siap menekan dari kejauhan.`;
 if(a.semiOpen)return `Benteng menempati lajur semi-terbuka di ${m.to}: tidak ada pion sendiri, tetapi ada pion lawan yang bisa ditekan.`;
 if(m.flags.includes('k')||m.flags.includes('q'))return 'Rokade mengeluarkan raja dari pusat dan membawa benteng lebih dekat ke tengah.';
 if(a.wing)return `Serangan sayap: pion maju ke ${m.to} mulai membuka sisi ${m.to[0]==='a'?'kiri':'kanan'} untuk menekan.`;
 if(m.promotion)return `Pion mencapai baris terakhir dan berubah menjadi ${names[m.promotion]}.`;
 if(a.isolated)return `Pion di ${m.to} menjadi pion terisolasi: tidak ada pion di lajur sebelahnya yang bisa melindunginya.`;
 if(a.doubled)return `Pion di ${m.to} membuat pion bertumpuk di lajur ${m.to[0]}, sehingga lebih sulit dipertahankan.`;
 if(a.knightRim)return `Kuda di tepi papan (${m.to}) kurang aktif: dari sana jangkauannya menyusut.`;
 if(a.kingNotCastled)return `Raja masih di ${m.color==='w'?'e1':'e8'} padahal pembukaan sudah berjalan. Rokade akan membuatnya lebih aman.`;
 if(m.captured)return `Anda mengambil ${names[m.captured]} di ${m.to}. Periksa apakah lawan bisa membalas tangkapan itu.`;
 return describe(m)
}
function hintIdea(){let m=entry.answer,a=motifs(entry.p,m);if(a.mate)return 'Ada skakmat dalam satu langkah. Periksa semua skak dan petak lari raja.';if(a.fork)return 'Cari serangan ganda. Bisakah satu bidak mengancam dua sasaran sekaligus?';if(a.pin)return 'Periksa garis menuju raja lawan. Bisakah Anda mengikat salah satu penjaganya?';if(a.check)return 'Cari skak yang memaksa lawan merespons.';if(m.promotion)return 'Perhatikan pion yang hampir mencapai petak promosi.';if(m.captured)return 'Bandingkan tangkapan yang tersedia dan balasan lawan.';if(positionChess.in_check())return 'Bandingkan menangkap penyerang, menutup garis skak, dan memindahkan raja.';if(m.flags.includes('k')||m.flags.includes('q'))return 'Pikirkan keamanan raja dan aktivasi benteng secara bersamaan.';if(['e4','d4','e5','d5'].includes(m.to))return 'Perhatikan empat petak pusat. Bisakah Anda menempati salah satunya?';return 'Cari langkah tanpa tangkapan atau skak. Periksa kembali petak yang harus Anda lindungi.'}
$('hintBtn').onclick=()=>{if(entry.state!=='open'||entry.hints>=3)return;const n=++entry.hints,m=entry.answer;$('clue').hidden=false;$('clue').textContent=`Petunjuk ${n} · `+(n===1?hintIdea():n===2?`Gunakan ${names[m.piece]} di ${m.from}.`:`Gerakkan ${names[m.piece]} dari ${m.from} ke ${m.to}.`);$('hintBtn').disabled=n===3;$('hintBtn').innerHTML=icon('wand')+(n===3?'3/3 terpakai':`Petunjuk ${n+1}/3`);markSquares()};
function lineOf(p){if(!p||p.mate||p.draw||!p.best)return [];return p.pv?.[0]===p.best?p.pv:[p.best]}
function framesFor(p,sequence){const c=new Chess(p.fen),frames=[{fen:p.fen}];for(const u of sequence.slice(0,9)){const number=c.fen().split(' ')[5],m=moveU(c,u);if(!m)break;frames.push({fen:c.fen(),move:m,label:(m.color==='w'?number+'. ':frames.length===1?number+'... ':'')+m.san})}return frames}
function consequence(p,m,b){
 const reply=moveU(new Chess(b.fen),b.best),s=sign(m.color);
 if(b.mate)return 'Skakmat. Tidak ada balasan legal.';
 if(b.draw)return 'Posisi ini memenuhi kondisi remis.';
 if(!reply)return describe(m);
 const board=new Chess(b.fen);board.move(reply);const a=motifs(b,reply);
 let msg=`Setelah <code>${m.san}</code>, lawan dapat memainkan <code>${reply.san}</code>. `;
 if(a.mate)return msg+'Raja Anda langsung skakmat. Periksa semua skak lawan sebelum melangkah.';
 if(a.fork||a.pin)return msg+tacticalIdea(b,reply);
 if(reply.captured){const recapture=board.moves({verbose:true}).some(x=>x.to===reply.to&&x.captured);msg+=`Lawan mengambil ${names[reply.captured]} di ${reply.to}. `;if(!recapture)msg+=`Tidak ada tangkapan balik langsung di ${reply.to}. `;else msg+='Anda bisa mengambil kembali di petak itu. '}
 else if(a.check)msg+='Skak ini memaksa Anda merespons. ';
 else msg+=describe(reply)+' ';
 const seq=framesFor(p,[uci(m),...lineOf(b)]);const end=seq.at(-1),diff=s*(material(end.fen)-p.mat);
 if(end.move?.san.endsWith('#'))msg+=`Variasi ini berakhir dengan skakmat oleh ${sideName(end.move.color)}.`;
 else if(diff<0)msg+=`Dalam ${seq.length-1} langkah individual pada variasi ini, selisih materi Anda berkurang ${-diff} poin.`;
 else if(!reply.captured&&!a.check)msg+='Bandingkan respons ini dengan variasi terbaik di bawah.';
 return msg
}
function lockAnswer(busy){entry.state=busy?'checking':'open';$('giveUp').disabled=$('skip').disabled=busy;$('hintBtn').disabled=busy||entry.hints===3;paintPractice()}
function tryMove(m){
 if(entry.state!=='open')return;const {p,i}=entry,u=uci(m),key=i+':'+u;
 if(u===p.best){entry.attempts++;resolvePuzzle('best');return}
 if(u===uci(moves[i])){entry.attempts++;failedMove(m,positions[i+1],true);return}
 const c=new Chess(p.fen);c.move(m);const fen=c.fen(),b={fen,turn:c.turn(),mat:material(fen),mate:c.in_checkmate(),draw:c.in_draw()};
 const repeat=positions.slice(0,i+1).filter(a=>a.fen.split(' ').slice(0,4).join(' ')===fen.split(' ').slice(0,4).join(' ')).length;if(repeat>=2)b.draw=true;
 function assess(after){
  entry.attempts++;const s=sign(m.color),loss=Math.max(0,s*(win(p.cp)-win(after.cp)));
  const maintainsMate=!(p.distance!==null&&s*p.cp>0)||after.distance!==null&&s*after.cp>0;
  if(after.mate||(loss<1&&maintainsMate)){entry.candidate={m,b:after};resolvePuzzle('also')}else failedMove(m,after,false);
 }
 if(cache.has(key)){assess(cache.get(key));return}
 preview={frames:framesFor(p,[u]),index:1};lockAnswer(true);
 $('feedback').innerHTML=`Memeriksa <code>${m.san}</code> dengan Stockfish · Depth ${depth}… <button class="link" id="abortTrial">Batalkan pemeriksaan</button>`;
 $('abortTrial').onclick=()=>{endWorker();preview=null;lockAnswer(false);$('feedback').textContent='Pemeriksaan dibatalkan. Coba langkah lain.'};
 analyse([b],()=>{},()=>{cache.set(key,b);preview=null;lockAnswer(false);assess(b)},message=>{preview=null;lockAnswer(false);$('feedback').textContent=message;const retry=document.createElement('button');retry.className='link';retry.textContent='Coba periksa lagi';retry.onclick=()=>tryMove(m);$('feedback').append(retry)});
}
function failedMove(m,b,same){
 Sound.play('wrong');const loss=sign(m.color)*(win(entry.p.cp)-win(b.cp)),reply=moveU(new Chess(b.fen),b.best);
 const reason=same?'Itu langkah yang dimainkan dalam game.':loss<moves[entry.i].loss?'Lebih baik dari langkah asli, tetapi masih ada pilihan yang lebih kuat.':'Coba langkah lain.';
 const cue=b.draw?'Posisi ini menghasilkan remis.':reply?`Lawan bisa membalas dengan <code>${reply.san}</code>${reply.san.endsWith('#')?' dan skakmat':reply.captured?', mengambil '+names[reply.captured]:''}.`:'';
 $('feedback').innerHTML=`<strong>Percobaan ${entry.attempts} · <code>${m.san}</code></strong><br>${reason} ${cue} Papan kembali ke posisi soal.`;selected='';paintPractice();
}
$('giveUp').onclick=()=>resolvePuzzle('shown');$('skip').onclick=()=>resolvePuzzle('skip');
function resolvePuzzle(kind){
 if(entry.state!=='open')return;entry.state='resolved';entry.kind=kind;entry.correct=kind==='best'||kind==='also';if(entry.correct)Sound.play('correct');else if(kind==='shown')Sound.play('wrong');entry.clean=entry.correct&&entry.attempts===1&&!entry.hints;records.push(entry);updateProgress();
 if(kind==='skip'){nextPuzzle();return}
 $('question').hidden=true;$('answer').hidden=false;$('resolved').innerHTML=`<h2>${kind==='best'?'Tepat!':kind==='also'?'Alternatif yang kuat!':'Jawaban Stockfish'}</h2><p>${kind==='best'?'Anda menemukan pilihan utama Stockfish.':kind==='also'?`<code>${entry.candidate.m.san}</code> juga diterima pada depth ${depth}.`:'Bandingkan dua variasi untuk melihat perbedaannya.'}</p>`;
 $('advance').innerHTML=(records.length===queue.length?'Lihat hasil':'Posisi berikutnya')+' '+icon('right');
 $('compare').replaceChildren();for(const [k,title] of [['best','Terbaik'],['game','Game asli'],['trial','Jawaban Anda']]){if(k==='trial'&&!entry.candidate)continue;const el=document.createElement('button');el.textContent=title;el.dataset.line=k;el.onclick=()=>compareLine(k);$('compare').append(el)}compareLine(kind==='also'?'trial':'best')
}
function compareLine(which){
 for(const el of $('compare').children)el.setAttribute('aria-pressed',el.dataset.line===which);
 const {p,i}=entry,m=which==='best'?entry.answer:which==='game'?moves[i]:entry.candidate.m,b=which==='best'?p:which==='game'?positions[i+1]:entry.candidate.b;
 const frames=framesFor(p,which==='best'?lineOf(p):[uci(m),...lineOf(b)]);preview={frames,index:1};
 let note=which==='game'?consequence(p,m,b):tacticalIdea(p,m);
 const delta=(material(frames.at(-1).fen)-p.mat)*sign(p.turn);
 $('explain').innerHTML=`<p><strong><code>${prefix(p)+m.san}</code></strong> · ${which==='best'?'Evaluasi posisi':'Evaluasi setelah langkah'} (Putih) <code>${fmt(b)}</code></p><p>${note}</p><div class="pvSteps"></div><span class="muted">Perubahan selisih materi ${sideName(p.turn)} di akhir variasi: ${delta>0?'+':''}${delta} poin.</span>`;
 frames.slice(1).forEach((f,j)=>{const btn=document.createElement('button');btn.textContent=f.label;btn.onclick=()=>replayTo(j+1);$('explain').querySelector('.pvSteps').append(btn)});replayTo(1)
}
function replayTo(n){const count=preview.frames.length-1;preview.index=clamp(n,0,count);const j=preview.index;$('rewind').disabled=$('less').disabled=!j;$('more').disabled=j===count;$('replayAt').textContent=j?preview.frames[j].move.san+' · '+j+'/'+count:'Posisi awal';$('explain').querySelectorAll('button').forEach((b,k)=>b.classList.toggle('chosen',j===k+1));paintPractice()}
$('rewind').onclick=()=>replayTo(0);$('less').onclick=()=>replayTo(preview.index-1);$('more').onclick=()=>replayTo(preview.index+1);$('advance').onclick=nextPuzzle;
function summary(){stage('report');const correct=records.filter(x=>x.correct).length,clean=records.filter(x=>x.clean).length,hints=records.reduce((n,x)=>n+x.hints,0),missed=records.filter(x=>!x.clean).map(x=>x.i);
 $('reportText').textContent=`${correct} dari ${records.length} posisi diperbaiki (${Math.round(100*correct/records.length)}%). `+(missed.length?'Ulangi posisi yang belum benar pada percobaan pertama tanpa petunjuk.':'Semua benar pada percobaan pertama tanpa bantuan!');
 $('metrics').innerHTML=`<div><strong>${correct}</strong>Benar</div><div><strong>${clean}</strong>Langsung benar</div><div><strong>${hints}</strong>Petunjuk</div>`;
 $('attemptList').replaceChildren();records.forEach(r=>{const row=document.createElement('div');row.innerHTML=`<code>${prefix(r.p)+moves[r.i].san}</code><span>${r.kind==='skip'?'Dilewati':r.kind==='shown'?'Lihat jawaban':r.clean?'Langsung benar':r.hints?'Benar dengan bantuan':'Benar setelah mencoba lagi'}</span><button class="link">Review</button>`;row.querySelector('button').onclick=()=>{current=r.i+1;leaveTraining()};$('attemptList').append(row)});
 $('redo').hidden=!missed.length;$('redo').onclick=()=>startSession(missed);$('again').onclick=()=>startSession(queue);$('newSession').onclick=setupPractice;
}
