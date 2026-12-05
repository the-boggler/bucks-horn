const assert=require('node:assert/strict');
const {initializeApp,deleteApp}=require('firebase-admin/app');
const {getFirestore}=require('firebase-admin/firestore');
const {addClaim}=require('./claim.cjs');
async function verify(){
  assert.ok(process.env.FIRESTORE_EMULATOR_HOST,'Run this against a local emulator only.');
  const projectId='demo-prime-hunt';
  const app=initializeApp({projectId});
  try{
    const db=getFirestore(app);
    const prime='10000000000000000051';
    const results=await Promise.all([addClaim(db,prime,'test-guest-a'),addClaim(db,prime,'test-guest-b')]);
    assert.deepEqual(results.map(x=>x.created).sort(),[false,true]);
    assert.deepEqual(results[0].record,results[1].record);
    assert.equal((await addClaim(db,'341','test-guest-b')).error,'invalid-argument');
    const url='http://'+process.env.FIRESTORE_EMULATOR_HOST+'/v1/projects/'+projectId+'/databases/(default)/documents/primeHuntClaims/'+prime;
    const forbidden=await fetch(url);
    assert.equal(forbidden.status,403,'Firestore must reject direct unauthenticated reads.');
    console.log('Firestore emulator allowed exactly one first claim, rejected a composite, and denied a direct read.');
  }finally{await deleteApp(app);}
}
verify().catch(error=>{console.error(error);process.exitCode=1;});
