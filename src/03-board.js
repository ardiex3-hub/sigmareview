/* Papan dan pelaporan: render papan + panah, deskripsi langkah, coach,
stats per fase, grafik evaluasi, dan laporan permainan (gameReport). */
function coord(j){return 'abcdefgh'[j%8]+(8-Math.floor(j/8))}
let papanFx=null;   /* posisi yang terakhir digambar, untuk animasi langkah */
/* ---------------- bilah evaluasi: satu pintu, satu gambar per bingkai -------

   Tiga pemasok menulis ke bilah yang sama: drawBoard() (nilai tersimpan),
   analisis live (nilai sementara pada setiap baris `info` — bisa puluhan per
   detik), dan penyelesaian live (nilai final). Semua lewat paintEval() supaya:

   1. penulisan DOM diantrekan ke satu bingkai (requestAnimationFrame), jadi
      mesin yang cepat tidak memicu puluhan gambar per detik;
   2. bilah digeser dengan transform:scaleY (dikerjakan kompositor, tanpa
      layout) sehingga gerakannya halus walau nilainya berubah terus;
   3. angka dan label tidak ditulis ulang bila nilainya sama.

   prefers-reduced-motion ditangani di CSS (transisi dimatikan); nilainya tetap
   diperbarui, hanya tanpa gerak. */
const evalBar={cp:0,distance:null,mate:false,kosong:false,hidup:false,antre:false,kunci:''};
function paintEval(nilai,hidup){
 const v=nilai||{};
 evalBar.kosong=v.cp==null||!Number.isFinite(+v.cp);
 evalBar.cp=evalBar.kosong?0:+v.cp;
 evalBar.distance=v.distance==null?null:+v.distance;
 evalBar.mate=!!v.mate;
 evalBar.hidup=!!hidup;
 if(evalBar.antre)return;
 evalBar.antre=true;
 const gambar=()=>{evalBar.antre=false;tulisEval()};
 if(typeof requestAnimationFrame==='function')requestAnimationFrame(gambar);
 else setTimeout(gambar,16);
}
function tulisEval(){
 const bar=$('whitebar'),chip=$('score');
 if(!bar||!chip)return;
 const meter=bar.parentElement;
 const cp=clamp(evalBar.cp,-10000,10000);
 const pct=evalBar.kosong?50:evalBar.mate?(cp>0?100:cp<0?0:50):win(cp);
 const teks=evalBar.kosong?'—':fmt({cp,mate:evalBar.mate,distance:evalBar.distance});
 const kunci=[Math.round(pct*10)/10,teks,flipped?1:0,evalBar.hidup?1:0].join('|');
 if(kunci===evalBar.kunci)return;
 evalBar.kunci=kunci;
 bar.style.transformOrigin=flipped?'top':'bottom';
 bar.style.transform='scaleY('+(clamp(pct,0,100)/100).toFixed(4)+')';
 chip.textContent=teks;
 const arah=evalBar.mate?(cp>=0?'Putih':'Hitam'):cp>0?'Putih':cp<0?'Hitam':null;
 const label=evalBar.kosong?'Evaluasi belum tersedia'
  :evalBar.mate?'Skakmat untuk '+arah
  :'Evaluasi '+teks+(arah?' · unggul '+arah:' · seimbang')+(evalBar.hidup?' · diperbarui langsung':'');
 chip.title=label;
 if(meter){
  meter.dataset.live=evalBar.hidup?'1':'0';
  meter.setAttribute('aria-label',label);
 }
}
function drawBoard(){let p=positions[current],m=moves[current-1],c=new Chess(p.fen),html='';for(let j=0;j<64;j++){const key=coord(flipped?63-j:j),piece=c.get(key),file=j%8,rank=Math.floor(j/8),legal=legalFrom.find(x=>x.to===key);html+=`<div class="sq ${(file+rank)%2?'darkSquare':''} ${m&&(m.from===key||m.to===key)?'last':''}${sel===key?' selected':''}${legal?' legal':''}${legal&&legal.captured?' capture':''}" data-square="${key}">${file===0?`<span>${key[1]}</span>`:''}${rank===7?`<em>${key[0]}</em>`:''}${piece?`<img alt="${names[piece.type]} ${piece.color==='w'?'putih':'hitam'} ${key}" src="./assets/pieces/${piece.color+piece.type.toUpperCase()}.svg">`:''}${m?.to===key&&m.label!=null&&!(m.book&&!countBook)?badge(m.label):''}</div>`}
const isiSebelum=$('board').children.length;$('board').innerHTML=html;
/* Bidak berjalan, bukan melompat: setelah papan digambar, bidak yang baru tiba
   di petak tujuan digeser dari petak asalnya. Hanya untuk perpindahan satu
   langkah (maju atau mundur); lompatan tampilan tetap instan. */
{
 const sebelum=papanFx;
 papanFx={current,moves};
 /* `sebelum.moves===moves` memastikan kedua gambar memakai daftar langkah yang
    sama: pindah ke cabang lain atau kembali ke game bukan "satu langkah". */
 if(sebelum&&sebelum.moves===moves){
  if(current===sebelum.current+1&&m){
   animasiPindah($('board'),m.from,m.to,undefined,m.piece==='n');
   if(m.flags&&/[kq]/.test(m.flags)){
    const sisi=m.flags.indexOf('k')>=0;
    const dari=m.color==='w'?(sisi?'h1':'a1'):(sisi?'h8':'a8');
    const ke=m.color==='w'?(sisi?'f1':'d1'):(sisi?'f8':'d8');
    animasiPindah($('board'),dari,ke,240);
   }
  }else if(current===sebelum.current-1&&moves[current]){
   const b=moves[current];
   animasiPindah($('board'),b.to,b.from);
   if(b.flags&&/[kq]/.test(b.flags)){
    const sisi=b.flags.indexOf('k')>=0;
    const dari=b.color==='w'?(sisi?'h1':'a1'):(sisi?'h8':'a8');
    const ke=b.color==='w'?(sisi?'f1':'d1'):(sisi?'f8':'d8');
    animasiPindah($('board'),ke,dari,240);
   }
  }
 }
}
const arrow=liveBestUci(p.fen)||(m?.label>=3?positions[current-1]?.best:null)||null;paintArrow(arrow);
paintEval(p);
/* gerak papan: bidak masuk, kilat langkah, serpihan tangkapan, goyang raja */
if(typeof PapanGerak!=='undefined')PapanGerak.sesudah($('board'),{isi:isiSebelum,langkah:m,catur:c})
/* penilai posisi: angka + alasan. Aman bila berkasnya belum termuat. */
if(typeof paintPenilai==='function')paintPenilai()}

