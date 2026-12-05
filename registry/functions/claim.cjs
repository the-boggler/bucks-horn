const {eligible,certified}=require('./proof.cjs');
const {numberStorage}=require('./number-storage.cjs');
function publicRecord(prime,data,uid){
  return {prime,foundAt:data.foundAt,displayName:data.displayName||'Earlier find',
    ...(data.certificate?{proofMethod:'pocklington'}:{}),
    ...(typeof data.publicEmail==='string'?{publicEmail:data.publicEmail}:{}),
    ...(data.ownerUid===uid&&typeof uid==='string'?{mine:true}:{})};
}
function validName(value){
  if(typeof value!=='string')return '';
  const name=value.trim().normalize('NFC');
  return name.length>=1&&name.length<=64&&!/[\p{Cc}\p{Cf}@]/u.test(name)?name:'';
}
async function addClaim(db,id,uid,profile,now=Date.now()){
  const displayName=validName(profile?.name);
  if(!displayName)return {error:'invalid-name'};
  const exact=eligible(id);
  const proof=exact?null:certified(id,profile?.certificate);
  if(!proof&&!exact)return {error:'invalid-argument'};
  const hour=Math.floor(now/3600000);
  return db.runTransaction(async txn=>{
    const ref=db.collection('primeHuntClaims').doc(id);
    const limit=db.collection('primeHuntRate').doc(uid);
    const [existing,quota]=await Promise.all([txn.get(ref),txn.get(limit)]);
    if(existing.exists)return {created:false,record:publicRecord(id,existing.data(),uid)};
    const count=quota.get('hour')===hour?quota.get('count'):0;
    if(count>=12)return {error:'resource-exhausted'};
    const data={foundAt:now,ownerUid:uid,displayName,storage:numberStorage(id.length)};
    if(proof)data.certificate=proof;
    if(profile.shareEmail===true&&typeof profile.verifiedEmail==='string')data.publicEmail=profile.verifiedEmail;
    txn.create(ref,data);
    txn.set(limit,{hour,count:count+1});
    return {created:true,record:publicRecord(id,data,uid)};
  });
}
async function hideEmail(db,id,uid){
  if(typeof id!=='string'||!/^[1-9][0-9]{0,119}$/.test(id))return false;
  const ref=db.collection('primeHuntClaims').doc(id);
  return db.runTransaction(async txn=>{
    const existing=await txn.get(ref);
    if(!existing.exists||existing.get('ownerUid')!==uid)return false;
    if(existing.get('publicEmail')!==undefined){
      const {publicEmail,...rest}=existing.data();
      txn.set(ref,rest);
    }
    return true;
  });
}
module.exports={addClaim,publicRecord,hideEmail,validName};
