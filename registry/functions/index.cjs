const {initializeApp}=require('firebase-admin/app');
const {getFirestore}=require('firebase-admin/firestore');
const {onCall,HttpsError}=require('firebase-functions/v2/https');
const {addClaim}=require('./claim.cjs');
initializeApp();
const db=getFirestore(), claims=db.collection('primeHuntClaims');
const opts={serviceAccount:'prime-hunt-runtime@prime-hunt-eratosthenes.iam.gserviceaccount.com',region:'us-central1',cors:['https://the-boggler.github.io'],enforceAppCheck:true,maxInstances:2,timeoutSeconds:15};
function authenticate(request){
  if(!request.auth)throw new HttpsError('unauthenticated','A guest session is required.');
  return request.auth.uid;
}
exports.primeHuntList=onCall(opts,async request=>{
  authenticate(request);
  const results=await claims.orderBy('foundAt','desc').limit(25).get();
  return {records:results.docs.map(doc=>({prime:doc.id,foundAt:doc.get('foundAt')}))};
});
exports.primeHuntClaim=onCall(opts,async request=>{
  const uid=authenticate(request);
  const result=await addClaim(db,request.data?.prime,uid);
  if(result.error==='invalid-argument')throw new HttpsError(result.error,'Only proven primes without a loaded catalog match can be logged.');
  if(result.error==='resource-exhausted')throw new HttpsError(result.error,'You can log up to 12 first finds per hour.');
  return result;
});
