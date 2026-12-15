import { Color } from 'three';
import { clamp,lerp,smooth } from '../core/math.js';

// Mesh families sample countershading at a body station and the cosine of the
// cross-section angle (+1 faces the back). Use the scratch colour immediately.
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
const ribbonBands=bands([.21,.79],[-.91,-.13]);
const rgb=['r','g','b'];

export const fishCoat={
  coastalSilver({base,backLoss,bellyLift,lineLoss,sideLine,shoulderMark},lineFootprint=.061){
    // The author's colour chart is sRGB. Blend before decoding its multiplier.
    const tint=new Color();
    const [lineStart,lineFull,lineFade,lineEnd]=sideLine?.span??[.16,.245,.81,.875];
    return (station,up)=>{
      const back=silverBands.back(up),belly=silverBands.belly(up);
      const lineHeight=sideLine
        ? lerp(sideLine.height[0],sideLine.height[1],smooth(sideLine.travel[0],sideLine.travel[1],station))
        : .065+.091*Math.sin(Math.PI*clamp((station-.14)/.72,0,1));
      const lateral=(1-smooth(.012,lineFootprint,Math.abs(up-lineHeight)))*smooth(lineStart,lineFull,station)*(1-smooth(lineFade,lineEnd,station));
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

  rayedMembrane(ribs,film,near){
    const pale=new Color(film),tint=new Color();
    return (along,out)=>{
      const edge=smooth(.04,.22,along)*(1-smooth(.78,.97,along));
      const panel=smooth(.08,.42,out)*(1-.28*smooth(.84,1,out));
      // Fade ray detail out on coarse fins rather than undersampling stripes.
      const rays=near?.10*Math.cos(5*Math.PI*along)**6*panel:0;
      return tint.copy(ribs).lerp(pale,edge*panel*(.62-rays));
    };
  },

  triglidFan({root,web,lower}){
    const base=new Color(root),membrane=new Color(web),rays=new Color(lower),tint=new Color();
    return (along,out)=>{
      const pale=smooth(.72,.93,along)*smooth(.19,.67,out);
      return tint.copy(base).lerp(membrane,.73*out).lerp(rays,.62*pale);
    };
  },

  stationFlankBands({span:[start,full,fade,end],stripes,dorsal}){
    const pigments=stripes.map(([up,colour,gain])=>[up,new Color(colour),gain]);
    const dorsalTint=dorsal?new Color(dorsal.colour):null;
    const tint=new Color();
    return (station,height,base)=>{
      tint.fromArray(base);
      const coverage=smooth(start,full,station)*(1-smooth(fade,end,station));
      for(const [up,colour,gain] of pigments)
        tint.lerp(colour,coverage*gain*(1-smooth(.06,.15,Math.abs(height-up))));
      if(dorsalTint){
        const [[tailZ,tailHeight],[frontZ,frontHeight]]=dorsal.edge;
        const [lower,upper]=dorsal.softness;
        const boundary=lerp(tailHeight,frontHeight,smooth(tailZ,frontZ,station));
        tint.lerp(dorsalTint,coverage*dorsal.gain*smooth(boundary-lower,boundary+upper,height));
      }
      return tint.toArray(base);
    };
  },

  sparid(dark,flank,belly){
    // Stock supplies linear triples; the authored model supplies linear Colors.
    [dark,flank,belly]=[dark,flank,belly].map(p=>Array.isArray(p)?new Color().fromArray(p):p);
    const tint=new Color();
    return (station,up)=>{
      const shoulder=smooth(.11,.30,station)*(1-smooth(.31,.44,station))*smooth(-.12,.30,up);
      return tint.copy(flank).lerp(belly,sparidBands.belly(up))
        .lerp(dark,lerp(sparidBands.back(up),1,.15*shoulder));
    };
  },

  ribbon({pearl,exposed,back,sheen}){
    const tint=new Color(),core=new Color(pearl),ventral=new Color(exposed);
    const dorsal=new Color(back),flank=new Color(sheen);
    return (station,up,side)=>{
      tint.copy(core).lerp(ventral,.75*ribbonBands.belly(up)).lerp(dorsal,.78*ribbonBands.back(up));
      // Broad longitudinal sheen and a lateral line, not an overlapping scale pattern.
      const roll=up+.12+.035*Math.sin(5.6*station);
      const coat=side*side*(1-smooth(.022,.193,Math.abs(roll)));
      tint.lerp(flank,.28*coat*smooth(.07,.20,station)*(1-.58*smooth(.75,.99,station)));
      const line=lerp(.49,-.70,smooth(.14,.272,station));
      tint.multiplyScalar(1-.16*side*(1-smooth(.022,.093,Math.abs(up-line)))*smooth(.126,.145,station)*(1-smooth(.92,.99,station)));
      const gill=.154-.028*smooth(.14,-.79,up);
      return tint.multiplyScalar(1-.31*side*(1-smooth(.0013,.0043,Math.abs(station-gill)))*smooth(-.9,-.62,up)*(1-smooth(.55,.80,up)));
    };
  },
};
