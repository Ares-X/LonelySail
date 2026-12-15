import {ease} from '../amos/film/timeline.js';

// Author coefficients for Tess's own model, interpreted by the in-repo
// Actor sculpt. These are facial channels, not story events or audio cues.
export const tessAffects=Object.freeze({
 observe:Object.freeze({gaze:1.90,gazeY:-1.12,alert:.74,lower:.24,press:.39,slant:.12,lids:.034}),
 hesitate:Object.freeze({gaze:-3.20,gazeY:2.11,alert:.14,lower:.71,press:.80,slant:.83,lids:.24}),
 decide:Object.freeze({gaze:.18,gazeY:.18,alert:.28,lower:.51,press:.98,slant:-1.08,lids:.138}),
});
const names=Object.keys(tessAffects);
const scalar=(v)=>typeof v==='number'&&Number.isFinite(v)&&v>=0&&v<=1;

export function mixTessFace(base,weights,blinkOverride){
 if(blinkOverride!==undefined&&!scalar(blinkOverride))throw Error('Blink is in [0,1]');
 if(!weights)return blinkOverride===undefined?base:{...base,blink:blinkOverride};
 for(const [name,value] of Object.entries(weights))
  if(!Object.hasOwn(tessAffects,name)||!scalar(value))throw Error('Invalid Tess affect '+name);
 const total=names.reduce((n,k)=>n+(weights[k]||0),0);
 if(!total)return blinkOverride===undefined?base:{...base,blink:blinkOverride};
 const remaining=1-Math.min(total,1),scale=1/Math.max(total,1);
 const blend=(key,start)=>names.reduce((v,k)=>v+tessAffects[k][key]*(weights[k]||0)*scale,start*remaining);
 const next={...base,face:{...base.face}};
 for(const key of ['gaze','gazeY'])next[key]=blend(key,base[key]);
 for(const key of ['alert','lower','press','slant'])next.face[key]=blend(key,base.face[key]);
 next.blink=blinkOverride??(base.blink+(1-base.blink)*blend('lids',0));
 return next;
}

// Cues use caller-owned time and support overlap, hold and repeated
// scrubbing. They intentionally never read the stamp clock or guardSample.
export function tessFaceWeights(seconds,cues){
 if(!Number.isFinite(seconds))throw Error('Tess face cues require a finite clock');
 const out={};
 for(const cue of cues){
  const {name,at,attack,hold,release,weight=1}=cue;
  if(!Object.hasOwn(tessAffects,name)||!scalar(weight)||![at,attack,hold,release].every(Number.isFinite)||attack<=0||release<=0||hold<0)
   throw Error('Invalid Tess face cue');
  const peak=at+attack, leave=peak+hold;
  const envelope=ease(seconds,at,peak)*(1-ease(seconds,leave,leave+release));
  const amount=envelope*weight;
  if(amount)out[name]=Math.min(1,(out[name]||0)+amount);
 }
 return out;
}
