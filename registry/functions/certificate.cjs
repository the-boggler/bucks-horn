(function(root){
  'use strict';
  const DIGITS=120, MAX_CERT=26000, LIMIT=318665857834031151167461n;
  const integer=s=>typeof s==='string'&&/^[1-9][0-9]{0,119}$/.test(s);
  const pow=(a,d,n)=>{let x=1n;for(;d;d>>=1n,a=a*a%n)if(d&1n)x=x*a%n;return x;};
  function gcd(a,b){while(b){[a,b]=[b,a%b];}return a<0n?-a:a;}
  function verify(id,certificate,exact){
    if(!integer(id)||!certificate||certificate.n!==id)return false;
    const n=BigInt(id);
    if(n<LIMIT)return false;
    let steps=80;
    function check(value,cert,depth){
      if(depth>10||cert?.n!==String(value)||!Array.isArray(cert.factors)||cert.factors.length<1||cert.factors.length>32)return false;
      let f=1n;
      const seen=new Set();
      for(const item of cert.factors){
        if(--steps<0||!integer(item?.q)||!integer(item.a)||!Number.isInteger(item.e)||item.e<1||item.e>400||seen.has(item.q))return false;
        seen.add(item.q);
        const q=BigInt(item.q),a=BigInt(item.a);
        if(q<2n||q>=value||a<2n||a>=value)return false;
        for(let i=0;i<item.e;i++){f*=q;if(f>=value)return false;}
        if((value-1n)%f!==0n)return false;
        if(q<LIMIT?!exact(q):!check(q,item.proof,depth+1))return false;
        if(pow(a,value-1n,value)!==1n||gcd(pow(a,(value-1n)/q,value)-1n,value)!==1n)return false;
      }
      return f*f>value;
    }
    return check(n,certificate,0);
  }
  function generate(id,classify){
    if(!integer(id))return null;
    const exact=n=>classify(n).kind==='prime';
    let budget=24;
    function construct(n,depth){
      if(--budget<0||depth>10||n<LIMIT||classify(n).kind!=='candidate')return null;
      const factors=[];
      let remaining=n-1n,f=1n;
      for(let t=2;t<=10000&&f*f<=n;t=t===2?3:t+2){
        const q=BigInt(t);
        if(remaining%q!==0n)continue;
        let e=0;
        do{remaining/=q;e++;f*=q;}while(remaining%q===0n);
        factors.push({q,e});
      }
      if(f*f<=n&&remaining>1n){
        if(remaining<LIMIT&&exact(remaining)){
          factors.push({q:remaining,e:1});f*=remaining;
        }else if(remaining>=LIMIT){
          const proof=construct(remaining,depth+1);
          if(proof){factors.push({q:remaining,e:1,proof});f*=remaining;}
        }
      }
      if(f*f<=n)return null;
      const output=[];
      for(const {q,e,proof} of factors){
        let a=2n;
        for(;a<40n;a++){
          if(pow(a,n-1n,n)!==1n)return null;
          if(gcd(pow(a,(n-1n)/q,n)-1n,n)===1n)break;
        }
        if(a===40n)return null;
        output.push({q:String(q),e,a:String(a),...(proof?{proof}:{})});
      }
      return {n:String(n),factors:output};
    }
    const cert=construct(BigInt(id),0);
    return cert&&verify(id,cert,exact)?cert:null;
  }
  const api={DIGITS,MAX_CERT,LIMIT,verify,generate,integer};
  if(typeof module!=='undefined')module.exports=api;else root.huntProof=api;
})(globalThis);
