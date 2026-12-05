'use strict';
(()=>{
  const $=id=>document.getElementById('hunt-'+id);
  const fmt=n=>n.toLocaleString('en-US');
  const shown=new Map();
  const saved=new Set();
  const widths=[64,256,1024,2048];
  let registry;
  function node(tag,value,cls=''){
    const el=document.createElement(tag);
    if(value!==undefined)el.textContent=value;
    el.className=cls;
    return el;
  }
  function link(label,href){
    const el=node('a',label);el.href=href;return el;
  }
  function renderLedger(rows){
    const target=$('ledger');
    target.replaceChildren();saved.clear();
    for(const r of rows){
      if(typeof r.prime!=='string'||!/^[1-9][0-9]{0,23}$/.test(r.prime)||classify(BigInt(r.prime)).kind!=='prime')continue;
      saved.add(r.prime);target.append(node('li',fmt(BigInt(r.prime))));
    }
    $('ledger-title').textContent=registry.shared?'Community finds':'Your finds on this browser';
    $('storage').textContent=registry.shared?'Shared registry · showing '+saved.size+' recent verified finds. Only the primes you choose to log and their timestamps appear here.':saved.size+' verified '+(saved.size===1?'find':'finds')+' saved on this browser. The shared registry is not enabled.';
    for(const [number,button] of shown){
      button.disabled=saved.has(number);
      button.textContent=button.disabled?'Already logged':'Log this prime';
    }
  }
  function showStorageError(error){
    $('storage').textContent='Registry unavailable. You can still search and play a patch.';
    $('claim-status').textContent=error?.message||'Could not open the registry.';
  }
  async function save(n,button){
    button.disabled=true;
    try{
      const result=await registry.claim(n);
      $('claim-status').textContent=result.created
        ?fmt(BigInt(n))+(registry.shared?' is first logged in this shared registry.':' saved as a first find on this browser.')
        :fmt(BigInt(n))+' was already logged.';
      renderLedger(await registry.list());
    }catch(e){button.disabled=false;$('claim-status').textContent=e.message;}
  }
  function render(start,width){
    const {notes,pending}=scan(start,width);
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
      }else{
        item.append(node('span','Proven prime · no match in the loaded catalogs.','hunt-state'));
        if(registry){
          const done=saved.has(n);
          const button=node('button',done?'Already logged':'Log this prime');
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
  $('known').onclick=()=>{$('start').value=String((1n<<61n)-10n);$('width').value='64';submit();};
  const data=huntCatalog.data;
  $('source-count').textContent='Snapshot '+data.asOf+': '+data.mersenne.length+' GIMPS entries and endpoints from '+data.recordGaps.length+' record gaps.';
  submit();
  huntRegistry.connect().then(async r=>{const records=await r.list();registry=r;renderLedger(records);submit();}).catch(showStorageError);
})();