const fmt=p=>p.mate?'#':p.distance!=null?(p.distance>0?'+':'−')+'M'+Math.abs(p.distance):(p.cp>0?'+':'')+(p.cp/100).toFixed(2);
function describe(m){let t=names[m.piece];let parts=[];if(m.flags.includes('k')||m.flags.includes('q'))parts.push('rokade '+(m.flags.includes('k')?'pendek':'panjang'));else if(m.captured)parts.push(`${t} menangkap ${names[m.captured]} di ${m.to}`+(m.flags.includes('e')?' secara en passant':''));else if('nb'.includes(m.piece)&&m.from[1]===(m.color==='w'?'1':'8'))parts.push(`mengembangkan ${t} ke ${m.to}`);else parts.push(`${t} ${m.piece==='p'?'maju':'bergerak'} ke ${m.to}`);if(m.promotion)parts.push('promosi menjadi '+names[m.promotion]);if(['d4','e4','d5','e5'].includes(m.to))parts.push('menempati pusat');else if(m.piece==='n'&&['f3','c3','f6','c6'].includes(m.to))parts.push('mengontrol pusat');if(m.san.includes('#'))parts.push('skakmat');else if(m.san.includes('+'))parts.push('memberi skak');let s=parts.join(', ');return s[0].toUpperCase()+s.slice(1)+'.'}
function variation(p){let c=new Chess(p.fen),san=[],line=p.pv[0]===p.best?p.pv:[p.best];for(let u of line.slice(0,8)){let n=c.fen().split(' ')[5],m=moveU(c,u);if(!m)break;san.push((m.color==='w'?n+'. ':san.length?'':n+'... ')+m.san)}let diff=(material(c.fen())-p.mat)*sign(p.turn);return `<code class="pv">${san.join(' ')}</code><p>${c.in_checkmate()?'Garis ini berakhir dengan skakmat. ':''}Di akhir variasi ini, ${p.turn==='w'?'Putih':'Hitam'} ${diff===0?'tidak mengalami perubahan selisih materi':(diff>0?'meraih keuntungan bersih':'mengorbankan materi bersih')+' '+Math.abs(diff)+' poin'}.</p>`}
function coach(){const b=positions[current],a=positions[current-1],m=moves[current-1];if(!m){$('coach').innerHTML=maouHead()+ttsBtn()+'<h3>Posisi awal</h3><p>Tekan maju untuk meninjau langkah pertama.</p>';wireTts();return}
 const lb=m.label==null?2:m.label;
 const theory=m.book&&!countBook;
 const say=[describe(m),theory?'Langkah teori.':(m.label==null?null:labelSay[lb])];
 let text=theory?`<h3><i class="bookMark">buku</i> <code>${a.num}${m.color==='w'?'.':'...'} ${m.san}</code> · langkah teori</h3><p>${describe(m)}${m.bookName?` <span class="muted">(${m.bookName})</span>`:''}</p>`:m.label==null?`<h3><code>${a.num}${m.color==='w'?'.':'...'} ${m.san}</code> · ${liveOn?'menunggu analisis':'analisis live mati'}</h3><p>${describe(m)}</p>`:`<h3>${badge(lb)} <code>${a.num}${m.color==='w'?'.':'...'} ${m.san}</code> · ${labels[lb]}</h3><p>${describe(m)}${lb===0?' '+labelSay[0]:''}</p>`;
 if(theory){}else if(lb>=3){const bm=moveU(new Chess(a.fen),a.best);if(bm){const idea=tacticalIdea(a,bm);
  text+=`<div class="advice"><strong>Respons yang perlu diwaspadai</strong><br>${consequence(a,m,b)}</div><p>Stockfish memilih <code>${bm.san}</code>. ${idea}</p>`+variation(a);
  say.push('Stockfish menyarankan langkah lain.',idea);
  if(!a.draw&&!a.mate)text+=`<button id="singleLesson" class="link" style="margin-top:12px">${icon('target')}Latih posisi ini ${icon('right')}</button>`}}
 else {const idea=tacticalIdea(a,m);if(lb===0&&m.brill){const what=names[m.brill.piece]||'materi';text+=`<div class="advice"><strong>Kenapa brilian</strong><br>Kamu sengaja menyerahkan ${what} dan Stockfish tetap menilai ini langkah terbaik — itu pengorbanan, bukan kehilangan materi biasa.</div>`;say.push('Kamu sengaja menyerahkan '+what+' dan posisinya tetap bagus.')}if(idea!==describe(m)){text+=`<p>${idea}</p>`;say.push(idea)}}
 const notes=coachNotes({m,a,b,lb,theory,pm:current>2?moves[current-3]:null});$('coach').innerHTML=maouHead()+ttsBtn()+text+notes.html;wireTts();wireCoachNotes();Tts.say(say.filter(Boolean).concat(notes.say).join(' '));const drill=$('singleLesson');if(drill){const i=current-1;drill.onclick=()=>{stop();show('training');$('training').hidden=false;startSession([i])}}}

