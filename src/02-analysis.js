/* Jalur analisis: PGN -> Stockfish -> label tiap langkah (termasuk Brilian)
dan ringkasan akurasi. Fungsi kunci: parse, analyse, grade, brilliancy, paintReview, finish. */
function parse(){if(!pgn.value.trim())throw Error('Tempel PGN terlebih dahulu atau pilih “Pakai contoh”.');if(typeof Chess==='undefined')throw Error('chess.js gagal dimuat dari vendor/chess-0.10.3.js. Muat ulang halaman; kalau tetap gagal, berkas itu tidak ikut terunggah.');
const c=new Chess();let text=pgn.value.trim().replace(/\r/g,'').replace(/;[^\n]*/g,'').replace(/\{[^}]*\}/g,' ').replace(/\]\s*\n+(?!\[)(?=[^\s])/g,']\n\n').replace(/\b0-0-0\b/g,'O-O-O').replace(/\b0-0\b/g,'O-O');
if(!c.load_pgn(text,{sloppy:true}))throw Error('PGN tidak valid. Salin satu permainan lengkap dengan notasi SAN yang sah.');const headers=c.header();players={w:headers.White||'Putih',b:headers.Black||'Hitam'};resultTag=headers.Result||'';moves=c.history({verbose:true});if(!moves.length)throw Error('Tidak ada langkah dalam PGN. Periksa kembali notasi permainan.');while(c.undo()){}positions=[];
function add(){let fen=c.fen();const layout=fen.split(' ')[0];if((layout.match(/k/g)||[]).length!==1||(layout.match(/K/g)||[]).length!==1)throw Error('Posisi tidak sah: kedua raja harus ada.');positions.push({fen,turn:c.turn(),num:+fen.split(' ')[5],mat:material(fen),draw:c.in_draw(),mate:c.in_checkmate()})}
add();for(const m of moves){c.move(m);add()}}
function endWorker(){clearTimeout(timeout);if(worker)worker.terminate();worker=null}
function rerun(){err.textContent='';const f=$('form');
 if(typeof f.requestSubmit==='function')f.requestSubmit();else f.dispatchEvent(new Event('submit',{bubbles:true,cancelable:true}))}
/* retry=true hanya untuk kegagalan mesin: pengguna tidak boleh tertinggal di
   pesan galat tanpa jalan keluar. Galat PGN tidak diberi tombol itu. */
function fail(message,retry){endWorker();show('home');err.textContent=message;
 if(retry){const b=document.createElement('button');b.type='button';b.id='retryEngine';b.textContent='Coba lagi';
  b.onclick=rerun;err.append(' ',b)}
 err.scrollIntoView({block:'nearest'})}
$('cancel').onclick=()=>{endWorker();show('home')};
$('form').onsubmit=e=>{e.preventDefault();if(!http||worker)return;err.textContent='';try{parse()}catch(ex){fail(ex.message);return}show('progress');$('bar').max=positions.length;$('bar').value=0;$('status').textContent='Menyiapkan Stockfish…';$('detail').textContent='Stockfish 19 Lite · Depth '+depth;
analyse(positions,index=>{$('bar').value=index;$('status').textContent='Menganalisis permainan…';$('detail').textContent=`Posisi ${index+1} dari ${positions.length} · Depth ${depth}`},()=>{$('bar').value=positions.length;finish();prepareTraining()},m=>fail(m,true))};
/* Batas waktu mesin. Diekspos ke window supaya tes bisa memperpendeknya. */
const ENGINE_LIMITS={retry:20000,idle:25000,total:90000,search:180000};
window.ENGINE_LIMITS=window.ENGINE_LIMITS||ENGINE_LIMITS;
/* Analisis berjalan di Web Worker. Tiga hal dijaga di sini:
   (1) berkas mesin yang hilang atau terblokir dilaporkan dengan sebab yang
       jelas — satu permintaan HEAD ke wasm memberi tahu kode HTTP-nya;
   (2) worker yang sama sekali tidak bersuara dicoba ulang sekali sebelum
       menyerah, jadi gangguan jaringan sesaat tidak memaksa pengguna memuat
       ulang halaman;
   (3) batas waktunya "idle", bukan satu angka mati: selama mesin masih
       mengirim apa pun, hitungannya diperpanjang sampai batas total. */
