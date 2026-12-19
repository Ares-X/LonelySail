import sceneLabels from '../../core/scene-identifiers.js';
import { State, beginPass, bindTexture, drawFS, endPass, fullscreen, makeTarget, makeTexture, program, setU, targetFormat, textureView } from '../gpu.js';
import { WGSL } from '../../shaders/wgsl/index.js';
import { graphicsRecoveryMode } from '../../startup/cover-state.js';
import { Foam } from '../../world/foam.js';
import { Waves } from '../../world/waves.js';

const transport=program(WGSL['foam-transport'],'foam transport');
const resolution=graphicsRecoveryMode?256:512;
const format='rgba16float';
const buffers=[0,1].map(()=>{
  const texture=makeTexture({label:sceneLabels["foam-alongside"],size:[resolution,resolution],format,target:true});
  return {texture,target:makeTarget({color:[textureView(texture)]})};
});
let front=0, last;
export const foamPipelines=()=>[[transport,targetFormat([format]),fullscreen,State.overlay]];

export function transportFoam() {
  for(const frame of Foam.pending){
    const continuous=last && last.reset===Foam.resetId && frame.time-last.time<1.5*Foam.step;
    const shift=continuous?[(frame.x-last.x)/Foam.span,(frame.z-last.z)/Foam.span]:[2,2];
    setU(transport,'uFlow',frame.flow);
    setU(transport,'uBands',frame.bands);
    setU(transport,'uSteep',frame.steepness);
    setU(transport,'uFront',[frame.breaking,frame.height]);
    // Only the first pass moves the field and advances its clock.
    for (const batch of frame.batches) {
      const advance=batch===frame.batches[0];
      setU(transport,'uShift',advance?[...shift,Foam.step,Foam.span]:[0,0,0,Foam.span]);
      setU(transport,'uPatch',[frame.x%256,frame.z%256,frame.time,batch.count]);
      setU(transport,'uLines',batch.lines);
      setU(transport,'uLoads',batch.loads);
      bindTexture(transport,'uHistory',buffers[front].texture);
      front=1-front;
      beginPass(buffers[front].target,{label:'foam transport'});
      drawFS(transport);
      endPass();
    }
    frame.reset=Foam.resetId;
    last=frame;
  }
  Foam.pending.length=0;
}
export function bindFoam(p) {
  bindTexture(p,'uFroth',buffers[front].texture);
  const active=last?.reset===Foam.resetId;
  setU(p,'uFrothArea',active?[last.x-Waves.originX,last.z-Waves.originZ,1/Foam.span,1/resolution]:[0,0,0,0]);
}
