const {initializeApp}=require('firebase-admin/app');
const {getFirestore}=require('firebase-admin/firestore');
const {onCall,HttpsError}=require('firebase-functions/v2/https');
const {addClaim,publicRecord,hideEmail}=require('./claim.cjs');
initializeApp();
const db=getFirestore(), claims=db.collection('primeHuntClaims');
const opts={serviceAccount:'prime-hunt-runtime@prime-hunt-eratosthenes.iam.gserviceaccount.com',region:'us-central1',cors:['https://the-boggler.github.io'],enforceAppCheck:true,maxInstances:2,timeoutSeconds:15};
function authenticate(request){
  if(!request.auth)throw new HttpsError('unauthenticated','A guest session is required.');
  return request.auth.uid;
}
exports.primeHuntList=onCall(opts,async request=>{
  const uid=authenticate(request);
  const results=await claims.orderBy('foundAt','desc').limit(25).get();
  return {records:results.docs.map(doc=>publicRecord(doc.id,doc.data(),uid))};
});
exports.primeHuntClaim=onCall(opts,async request=>{
  const uid=authenticate(request);
  const token=request.auth.token;
  if(token.email_verified!==true||typeof token.email!=='string'||token.firebase?.sign_in_provider==='anonymous'){
    throw new HttpsError('permission-denied','Verify your email to claim a find.');
  }
  const result=await addClaim(db,request.data?.prime,uid,{name:request.data?.displayName,shareEmail:request.data?.shareEmail,verifiedEmail:token.email,certificate:request.data?.certificate});
  if(result.error==='invalid-name')throw new HttpsError('invalid-argument','Choose a display name of 1–64 characters, not an email address.');
  if(result.error==='invalid-argument')throw new HttpsError(result.error,'Only proven primes without a loaded catalog match can be logged.');
  if(result.error==='resource-exhausted')throw new HttpsError(result.error,'You can log up to 12 first finds per hour.');
  return result;
});

exports.primeHuntHideEmail=onCall(opts,async request=>{
  const uid=authenticate(request);
  if(!await hideEmail(db,request.data?.prime,uid))throw new HttpsError('permission-denied','Only the finder can hide this email.');
  return {ok:true};
});

const {readAtlas,extendAtlas}=require('./atlas.cjs');
exports.primeHuntAtlas=onCall(opts,async request=>{
  const uid=authenticate(request),data=request.data||{};
  if(data.extend===true){
    if(request.auth.token.email_verified!==true)throw new HttpsError('permission-denied','Verify your email to extend the atlas.');
    if(!Number.isInteger(data.expected)||data.expected< -1)throw new HttpsError('invalid-argument','Refresh the atlas and try again.');
    const result=await extendAtlas(db,uid,data.expected);
    if(result.error)throw new HttpsError(result.error,'You can extend the atlas up to 12 times per hour.');
    return {result,atlas:await readAtlas(db)};
  }
  if(data.page!==undefined&&(!Number.isInteger(data.page)||data.page<0))throw new HttpsError('invalid-argument','Choose a valid atlas page.');
  return {atlas:await readAtlas(db,data.page)};
});

exports.primeHuntCertificate=onCall(opts,async request=>{
  authenticate(request);
  const prime=request.data?.prime;
  if(typeof prime!=='string'||!/^[1-9][0-9]{0,119}$/.test(prime))throw new HttpsError('invalid-argument','Enter a valid prime.');
  const snap=await claims.doc(prime).get(),certificate=snap.get('certificate');
  if(!certificate)throw new HttpsError('not-found','No saved certificate for this number.');
  return {certificate};
});
