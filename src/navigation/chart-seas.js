import { coverage } from './chart-paper.js';
import { Globe, SeaRegions } from '../world/geography.js';
import { smooth } from '../core/math.js';

// Decorative engravings have no hit area. Positions are fractions of each
// sea's radius, east and south, in open water away from the approach marks.
const scenes={
  'cloud-mirror':[.058,.29,9],
  'rose-swell':[.12,-.27,10],
  'star-tide':[.22,-.31,11],
  'flying-fish':[.43,.12,12],
  'lantern-gyre':[.32,-.29,13],
  'squall-passage':[-.32,.16,14],
  'verdant-atoll':[.32,.35,15],
  'polar-drift':[.41,.13,16],
  'south-coral':[.24,.39,17],
  'copper-current':[-.1,.35,18],
  'roaring-westerlies':[-.31,-.1,19],
  'south-polar-drift':[.32,-.16,20],
};
// The first nine prints are square, the next twelve are two units wide.
// Multiply keeps both the paper and the true coastline under the pen marks.
export function etching(c,sheet,index,x,y,width,height,alpha=1){
  const tile=sheet.naturalWidth/3;
  const wide=index>=9, row=Math.floor(index/3);
  const top=wide?tile*(3+(row-3)/2):row*tile;
  c.save();c.globalCompositeOperation='multiply';c.globalAlpha=alpha;
  c.drawImage(sheet,index%3*tile+1,top+1,tile-2,(wide?tile/2:tile)-2,
    x-width/2,y-height/2,width,height);
  c.restore();
}
// Fade the dense storm clouds and wave crests into the sea instead of
// printing the rectangular edge of their copperplate. Reuse at every zoom.
const vignettes=new WeakMap();
export function vignette(c,sheet,index,x,y,width,height,alpha){
  if(!vignettes.has(sheet))vignettes.set(sheet,new Map());
  const cache=vignettes.get(sheet);
  if(!cache.has(index)){
    const print=document.createElement('canvas');
    const w=print.width=sheet.naturalWidth/3,h=print.height=index>=9?w/2:w;
    const pen=print.getContext('2d');
    etching(pen,sheet,index,w/2,h/2,w,h);
    pen.scale(w/2,h/2);
    const fade=pen.createRadialGradient(1,1,index===8?.42:.64,1,1,index===8?1.01:1.14);
    fade.addColorStop(0,'#fff');fade.addColorStop(.56,'#ffffffb0');fade.addColorStop(1,'#ffffff00');
    pen.globalCompositeOperation='destination-in';pen.fillStyle=fade;
    pen.fillRect(0,0,2,2);
    cache.set(index,print);
  }
  c.save();c.globalAlpha=alpha;c.globalCompositeOperation='multiply';
  c.drawImage(cache.get(index),x-width/2,y-height/2,width,height);
  c.restore();
}
export function drawSeas(c,sheet,{w,h,cx,cz,scale,l,r,t,b},survey){
  for(const sea of SeaRegions.places){
    const radius=sea.R*scale;
    if(radius<=95 || (survey && !survey.places[sea.id]))continue;
    const [dx,dy,index]=scenes[sea.id],width=Math.min(radius*.64,Math.min(w,h)*.5,340);
    const x=w/2-Globe.dx(sea.x-cx-dx*sea.R)*scale,y=h/2-(sea.z-cz)*scale+dy*radius;
    if(x+width/2<l || x-width/2>r || y+width/4<t || y-width/4>b)continue;
    c.save();
    if(survey){
      const {rects}=coverage({left:x-width/2,right:x+width/2,top:y-width/4,bottom:y+width/4},survey);
      c.beginPath();
      for(const rect of rects)c.rect(...rect);
      c.clip();
    }
    vignette(c,sheet,index,x,y,width,width/2,.95*smooth(95,205,radius));
    c.restore();
  }
}