function analyse(batch,progress,complete,onError){
 const ENGINE='stockfish-19-lite-single.js',WASM='stockfish-19-lite-single.wasm';
 const L=window.ENGINE_LIMITS;
 const hint=' Pastikan '+ENGINE+' dan '+WASM+' berada di folder yang sama dengan index.html dan dapat dimuat lewat HTTP(S).';
 if(typeof WebAssembly==='undefined'){onError('Stockfish gagal: WebAssembly tidak didukung di browser ini.');return}
 let index=-1,latest=null,started=0,lastHit=0,lastLine='',tries=0,probe='',done=false;
 /* Pemeriksaan berkas berjalan di latar dan tidak memblokir apa pun: kalau
    jaringan sedang aneh, worker tetap dicoba. Hasilnya hanya dipakai untuk
    menjelaskan kegagalan, bukan untuk menebak sebelum mencoba. */
 if(typeof fetch==='function'){
  const ctl=typeof AbortController==='function'?new AbortController():null;
  const guard=setTimeout(()=>{try{ctl&&ctl.abort()}catch(e){}},8000);
  fetch(WASM,{method:'HEAD',cache:'no-store',signal:ctl?ctl.signal:undefined})
   .then(r=>{clearTimeout(guard);if(!r.ok)probe=WASM+' menjawab HTTP '+r.status})
   .catch(e=>{clearTimeout(guard);probe=WASM+' tidak dapat dijangkau'+(e&&e.message?' ('+e.message+')':'')});
 }
 function start(){
  tries++;
  try{worker=new Worker(ENGINE)}catch(ex){done=true;onError('Stockfish gagal dimuat: '+ex.message+hint);return}
  const w=worker;index=-1;latest=null;started=Date.now();lastHit=0;lastLine='';
  function stop(reason){
   if(done||worker!==w)return;
   done=true;clearTimeout(timeout);endWorker();
   onError('Stockfish gagal: '+reason+(probe?' — '+probe:'')+'.'+hint);
  }
  function retry(){
   if(done||worker!==w)return;
   clearTimeout(timeout);try{w.terminate()}catch(e){}if(worker===w)worker=null;
   if($('status'))$('status').textContent='Memuat ulang Stockfish…';
   setTimeout(start,0);
  }
  function search(){index++;if(index===batch.length){done=true;clearTimeout(timeout);endWorker();complete();return}latest=null;progress(index);w.postMessage('position fen '+batch[index].fen);w.postMessage('go depth '+depth)}
  /* Satu pengawas untuk dua fase — menunggu uciok dan menunggu bestmove. */
  function watch(){
   clearTimeout(timeout);
   /* Denyut pengawas mengikuti batas idle: cukup rapat untuk jaringan cepat,
      cukup jarang supaya tidak membebani halaman saat batasnya 25 detik. */
   const step=Math.max(10,Math.min(250,L.idle/4));
   timeout=setTimeout(function tick(){
    if(done||worker!==w)return;
    const now=Date.now(),quiet=now-(lastHit||started),total=now-started;
    if(index>=0){
     if(quiet<L.search){timeout=setTimeout(tick,step);return}
     stop('tidak ada bestmove dalam '+Math.round(L.search/1000)+' detik. Coba kedalaman lebih rendah');
     return;
    }
    if(!lastHit&&total>=L.retry&&tries<2){retry();return}
    if(quiet<L.idle&&total<L.total){timeout=setTimeout(tick,step);return}
    stop(!lastHit
     ?'mesin tidak mengirim satu pun pesan dalam '+Math.round(total/1000)+' detik, kemungkinan pengunduhan WASM terhenti'
     :'tidak ada kabar selama '+Math.round(quiet/1000)+' detik (pesan terakhir: “'+String(lastLine).slice(0,60)+'”)');
   },step);
  }
  w.onerror=e=>stop((e&&e.message)||'worker berhenti sebelum siap');
  w.onmessageerror=()=>stop('pesan Web Worker tidak dapat dibaca');
  w.onmessage=e=>{for(let line of String(e.data).split('\n')){
   if(w!==worker)return;line=line.trim();if(!line)continue;
   lastHit=Date.now();lastLine=line;
   if(/^(?:abort|failed|error|exception)|wasm.*failed/i.test(line)){stop(line);return}
   if(index<0){if(line==='uciok')search();continue}
   const p=batch[index],s=sign(p.turn);if(/^info /.test(line)&&!/(lowerbound|upperbound)/.test(line)){let a=line.match(/\bscore (cp|mate) (-?\d+)\b.*?\bpv\s+(.+)/);if(a){let n=+a[2],mate=a[1]==='mate';latest={cp:s*(mate?(Math.sign(n)||-1)*(10000-Math.abs(n)*10):n),distance:mate?s*n:null,pv:a[3].trim().split(/\s+/)}}}
   if(line.startsWith('bestmove ')){if(p.mate)latest={cp:-s*10000,distance:0,pv:[]};else if(p.draw)latest={cp:0,distance:null,pv:latest?.pv||[]};if(!latest){stop('skor atau PV tidak diterima untuk posisi '+(index+1));return}Object.assign(p,latest,{best:line.split(/\s+/)[1]});search()}
  }};
  watch();w.postMessage('uci');
 }
 start();
}
const labels=['Brilliant','Terbaik','Bagus','Kurang akurat','Kesalahan','Blunder'],symbols=['!!','★','✓','?!','?','??'],colors=['#05a99e','#489d52','#779d42','#db9d23','#e7752b','#de4855'];
const labelSay=['Langkah brilian: kamu sengaja menyerahkan materi dan posisinya tetap bagus.','Ini pilihan terbaik menurut Stockfish.','Langkah yang bagus.','Langkah ini kurang akurat.','Ini kesalahan: ada langkah yang jauh lebih baik.','Ini blunder: posisi Anda memburuk.'];
/* Varian lebih gelap dari colors[], khusus untuk latar badge: glyph putih harus
   mencapai kontras >=4.5:1. Warna asli tetap dipakai grafik dan legenda. */
