const assert=require("node:assert/strict");
const vm=require("node:vm");
const fs=require("node:fs");
const path=require("node:path");
class Element{
  constructor(){this.children=[];this.dataset={};this.value="";this.events={};this.classList={toggle(){}};}
  addEventListener(name,fn){this.events[name]=fn;}
  setAttribute(){} removeAttribute(){}
  append(...children){this.children.push(...children);}
  replaceChildren(...children){this.children=children;}
  get firstElementChild(){return this.children[0];}
}
function launch(start,width,withAudio=true,omitCertified=[]){
  const el={}, events=[], notes=[], wave=[], canceled=[], nextFrame=new Map();
  let ticks=0, clock=0;
  const param=()=>({value:0,setValueAtTime(){},exponentialRampToValueAtTime(){},linearRampToValueAtTime(){}});
  const node=()=>({connect(x){return x;},disconnect(){}});
  const document={
    getElementById(id){return el[id]??=new Element();},createElement(){return new Element();},
    querySelectorAll(){return [];}
  };
  class Audio{
    sampleRate=8000;currentTime=5;
    async resume(){}
    createGain(){return {...node(),gain:param()};}
    createOscillator(){
      return {...node(),frequency:param(),start(at){notes.push({at,hz:this.frequency.value});events.push(at);},stop(){}};
    }
    createBuffer(channels,len){const data=new Float32Array(len);return {getChannelData(){return data;}};}
    createBufferSource(){
      return {...node(),start(at){wave.push({at,data:this.buffer.getChannelData(0)});events.push(at);},stop(){canceled.push("wave");}};
    }
    createBiquadFilter(){return {...node(),frequency:param(),Q:param()};}
  }
  const location={href:`https://example.test/needle.html?start=${start}&width=${width}`};
  const sandbox=vm.createContext({
    document,window:{location,AudioContext:withAudio?Audio:undefined},history:{replaceState(){}},URL,
    performance:{now:()=>clock}, requestAnimationFrame(fn){nextFrame.set(++ticks,fn);return ticks;},
    cancelAnimationFrame(k){nextFrame.delete(k);}
  });
  for(const file of ["needle-math.js","needle-data.js","needle.js"]){
    if(file==="needle.js")sandbox.needleCertifiedOffsets=sandbox.needleCertifiedOffsets.filter(x=>!omitCertified.includes(x));
    vm.runInContext(fs.readFileSync(path.join(__dirname,"..",file),"utf8"),sandbox,{filename:file});
  }
  return {notes,wave,events,canceled,el,
    click(name){return el["needle-"+name].events.click();},
    at(ms){clock=ms;const current=[...nextFrame.values()];nextFrame.clear();current.forEach(fn=>fn(ms));},
    position(){return Number(el["needle-offset"].value);},
    status(){return el["needle-audio-status"].textContent;}
  };
}
(async()=>{
  const start="318665857834031151167411";
  for(const mode of ["walk","play"]){
    const app=launch(start,64);
    await app.click(mode);
    const unit=mode==="walk"?.16:9/63;
    assert.match(app.el["needle-inspect-status"].textContent,/Composite, ruled out/); // No small voice at +0.
    app.at(80+unit*1000+.01);assert.equal(app.position(),1);
    assert.doesNotMatch(app.status(),/paused/);
    app.at(80+unit*6000+.01);assert.equal(app.position(),6); // Proven prime.
    assert.ok(app.notes.some(n=>Math.abs(n.at-(5.08+6*unit))<1e-8));
    app.at(80+unit*50000+.01);assert.equal(app.position(),50);
    assert.match(app.status(),/Primality unknown at 318,665,857,834,031,151,167,461.*paused/);
    app.at(99999);assert.equal(app.position(),50);
    assert.equal(app.wave.length,1);assert.ok(app.wave[0].data[0]===0);
    assert.ok(app.wave[0].data.some(x=>Math.abs(x)>.01));
    assert.ok(Math.abs(app.wave[0].at-(5.08+50*unit))<1e-8);
    assert.ok(app.notes.every(note=>note.at<app.wave[0].at));
    app.click("stop");assert.deepEqual(app.canceled,["wave"]);
  }
  const noPrime=launch("318665857834031151167461",64);
  assert.equal(noPrime.el["needle-play"].disabled,false);
  await noPrime.click("play");noPrime.at(81);
  assert.equal(noPrime.position(),0);assert.equal(noPrime.notes.length,0);assert.equal(noPrime.wave.length,1);
  const visual=launch(start,64,false);
  await visual.click("walk");visual.at(9000);
  assert.equal(visual.position(),50);assert.match(visual.status(),/paused/);assert.equal(visual.wave.length,0);
  const extended=launch("18446744073709551550",256);
  const labels=extended.el["needle-notes"].children.map(b=>b.children[1].textContent);
  assert.equal(labels[0],"Offset +7 · First prime in this passage");
  assert.equal(labels[1],"Offset +79 · Gap 72 from previous prime");
  await extended.click("play");extended.at(10000);
  assert.equal(extended.position(),255);assert.equal(extended.wave.length,0);
  assert.equal(extended.notes.length,7);assert.equal(extended.status(),"Passage finished.");
  const certified=launch("10%5E99",2048);
  await certified.click("play");certified.at(10000);
  assert.equal(certified.position(),2047);assert.equal(certified.wave.length,0);
  assert.equal(certified.notes.length,4);assert.equal(certified.status(),"Passage finished.");
  const partial=launch("10%5E99",2048,true,[289,711]);
  const partialLabels=partial.el["needle-notes"].children.map(b=>b.children[1].textContent);
  assert.equal(partialLabels[0],"Offset +303 · First proven prime in this passage");
  assert.equal(partialLabels[1],"Offset +1,287 · Gap not verified: unproved beat between");
  const diagram=launch("110",64);
  const [headers,voiceRows]=diagram.el["needle-example-grid"].children;
  assert.equal(headers.children[0].children[5].children[0].textContent,"12");
  const voiceGrid=voiceRows.children;
  assert.equal(voiceGrid.length,3);
  assert.equal(voiceGrid[0].children[5].children[0].children[0].textContent,"2");
  assert.equal(voiceGrid[1].children[5].children[0].children[0].textContent,"3");
  assert.match(voiceGrid[1].children[5].children[0].className,/collision/);
  assert.equal(voiceGrid[2].children[4].children[0].textContent,"♪");
  assert.equal(voiceGrid[2].children[6].children[0].textContent,"♪");
  await diagram.click("hear-example");
  assert.equal(diagram.notes.length,2);
  assert.equal(diagram.notes[0].at,diagram.notes[1].at);
  assert.equal(diagram.notes[0].hz,196);
  assert.ok(diagram.notes[1].hz>diagram.notes[0].hz);
  assert.equal(diagram.position(),0);
  const buck=launch("110892423452345234",64);
  await buck.click("walk");buck.at(6400);
  assert.equal(buck.position(),39);assert.equal(buck.wave.length,0);
  assert.equal(buck.notes.filter(n=>n.hz===659.25).length,1);
  console.log("Both modes stop on unknown primality, continue through missing chords, and preserve the certified playback.");
})().catch(err=>{console.error(err);process.exitCode=1;});
