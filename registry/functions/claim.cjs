const {eligible}=require('./proof.cjs');
async function addClaim(db,id,uid,now=Date.now()){
  if(!eligible(id))return {error:'invalid-argument'};
  const hour=Math.floor(now/3600000);
  return db.runTransaction(async txn=>{
    const ref=db.collection('primeHuntClaims').doc(id);
    const limit=db.collection('primeHuntRate').doc(uid);
    const [existing,quota]=await Promise.all([txn.get(ref),txn.get(limit)]);
    if(existing.exists)return {created:false,record:{prime:id,foundAt:existing.get('foundAt')}};
    const count=quota.get('hour')===hour?quota.get('count'):0;
    if(count>=12)return {error:'resource-exhausted'};
    txn.create(ref,{foundAt:now});
    txn.set(limit,{hour,count:count+1});
    return {created:true,record:{prime:id,foundAt:now}};
  });
}
module.exports={addClaim};
