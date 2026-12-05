const assert=require('node:assert/strict');
const {sievePage}=require('./atlas.cjs');
const projectId='prime-hunt-eratosthenes',pageCount=3906;
const pages=Array.from({length:pageCount},(_,i)=>sievePage(i));
const end=pages.at(-1).end;
const total=pages.reduce((n,p)=>n+p.primes.length,0);
const composite=new Uint8Array(end+1);
for(let p=2;p*p<=end;p++)if(!composite[p])for(let n=p*p;n<=end;n+=p)composite[n]=1;
let count=0;
for(const [i,p] of pages.entries()){
  assert.equal(p.start,i?pages[i-1].end+1:2);
  const reference=[];
  for(let n=p.start;n<=p.end;n++)if(!composite[n])reference.push(n);
  assert.deepEqual(p.primes,reference);
  count+=reference.length;
}
assert.equal(total,count);
console.log(JSON.stringify({projectId,pageCount,end,total,plannedWrites:pageCount+1}));
if(process.argv[2]!=='--apply')process.exit(0);
(async()=>{
  assert.ok(!process.env.FIRESTORE_EMULATOR_HOST,'Do not use an emulator for the explicit production seed.');
  const token=process.env.ATLAS_SEED_ACCESS_TOKEN;
  assert.ok(token,'A project-authorized Google Cloud credential is required.');
  const db='projects/'+projectId+'/databases/(default)/documents';
  const frontier=db+'/primeHuntAtlas/frontier';
  const request=async(path,method='GET',data)=>{
    const res=await fetch('https://firestore.googleapis.com/v1/'+path,{method,
      headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},
      ...(data===undefined?{}:{body:JSON.stringify(data)})});
    if(res.status===404&&method==='GET')return null;
    if(!res.ok)throw Error(res.status+' '+(await res.text()).slice(0,500));
    return res.json();
  };
  if(await request(frontier))throw Error('Atlas has a frontier already; refusing to overwrite it.');
  const int=n=>({integerValue:String(n)});
  function document(page){
    const {index,start,end,primes}=page;
    return {name:frontier+'/pages/'+index,fields:{index:int(index),start:int(start),end:int(end),
      primes:{arrayValue:{values:primes.map(int)}}}};
  }
  for(let i=0;i<pages.length;i+=150){
    const writes=pages.slice(i,i+150).map(page=>({update:document(page)}));
    const result=await request(db+':commit','POST',{writes});
    assert.equal(result.writeResults.length,writes.length);
  }
  const result=await request(frontier+':runAggregationQuery','POST',{structuredAggregationQuery:{
    structuredQuery:{from:[{collectionId:'pages'}]},aggregations:[{alias:'pages',count:{}}]}});
  const aggregate=result.find(x=>x.result)?.result?.aggregateFields?.pages?.integerValue;
  assert.equal(Number(aggregate),pageCount);
  await request(db+':commit','POST',{writes:[{update:{name:frontier,fields:{
    index:int(pageCount-1),end:int(end),total:int(total)}},currentDocument:{exists:false}}]});
  const final=await request(frontier);
  assert.equal(Number(final.fields.end.integerValue),end);
  console.log('Seed verified and frontier published.');
})().catch(error=>{console.error(error.message);process.exitCode=1;});
