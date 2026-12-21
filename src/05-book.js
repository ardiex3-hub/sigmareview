/* ---------------- buku pembukaan (teori) ---------------- */
function lookupBook(prefix){if(!BOOK)return null;const id=BOOK.idx.get(prefix);return id==null?null:BOOK.names[id]}
async function loadBook(){
 if(BOOK!==null||bookLoading)return;
 bookLoading=true;
 try{
  const res=await fetch('openings.txt');
  if(!res.ok)throw Error(String(res.status));
  const names=[],idx=new Map();
  for(const line of (await res.text()).split('\n')){
   if(!line||line[0]==='#')continue;
   const parts=line.split('|');if(parts.length<3)continue;
   const mv=parts[2].trim().split(/\s+/).filter(Boolean);
   if(!mv.length)continue;
   const id=names.push({eco:parts[0],name:parts[1],len:mv.length})-1;
   let prefix='';
   for(let i=0;i<mv.length;i++){
    prefix=prefix?prefix+' '+mv[i]:mv[i];
    const cur=idx.get(prefix),best=cur==null?null:names[cur];
    if(!best||mv.length<best.len||(mv.length===best.len&&parts[1].length>best.name.length))idx.set(prefix,id);
   }
  }
  BOOK={idx,names};
 }catch(e){BOOK=false}
 bookLoading=false;
 if(BOOK)markBook();
}
function markBook(){
 if(!BOOK||!moves.length||mainSaved)return;
 let prefix='',depth=0,hit=null;
 for(let i=0;i<moves.length;i++){
  prefix=prefix?prefix+' '+uci(moves[i]):uci(moves[i]);
  const found=lookupBook(prefix);
  if(!found){for(let j=i;j<moves.length;j++){moves[j].book=false;moves[j].bookName=null}break}
  moves[i].book=true;moves[i].bookName=found.name;depth=i+1;hit=found;
 }
 bookLine=hit?{depth,eco:hit.eco,name:hit.name}:null;
 // teori dinilai buku, bukan sebagai langkah brilian (mis. gambit di dalam buku)
 moves.forEach(m=>{if(m.book&&m.label===0){m.label=1;m.brill=null;m.liveChanged=false;if(m.label0===0||m.label0==null)m.label0=1}});
 paintReview();
}
