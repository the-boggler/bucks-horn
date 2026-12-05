'use strict';
importScripts('./needle-math.js?v=exact12','./hunt-proof.js');
self.onmessage=({data})=>{
  try{self.postMessage({certificate:huntProof.generate(data,classify)});}
  catch{self.postMessage({certificate:null});}
};
