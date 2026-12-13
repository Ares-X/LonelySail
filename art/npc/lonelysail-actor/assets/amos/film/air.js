import {seed} from './paint.js';

// The twelve pieces of glass share the two skewed rails of each sash in room.js.
function glass(p) {
  p.beginPath();
  for (const [left,right] of [[116,171],[182,263],[294,355],[366,437]]) {
    const heights=x=>x<264
      ? [0,52+(x-111)*10/157,64+(x-111)*10/157,145+(x-109)*3/157,157+(x-109)*3/157,258-(x-108)*4/338]
      : [8+(x-292)*9/150,63+(x-290)*9/156,75+(x-290)*9/156,149+(x-291)*3/158,160+(x-291)*3/158,258-(x-108)*4/338];
    const a=heights(left),b=heights(right);
    for(let j=0;j<6;j+=2) {
      p.moveTo(left,a[j]); p.lineTo(right,b[j]);
      p.lineTo(right,b[j+1]); p.lineTo(left,a[j+1]); p.closePath();
    }
  }
  p.clip();
}

// Follow falling water all the way past the sill. Wind is integrated over time,
// so a gust changes each drop's velocity without sliding the entire sky.
export function rain(p,t) {
  const rand=seed(1523);
  const gust=.255+.05*Math.sin(t*1.3)+.034*Math.sin(t*2.9);
  const drift=.255*t-.05/1.3*Math.cos(t*1.3)-.034/2.9*Math.cos(t*2.9);
  p.save();
  glass(p);
  for(const [n,speed,length,width,colour] of [
    [570,88,5,.75,'#a1c4e630'],[302,172,10,.93,'#a9cfef50'],[82,276,16,1.36,'#b9dcf677']
  ]) {
    p.strokeStyle=colour; p.lineWidth=width; p.beginPath();
    for(let i=0;i<n;i++) {
      const v=speed*(.8+.44*rand()), tilt=.08*(rand()-.5);
      const y=(rand()*292+v*t)%292-24;
      const u=rand()-v*(drift+tilt*t)/336;
      const x=114+336*(u-Math.floor(u)), h=length*(.55+rand()*.79);
      p.moveTo(x,y); p.lineTo(x-h*(gust+tilt),y+h);
    }
    p.stroke();
  }

  // On the glass, little beads cling in place. Larger ones slip in fits and
  // starts along narrow tracks. Their dark rims frame a cold point of sky.
  for(let i=0;i<266;i++) {
    const run=i<46, x=116+rand()*321, y=rand()*255, phase=rand();
    if(x>380&&x<403&&y<110&&y>83) continue;
    const age=(phase+t*(run ? .081+.125*rand() : .13+.21*rand()))%1;
    const travel=run?(32+65*rand())*(age-.014*Math.sin(age*61)) : 0;
    const v=Math.floor((y+travel)%255);
    const track=h=>Math.round(x-.071*h+.67*Math.sin(h*.23+phase*23)+.33*Math.sin(h*.81));
    const u=track(travel);
    const alpha=Math.min(1,age*15,(1-age)*7)*(.32+.61*rand());
    if (run) {
      p.fillStyle='#9ac5ec';
      const tail=Math.min(37,travel);
      for(let j=2;j<tail;j+=2) {
        p.globalAlpha=alpha*(1-j/tail)*(.26+.11*Math.sin((travel-j)*1.27));
        p.fillRect(track(travel-j),v-j,1,2);
      }
    }
    p.globalAlpha=alpha;
    p.fillStyle='#08162b99'; p.fillRect(u-1,v-1,run?3:2,run?4:2);
    p.fillStyle=run?'#d0eaff':'#9cbede'; p.fillRect(u,v,1,run?2:1);
    if(run) {
      p.fillStyle='#7dacce'; p.fillRect(u-1,v+1,1,1);
    }
  }
  p.restore();
}

// Smooth scalar noise, evaluated only near the bowl. The seed fixes the air
// currents for scrubbing and replay without storing particles or frame history.
const air=Float32Array.from({length:16384},seed(84329));
function noise(x,y) {
  const i=Math.floor(x), j=Math.floor(y), a=(j&127)*128, b=((j+1)&127)*128;
  const l=i&127, r=(i+1)&127;
  x-=i; y-=j;
  x*=x*(3-2*x); y*=y*(3-2*y);
  return (air[a+l]*(1-x)+air[a+r]*x)*(1-y)+(air[b+l]*(1-x)+air[b+r]*x)*y;
}

// Advect a thin field of vapour through curling eddies, with fine breakup at
// the edges. Runs of equal density share a single native-pixel brush stroke.
export function steam(p,t,x,y,strength=1) {
  if(!(strength>0)) return;
  p.save();
  p.translate(Math.round(x),Math.round(y));
  const alpha=p.globalAlpha*Math.min(1,strength);
  p.fillStyle='#ffe5ce';
  for(let h=2;h<96;h++) {
    const z=h/96, rise=h-29*t;
    const drift=z*(11*Math.sin(.78*t-.042*h)+8*Math.sin(1.47*t-.014*h)-9);
    const fade=Math.min(1,h/9)*(1-z*z)*(1-z*.68);
    const spread=35+z*9, center=Math.round(drift);
    let level=0, from=0;
    for(let u=-44;u<=44;u++) {
      const dx=u+drift*.4;
      const curl=noise(dx*.062+12,rise*.052+t*.44);
      const lift=noise(dx*.055-t*.41,rise*.057+23);
      const a=dx+(curl-.5)*(16+z*19), b=rise+(lift-.5)*16;
      const edge=Math.max(0,1-(a/spread)**2);
      const body=noise(a*.104,b*.085);
      const fine=noise(a*.248+t*.59,b*.217);
      const density=(body*.65+fine*.29+noise(u*.55,rise*.5)*.16-.35);
      const next=u===44?0:Math.max(0,Math.round(18*density*edge*fade));
      if(next!==level) {
        if(level) {
          p.globalAlpha=alpha*level*.047;
          p.fillRect(center+from,-h,u-from,1);
        }
        level=next;
        from=u;
      }
    }
  }
  p.restore();
}
