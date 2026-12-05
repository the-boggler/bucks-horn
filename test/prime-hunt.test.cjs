const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const {scan,classify,parsePosition}=require('../needle-math.js');
const catalog=require('../hunt-catalog.js');
const server=require('../registry/functions/proof.cjs');
test('catalog snapshot is internally consistent and lookup checks both gap endpoints',()=>{
  assert.equal(catalog.data.mersenne.length,52);
  assert.equal(new Set(catalog.data.mersenne).size,52);
  assert.ok(catalog.data.mersenne.includes(136279841));
  assert.equal(catalog.data.recordGaps.length,85);
  assert.deepEqual(catalog.data,require('../registry/functions/catalog.cjs').data);
  for(const [a,b,gap] of catalog.data.recordGaps){
    assert.equal(BigInt(b)-BigInt(a),BigInt(gap));
    assert.equal(classify(BigInt(a)).kind,'prime');
    assert.equal(classify(BigInt(b)).kind,'prime');
    for(const n of [a,b])assert.ok(catalog.lookup(n).some(r=>r.gap===gap));
  }
  assert.ok(catalog.lookup(String((1n<<61n)-1n)).some(r=>r.name.includes('GIMPS')));
});
test('the backend independently rejects composites, known entries, noncanonical and out-of-range claims',()=>{
  for(let n=0n;n<12000n;n++)assert.equal(server.prime(n),classify(n).kind==='prime',String(n));
  for(const invalid of ['341','0097','0','-2','2.1','3','113','318665857834031151167461',null,13])assert.equal(server.eligible(invalid),false);
  assert.equal(server.prime(18446744073709551629n),true);
  const field=scan(10n**19n,256);
  assert.ok(field.notes.length>0);assert.equal(field.pending.length,0);
  assert.ok(field.notes.every(r=>server.eligible(String(r.n))));
});
test('the hunt links from Drop the Needle and ties the large-number scan back to the flute',async()=>{
  const names={};
  const element=()=>({children:[],textContent:'',append(...kids){this.children.push(...kids);},replaceChildren(...kids){this.children=kids;},addEventListener(n,fn){this[n]=fn;}});
  const get=id=>names[id]??=element();
  get('hunt-start').value='10^19';get('hunt-width').value='256';
  const saved=[], fake={
    shared:false,async list(){return saved;},async claim(prime){
      const known=saved.find(r=>r.prime===prime);
      if(known)return {created:false,record:known};
      const record={prime};saved.push(record);return {created:true,record};
    },
  };
  let downloaded;
  const s=vm.createContext({downloadPrimeText:(filename,lines)=>downloaded={filename,lines},document:{getElementById:get,createElement:element},huntRegistry:{connect:async()=>fake},huntCatalog:catalog,scan,classify,parsePosition});
  vm.runInContext(fs.readFileSync(require.resolve('../hunt.js'),'utf8'),s);
  await new Promise(resolve=>setImmediate(resolve));
  assert.match(get('hunt-summary').textContent,/proven · 0 unproved/);
  assert.match(get('hunt-play').href,/needle.html\?start=10000000000000000000&width=256/);
  const first=get('hunt-results').children[0].children.find(x=>x.textContent==='Log this prime');
  assert.ok(first);
  await first.onclick();assert.match(get('hunt-claim-status').textContent,/saved as a first find/);
  assert.equal(first.textContent,'Already logged');
  get('hunt-export').onclick();
  assert.ok(downloaded.lines.includes('10000000000000000051'));
  const far=10n**24n, outside=scan(far,64);
  assert.ok(outside.pending.length);
  get('hunt-start').value=String(far);get('hunt-width').value='64';
  get('hunt-form').submit({preventDefault(){}});
  get('hunt-export').onclick();
  assert.ok(outside.pending.every(row=>!downloaded.lines.includes(String(row.n))));
  assert.match(downloaded.lines[1],/unproved candidates omitted/);
  get('hunt-known').onclick();
  assert.ok(get('hunt-results').children.some(x=>x.children.some(y=>y.textContent==='GIMPS Mersenne prime')));
  assert.match(fs.readFileSync(require.resolve('../needle.html'),'utf8'),/href="hunt.html"/);
});
test('atlas tiles start at two, cover adjacent blocks, and exactly enumerate primes',()=>{
  const {sievePage,LIMIT}=require('../registry/functions/atlas.cjs');
  for(const i of [0,1,2,1000,Math.floor((LIMIT-2)/256)]){
    const r=sievePage(i);
    assert.equal(r.start,2+i*256);
    assert.equal(r.end,Math.min(LIMIT,r.start+255));
    assert.deepEqual(r.primes,Array.from({length:r.end-r.start+1},(_,j)=>r.start+j).filter(n=>classify(BigInt(n)).kind==='prime'));
  }
  assert.equal(sievePage(-1),null);
});
test('large archives are routed to files without relaxing the ordinary proof ceiling',()=>{
  const {numberStorage,INLINE_DIGITS}=require('../registry/functions/number-storage.cjs');
  assert.equal(numberStorage(24),'inline');
  assert.equal(numberStorage(INLINE_DIGITS),'inline');
  assert.equal(numberStorage(INLINE_DIGITS+1),'file');
  assert.equal(numberStorage(41024320),'file');
  assert.throws(()=>numberStorage(0));
  assert.equal(server.eligible('1'.repeat(4097)),false);
});
test('a certificate proves a new 25-digit guess and binds exact factors and witnesses',()=>{
  const p=require('../hunt-proof.js'),big='1000000000000000000000007';
  assert.equal(fs.readFileSync(require.resolve('../hunt-proof.js'),'utf8'),fs.readFileSync(require.resolve('../registry/functions/certificate.cjs'),'utf8'));
  assert.equal(classify(BigInt(big)).kind,'candidate');
  const cert=p.generate(big,classify);
  assert.ok(cert);
  assert.equal(server.certified(big,JSON.stringify(cert)),JSON.stringify(cert));
  assert.equal(server.certified(big,JSON.stringify({...cert,extra:'private'})),JSON.stringify(cert));
  assert.equal(server.certified('1000000000000000000000049',JSON.stringify(cert)),null);
  assert.equal(server.certified(big,JSON.stringify({...cert,factors:cert.factors.map(f=>({...f,a:'1'}))})),null);
  assert.equal(server.certified(big,JSON.stringify({...cert,factors:[cert.factors[0]]})),null);
  assert.equal(server.certified(big,JSON.stringify({...cert,factors:[...cert.factors,cert.factors[0]]})),null);
  assert.equal(server.certified('318665857834031151167461',JSON.stringify({...cert,n:'318665857834031151167461'})),null);
  assert.equal(server.certified(big,' '.repeat(27000)+JSON.stringify(cert)),null);
  assert.equal(p.generate('341',classify),null);
  const largest='113714189882794467006637309729014469441460127534563279083698774764653153032540949824541572411597866539367928380025470977';
  assert.equal(largest.length,120);
  const wide=p.generate(largest,classify);
  assert.equal(wide.factors[0].q,'2');
  assert.equal(wide.factors[0].e,385);
  assert.ok(server.certified(largest,JSON.stringify(wide)));
});

test('Prime Hunt links to the Quiet Hunt explainer and public preview without promising a payout',()=>{
  const hunt=fs.readFileSync(require.resolve('../hunt.html'),'utf8');
  const info=fs.readFileSync(require.resolve('../quiet-hunt.html'),'utf8');
  assert.match(hunt,/href="\.\/quiet-hunt\.html"/);
  assert.match(info,/href="\.\/hunt\.html"/);
  assert.match(info,/releases\/download\/v0\.1\.0-preview\/Quiet-Hunt-0\.1\.0-mac-arm64-preview\.zip/);
  assert.match(info,/offline experiment, not a prize entry/i);
  assert.match(info,/doesn’t contact PrimeNet/);
  assert.match(info,/Not Apple-notarized/);
});
