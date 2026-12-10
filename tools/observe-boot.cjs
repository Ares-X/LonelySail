'use strict';
const assert=require('node:assert/strict');

// An init script: every state the boot line and bar go through, for the run to check once the sea is ready.
function observeBoot() {
  const log=window.bootLog=[];
  new MutationObserver(()=>{
    const line=document.getElementById('boot-status'), bar=document.getElementById('boot-progress');
    if (!line || !bar || document.documentElement.dataset.boot==='error') return;
    log.push([line.textContent.trim(), bar.hasAttribute('value') ? bar.value/bar.max : null]);
  }).observe(document,{subtree:true,childList:true,characterData:true,attributes:true});
}

// The bar never goes back, every state says what is being done, and a full bar is where the start ends.
async function assertBootProgress(page) {
  const log=await page.evaluate(()=>window.bootLog);
  assert.ok(log.every(([line])=>line),'Every boot state has a line');
  const values=log.map(([,value])=>value).filter(value=>value!==null);
  assert.deepEqual(values,values.toSorted((a,b)=>a-b),'The boot bar never goes back');
  assert.equal(values.at(-1),1);
}

module.exports={observeBoot,assertBootProgress};