const colorsInk=['#03857c','#3d8545','#618036','#996d18','#b85d22','#d0434f'];
const badge=i=>`<b class="badge" title="${labels[i]}" style="--c:${colors[i]};--ci:${colorsInk[i]}">${symbols[i]}</b>`;
function moveU(c,u){if(!u||u.length<4)return null;return c.move({from:u.slice(0,2),to:u.slice(2,4),promotion:u[4]||'q'})}
function grade(m,i){let a=positions[i],b=positions[i+1],s=sign(m.color);m.loss=Math.max(0,s*(win(a.cp)-win(b.cp)));m.acc=clamp(103.1668*Math.exp(-.04354*m.loss)-3.1669,0,100);let best=uci(m)===a.best;m.label=best||m.loss<1?1:m.loss<4?2:m.loss<9?3:m.loss<18?4:5;
m.brill=brilliancy(m,i);
if(m.brill)m.label=0}
/* ---- Brilian, mengikuti gagasan chess.com ----
   Pengorbanan materi yang nyata: selisih materi dihitung setelah langkah itu DAN
   balasan terbaik lawan, jadi tukar-menukar setara tidak dihitung. Cukup langkah
   itu tidak turun sampai "kurang akurat" (boleh Bagus, tak harus puncak mesin).
   Korban yang memaksa skakmat selalu dihitung, termasuk bila itu satu-satunya
   langkah legal dan posisinya sudah menang. */