function nonPawn(fen){let n=0;for(const t of fen.split(' ')[0]){const v=vals[t.toLowerCase()];if(!v||t==='p'||t==='P')continue;n+=v}return n}
function cpLoss(m,i){const a=positions[i-1],b=positions[i];return clamp(Math.round(sign(m.color)*(a.cp-b.cp)),0,1000)}
const avg=a=>a.length?a.reduce((x,y)=>x+y,0)/a.length:null;
const PHASES=['Pembukaan','Permainan tengah','Akhir permainan'];
const fmtAcc=x=>x===null?'—':x.toFixed(1)+'%';
const fmtCpl=x=>x===null?'—':String(Math.round(x));
function legendHtml(){return [0,3,4,5].map(i=>`<span title="${i===0?'Pengorbanan materi yang tetap menjadi langkah terbaik':''}"><i style="background:${colors[i]}"></i>${labels[i]}</span>`).join('')+'<span>Klik grafik untuk melompat ke langkahnya</span>'}
function gameStats(){
 const n=moves.length,open=Math.min(20,n);let end=null;
 for(let i=open+1;i<=n;i++)if(nonPawn(positions[i].fen)<=16){end=i;break}
 const phaseOf=i=>i<=open?0:end&&i>=end?2:1;
 const A={w:[[],[],[]],b:[[],[],[]]},C={w:[[],[],[]],b:[[],[],[]]};
 moves.forEach((m,i)=>{if(m.book&&!countBook)return;const k=phaseOf(i+1);A[m.color][k].push(m.acc);C[m.color][k].push(cpLoss(m,i+1))});
 const all=a=>[].concat(...a),rows={};
 for(const c of ['w','b']){const acc=avg(all(A[c])),cpl=avg(all(C[c]));
  rows[c]={acc,cpl,perf:acc===null?0:clamp(Math.round(.55*acc+45*Math.exp(-(cpl||0)/220)),0,100),
   ph:[0,1,2].map(k=>({acc:avg(A[c][k]),cpl:avg(C[c][k])}))}}
 const last=positions[n];let winner=last.mate?(last.turn==='w'?'b':'w'):null;
 if(!winner){if(resultTag==='1-0')winner='w';else if(resultTag==='0-1')winner='b';else if(resultTag==='1/2-1/2'||last.draw)winner='draw'}
 const ranked=moves.map((m,i)=>({m,i:i+1})).filter(x=>countBook||!x.m.book).sort((x,y)=>y.m.loss-x.m.loss);
 const errors=ranked.filter(x=>x.m.label>=4).slice(0,3);
 let decisive=null;
 if(winner==='w'||winner==='b'){const s=sign(winner);
  for(let i=1;i<=n;i++)if(s*positions[i].cp>=200){let held=true;for(let j=i;j<=n;j++)if(s*positions[j].cp<100){held=false;break}if(held){decisive=i;break}}}
 return {n,open,end,rows,winner,errors,decisive,worst:ranked[0]}
}
function gameReport(g){
 const {n,open,rows,winner,errors,decisive,worst}=g,W=sideName;
 const ply=i=>`<button class="jump" type="button" data-ply="${i}">${positions[i-1].num}${moves[i-1].color==='w'?'.':'…'} ${moves[i-1].san}</button>`;
 const item=(html,dot)=>`<li${dot?'':' class="quiet"'}>${dot?'<span class="dot"></span>':''}<div>${html}</div></li>`;
 const story=[];
 if(bookLine)story.push(item(`<b>Teori</b>: ${bookLine.name} <span class="muted">(${bookLine.eco})</span> — ${bookLine.depth} langkah pertama mengikuti buku${countBook?'':'; langkah itu tidak dihitung dalam statistik'}.`));
 const openScore=open?positions[open].cp:0;
 if(open>=4&&Math.abs(openScore)>=50){
  const lead=openScore>0?'w':'b',strength=Math.abs(openScore)>=300?'besar':Math.abs(openScore)>=100?'jelas':'tipis',matDiff=positions[open].mat;
  story.push(item(`<b>Pembukaan</b> (${Math.ceil(open/2)} langkah): <b>${W(lead)}</b> keluar dengan keunggulan ${strength} <code>${fmt(positions[open])}</code>${matDiff?` · selisih materi ${Math.abs(matDiff)} poin untuk ${W(matDiff>0?'w':'b')}`:''}.`));
 }
 if(worst&&worst.m.loss>=4)
  story.push(item(`<b>Titik balik</b>: ${ply(worst.i)} ${badge(worst.m.label)} · evaluasi ${fmt(positions[worst.i-1])} → ${fmt(positions[worst.i])}.`));
 for(const x of errors)if(!worst||x.i!==worst.i)
  story.push(item(`<b>Kesalahan besar</b>: ${ply(x.i)} ${badge(x.m.label)} — ${W(x.m.color)} kehilangan ${Math.round(x.m.loss)}% peluang menang.`));
 if(decisive!==null){
  const c=winner,trades=[],promos=[];
  for(let i=decisive+1;i<=n;i++){const m=moves[i-1];if(m.color!==c)continue;if(m.captured&&vals[m.captured]>=5)trades.push(i);if(m.promotion)promos.push(i)}
  const parts=[];
  if(trades.length)parts.push(`menukar bidak berat (${trades.slice(0,2).map(ply).join(', ')}) untuk menyederhanakan`);
  if(promos.length)parts.push(`mempromosikan pion (${promos.map(ply).join(', ')})`);
  if(!parts.length)parts.push('menambah tekanan tanpa memberi lawan jalan keluar');
  story.push(item(`<b>Konversi</b>: setelah unggul pada langkah ${positions[decisive].num}, ${W(c)} ${parts.join(', ')}, ${positions[n].mate?'lalu menutupnya dengan skakmat':'dan menjaga keunggulan sampai akhir'}.`));
 }else if(winner==='draw'){
  let peak={cp:0,i:0};
  positions.forEach((q,i)=>{if(Math.abs(q.cp)>Math.abs(peak.cp))peak={cp:q.cp,i}});
  if(Math.abs(peak.cp)>=200)
   story.push(item(`<b>Konversi</b>: ${W(peak.cp>0?'w':'b')} sempat unggul <code>${fmt(positions[peak.i])}</code> pada langkah ${positions[peak.i].num}, tetapi keunggulan itu tidak dikonversi dan permainan berakhir remis.`));
 }
 const brilliants=moves.map((m,i)=>({m,i:i+1})).filter(x=>x.m.label===0).slice(0,2);
 if(brilliants.length)story.push(item(`<b>Langkah brilian</b>: ${brilliants.map(x=>`${ply(x.i)} ${badge(0)}${x.m.brill?` (menyerahkan ${names[x.m.brill.piece]||'materi'})`:''}`).join(', ')}.`));
 const qtrade=moves.findIndex(m=>m.captured==='q');
 if(qtrade>=0)story.push(item(`<b>Menteri tertangkap</b>: ${ply(qtrade+1)} — bidak terkuat meninggalkan papan.`));
 if(!story.length)story.push(item('Tidak ada momen besar yang menonjol: permainan berjalan tenang tanpa ayunan evaluasi besar.'));
 const other=winner==='w'?'b':'w';
 const diff=winner&&winner!=='draw'?rows[winner].perf-rows[other].perf:0;
 const verdict=(winner==='draw'?'Permainan berakhir <b>remis</b>.':winner?`<b>${W(winner)}</b> menang${positions[n].mate?' lewat skakmat':''}.`:'<b>Hasil tidak tercatat</b> di PGN.')+(diff>=8?` ${W(winner)} juga lebih akurat (skor performa ${rows[winner].perf} vs ${rows[other].perf}).`:'');
 const table=(title,body)=>`<table class="reportTable"><thead><tr><th>${title}</th><th>${W('w')}</th><th>${W('b')}</th></tr></thead><tbody>${body}</tbody></table>`;
 const summary=table('Ringkasan',
  `<tr><td>Akurasi</td>${['w','b'].map(c=>`<td class="num">${fmtAcc(rows[c].acc)}</td>`).join('')}</tr>
   <tr><td>ACPL</td>${['w','b'].map(c=>`<td class="num">${fmtCpl(rows[c].cpl)}</td>`).join('')}</tr>
   <tr><td>Skor performa</td>${['w','b'].map(c=>`<td class="num">${rows[c].perf}</td>`).join('')}</tr>`);
 const phases=table('Per fase',[0,1,2].map(k=>`<tr><td>${PHASES[k]}</td>${['w','b'].map(c=>{const q=rows[c].ph[k];return `<td>${q.acc===null?'—':fmtAcc(q.acc)+` <span class="muted">· ACPL ${fmtCpl(q.cpl)}</span>`}</td>`}).join('')}</tr>`).join(''));
 return `<div class="between"><h2>Laporan permainan</h2><span class="muted">${n} langkah · Depth ${depth}</span></div>
 <div class="verdict">${verdict}</div>
 ${summary}<h3>Akurasi per fase</h3>${phases}
 <h3>Jalannya permainan</h3><ul class="story">${story.join('')}</ul>
 <p class="muted note">ACPL adalah rata-rata centipawn yang hilang tiap langkah (dibatasi 1000 per langkah). Skor performa berupa perkiraan 0–100 dari akurasi dan ACPL, bukan rating Elo. Permainan tengah dan akhir dipisahkan saat materi non-pion tersisa 16 poin atau kurang, dan pembukaan dihitung 10 langkah penuh pertama.${bookLine?' Langkah buku dikecualikan dari akurasi, ACPL, dan skor performa selama opsi di bawah tidak dicentang.':''}</p>${bookLine?`<p class="bookOpt"><label><input type="checkbox" id="countBook"${countBook?' checked':''}> Hitung langkah buku dalam statistik</label></p>`:''}`;
}
document.getElementById('gameReport').addEventListener('click',e=>{const b=e.target.closest('[data-ply]');if(!b)return;e.preventDefault();go(+b.dataset.ply);try{$('board').scrollIntoView({behavior:'smooth',block:'center'})}catch(e){}});
$('jumpReport').onclick=()=>{try{$('gameReport').scrollIntoView({behavior:'smooth',block:'start'})}catch(e){}};

