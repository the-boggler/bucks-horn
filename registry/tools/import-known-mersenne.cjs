'use strict';
/* Run with a locally compiled GMP exporter. Defaults to dry run. */
const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');
const crypto=require('node:crypto');
const {execFileSync}=require('node:child_process');
const {data}=require('../functions/catalog.cjs');
const {numberStorage}=require('../functions/number-storage.cjs');
const project='prime-hunt-eratosthenes';
const [pText,exporter,mode]=process.argv.slice(2);
const p=Number(pText);
if(String(p)!==pText||!data.mersenne.includes(p)||!exporter)throw Error('Specify an exponent from the verified GIMPS catalog and a compiled GMP exporter.');
const key='M'+p;
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'prime-archive-'));
const file=path.join(dir,key+'.txt');
async function main(){
  const fd=fs.openSync(file,'w');
  try{execFileSync(path.resolve(exporter),[pText],{stdio:['ignore',fd,'inherit']});}
  finally{fs.closeSync(fd);}
  const bytes=fs.statSync(file).size,digits=bytes-1;
  const expected=Math.floor(p*Math.log10(2))+1;
  if(digits!==expected)throw Error('Decimal length mismatch.');
  const storage=numberStorage(digits);
  const hash=crypto.createHash('sha256');
  const moduli=[1000000007n,1000000009n,2305843009213693951n], residues=moduli.map(()=>0n);
  let seen=0;
  for await(const chunk of fs.createReadStream(file)){
    hash.update(chunk);
    let str=chunk.toString('ascii');
    if(seen+chunk.length===bytes){
      if(!str.endsWith('\n'))throw Error('Expected a single trailing line break.');
      str=str.slice(0,-1);
    }
    if(!/^[0-9]+$/.test(str))throw Error('Expected plain ASCII decimal digits.');
    for(let i=0;i<str.length;i+=1000){
      const part=str.slice(i,i+1000),n=BigInt(part),scale=10n**BigInt(part.length);
      moduli.forEach((m,j)=>{residues[j]=(residues[j]*scale+n)%m;});
    }
    seen+=chunk.length;
  }
  function expectedResidue(exp,m){
    let r=1n,b=2n;
    for(let n=BigInt(exp);n;n>>=1n){if(n&1n)r=r*b%m;b=b*b%m;}
    return (r+m-1n)%m;
  }
  if(residues.some((r,j)=>r!==expectedResidue(p,moduli[j])))throw Error('Independent decimal residue check failed.');
  const sha256=hash.digest('hex');
  const metadata={storage,expression:'2^'+p+' - 1',exponent:p,digits,bytes,sha256,
    classification:'verified known prime',verificationSource:'https://www.mersenne.org/primes/'};
  if(storage==='inline'){
    const decimal=fs.readFileSync(file,'ascii').trim();
    if(BigInt(decimal)!==(1n<<BigInt(p))-1n)throw Error('Decimal value mismatch.');
    metadata.decimal=decimal;
  }else{
    metadata.object='gs://'+project+'.firebasestorage.app/known/mersenne/'+key+'-'+sha256+'.txt';
  }
  if(mode!=='--apply'){
    console.log(JSON.stringify({key,storage,digits,bytes,sha256}));return;
  }
  const token=execFileSync('gcloud',['auth','print-access-token'],{encoding:'utf8'}).trim();
  const base='https://firestore.googleapis.com/v1/projects/'+project+'/databases/(default)/documents/primeHuntNumberArchive';
  const headers={authorization:'Bearer '+token,'content-type':'application/json'};
  const existing=await fetch(base+'/'+key,{headers});
  if(existing.ok){
    const doc=await existing.json();
    if(doc.fields.sha256.stringValue!==sha256)throw Error('Existing archive reference has a different checksum; refusing to replace it.');
    console.log(key+' is already archived.');return;
  }
  if(existing.status!==404)throw Error('Could not read archive: HTTP '+existing.status);
  if(metadata.object){
    const present=await fetch('https://storage.googleapis.com/storage/v1/b/'+project+'.firebasestorage.app/o/'+encodeURIComponent(metadata.object.split('.app/')[1]),{headers});
    if(present.status===404)execFileSync('gcloud',['storage','cp',file,metadata.object,'--if-generation-match=0','--content-type=text/plain; charset=utf-8','--cache-control=private, max-age=0'],{stdio:'inherit'});
    else if(!present.ok)throw Error('Could not verify the target object: HTTP '+present.status);
    else if(Number((await present.json()).size)!==bytes)throw Error('Existing object has the wrong size.');
  }
  const fields=Object.fromEntries(Object.entries(metadata).map(([k,v])=>[k,typeof v==='number'?{integerValue:String(v)}:{stringValue:v}]));
  const created=await fetch(base+'?documentId='+key,{method:'POST',headers,body:JSON.stringify({fields})});
  if(!created.ok)throw Error('Metadata write failed: HTTP '+created.status);
  console.log(JSON.stringify({key,storage,digits,bytes,sha256}));
}
main().catch(e=>{console.error(e.message);process.exitCode=1;}).finally(()=>fs.rmSync(dir,{recursive:true,force:true}));
