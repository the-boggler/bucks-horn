const WIDTH=256, LIMIT=1000000000;
const FRONTIER='primeHuntAtlas';
const maxIndex=Math.floor((LIMIT-2)/WIDTH);
function sievePage(index){
  if(!Number.isInteger(index)||index<0||index>maxIndex)return null;
  const start=2+index*WIDTH,end=Math.min(LIMIT,start+WIDTH-1);
  const blocked=new Uint8Array(end-start+1);
  const base=new Uint8Array(1+Math.floor(Math.sqrt(end)));
  for(let p=2;p<base.length;p++){
    if(base[p])continue;
    for(let n=p*p;n<base.length;n+=p)base[n]=1;
    for(let n=Math.max(p*p,Math.ceil(start/p)*p);n<=end;n+=p)blocked[n-start]=1;
  }
  const primes=[];
  for(let i=0;i<blocked.length;i++)if(!blocked[i])primes.push(start+i);
  return {index,start,end,primes};
}
async function readAtlas(db,page){
  const state=await db.collection(FRONTIER).doc('frontier').get();
  const {index=-1,end=1,total=0}=state.data()||{};
  const requested=page===undefined?index:page;
  const ref=db.collection(FRONTIER).doc('frontier').collection('pages');
  const chunk=requested>=0&&requested<=index?(await ref.doc(String(requested)).get()).data()||null:null;
  return {lastIndex:index,coveredThrough:end,total,page:chunk,limit:LIMIT};
}
async function extendAtlas(db,uid,expected,now=Date.now()){
  const frontier=db.collection(FRONTIER).doc('frontier');
  const quota=db.collection('primeHuntAtlasRate').doc(uid);
  return db.runTransaction(async txn=>{
    const [old,rate]=await Promise.all([txn.get(frontier),txn.get(quota)]);
    const {index=-1,total=0}=old.data()||{};
    if(expected!==index)return {changed:false};
    const page=sievePage(index+1);
    if(!page)return {changed:false,capped:true};
    const window=Math.floor(now/3600000);
    const count=rate.get('window')===window?rate.get('count'):0;
    if(count>=12)return {error:'resource-exhausted'};
    txn.create(frontier.collection('pages').doc(String(page.index)),page);
    txn.set(frontier,{index:page.index,end:page.end,total:total+page.primes.length});
    txn.set(quota,{window,count:count+1});
    return {changed:true};
  });
}
module.exports={sievePage,readAtlas,extendAtlas,LIMIT};
