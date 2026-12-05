'use strict';
(()=>{
  const $=id=>document.getElementById('hunt-'+id);
  const fmt=n=>n.toLocaleString('en-US');
  const shown=new Map();
  const saved=new Set();
  const widths=[64,256,1024,2048];
  let registry,atlas;
  let patch,activeProof;
  const certificates=new Map();
  const proofAPI=globalThis.huntProof;
  function acceptCertificate(cert){
    const n=cert?.n;
    if(!proofAPI?.verify(n,cert,value=>classify(value).kind==='prime'))throw Error('The certificate did not verify.');
    if(certificates.size>=20&&!certificates.has(n))certificates.delete(certificates.keys().next().value);
    certificates.set(n,JSON.stringify(cert));
  }
  function downloadCertificate(n,payload){
    downloadPrimeText('prime-'+n+'-certificate.json',[payload]);
  }
  function prove(n,button){
    if(activeProof){$('proof-status').textContent='A proof attempt is already running.';return;}
    if(typeof Worker!=='function'){$('proof-status').textContent='This browser does not support running a proof attempt.';return;}
    const worker=new Worker('./hunt-proof-worker.js');
    let timeout;
    function done(text){
      clearTimeout(timeout);worker.terminate();activeProof=null;
      $('proof-status').textContent=text;button.disabled=false;
    }
    activeProof=worker;button.disabled=true;$('proof-status').textContent='Trying to build a certificate…';
    timeout=setTimeout(()=>done('Stopped after five seconds. The number is still unproved.'),5000);
    worker.onmessage=event=>{
      try{
        if(!event.data?.certificate){done('No certificate found by this bounded method. The number remains unproved.');return;}
        acceptCertificate(event.data.certificate);
        done(fmt(BigInt(n))+' is prime. Certificate verified.');
        submit();
      }catch(e){done(e.message);}
    };
    worker.onerror=()=>done('The proof could not run. The number remains unproved.');
    worker.postMessage(n);
  }
  $('proof-file').addEventListener('change',async event=>{
    const file=event.target.files?.[0];
    if(!file)return;
    try{
      if(!proofAPI||file.size>proofAPI.MAX_CERT)throw Error('This certificate exceeds the file limit.');
      const cert=JSON.parse(await file.text());acceptCertificate(cert);
      $('start').value=cert.n;$('width').value='64';submit();
      $('proof-status').textContent='Certificate verified for '+fmt(BigInt(cert.n))+'.';
    }catch(e){$('proof-status').textContent=e.message;}
    finally{event.target.value='';}
  });
  $('archive-recipe').onclick=()=>downloadPrimeText('M136279841-recipe.txt',[
    'M136279841 = 2^136279841 - 1',
    '41024320 decimal digits; 41024321 bytes with one trailing LF.',
    'SHA-256 of the full ASCII digit text including LF:',
    '55fbaaba02ba3b45c77e55d749078eacb1f1bac06d19337501aeae6bbfb03a68',
    'Verification: https://www.mersenne.org/primes/press/M136279841.html'
  ]);
  $('export').onclick=()=>{
    if(patch)downloadPrimeText('prime-hunt-'+patch.start+'.txt',[
      '# Proven primes in the scanned patch from '+patch.start+' through '+(patch.start+BigInt(patch.width-1)),
      '# '+patch.pending+' unproved candidates omitted. Not a claim of first discovery.',
      ...patch.primes
    ]);
  };
  $('atlas-download').onclick=()=>{
    const page=atlas?.page;
    if(page)downloadPrimeText('prime-atlas-'+page.start+'-'+page.end+'.txt',[
      '# Every prime from '+page.start+' through '+page.end,
      ...page.primes.map(String)
    ]);
  };
  function node(tag,value,cls=''){
    const el=document.createElement(tag);
    if(value!==undefined)el.textContent=value;
    el.className=cls;
    return el;
  }
  function link(label,href){
    const el=node('a',label);el.href=href;return el;
  }
  function updateAccount(){
    if(!registry?.shared)return;
    const email=registry.email;
    $('account').hidden=false;$('login').hidden=!!email;$('signin').textContent=registry.pendingSignIn?'Finish signing in':'Send me a sign-in link';$('signout').hidden=!email;
    $('attribution').hidden=!email;$('withdraw').hidden=!email;
    $('email-choice').checked=false;
    $('email-note').textContent=email?'Off by default. If checked, '+email+' will be visible to anyone until you hide it; others may copy it.':'';
  }
  function buttonLabel(done){return done?'Already logged':registry.shared?'Claim this prime':'Log this prime';}
  function renderLedger(rows){
    const target=$('ledger');
    target.replaceChildren();saved.clear();
    for(const r of rows){
      if(typeof r.prime!=='string'||!/^[1-9][0-9]{0,119}$/.test(r.prime)||(r.proofMethod!=='pocklington'&&classify(BigInt(r.prime)).kind!=='prime'))continue;
      saved.add(r.prime);
      const row=node('li',fmt(BigInt(r.prime)));
      if(r.proofMethod==='pocklington'&&(registry.certificate||r.certificate)){
        const exportProof=node('button','Download proof');exportProof.type='button';
        exportProof.onclick=async()=>{
          try{downloadCertificate(r.prime,r.certificate||await registry.certificate(r.prime));}
          catch(e){$('claim-status').textContent=e.message;}
        };
        row.append(exportProof);
      }
      if(registry.shared){
        if(r.displayName)row.append(node('div','Found by '+r.displayName));
        if(Number.isFinite(r.foundAt))row.append(node('div',new Date(r.foundAt).toLocaleString()));
        if(r.publicEmail){
          row.append(node('div',r.publicEmail));
          if(r.mine){
            const hide=node('button','Hide my email');hide.type='button';
            hide.onclick=async()=>{
              hide.disabled=true;
              try{await registry.hideEmail(r.prime);renderLedger(await registry.list());}
              catch(e){hide.disabled=false;$('claim-status').textContent=e.message;}
            };
            row.append(hide);
          }
        }
      }
      target.append(row);
    }
    $('ledger-title').textContent=registry.shared?'Community finds':'Your finds on this browser';
    $('storage').textContent=registry.shared?'Shared registry · showing '+saved.size+' recent verified finds. Public: the prime, finder’s display name, and timestamp. Email appears only if the finder opts in.':saved.size+' verified '+(saved.size===1?'find':'finds')+' saved on this browser. The shared registry is not enabled.';
    for(const [number,button] of shown){
      button.disabled=saved.has(number);
      button.textContent=buttonLabel(button.disabled);
    }
  }
  async function displayAtlas(data={}){
    if(!registry?.atlas){$('atlas-status').textContent='Shared atlas is not available in this build.';return;}
    $('atlas-extend').disabled=true;
    try{
      const response=await registry.atlas(data);
      atlas=response.atlas;
      $('atlas-controls').hidden=false;
      $('atlas-status').textContent=(atlas.lastIndex<0?'Nothing checked yet. Start at 2.':
        'Checked every number from 2 through '+fmt(atlas.coveredThrough)+' · '+fmt(atlas.total)+' primes.')
        +(response.result?.changed===false&&!response.result.capped?' The frontier changed; showing the latest stretch.':'');
      const page=atlas.page;
      $('atlas-prev').disabled=!page||page.index===0;
      $('atlas-next').disabled=!page||page.index===atlas.lastIndex;
      $('atlas-range').textContent=page?fmt(page.start)+'–'+fmt(page.end):'';
      $('atlas-primes').textContent=page?(page.primes.length?page.primes.map(fmt).join(', '):'No primes in this checked stretch.'):'';
      $('atlas-play').hidden=!page;$('atlas-download').hidden=!page;
      if(page)$('atlas-play').href='./needle.html?start='+page.start+'&width=256';
    }catch(e){$('atlas-status').textContent=e.message||'Atlas unavailable.';}
    finally{$('atlas-extend').disabled=!!atlas&&atlas.coveredThrough===atlas.limit;}
  }
  $('atlas-prev').onclick=()=>displayAtlas({page:atlas.page.index-1});
  $('atlas-next').onclick=()=>displayAtlas({page:atlas.page.index+1});
  $('atlas-latest').onclick=()=>displayAtlas();
  $('atlas-jump').addEventListener('submit',event=>{
    event.preventDefault();
    const raw=$('atlas-number').value.trim().replaceAll(',','');
    const n=Number(raw);
    if(!atlas||!/^[0-9]+$/.test(raw)||!Number.isSafeInteger(n)||n<2||n>atlas.coveredThrough){
      $('atlas-status').textContent='Choose a number from 2 through '+fmt(atlas?.coveredThrough||1)+'.';
      return;
    }
    displayAtlas({page:Math.floor((n-2)/256)});
  });
  $('atlas-extend').onclick=()=>{
    if(!registry.email){$('atlas-status').textContent='Verify your email above to extend the atlas.';$('email').focus();return;}
    if(atlas)displayAtlas({extend:true,expected:atlas.lastIndex});
  };
  function showStorageError(error){
    $('atlas-status').textContent='Shared atlas is unavailable right now.';
    $('storage').textContent='Registry unavailable. You can still search and play a patch.';
    $('claim-status').textContent=error?.message||'Could not open the registry.';
  }
  async function save(n,button){
    if(registry.shared&&!registry.email){
      $('claim-status').textContent='Verify your email to claim this find, then choose a public display name.';
      $('email').focus();return;
    }
    const displayName=registry.shared?$('name').value.trim():'';
    if(registry.shared&&!displayName){
      $('claim-status').textContent='Enter a public display name first.';$('name').focus();return;
    }
    button.disabled=true;
    try{
      const result=await registry.claim(n,{displayName,shareEmail:registry.shared&&$('email-choice').checked,...(certificates.has(n)?{certificate:certificates.get(n)}:{})});
      if(registry.shared)$('email-choice').checked=false;
      $('claim-status').textContent=result.created
        ?fmt(BigInt(n))+(registry.shared?' is first logged in this shared registry.':' saved as a first find on this browser.')
        :fmt(BigInt(n))+' was already logged.';
      renderLedger(await registry.list());
    }catch(e){button.disabled=false;$('claim-status').textContent=e.message;}
  }
  function render(start,width){
    const {notes,pending}=scan(start,width,new Set(certificates.keys()));
    patch={start,width,primes:notes.map(row=>String(row.n)),pending:pending.length};
    $('summary').textContent=notes.length+' proven · '+pending.length+' unproved in '+fmt(width)+' beats starting at '+fmt(start)+'.';
    $('play').href='./needle.html?start='+start+'&width='+width;
    $('results').replaceChildren();shown.clear();
    for(const row of [...notes,...pending].sort((a,b)=>a.i-b.i)){
      const n=String(row.n), matches=huntCatalog.lookup(n);
      const item=node('li',undefined,row.kind);
      item.append(node('strong',fmt(row.n)),node('span','Offset +'+fmt(row.i), 'hunt-state'));
      if(matches.length){
        item.append(node('span','Already listed in a loaded catalog.','hunt-state'));
        for(const match of matches)item.append(link(match.name+(match.gap?' · gap '+fmt(match.gap):''),match.url));
      }else if(row.kind==='candidate'){
        item.append(node('span','Unproved candidate. Not eligible to log.','hunt-state'));
        if(proofAPI?.integer(n)){
          const btn=node('button','Try to prove');btn.type='button';btn.onclick=()=>prove(n,btn);item.append(btn);
        }
      }else{
        item.append(node('span',certificates.has(n)?'Proven by certificate · no match in the loaded catalogs.':'Proven prime · no match in the loaded catalogs.','hunt-state'));
        if(certificates.has(n)){
          const download=node('button','Download proof');download.type='button';download.onclick=()=>downloadCertificate(n,certificates.get(n));item.append(download);
        }
        if(registry){
          const done=saved.has(n);
          const button=node('button',buttonLabel(done));
          button.type='button';button.disabled=done;button.onclick=()=>save(n,button);
          shown.set(n,button);item.append(button);
        }
      }
      $('results').append(item);
    }
    if(!notes.length&&!pending.length)$('results').append(node('li','No primes or candidates in this patch. Try another one.'));
  }
  function submit(){
    $('error').textContent='';
    try{
      const width=Number($('width').value);
      if(!widths.includes(width))throw Error('Choose a valid patch size.');
      render(parsePosition($('start').value),width);
    }catch(e){$('error').textContent=e.message;}
  }
  $('form').addEventListener('submit',event=>{event.preventDefault();submit();});
  $('random').onclick=()=>{
    const words=crypto.getRandomValues(new Uint32Array(2));
    const shift=((BigInt(words[0])<<32n)+BigInt(words[1]))%9000000000000000000n;
    $('start').value=String(10n**19n+shift);submit();
  };
  $('proof-example').onclick=()=>{$('start').value='1000000000000000000000007';$('width').value='64';submit();};
  $('known').onclick=()=>{$('start').value=String((1n<<61n)-10n);$('width').value='64';submit();};
  $('attribution').addEventListener('submit',event=>event.preventDefault());
  $('withdraw').addEventListener('submit',async event=>{
    event.preventDefault();
    try{
      await registry.hideEmail($('withdraw-prime').value.trim().replaceAll(',',''));
      $('withdraw-prime').value='';
      renderLedger(await registry.list());
      $('claim-status').textContent='Your email is hidden on that claim.';
    }catch(e){$('claim-status').textContent=e.message;}
  });
  $('login').addEventListener('submit',async event=>{
    event.preventDefault();$('signin').disabled=true;
    try{
      const returnUrl=new URL(location.origin+location.pathname);
      returnUrl.searchParams.set('start',parsePosition($('start').value).toString());
      returnUrl.searchParams.set('width',$('width').value);
      const done=await registry.signIn($('email').value.trim(),returnUrl);
      if(done){$('email').value='';updateAccount();renderLedger(await registry.list());$('name').focus();}
      else {$('claim-status').textContent='Check your inbox for a sign-in link. No email is published by signing in.';}
    }catch(e){$('claim-status').textContent='Could not sign in. Try a fresh link or check your address.';}
    finally{$('signin').disabled=false;}
  });
  $('signout').onclick=async()=>{
    try{await registry.signOut();$('name').value='';updateAccount();renderLedger(await registry.list());}
    catch(e){$('claim-status').textContent='Could not sign out. '+e.message;}
  };
  const data=huntCatalog.data;
  $('source-count').textContent='Snapshot '+data.asOf+': '+data.mersenne.length+' GIMPS entries and endpoints from '+data.recordGaps.length+' record gaps.';
  if(typeof location!=='undefined'){
    const params=new URLSearchParams(location.search);
    const start=params.get('start'),width=params.get('width');
    if(start&&start.length<=150)$('start').value=start;
    if(widths.includes(Number(width)))$('width').value=width;
  }
  submit();
  huntRegistry.connect().then(async r=>{const records=await r.list();registry=r;updateAccount();renderLedger(records);submit();displayAtlas();}).catch(showStorageError);
})();
