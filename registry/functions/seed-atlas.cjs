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
  const {initializeApp,deleteApp}=require('firebase-admin/app');
  const {getFirestore}=require('firebase-admin/firestore');
  const app=initializeApp({projectId,credential:{getAccessToken:async()=>({access_token:token,expires_in:1800})}});
  try{
    const db=getFirestore(app),ref=db.collection('primeHuntAtlas').doc('frontier');
    if((await ref.get()).exists)throw Error('Atlas has a frontier already; refusing to overwrite it.');
    const collection=ref.collection('pages');
    const writer=db.bulkWriter({throttling:{initialOpsPerSecond:200,maxOpsPerSecond:250}});
    const writes=pages.map(page=>writer.set(collection.doc(String(page.index)),page));
    const [results]=await Promise.all([Promise.allSettled(writes),writer.close()]);
    const failed=results.filter(x=>x.status==='rejected');
    if(failed.length)throw Error(failed.length+' writes failed: '+failed[0].reason);
    assert.equal((await collection.count().get()).data().count,pageCount);
    await db.runTransaction(async txn=>{
      const old=await txn.get(ref);
      if(old.exists)throw Error('Atlas advanced during seeding; refusing to overwrite it.');
      txn.create(ref,{index:pageCount-1,end,total});
    });
    const final=await ref.get();
    assert.equal(final.get('end'),end);
    console.log('Seed verified and frontier published.');
  }finally{await deleteApp(app);}
})().catch(error=>{console.error(error.message);process.exitCode=1;});
