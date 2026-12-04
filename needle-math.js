"use strict";
const FAST_LIMIT = 1n << 64n;
// Sorenson & Webster, https://doi.org/10.1090/mcom/3134.
// The first composite to pass all twelve bases is exactly this number.
const EXACT_LIMIT = 318665857834031151167461n;
const BASES12 = [2n,3n,5n,7n,11n,13n,17n,19n,23n,29n,31n,37n];
const DEEP = 10n ** 99n;
const DEEP_WIDTH = 2048n;
const BASES64 = [2n,325n,9375n,28178n,450775n,9780504n,1795265022n];
const VOICES = [2n,3n,5n,7n,11n,13n,17n,19n,23n,29n,31n,37n,41n,43n,47n,53n,59n,61n,67n,71n,73n,79n,83n,89n,97n];
function power(a,e,n) {
  let v=1n; a%=n;
  for (;e;e>>=1n,a=a*a%n) if (e&1n) v=v*a%n;
  return v;
}
function witness(n,bases) {
  let d=n-1n,s=0;
  while (!(d&1n)) {d>>=1n; s++;}
  for (let a of bases) {
    a%=n; if(!a) continue;
    let x=power(a,d,n);
    if (x===1n || x===n-1n) continue;
    let passed=false;
    for(let j=1;j<s;j++) {
      x=x*x%n;
      if(x===n-1n){passed=true;break;}
      if(x===1n) break;
    }
    if(!passed) return a;
  }
  return null;
}
function classify(n,certified=new Set()) {
  if(n<2n) return {kind:"neither",factors:[]};
  if(VOICES.includes(n)) return {kind:"prime",factors:[]};
  const factors=VOICES.filter(p=>p*p<=n && n%p===0n);
  if(factors.length) return {kind:"composite",factors};
  const w=witness(n,n<FAST_LIMIT?BASES64:BASES12);
  if(w!==null) return {kind:"composite",factors,witness:w};
  return {kind:n<EXACT_LIMIT || certified.has(n.toString())?"prime":"candidate",factors};
}
function scan(start,width,certified) {
  const rows=[];
  for(let i=0;i<width;i++){
    const n=start+BigInt(i), row={n,i,...classify(n,certified)};
    rows.push(row);
  }
  let prev=null, uncertain=false;
  const notes=[];
  for(const row of rows){
    if(row.kind==="candidate") uncertain=true;
    if(row.kind!=="prime") continue;
    notes.push({...row,gap:prev && !uncertain ? row.n-prev.n : null});
    prev=row; uncertain=false;
  }
  return {rows,notes,pending:rows.filter(r=>r.kind==="candidate")};
}
function parsePosition(value) {
  const t=value.trim();
  if(/^\d{1,150}$/.test(t)) return BigInt(t);
  const m=/^10\^(\d{1,3})$/.exec(t);
  if(m && Number(m[1])<150) return 10n**BigInt(m[1]);
  throw new Error("Enter a whole number with up to 150 digits, or a power such as 10^99.");
}
if(typeof module!=="undefined") module.exports={classify,scan,parsePosition,DEEP,DEEP_WIDTH};
