// Slot zero owns the six cached shadow faces. Other emitters share the
// remaining eleven uniforms across walls, wet wood, rain and mist.
export function portLightPool(quay, extras) {
  const slots=new Array(11).fill(null), lights=quay.slice(0,4);
  const lamps=[];
  for(let i=4;i<quay.length;i+=4)lamps.push(quay.slice(i,i+4));
  // A shop window may already have a hand-placed lamp at its centre.
  const other=extras.filter(([x,y,z])=>!lamps.some(p=>Math.hypot(x-p[0],y-p[1],z-p[2])<.8));
  const ranked=lamps.concat(other).map(point=>({point,score:0}));
  let last, next, origin, wanted, free;
  return (eye,dir,time)=>{
    if(time===last)return lights;
    // Teleports between fixed views (including Skip) have no walking frames.
    const cut=!origin || time<last || Math.hypot(eye[0]-origin[0],eye[2]-origin[2])>8;
    const step=cut?1:(time-last)/.24;
    last=time;
    if(cut || time>=next) {
      origin=eye;
      next=time+.1;
      for(const lamp of ranked) {
        const [x,y,z,power]=lamp.point;
        const a=x-eye[0],b=y-eye[1],c=z-eye[2],d=a*a+b*b+c*c;
        // Nearby sources also illuminate the back of the camera and the
        // deck below it. Prefer visible facades farther up the slope.
        const forward=(a*dir[0]+b*dir[1]+c*dir[2])/Math.sqrt(d+1);
        const view=Math.max(.09,forward+.25)+9/(9+d);
        lamp.score=view*Math.sqrt(power)*(slots.includes(lamp)?1.22:1)/(24+d);
        // One storey above eye level and beyond the nearest house fronts.
        lamp.uphill=forward>.8 && b>4 && d>20*20;
      }
      ranked.sort((a,b)=>b.score-a.score);
      // Reserve two slots for the upper street beyond the first row of shops. When
      // facing open water the same slots go back to nearby lanterns.
      wanted=ranked.filter(l=>l.uphill).slice(0,2);
      for(const lamp of ranked) {
        if(wanted.length===slots.length)break;
        if(!wanted.includes(lamp))wanted.push(lamp);
      }
      free=wanted.filter(l=>!slots.includes(l));
    }
    for(let i=0;i<slots.length;i++) {
      let lamp=slots[i], fade=step;
      const k=4*i+4;
      if(!wanted.includes(lamp)) {
        if(!cut) {
          fade-=lights[k+3]/lamp.point[3];
          if(fade<0) {
            lights[k+3]=-fade*lamp.point[3];
            continue;
          }
        }
        lamp=slots[i]=free.shift();
        lights[k]=lamp.point[0];
        lights[k+1]=lamp.point[1];
        lights[k+2]=lamp.point[2];
        lights[k+3]=0;
      }
      const power=lamp.point[3];
      lights[k+3]=Math.min(power,lights[k+3]+fade*power);
    }
    return lights;
  };
}