function sacInfo(m,i){
 const a=positions[i],b=positions[i+1];
 if(!a||!b||!a.best||a.mat==null||!b.best)return null;
 const c=new Chess(a.fen);
 if(!moveU(c,uci(m)))return null;
 const reply=moveU(c,b.best);
 if(!reply||!reply.captured)return null;
 const gave=Math.round((a.mat-material(c.fen()))*sign(m.color));
 return gave>=1?{points:gave,piece:reply.captured}:null;
}
function brilliancy(m,i){
 const a=positions[i],b=positions[i+1];if(!a||!b||a.cp==null||b.cp==null)return null;
 if(b.mate)return null;                        // skakmat langsung: tidak ada materi yang hilang
 if(m.loss>=4)return null;                     // sudah "kurang akurat" ke atas: bukan brilian
 const s=sign(m.color),mating=b.distance!=null&&b.distance*s>0;   // langkah ini memaksa skakmat (distance dinormalkan ke sudut pandang Putih)
 if(!mating){
  const chance=win(a.cp*s);
  if(chance<=5||chance>=95)return null;       // posisi sudah diputuskan: korban jadi tak bermakna
  if(b.cp*s<=-250)return null;                // hasilnya jadi jelas lebih buruk
  let legal=0;try{legal=new Chess(a.fen).moves().length}catch(e){return null}
  if(legal<2)return null;                     // langkah terpaksa tanpa skakmat bukan brilian
 }
 return sacInfo(m,i);
}
function moveBtn(m){const theory=m.book&&!countBook;return `${m.san} ${theory?'<i class="bookMark" title="Langkah teori">buku</i>':(m.label==null?'':badge(m.label))}${m.liveChanged&&!theory?'<i class="liveMark" title="Label diperbarui analisis live">live</i>':''}`}
function paintReview(){
 $('players').replaceChildren();const totals=[];
 for(const color of ['w','b']){let list=moves.filter(m=>m.color===color&&(countBook||!m.book)),counts=labels.map((_,i)=>list.filter(m=>m.label===i).length),bookN=moves.filter(m=>m.color===color&&m.book).length,acc=list.length?(list.reduce((a,m)=>a+m.acc,0)/list.length).toFixed(1)+'%':'—';totals.push({counts,acc});let card=document.createElement('div');card.className='player panel';card.innerHTML=`<h3></h3><strong>${acc}</strong><div class="counts">${counts.map((n,i)=>`<span>${badge(i)} ${n}</span>`).join('')}${bookN&&!countBook?`<span><i class="bookMark">buku</i> ${bookN}</span>`:''}</div>`;card.firstChild.textContent=(color==='w'?'○ ':'● ')+players[color];card.firstChild.title=players[color];card.querySelector('strong').title='Akurasi '+(color==='w'?'Putih':'Hitam');$('players').append(card)}
 const gs=gameStats();
 $('stats').innerHTML='<table><tr><th>Penilaian</th><th>Putih</th><th>Hitam</th></tr><tr><td>Akurasi</td>'+totals.map(t=>`<th>${t.acc}</th>`).join('')+'</tr><tr><td>ACPL</td>'+['w','b'].map(c=>`<td>${fmtCpl(gs.rows[c].cpl)}</td>`).join('')+'</tr><tr><td>Skor performa</td>'+['w','b'].map(c=>`<td>${gs.rows[c].perf}</td>`).join('')+'</tr>'+labels.map((l,i)=>`<tr><td>${badge(i)} ${l}</td>${totals.map(t=>`<td>${t.counts[i]}</td>`).join('')}</tr>`).join('')+'</table>';
 $('moves').innerHTML='';let row;
 moves.forEach((m,i)=>{if(!row||m.color==='w'){row=document.createElement('div');row.className='moveRow';row.innerHTML=`<span>${positions[i].num}.</span>`+(m.color==='b'?'<span>…</span>':'');$('moves').append(row)}const btn=document.createElement('button');btn.id='m'+(i+1);btn.innerHTML=moveBtn(m);btn.onclick=()=>go(i+1);row.append(btn)});
 $('gameReport').innerHTML=gameReport(gs);$('legend').innerHTML=legendHtml();
 const cb=$('countBook');if(cb){cb.checked=countBook;cb.onchange=()=>{countBook=cb.checked;try{localStorage.setItem('caturlab.countbook',countBook?'1':'0')}catch(e){}paintReview();drawBoard();graph()}}
}
function finish(){moves.forEach(grade);moves.forEach(m=>{if(m.label0==null)m.label0=m.label});flipped=false;stop();mainGame={moves,positions,resultTag,players};br=null;mainSaved=null;
 paintReview();markBook();loadBook();$('summary').textContent=`Stockfish 19 Lite · Depth ${depth}`;$('jumpReport').hidden=false;
 show('result');tab(false);render(1)}

