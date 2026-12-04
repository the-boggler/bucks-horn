"use strict";
(() => {
const el = id => document.getElementById("needle-"+id);
const widths = [64,256,1024,2048];
const cert = new Set(globalThis.needleCertifiedOffsets.map(i=>(DEEP+BigInt(i)).toString()));
const fmt = n => n.toLocaleString("en-US");
let result, selected=0, audio, run=0, timers=[], oscillators=[];
function stop(show=false){
  run++; timers.forEach(clearTimeout); timers=[];
  oscillators.forEach(o=>{try{o.stop();}catch{}});oscillators=[];
  el("play").disabled=!result?.notes.length; el("stop").disabled=true;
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
  g.gain.exponentialRampToValueAtTime(volume,when+.018);
  g.gain.exponentialRampToValueAtTime(.0001,when+length);
  o.connect(g).connect(audio.destination);oscillators.push(o);
  o.onended=()=>{o.disconnect();g.disconnect();};
  o.start(when);o.stop(when+length+.02);
}
function inspect(i){
  selected=i;
  const row=result.rows[i];
  el("offset").value=String(i);el("offset-value").textContent=fmt(i);
  el("inspect-number").textContent=fmt(row.n);
  let message;
  if(row.kind==="prime") message="Proven prime. This position sounds a chime.";
  else if(row.kind==="neither") message="Neither prime nor composite.";
  else if(row.kind==="candidate") message="Probable prime, not proved. No chime is assigned.";
  else if(row.factors.length) message="Composite. Known small prime voices: "+row.factors.join(", ")+". Other factors may exist.";
  else message="Composite, ruled out by Miller–Rabin base "+row.witness+". No prime factor up to 97 strikes here; the higher voices aren’t known.";
  el("inspect-status").textContent=message;
  el("chord").disabled=!row.factors.length;
  for(const button of el("notes").children) button.classList.toggle("active",Number(button.dataset.offset)===i);
}
function render(start,width){
  stop(); result=scan(start,width,cert);
  finishRender(start,width);
}
function finishRender(start,width){
  const {notes,pending}=result;
  const fromPreset=start>=DEEP&&start+BigInt(width)<=DEEP+DEEP_WIDTH;
  const label=pending.length?"Partially verified; only proven primes will sound.":fromPreset?"Fully verified with PARI/GP certificates and browser checks.":"Fully verified.";
  el("summary").textContent=notes.length+" proven prime"+(notes.length===1?"":"s")+" in "+fmt(width)+" positions starting at "+fmt(start)+". "+label;
  el("audio-status").textContent="";
  const grid=el("notes");grid.replaceChildren();
  for(const note of notes){
    const b=document.createElement("button");b.type="button";b.dataset.offset=note.i;
    const name=document.createElement("strong");name.textContent=fmt(note.n);
    const info=document.createElement("span");
    info.textContent="Offset +"+fmt(note.i)+(note.gap===null?" · no confirmed gap shown":" · gap "+fmt(note.gap));
    b.append(name,info);b.addEventListener("click",()=>inspect(note.i));grid.append(b);
  }
  el("candidates").hidden=!pending.length;el("candidates").open=false;
  el("candidate-heading").textContent=pending.length+" probable prime"+(pending.length===1?"":"s")+" not yet proved";
  const list=el("candidate-list");list.replaceChildren();
  for(const row of pending){const li=document.createElement("li");li.textContent=fmt(row.n)+" (offset +"+fmt(row.i)+")";list.append(li);}
  el("offset").max=String(width-1);inspect(notes[0]?.i??0);
  el("play").disabled=!notes.length;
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
el("offset").addEventListener("input",e=>inspect(Number(e.target.value)));
el("stop").addEventListener("click",()=>stop(true));
el("play").addEventListener("click",async()=>{
  stop();const id=run;const notes=result.notes;
  if(!notes.length)return;
  el("play").disabled=true;el("stop").disabled=false;
  try{
    await ready(); if(id!==run) return;
    const first=notes[0].i, span=notes.at(-1).i-first;
    const unit=span?Math.min(.35,9/span):.35, start=audio.currentTime+.08;
    el("audio-status").textContent=result.pending.length?"Playing proven primes only. An interval may contain unproved candidates.":"Playing proven primes. Chime intervals are proportional to the gaps.";
    const volume=.16/Math.max(1,Math.sqrt(notes.length/45));
    for (const [k,note] of notes.entries()){
      const t=(note.i-first)*unit;
      ring([523.25,659.25,783.99][k%3],start+t,volume,Math.min(.27,Math.max(.09,unit*1.2)));
      timers.push(setTimeout(()=>{if(run===id)inspect(note.i);},(t+.08)*1000));
    }
    timers.push(setTimeout(()=>{if(run===id){stop();el("audio-status").textContent="Passage finished."; }},(span*unit+.46)*1000));
  }catch(e){if(id===run){stop();el("audio-status").textContent=e.message;}}
});
el("chord").addEventListener("click",async()=>{
  const factors=result.rows[selected].factors;
  if(!factors.length)return;
  stop(); const id=run;
  try {
    await ready();if(id!==run)return;
    const begin=audio.currentTime+.05;
    for(const p of factors)ring(196*2**(VOICES.indexOf(p)/12),begin,.18/Math.sqrt(factors.length),.5);
    el("audio-status").textContent="Sounding the known small factors: "+factors.join(", ")+".";
  }catch(e){if(id===run)el("audio-status").textContent=e.message;}
});
const url=new URL(window.location.href);
const fromUrl=url.searchParams.get("start");
if(fromUrl)el("start").value=fromUrl;
if(widths.includes(Number(url.searchParams.get("width"))))el("width").value=url.searchParams.get("width");
submit(false);
})();
