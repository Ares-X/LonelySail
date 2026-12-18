'use strict';
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const pins=Object.freeze({
  "src/dev/scenario-controls.js": [
    null,
    "de00769c082fbbcdd8a84a0fc298d03f4e6eb933"
  ],
  "src/dev/scenario-store.js": [
    null,
    "fb858ea1dcac65fba36509f22011c32e111c3195"
  ],
  "src/dev/scenario-weather-runtime.js": [
    null,
    "2ac90ad23defc3af8169e1e932b20392db6c0914"
  ],
  "src/world/weather.js": [
    "ac0ee8581531cbde6fbb145c379d427024532974",
    "9a1cda171ed14c2e8ac72bd2412a8234db07d40f"
  ],
  "src/startup/frame-loop.js": [
    "83cd88576f0db8e15f02494f07230b22899cc534",
    "7eeed5347b94225b9864ac8950ffd00cf692160c"
  ]
});
const blob=value=>crypto.createHash('sha1').update('blob '+value.length+'\0').update(value).digest('hex');
function installPrivateScenario(copy,manifest){
  if(Object.keys(manifest).length!==Object.keys(pins).length)throw Error('Wrong private scenario leaf count');
  const staged=[];
  for(const [name,[pre,post]] of Object.entries(pins)){
    const target=path.join(copy,name), source=Buffer.from(manifest[name]??'','utf8');
    const actual=fs.existsSync(target)?blob(fs.readFileSync(target)):null;
    if(actual!==pre || blob(source)!==post)throw Error('Private scenario source pin mismatch: '+name);
    staged.push({target,source,pre});
  }
  for(const {target,source,pre} of staged){
    fs.mkdirSync(path.dirname(target),{recursive:true});
    fs.writeFileSync(target,source,{flag:pre===null?'wx':'w'});
  }
}
module.exports={installPrivateScenario,pins,blob};
