"use strict";
(() => {
const el = id => document.getElementById("needle-"+id);
const widths = [64,256,1024,2048];
const cert = new Set(globalThis.needleCertifiedOffsets.map(i=>(DEEP+BigInt(i)).toString()));
const fmt = n => n.toLocaleString("en-US");
let result, selected=0, audio, run=0, frame=0, sources=new Set(), stripStart=-1;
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
  else if(row.kind==="candidate") message="Primality unknown. This candidate passed the available checks but has not been proved.";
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
