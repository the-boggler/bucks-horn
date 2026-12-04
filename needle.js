"use strict";
(() => {
const el = id => document.getElementById("needle-"+id);
const widths = [64,256,1024,2048];
const cert = new Set(globalThis.needleCertifiedOffsets.map(i=>(DEEP+BigInt(i)).toString()));
const fmt = n => n.toLocaleString("en-US");
let result, selected=0, audio, run=0, frame=0, timers=[], oscillators=[], stripStart=-1;
function stop(show=false){
  run++; cancelAnimationFrame(frame); timers.forEach(clearTimeout); timers=[];
  oscillators.forEach(o=>{try{o.stop();}catch{}});oscillators=[];
  el("play").disabled=!result?.notes.length; el("walk").disabled=!result; el("stop").disabled=true;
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
function drawStrip(i) {
  const rows=result.rows, strip=el("walk-strip");
  const from=Math.max(0,Math.min(rows.length-7,i-3));
  if(from!==stripStart){
    stripStart=from;strip.replaceChildren();
    for(const row of rows.slice(from,from+7)){
      const li=document.createElement("li"), button=document.createElement("button");
      const tag=document.createElement("strong"), evidence=document.createElement("span");
      li.className=row.kind;button.type="button";button.dataset.offset=row.i;
      tag.textContent="+"+fmt(row.i);
      evidence.textContent=row.kind==="prime"?"Prime chime":row.kind==="candidate"?"Unproved":row.factors.length?"Voices "+row.factors.join(" + "):row.kind==="composite"?"Composite witness":"Neither";
      button.setAttribute("aria-label",fmt(row.n)+": "+evidence.textContent);
      button.append(tag,evidence);button.addEventListener("click",()=>{stop();inspect(row.i);el("walk-strip").querySelector('[data-offset="'+row.i+'"]')?.focus();});
      li.append(button);strip.append(li);
    }
  }
  for(const li of strip.children){
    const b=li.firstElementChild, current=Number(b.dataset.offset)===i;
    li.classList.toggle("current",current);
    if(current)b.setAttribute("aria-current","step");else b.removeAttribute("aria-current");
  }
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
  else if(row.kind==="candidate") message="Probable prime, not proved. No chime is assigned.";
  else if(row.factors.length) message="Composite. Known small prime voices: "+row.factors.join(", ")+". Other factors may exist.";
  else message="Composite, ruled out by Miller–Rabin base "+row.witness+". No prime factor up to 97 strikes here; the higher voices aren’t known.";
  el("inspect-status").textContent=message;
  el("chord").disabled=!row.factors.length;
  drawStrip(i);
  for(const button of el("notes").children) button.classList.toggle("active",Number(button.dataset.offset)===i);
}
function render(start,width){
  stop(); result=scan(start,width,cert); stripStart=-1;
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
    b.append(name,info);b.addEventListener("click",()=>{stop();inspect(note.i);});grid.append(b);
  }
  el("candidates").hidden=!pending.length;el("candidates").open=false;
  el("candidate-heading").textContent=pending.length+" probable prime"+(pending.length===1?"":"s")+" not yet proved";
  const list=el("candidate-list");list.replaceChildren();
  for(const row of pending){const li=document.createElement("li");li.textContent=fmt(row.n)+" (offset +"+fmt(row.i)+")";list.append(li);}
  el("offset").max=String(width-1);inspect(0);
  el("play").disabled=!notes.length;el("walk").disabled=false;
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
el("offset").addEventListener("input",e=>{stop();inspect(Number(e.target.value));});
el("prev-step").addEventListener("click",()=>{stop();inspect(Math.max(0,selected-1));});
el("next-step").addEventListener("click",()=>{stop();inspect(Math.min(result.rows.length-1,selected+1));});
el("walk").addEventListener("click",async()=>{
  stop();const id=run, rows=result.rows, voices=rows.length<=256;
  el("walk").disabled=true;el("play").disabled=true;el("stop").disabled=false;
  inspect(0);
  let audible=true;
  try { await ready(); } catch { audible=false; }
  if(id!==run)return;
  const step=rows.length<=64?.16:voices?.085:.035;
  if(audible){
    const time=audio.currentTime+.08;
    for(const row of rows){
      const beat=time+row.i*step;
      if(row.kind==="prime") ring(659.25,beat,.18,.22);
      else if(voices && row.factors.length)for(const p of row.factors)ring(164.81*2**(VOICES.indexOf(p)/12),beat,.045/Math.sqrt(row.factors.length),step*.85);
    }
  }
  el("audio-status").textContent=!audible?"Walking visually; audio is unavailable.":voices?"Playing the flute. Composite chords contain only known small voices.":"Walking every position. Only proven-prime chimes sound in this long passage.";
  const begin=performance.now()+(audible?80:0);
  const advance=now=>{
    if(id!==run)return;
    const pos=Math.max(0,Math.floor((now-begin)/(step*1000)));
    if(pos!==selected)inspect(Math.min(rows.length-1,pos));
    if(now-begin<rows.length*step*1000+230)frame=requestAnimationFrame(advance);
    else{stop();el("audio-status").textContent="Passage finished.";}
  };
  frame=requestAnimationFrame(advance);
});
el("stop").addEventListener("click",()=>stop(true));
el("play").addEventListener("click",async()=>{
  stop();const id=run;const notes=result.notes;
  if(!notes.length)return;
  el("play").disabled=true;el("walk").disabled=true;el("stop").disabled=false;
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
