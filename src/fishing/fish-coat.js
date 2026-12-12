import { Color } from 'three';
import { clamp,lerp,smooth } from '../core/math.js';

// Both mesh families sample countershading at a body station and the
// cosine of the cross-section angle (+1 faces the back). The returned linear colour is scratch;
// the builders write its channels immediately into their own vertex buffer.
function bands(dorsal,ventral,invertVentral=false){
  return {
    back:up=>smooth(dorsal[0],dorsal[1],up),
    belly:up=>{
      const q=smooth(ventral[0],ventral[1],up);
      return invertVentral?1-q:q;
    },
  };
}
const silverBands=bands([.03,.90],[.05,-.76]);
const sparidBands=bands([.035,.96],[-.96,-.14],true);
const rgb=['r','g','b'];

export const fishCoat={
  coastalSilver({base,backLoss,bellyLift,lineLoss,sideLine,shoulderMark}){
    // The author's colour chart is sRGB. Blend before decoding its multiplier.
    const tint=new Color();
    return (station,up)=>{
      const back=silverBands.back(up),belly=silverBands.belly(up);
      const lineHeight=sideLine
        ? lerp(sideLine.height[0],sideLine.height[1],smooth(sideLine.travel[0],sideLine.travel[1],station))
        : .065+.091*Math.sin(Math.PI*clamp((station-.14)/.72,0,1));
      const lateral=(1-smooth(.012,.061,Math.abs(up-lineHeight)))*smooth(.16,.245,station)*(1-smooth(.81,.875,station));
      const shoulder=shoulderMark
        ? shoulderMark.gain*(1-smooth(.63,1.05,Math.hypot((station-shoulderMark.station)/shoulderMark.length,
            (up-shoulderMark.height)/shoulderMark.width)))
        : 0;
      for(let k=0;k<3;k++){
        const c=clamp(base[k]-backLoss[k]*back+bellyLift[k]*belly-lineLoss[k]*lateral-shoulder,0,1);
        tint[rgb[k]]=c<=.04045?c/12.92:((c+.055)/1.055)**2.4;
      }
      return tint;
    };
  },

  sparid(dark,flank,belly){
    // These authored palette colours are already linear.
    const tint=new Color();
    return (station,up)=>{
      const shoulder=smooth(.11,.30,station)*(1-smooth(.31,.44,station))*smooth(-.12,.30,up);
      return tint.copy(flank).lerp(belly,sparidBands.belly(up))
        .lerp(dark,lerp(sparidBands.back(up),1,.15*shoulder));
    };
  },
};
