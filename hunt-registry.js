(function(root){
  'use strict';
  const LIMIT=318665857834031151167461n;
  function openLocal(){
    return new Promise((resolve,reject)=>{
      if(!root.indexedDB){reject(Error('This browser does not allow local registry storage.'));return;}
      const r=indexedDB.open('song-of-eratosthenes-prime-hunt',1);
      r.onupgradeneeded=()=>r.result.createObjectStore('claims',{keyPath:'prime'});
      r.onsuccess=()=>resolve(r.result);
      r.onerror=()=>reject(r.error);
    });
  }
  function localRegistry(db){
    return {
      shared:false,
      async list(){
        return new Promise((resolve,reject)=>{
          const r=db.transaction('claims').objectStore('claims').getAll();
          r.onsuccess=()=>resolve(r.result.sort((a,b)=>b.foundAt-a.foundAt));
          r.onerror=()=>reject(r.error);
        });
      },
      async claim(prime,profile){
        let proof=false;
        const payload=profile?.certificate;
        if(root.huntProof?.integer(prime)&&typeof payload==='string'&&payload.length<=root.huntProof.MAX_CERT){
          try{proof=root.huntProof.verify(prime,JSON.parse(payload),n=>classify(n).kind==='prime');}catch{}
        }
        if((!proof&&(!/^[1-9][0-9]{0,23}$/.test(prime)||BigInt(prime)>=LIMIT||classify(BigInt(prime)).kind!=='prime'))||huntCatalog.lookup(prime).length){
          throw Error('Only proven primes without a loaded catalog match can be logged.');
        }
        return new Promise((resolve,reject)=>{
          const t=db.transaction('claims','readwrite'),s=t.objectStore('claims');
          let response;
          const r=s.get(prime);
          r.onsuccess=()=>{
            if(r.result){response={created:false,record:r.result};return;}
            const record={prime,foundAt:Date.now(),...(proof?{proofMethod:'pocklington',certificate:payload}:{})};
            s.add(record);response={created:true,record};
          };
          t.oncomplete=()=>resolve(response);
          t.onerror=()=>reject(t.error);
          t.onabort=()=>reject(t.error||Error('Could not save this find.'));
        });
      }
    };
  }
  root.huntRegistry={
    limit:LIMIT,
    async connect(){
      if(root.huntFirebaseConfig){
        const {connectFirebase}=await import('./hunt-firebase.mjs');
        return connectFirebase(root.huntFirebaseConfig);
      }
      return localRegistry(await openLocal());
    },
  };
})(globalThis);
