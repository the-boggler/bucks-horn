"use strict";
(() => {
const el = id => document.getElementById("needle-"+id);
const widths = [64,256,1024,2048];
const cert = new Set(globalThis.needleCertifiedOffsets.map(i=>(DEEP+BigInt(i)).toString()));
const fmt = n => n.toLocaleString("en-US");
let result, passage, selected=0, audio, run=0, frame=0, sources=new Set(), stripStart=-1;
function idle(){
  el("play").disabled=!(result?.notes.length || result?.pending.length);
  el("walk").disabled=!result;
  el("stop").disabled=true;
}
function stop(show=false){
  run++; cancelAnimationFrame(frame);
  for(const source of sources){try{source.stop();}catch{}}
  sources.clear();
  idle();
  if(show) el("audio-status").textContent="Stopped.";
}
async function ready(){
  const Ctx=window.AudioContext || window.webkitAudioContext;
  if(!Ctx) throw new Error("Audio is not available in this browser.");
  audio ??= new Ctx();
  await audio.resume();
}
function ring(hz,when,volume=.17,length=.23){
  const o=audio.createOscillator(), g=audio.createGain();
  o.type="sine"; o.frequency.value=hz;
  g.gain.setValueAtTime(.0001,when);
  g.gain.exponentialRampToValueAtTime(volume,when+Math.min(.018,length*.4));
  g.gain.exponentialRampToValueAtTime(.0001,when+length);
  o.connect(g).connect(audio.destination);sources.add(o);
  o.onended=()=>{sources.delete(o);o.disconnect();g.disconnect();};
  o.start(when);o.stop(when+length+.02);
}
function ocean(when){
  const duration=1.75, rate=audio.sampleRate;
  const buffer=audio.createBuffer(1,Math.ceil(rate*duration),rate);
  const data=buffer.getChannelData(0);
  let wash=0;
  for(let i=0;i<data.length;i++){
    const t=i/data.length, white=Math.random()*2-1;
    wash=.87*wash+.13*white;
    data[i]=(wash+.12*white)*Math.sin(Math.PI*t)**2;
  }
  const wave=audio.createBufferSource(), filter=audio.createBiquadFilter(), gain=audio.createGain();
  wave.buffer=buffer; filter.type="lowpass"; filter.Q.value=.7;
  filter.frequency.setValueAtTime(330,when);
  filter.frequency.linearRampToValueAtTime(1800,when+.62);
  filter.frequency.exponentialRampToValueAtTime(220,when+duration);
  gain.gain.value=.36;
  wave.connect(filter).connect(gain).connect(audio.destination);
  sources.add(wave);
  wave.onended=()=>{sources.delete(wave);wave.disconnect();filter.disconnect();gain.disconnect();};
  wave.start(when);
}
const axisColors=["#81d9f2","#bd9af2","#ffb078","#f58fab","#f3d77b","#8cdeb0"];
const make=(tag,cls="",label)=>{
  const node=document.createElement(tag);
  node.className=cls;
  if(label!==undefined)node.textContent=label;
  return node;
};
function renderFlute(table,rows,choose){
  const head=make("tr");
  function rowLabel(tr,label,kind,factor){
    const th=make("th");th.setAttribute("scope",kind==="flute-cap"?"col":"row");
    const badge=make("span",factor?"axis-label flute-label":"grid-label "+kind);
    if(factor){
      badge.setAttribute("style","--axis-color:"+axisColor(factor));
      badge.append(make("span","flute-hole",String(factor)),make("span","flute-name",label));
    }else badge.textContent=label;
    th.append(badge);tr.append(th);
  }
  function axisColor(p){return axisColors[VOICES.indexOf(p)%axisColors.length];}
  function cell(tr,n,tag,cls,description,onClick){
    const shell=make(tag);
    if(tag==="th")shell.setAttribute("scope","col");
    const chip=make(onClick?"button":"span","grid-cell "+cls,description?.text);
    if(description?.label)chip.setAttribute("aria-label",description.label);
    if(onClick){chip.type="button";chip.addEventListener("click",onClick);}
    shell.append(chip);tr.append(shell);
    tracks.get(n.i).push(chip);
    return chip;
  }
  const tracks=new Map(rows.map(r=>[r.i,[]]));
  rowLabel(head,"Beat →","flute-cap");
  for(const row of rows){
    const label=(choose?"+":"")+fmt(choose?row.i:row.n);
    const chip=cell(head,row,"th","number-head "+(row.kind==="prime"?"is-prime":""),
      {text:label,label:"Beat "+fmt(row.n)+", "+row.kind.replace("candidate","primality unproved")},
      choose?()=>choose(row.i):undefined);
    if(choose)chip.dataset.offset=row.i;
  }
  const body=make("tbody"),thead=make("thead");thead.append(head);
  const factors=[...new Set(rows.flatMap(row=>row.factors))].sort((a,b)=>a<b?-1:a>b?1:0);
  for(const p of factors){
    const tr=make("tr"); rowLabel(tr,"Voice "+p,"",p);
    for(const row of rows){
      const hit=row.factors.includes(p);
      const collision=hit && row.factors[0]!==p;
      const before=row.n<p*p;
      const chip=cell(tr,row,"td","axis-cell "+(hit?(collision?"collision":"fresh"):(before?"empty before-square":"empty stream-idle"))+(row.n===p*p?" square":""),
        {label:"Voice "+p+(hit?(collision?" also strikes ":" strikes "):" does not strike ")+fmt(row.n)});
      chip.setAttribute("style","--axis-color:"+axisColor(p));
      if(hit)chip.append(make("span","mark",String(p)));
    }
    body.append(tr);
  }
  const opening=make("tr");rowLabel(opening,"Chime","open-label");
  for(const row of rows){
    const prime=row.kind==="prime",unknown=row.kind==="candidate";
    cell(opening,row,"td","open-cell "+(prime?"is-prime":unknown?"unknown":"covered"),
      {text:prime?"♪":unknown?"?":"·",label:prime?"Prime chime at "+fmt(row.n):unknown?"Unproved at "+fmt(row.n):"No prime chime at "+fmt(row.n)});
  }
  body.append(opening);table.replaceChildren(thead,body);
  return index=>{
    for(const [offset,cells] of tracks){
      const active=offset===index;
      for(const chip of cells)chip.classList.toggle("selected-column",active);
      if(active)cells[0].setAttribute("aria-current","step");else cells[0].removeAttribute("aria-current");
    }
  };
}
let highlightFlute;
function drawStrip(i) {
  const rows=result.rows, strip=el("walk-strip");
  const from=Math.max(0,Math.min(rows.length-7,i-3));
  if(from!==stripStart){
    stripStart=from;
    highlightFlute=renderFlute(strip,rows.slice(from,from+7),offset=>{
      stop(true);inspect(offset);strip.querySelector('[data-offset="'+offset+'"]')?.focus();
    });
  }
  highlightFlute(i);
  el("prev-step").disabled=!i;el("next-step").disabled=i===rows.length-1;
  const row=rows[i];
  const evidence=row.kind==="prime"?"proven prime":row.kind==="candidate"?"unproved candidate":row.kind==="composite"?"composite":"neither prime nor composite";
  el("walk-count").textContent="Offset +"+fmt(i)+" of "+fmt(rows.length-1)+" · "+fmt(row.n)+" · "+evidence;
}
function inspect(i){
  selected=i;
  const row=result.rows[i];
  el("offset").value=String(i);el("offset-value").textContent=fmt(i);
  el("inspect-number").textContent=fmt(row.n);
  let message;
  if(row.kind==="prime") message="Proven prime. This position sounds a chime.";
  else if(row.kind==="neither") message="Neither prime nor composite.";
  else if(row.kind==="candidate") message="Primality unknown. This candidate passed the available checks but has not been proved.";
  else if(row.factors.length) message="Composite. Known small prime voices: "+row.factors.join(", ")+". Other factors may exist.";
  else message="Composite, ruled out by Miller–Rabin base "+row.witness+". No prime factor up to 97 strikes here; the higher voices aren’t known.";
  el("inspect-status").textContent=message;
  el("chord").disabled=!row.factors.length;
  drawStrip(i);
  for(const button of el("notes").children) button.classList.toggle("active",Number(button.dataset.offset)===i);
}
function render(start,width){
  stop(); result=scan(start,width,cert); passage={start,width}; stripStart=-1;
  finishRender(start,width);
}
function finishRender(start,width){
  const {notes,pending}=result;
  const fromPreset=start>=DEEP&&start+BigInt(width)<=DEEP+DEEP_WIDTH;
  const label=pending.length?"Partially verified. Playback stops at the first unproved position.":fromPreset?"Fully verified with PARI/GP certificates and browser checks.":"Fully verified.";
  el("summary").textContent=notes.length+" proven prime"+(notes.length===1?"":"s")+" in "+fmt(width)+" positions starting at "+fmt(start)+". "+label;
  el("audio-status").textContent="";
  const grid=el("notes");grid.replaceChildren();
  for(const note of notes){
    const b=document.createElement("button");b.type="button";b.dataset.offset=note.i;
    const name=document.createElement("strong");name.textContent=fmt(note.n);
    const info=document.createElement("span");
    let gapLabel;
    if(note===notes[0]){
      gapLabel=pending.length && pending[0].i<note.i
        ?"First proven prime in this passage":"First prime in this passage";
    }else{
      gapLabel=note.gap===null?"Gap not verified: unproved beat between":"Gap "+fmt(note.gap)+" from previous prime";
    }
    info.textContent="Offset +"+fmt(note.i)+" · "+gapLabel;
    b.append(name,info);b.addEventListener("click",()=>{stop();inspect(note.i);});grid.append(b);
  }
  el("candidates").hidden=!pending.length;el("candidates").open=false;
  el("candidate-heading").textContent=pending.length+" probable prime"+(pending.length===1?"":"s")+" not yet proved";
  const list=el("candidate-list");list.replaceChildren();
  for(const row of pending){const li=document.createElement("li");li.textContent=fmt(row.n)+" (offset +"+fmt(row.i)+")";list.append(li);}
  el("offset").max=String(width-1);inspect(0);
  idle();
}
function submit(updateUrl=true){
  el("error").textContent="";
  try{
    const position=el("start").value.trim(), width=Number(el("width").value);
    if(!widths.includes(width)) throw new Error("Choose a passage length.");
    render(parsePosition(position),width);
    if(updateUrl){
      const url=new URL(window.location.href);
      url.searchParams.set("start",position);url.searchParams.set("width",width);
      history.replaceState(null,"",url);
    }
  }catch(e){el("error").textContent=e.message;}
}
el("form").addEventListener("submit",e=>{e.preventDefault();submit();});
document.querySelectorAll("[data-preset]").forEach(b=>b.addEventListener("click",()=>{
  const [p,w]=b.dataset.preset.split(",");el("start").value=p;el("width").value=w;submit();
}));
el("export").addEventListener("click",()=>{
  if(!passage)return;
  const {start,width}=passage;
  downloadPrimeText("drop-the-needle-"+start+".txt",[
    "# Verified primes from "+start+" through "+(start+BigInt(width-1)),
    "# "+result.pending.length+" unproved candidates omitted.",
    ...result.notes.map(note=>String(note.n))
  ]);
});
el("offset").addEventListener("input",e=>{stop();inspect(Number(e.target.value));});
el("prev-step").addEventListener("click",()=>{stop();inspect(Math.max(0,selected-1));});
el("next-step").addEventListener("click",()=>{stop();inspect(Math.min(result.rows.length-1,selected+1));});
async function playPassage(flute){
  stop();
  const id=run, rows=result.rows;
  const blocked=rows.findIndex(row=>row.kind==="candidate");
  const verified=blocked===-1?rows.length:blocked;
  const voices=flute && rows.length<=256;
  const step=flute?(rows.length<=64?.16:voices?.085:.035):Math.min(.35,9/(rows.length-1));
  el("walk").disabled=true;el("play").disabled=true;el("stop").disabled=false;
  inspect(0);
  let audible=true;
  try{await ready();}catch{audible=false;}
  if(id!==run)return;
  const lead=audible?.08:0;
  const begin=performance.now()+lead*1000;
  if(audible){
    const time=audio.currentTime+lead;
    const volume=.16/Math.max(1,Math.sqrt(result.notes.length/45));
    let noteNumber=0;
    for(let i=0;i<verified;i++){
      const row=rows[i], beat=time+i*step;
      if(row.kind==="prime"){
        const hz=flute?659.25:[523.25,659.25,783.99][noteNumber++%3];
        const length=flute?.22:Math.min(.27,Math.max(.09,step*1.2));
        // Leave a clean boundary for the ocean cue.
        ring(hz,beat,flute?.18:volume,blocked!==-1?Math.min(length,(blocked-i)*step*.96):length);
      }else if(voices && row.factors.length){
        for(const p of row.factors)ring(164.81*2**(VOICES.indexOf(p)/12),beat,.045/Math.sqrt(row.factors.length),step*.85);
      }
    }
    if(blocked!==-1)ocean(time+blocked*step);
  }
  el("audio-status").textContent=!audible?"Walking visually; audio is unavailable.":voices?"Playing the flute. Composites may sound incomplete chords.":"Playing prime chimes only.";
  const advance=now=>{
    if(id!==run)return;
    const elapsed=(now-begin)/1000;
    if(blocked!==-1 && elapsed>=blocked*step){
      inspect(blocked);
      el("audio-status").textContent="Primality unknown at "+fmt(rows[blocked].n)+" (offset +"+fmt(blocked)+"). Playback paused here.";
      // Leave Stop available so the listener can silence the wave.
      idle();el("stop").disabled=!audible;
      return;
    }
    const pos=Math.min(blocked===-1?rows.length-1:Math.max(0,blocked-1),Math.max(0,Math.floor(elapsed/step)));
    if(pos!==selected)inspect(pos);
    if(elapsed<rows.length*step+.27)frame=requestAnimationFrame(advance);
    else{idle();el("audio-status").textContent="Passage finished.";}
  };
  frame=requestAnimationFrame(advance);
}
el("walk").addEventListener("click",()=>playPassage(true));
el("play").addEventListener("click",()=>playPassage(false));
el("stop").addEventListener("click",()=>stop(true));
async function playChord(factors,status,example=false){
  if(!factors.length)return;
  stop(el("walk").disabled); const id=run;
  try{
    await ready();if(id!==run)return;
    const begin=audio.currentTime+.05;
    for(const p of factors)ring(196*2**(VOICES.indexOf(p)/12),begin,.18/Math.sqrt(factors.length),.5);
    status.textContent=example?"Beat 12: voices 2 and 3 together.":"Sounding the known small factors: "+factors.join(", ")+".";
  }catch(e){if(id===run)status.textContent=e.message;}
}
el("chord").addEventListener("click",()=>playChord(result.rows[selected].factors,el("audio-status")));
const example=scan(8n,8);
renderFlute(el("example-grid"),example.rows)(4);
el("hear-example").addEventListener("click",()=>playChord(example.rows[4].factors,el("example-status"),true));
const url=new URL(window.location.href);
const fromUrl=url.searchParams.get("start");
if(fromUrl)el("start").value=fromUrl;
if(widths.includes(Number(url.searchParams.get("width"))))el("width").value=url.searchParams.get("width");
submit(false);
})();
