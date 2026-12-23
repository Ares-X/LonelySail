// Sample the simulation's actual grounding surface in Node without booting a renderer.
import {registerHooks, createRequire} from 'node:module';

const seaRoot=new URL('../src/',import.meta.url).href;
const hostSource={
  'voyage/catalog.js':'export const isVoyagePreview=()=>false;',
  'world/sky.js':'export const Sky={sunDir:[0,1,0]};',
  'ui/dom.js':'toast',
  'render/gpu.js':'bindTexture linear makeIndex makeMesh makeTexture setU writeTexture',
  'world/landmarks.js':'addCliffFall addQuayArmour addShoreBoulder buildDagonTablet placeShoreRocks',
  'world/shore-propagation.js':'export const ShorePropagation={correction:()=>0};',
  'vessels/geometry.js':'MeshBuilder',
};
const loader=registerHooks({load(url,context,next){
  const stub=hostSource[url.slice(seaRoot.length)];
  if(stub===undefined)return next(url,context);
  const source=stub.startsWith('export ')?stub:stub.split(' ').map(key=>`export function ${key}(){throw Error('unexpected render dependency: ${key}');}`).join('\n');
  return {format:'module',source,shortCircuit:true};
}});
const require=createRequire(import.meta.url);
export const {Islands,islHeightJ,islandSightRange,ISL_CELL,outerSkerries}=loadCoasts();
function loadCoasts(){
  try { return require('../src/world/coastlines.js'); }
  finally { loader.deregister(); }
}
