// Standing grass, low scrub and loose stones for the ground within a short walk of the eye.
// Farther off the ground scan carries them. Metres in the island's own frame.
import { TAU, mix3, mulberry32, norm3, smooth } from '../core/math.js';
import { coastMaterial } from '../shaders/vessels.js';
import { ihash, vnJ } from '../core/noise.js';

const TURF_CELL=36, TURF_REACH=118;
const spacing=1.2;

// Near the eye a clump has many thin blades. Farther off half as many, twice as wide, cover the same ground.
function tussock(B,seed,x,y,z,height,shade,wind,near){
  const r=mulberry32(seed), first=B.count, blades=near?13:5, girth=near?.42:1.5;
  for(let k=0;k<blades;k++){
    const a=(k+r())*TAU*.618,dx=Math.cos(a),dz=Math.sin(a),h=height*(.5+.65*r());
    const lean=h*(.18+.62*r()),half=girth*(.008+.014*h),spread=.03+.11*r();
    const root=[x+spread*dx,y-.04,z+spread*dz];
    const bend=[root[0]+.34*lean*dx+.10*wind[0]*h,y+.6*h,root[2]+.34*lean*dz+.10*wind[1]*h];
    const tip=[root[0]+lean*dx+.32*wind[0]*h,y+h*(.8+.2*r()),root[2]+lean*dz+.32*wind[1]*h];
    const left=[bend[0]-dz*half,bend[1],bend[2]+dx*half],right=[bend[0]+dz*half,bend[1],bend[2]-dx*half];
    const dry=Math.min(1,shade*(.55+.7*r()));
    const low=mix3([.030,.040,.017],[.085,.078,.038],dry),high=mix3([.092,.118,.045],[.235,.21,.108],dry);
    const mid=mix3(low,high,.55),n=norm3([.35*dx,1,.35*dz]);
    B.tri(root,right,left,[low,mid,mid],coastMaterial.grassBlade,[n,n,n]);
    B.tri(left,right,tip,[mid,mid,high],coastMaterial.grassBlade,[n,n,n]);
  }
  B.rooted(first,y,0);
}

/** heightAt(x,z) is the surveyed ground; keep(x,z) is false on paths and tended ground. */
function* addShoreTurf(B,{cx,cz,seed,heightAt,keep,wind,arid,near},addShrub,addStone){
  const r=mulberry32(seed^Math.imul(ihash(cx,cz,seed)*0x7fffffff,1)), blow=[Math.cos(wind),Math.sin(wind)];
  const rows=Math.round(TURF_CELL/spacing);
  for(let i=0;i<rows;i++){
    yield;
    for(let j=0;j<rows;j++){
      const x=cx*TURF_CELL+(i+r())*spacing,z=cz*TURF_CELL+(j+r())*spacing,pick=r(),y=heightAt(x,z);
      if(y<.35 || y>46)continue;
      const patch=.62*vnJ(x*.085,z*.085,seed+3)+.38*vnJ(x*.29,z*.29,seed+9);
      // The foredune starts above the reach of storms, with straw-coloured clumps standing apart in the sand.
      const crest=smooth(1.15,2.7,y+1.3*(patch-.5)), inland=smooth(2.4,6.5,y);
      if(y<1.9 && pick>1.012-.05*patch){if(keep(x,z))addStone(r,x,y,z,.09+.30*r()*r());continue;}
      const cover=crest*(.12+.5*smooth(.32,.6,patch)+.62*inland)*(arid?.55:1);
      if(pick>cover || !keep(x,z))continue;
      const grade=Math.hypot(heightAt(x+.8,z)-y,heightAt(x,z+.8)-y)/.8;
      if(grade>.62)continue;
      if(inland>.4 && pick<.02*(1+2*patch)){addShrub(r,x,y,z,(.5+.8*r()));continue;}
      const tall=(.25+.27*(1-inland)+.26*r())*(.62+.62*patch);
      tussock(B,Math.floor(r()*4294967296),x,y,z,tall,(arid?.45:.08)+.55*(1-inland)+.3*r(),blow,near);
    }
  }
}

export { TURF_CELL, TURF_REACH, addShoreTurf };
