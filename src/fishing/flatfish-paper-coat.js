import { lerp, smooth } from '../core/math.js';

// The journal reads the mark positions from the already bundled tackle shader.
// Decode just once, when a colored flatfish plate is first requested.
function constants(source,name){
  // Top-level names and values are left intact by the current WGSL minifier.
  return new RegExp('\\bconst\\s+'+name+'\\s*=\\s*array[^;]*?\\(([^;]*)\\)\\s*;').exec(source)[1];
}
function floats(fields){
  return fields.split(',').map(s=>Math.fround(Number(s.trim().replace(/f$/,''))));
}
function decodeTables(source){
  const marks=Array.from(constants(source,'flatfishMarks').matchAll(/FlatfishMark\s*\(\s*vec2\s*\(([^)]+)\)\s*,\s*([^)]+)\)/g),
    ([,centre,params])=>[...floats(centre),...floats(params)]);
  const bins=Array.from(constants(source,'flatfishMarkRanges').matchAll(/vec2\s*\(\s*(\d+)u\s*,\s*(\d+)u\s*\)/g),
    ([,start,end])=>[Number(start),Number(end)]);
  const idx=Array.from(constants(source,'flatfishMarkIndices').matchAll(/(\d+)u\b/g),([,i])=>Number(i));
  return {marks,bins,idx};
}

// Equivalent of max(fwidth(author X),fwidth(pageU)) for the already projected
// triangle. bD/cD are differences a->b/a->c in the respective chart fields.
export function flatfishChartPixel(dx1,dy1,dx2,dy2,det,bX,cX,bU,cU){
  const width=(b,c)=>Math.abs((dy2*b-dy1*c)/det)+Math.abs((dx1*c-dx2*b)/det);
  return Math.max(width(bX,cX),width(bU,cU));
}

export function makeFlatfishPaperCoat(wgsl){
  const {marks,bins,idx}=decodeTables(wgsl);
  // Preserve the current asset's theme without blending the chart or using a texture.
  // out is a reused three-float colour; RGB is linear before the existing paper tone.
  return function sample(p,pageU,baseTone,pixel,material,out){
    const ocular=pageU<1.5,u=ocular?pageU:pageU-2,plaice=material===11;
    const m=.31*Math.sin(36*p+8*Math.sin(11*u))+.35*Math.sin(27*u+13*p)+.24*Math.sin(85*p+67*u);
    const fineFade=1-smooth(.001,.005,pixel),fleckFade=1-smooth(.005,.016,pixel);
    const fine=fineFade && Math.sin(540*p+50*u)*Math.sin(359*u+10.5*Math.sin(280*p));
    const fleck=fleckFade && Math.sin(128*p+14*Math.sin(22*u))*Math.sin(94*u+25*p);
    const tint=.57+.32*m+.07*fine*fineFade+.10*fleck*fleckFade;
    let r=.86+.064*tint,g=.81+.073*tint,b=.71+.09*tint;
    if(ocular){
      r=plaice?.386+.22*tint:.358+.19*tint;
      g=plaice?.366+.21*tint:.347+.19*tint;
      b=plaice?.25+.222*tint:.28+.173*tint;
      const [start,end]=bins[Math.min(9,Math.max(0,Math.floor(10*u)))+(plaice?0:10)];
      for(let i=start;i<end;i++){
        const [x,y,radius,weight,phase]=marks[idx[i]];
        const qx=(p-x)/radius,qy=(u-y)/radius;
        const dx=.97*qx+.15*qy,dy=.84*qy,d2=dx*dx+dy*dy;
        if(d2>=2.94)continue;
        const a=Math.atan2(qy,qx+(d2===0?.000001:0));
        const rim=1+.13*Math.sin(3*a+phase)+.10*Math.sin(5*a-2*phase);
        const soft=Math.min(.27,.5*pixel/radius),d=Math.sqrt(d2);
        const core=1-smooth(.72*rim-soft,.99*rim+soft,d);
        const halo=smooth(.69*rim,.88*rim,d)*(1-smooth(rim,1.39*rim,d));
        r=lerp(r*(1-.19*halo),plaice?.67+.202*weight:.312+.23*weight,.95*core);
        g=lerp(g*(1-.16*halo),plaice?.256+.14*weight:.283+.20*weight,.91*core);
        b=lerp(b*(1-.15*halo),plaice?.11+.069*weight:.235+.15*weight,.89*core);
      }
    }
    out[0]=((Math.max(r,0)+.055)/1.055)**2.4*.838799*baseTone;
    out[1]=((Math.max(g,0)+.055)/1.055)**2.4*.775822*baseTone;
    out[2]=((Math.max(b,0)+.055)/1.055)**2.4*.617207*baseTone;
    return out;
  };
}
