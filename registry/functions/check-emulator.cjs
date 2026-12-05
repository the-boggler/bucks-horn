const assert=require('node:assert/strict');
const {initializeApp,deleteApp}=require('firebase-admin/app');
const {getFirestore}=require('firebase-admin/firestore');
const {addClaim,hideEmail}=require('./claim.cjs');
const {readAtlas,extendAtlas}=require('./atlas.cjs');
async function verify(){
  assert.ok(process.env.FIRESTORE_EMULATOR_HOST,'Run this against a local emulator only.');
  const projectId='demo-prime-hunt';
  const app=initializeApp({projectId});
  try{
    const db=getFirestore(app);
    const prime='10000000000000000051';
    const profile={name:'Test Finder',verifiedEmail:'test@example.invalid'};
    const second='18446744073709551629';
    const results=await Promise.all([addClaim(db,prime,'test-a',profile),addClaim(db,prime,'test-b',profile)]);
    assert.deepEqual(results.map(x=>x.created).sort(),[false,true]);
    for(const r of results){
      assert.equal(r.record.displayName,'Test Finder');
      assert.equal(r.record.publicEmail,undefined);
      assert.equal(r.record.ownerUid,undefined);
    }
    const ref=db.collection('primeHuntClaims').doc(second);
    assert.equal((await addClaim(db,second,'test-a',{...profile,shareEmail:true})).record.publicEmail,profile.verifiedEmail);
    assert.equal(await hideEmail(db,second,'test-b'),false);
    assert.equal((await ref.get()).get('publicEmail'),profile.verifiedEmail);
    assert.equal(await hideEmail(db,second,'test-a'),true);
    assert.equal((await ref.get()).get('publicEmail'),undefined);
    assert.equal((await addClaim(db,'341','test-b',profile)).error,'invalid-argument');
    assert.equal((await readAtlas(db)).coveredThrough,1);
    const race=await Promise.all([extendAtlas(db,'test-a',-1),extendAtlas(db,'test-b',-1)]);
    assert.deepEqual(race.map(x=>x.changed).sort(),[false,true]);
    assert.equal((await readAtlas(db)).coveredThrough,257);
    assert.equal((await extendAtlas(db,'test-a',0)).changed,true);
    const latest=await readAtlas(db),first=await readAtlas(db,0);
    assert.equal(latest.coveredThrough,513);
    assert.equal(latest.page.start,first.page.end+1);
    assert.equal(latest.total,first.page.primes.length+latest.page.primes.length);
    console.log('Atlas race advanced once; the second stretch was contiguous.');
    const big='1000000000000000000000007';
    const certificate=JSON.stringify(require('./certificate.cjs').generate(big,require('../../needle-math.js').classify));
    assert.equal((await addClaim(db,big,'test-a',profile)).error,'invalid-argument');
    const large=await addClaim(db,big,'test-a',{...profile,certificate});
    assert.equal(large.record.proofMethod,'pocklington');
    assert.equal((await db.collection('primeHuntClaims').doc(big).get()).get('certificate'),certificate);
    const url='http://'+process.env.FIRESTORE_EMULATOR_HOST+'/v1/projects/'+projectId+'/databases/(default)/documents/primeHuntClaims/'+prime;
    const forbidden=await fetch(url);
    assert.equal(forbidden.status,403,'Firestore must reject direct unauthenticated reads.');
    console.log('Firestore emulator allowed exactly one first claim, rejected a composite, and denied a direct read.');
  }finally{await deleteApp(app);}
}
verify().catch(error=>{console.error(error);process.exitCode=1;});
