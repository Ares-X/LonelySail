import { currentAt } from '../world/currents.js';
import { DEPARTURE, Globe } from '../world/geography.js';
import { Islands } from '../world/coastlines.js';
import { ihash } from '../core/noise.js';
import { clamp, smooth, TAU } from '../core/math.js';

// Feathered arrows set the way of the stream, engraved between the waves. They stand on one lattice around the globe
// that halves its spacing as the chart opens out, so an arrow never moves: finer ones only come up between the others.
const marks=new Map();
const slack=.12, turnBase=700;
function markAt(level,column,row) {
  const key=level+':'+column+':'+row;
  if(marks.has(key))return marks.get(key);
  const pitch=Globe.width/2**level;
  const x=Globe.xNear((column+.36*(ihash(column,row,level)-.5))*pitch,0);
  const z=Globe.zMin+(row+.36*(ihash(row,column,level+31)-.5))*pitch;
  let mark=null;
  if(z<Globe.zMax && Islands.chartDepth(x,z)<-4) {
    const [vx,vz]=currentAt(x,z), rate=Math.hypot(vx,vz);
    if(rate>slack) {
      const [ax,az]=currentAt(x+turnBase*vx/rate,z+turnBase*vz/rate);
      // Paper runs east and south; the world's axes run west and north.
      const angle=Math.atan2(-vz,-vx), bend=Math.atan2(-az,-ax)-angle;
      mark={x,z,rate,angle,bend:Math.hypot(ax,az)>.05 ? Math.atan2(Math.sin(bend),Math.cos(bend))/turnBase : 0,hand:ihash(column,row,level+57)};
    }
  }
  marks.set(key,mark);
  return mark;
}
function arrow(c,{rate,angle,bend,hand},scale) {
  const length=15+30*clamp(rate/.88,0,1), turn=clamp(bend*length/scale,-1.1,1.1);
  const at=(u,side=0)=>{
    // The stroke wavers a little, as a pen does over running water.
    const a=angle+turn*(u-.5), s=(u-.5)*length, sway=side+1.1*Math.sin(u*TAU*1.3+hand*TAU);
    const mean=angle+turn*(u-.5)*.5;
    return [s*Math.cos(mean)-sway*Math.sin(a),s*Math.sin(mean)+sway*Math.cos(a)];
  };
  const stroke=(from,to,side)=>{
    for(let i=0;i<=6;i++){const p=at(from+(to-from)*i/6,side);i?c.lineTo(...p):c.moveTo(...p);}
  };
  c.beginPath();
  stroke(0,1,0);
  const tip=at(1), way=Math.atan2(tip[1]-at(.88)[1],tip[0]-at(.88)[0]);
  for(const side of [-1,1]) {
    c.moveTo(...tip);
    c.lineTo(tip[0]-5.2*Math.cos(way+side*.46),tip[1]-5.2*Math.sin(way+side*.46));
  }
  // One feather for each half knot or so.
  const feathers=Math.min(3,Math.floor(rate/.27));
  for(let i=0;i<feathers;i++) {
    const u=.04+.13*i, [x,y]=at(u), back=angle+turn*(u-.5)+Math.PI;
    for(const side of [-1,1]) {c.moveTo(x,y);c.lineTo(x+4.6*Math.cos(back+side*.62),y+4.6*Math.sin(back+side*.62));}
  }
  c.strokeStyle='#efdcb0b8';c.lineWidth=3.4;c.stroke();
  c.strokeStyle='#4b2a15d9';c.lineWidth=1.05;c.stroke();
}
export function drawCurrents(c,{w,cx,cz,scale,h,l,r,t,b},survey) {
  const exact=Math.log2(Globe.width*scale/76), fine=Math.max(2,Math.ceil(exact));
  c.save();c.lineCap=c.lineJoin='round';
  for(let level=2;level<=fine;level++) {
    const alpha=level<fine ? 1 : smooth(.25,.9,exact-(fine-1));
    if(alpha<=0)continue;
    const pitch=Globe.width/2**level, half=40/scale, left=cx+(w/2-l)/scale+half, right=cx-(r-w/2)/scale-half;
    const south=cz-(b-h/2)/scale-half, north=cz+(h/2-t)/scale+half;
    c.globalAlpha=alpha;
    for(let row=Math.max(0,Math.floor((south-Globe.zMin)/pitch));row<=(north-Globe.zMin)/pitch;row++)
      for(let place=Math.floor(right/pitch);place<=left/pitch;place++) {
        // A finer lattice leaves out the squares a coarser one has already marked.
        const column=(place%2**level+2**level)%2**level;
        if(level>2 && column%2===0 && row%2===0)continue;
        const mark=markAt(level,column,row);
        if(!mark || (survey && !surveyed(mark,survey)))continue;
        const x=w/2-(place*pitch+Globe.dx(mark.x-place*pitch)-cx)*scale, y=h/2-(mark.z-cz)*scale;
        if(x<l-30 || x>r+30 || y<t-30 || y>b+30)continue;
        c.save();c.translate(x,y);arrow(c,mark,scale);c.restore();
      }
  }
  c.restore();
}
// Only water the skipper has sailed has its stream drawn in.
function surveyed({x,z},{columns,rows,has}) {
  const column=Math.floor((.5-Globe.dx(x-DEPARTURE.x)/Globe.width)*columns), row=Math.floor((Globe.zMax-z)/Globe.zSpan*rows);
  return has(Math.min(rows-1,row)*columns+(column%columns+columns)%columns);
}
