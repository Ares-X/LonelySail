'use strict';

const fs=require('node:fs');
const {isAbsolute}=require('node:path');
const {parseArgs}=require('node:util');
const {pathToFileURL}=require('node:url');
const {renderBuild}=require('./build-game.cjs');
const {values}=parseArgs({options:{out:{type:'string'},'native-only':{type:'boolean'}},strict:true});
if(!values.out || !isAbsolute(values.out)||!values.out.endsWith('.html')){
  throw Error('Use --out=/absolute/path/to/a-new.html');
}
let html=renderBuild(false,{diagnostics:true}).get('lonelysail.html');
if(!values['native-only']){
  const marker='<script type="application/json" id="voyage-glsl">';
  if(html.split(marker).length!==2)throw Error('Offline diagnostics shell entry moved');
  html=html.replace(marker,'<meta id="cape-diagnostic-art" content="procedural-r2">\n'+marker);
}
fs.writeFileSync(values.out,html,{flag:'wx'});
for(const mode of ['3d','2d']){
  const url=pathToFileURL(values.out);
  url.search='practice=cape-shore&scene=09&seed=154&harbourInterior='+mode;
  console.log(mode+' '+url.href);
}
