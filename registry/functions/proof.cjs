const certificate=require('./certificate.cjs');
const {lookup}=require('./catalog.cjs');
const LIMIT=318665857834031151167461n;
const BASES=[2n,3n,5n,7n,11n,13n,17n,19n,23n,29n,31n,37n];
function pow(a,d,n){
  let x=1n;
  while(d){if(d&1n)x=x*a%n;a=a*a%n;d>>=1n;}
  return x;
}
function prime(n){
  if(n<2n||n>=LIMIT)return false;
  for(const p of BASES)if(n%p===0n)return n===p;
  let s=0,d=n-1n;while(!(d&1n)){d>>=1n;s++;}
  return BASES.every(a=>{
    let x=pow(a,d,n);
    if(x===1n||x===n-1n)return true;
    for(let r=1;r<s;r++){x=x*x%n;if(x===n-1n)return true;}
    return false;
  });
}
function eligible(id){
  return typeof id==='string'&&/^[1-9][0-9]{0,23}$/.test(id)&&prime(BigInt(id))&&!lookup(id).length;
}
function certified(id,payload){
  if(typeof payload!=='string'||payload.length>certificate.MAX_CERT||!certificate.integer(id)||lookup(id).length)return null;
  try{
    const cert=JSON.parse(payload);
    if(!certificate.verify(id,cert,prime))return null;
    function clean({n,factors}){
      return {n,factors:factors.map(({q,e,a,proof})=>({q,e,a,...(BigInt(q)>=certificate.LIMIT?{proof:clean(proof)}:{})}))};
    }
    return JSON.stringify(clean(cert));
  }catch{return null;}
}
module.exports={eligible,prime,certified};
