/* Jalur analisis: PGN -> Stockfish -> label tiap langkah (termasuk Brilian)
dan ringkasan akurasi. Fungsi kunci: parse, analyse, grade, brilliancy, paintReview, finish. */
function parse(){if(!pgn.value.trim())throw Error('Tempel PGN terlebih dahulu atau pilih “Pakai contoh”.');if(typeof Chess==='undefined')throw Error('chess.js 0.10.3 gagal dimuat dari cdnjs. Periksa internet lalu muat ulang.');
const c=new Chess();let text=pgn.value.trim().replace(/\r/g,'').replace(/;[^\n]*/g,'').replace(/\{[^}]*\}/g,' ').replace(/\]\s*\n+(?!\[)(?=[^\s])/g,']\n\n').replace(/\b0-0-0\b/g,'O-O-O').replace(/\b0-0\b/g,'O-O');
if(!c.load_pgn(text,{sloppy:true}))throw Error('PGN tidak valid. Salin satu permainan lengkap dengan notasi SAN yang sah.');const headers=c.header();players={w:headers.White||'Putih',b:headers.Black||'Hitam'};resultTag=headers.Result||'';moves=c.history({verbose:true});if(!moves.length)throw Error('Tidak ada langkah dalam PGN. Periksa kembali notasi permainan.');while(c.undo()){}positions=[];
function add(){let fen=c.fen();const layout=fen.split(' ')[0];if((layout.match(/k/g)||[]).length!==1||(layout.match(/K/g)||[]).length!==1)throw Error('Posisi tidak sah: kedua raja harus ada.');positions.push({fen,turn:c.turn(),num:+fen.split(' ')[5],mat:material(fen),draw:c.in_draw(),mate:c.in_checkmate()})}
add();for(const m of moves){c.move(m);add()}}
function endWorker(){clearTimeout(timeout);if(worker)worker.terminate();worker=null}
function fail(message){endWorker();show('home');err.textContent=message;err.scrollIntoView({block:'nearest'})}
$('cancel').onclick=()=>{endWorker();show('home')};
$('form').onsubmit=e=>{e.preventDefault();if(!http||worker)return;err.textContent='';try{parse()}catch(ex){fail(ex.message);return}show('progress');$('bar').max=positions.length;$('bar').value=0;$('status').textContent='Menyiapkan Stockfish…';$('detail').textContent='Stockfish 19 Lite · Depth '+depth;
analyse(positions,index=>{$('bar').value=index;$('status').textContent='Menganalisis permainan…';$('detail').textContent=`Posisi ${index+1} dari ${positions.length} · Depth ${depth}`},()=>{$('bar').value=positions.length;finish();prepareTraining()},fail)};
function analyse(batch,progress,complete,onError){
 const hint=' Pastikan stockfish-19-lite-single.js dan stockfish-19-lite-single.wasm versi 19.0.1 sejajar dengan index.html dan dapat dimuat melalui HTTP(S).';
 try{if(typeof WebAssembly==='undefined')throw Error('WebAssembly tidak didukung di browser ini.');worker=new Worker('stockfish-19-lite-single.js')}catch(ex){onError('Stockfish gagal dimuat: '+ex.message+hint);return}
 let index=-1,latest=null;const w=worker;
 function abort(reason){if(worker!==w)return;endWorker();onError('Stockfish gagal: '+reason+hint)}
 w.onerror=e=>abort(e.message||'Worker tidak dapat dimuat. Periksa jaringan, izin worker, dan jalur berkas.');w.onmessageerror=()=>abort('Pesan Web Worker tidak dapat dibaca.');
 function search(){clearTimeout(timeout);index++;if(index===batch.length){endWorker();complete();return}latest=null;progress(index);timeout=setTimeout(()=>abort('Tidak ada bestmove dalam 180 detik. Coba kedalaman lebih rendah.'),180000);w.postMessage('position fen '+batch[index].fen);w.postMessage('go depth '+depth)}
 w.onmessage=e=>{for(let line of String(e.data).split('\n')){if(w!==worker)return;line=line.trim();if(/^(?:abort|failed|error|exception)|wasm.*failed/i.test(line)){abort(line);return}if(index<0){if(line==='uciok')search();continue}
 const p=batch[index],s=sign(p.turn);if(/^info /.test(line)&&!/(lowerbound|upperbound)/.test(line)){let a=line.match(/\bscore (cp|mate) (-?\d+)\b.*?\bpv\s+(.+)/);if(a){let n=+a[2],mate=a[1]==='mate';latest={cp:s*(mate?(Math.sign(n)||-1)*(10000-Math.abs(n)*10):n),distance:mate?s*n:null,pv:a[3].trim().split(/\s+/)}}}
 if(line.startsWith('bestmove ')){if(p.mate)latest={cp:-s*10000,distance:0,pv:[]};else if(p.draw)latest={cp:0,distance:null,pv:latest?.pv||[]};if(!latest){abort('Skor atau PV tidak diterima untuk posisi '+(index+1)+'.');return}Object.assign(p,latest,{best:line.split(/\s+/)[1]});search()}}};timeout=setTimeout(()=>abort('Tidak menerima uciok dalam 25 detik. Pengunduhan mesin atau inisialisasi WASM mungkin terhenti.'),25000);w.postMessage('uci')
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

