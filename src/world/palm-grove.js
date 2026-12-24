// The coconut palms behind the beach of a sand cay. Metres in the island's own frame.
import { TAU, lerp, mix3, mulberry32, norm3, scale3 } from '../core/math.js';
import { coastMaterial } from '../shaders/vessels.js';

const spots=[[-9,6.8],[-15,3.4],[-19.5,8],[-6.2,12.4],[1,13.8],[7.2,8.4],[10.8,12.6],[14.5,5.2],[18.4,9.6],[21,14],[-12,13.6],[-17.5,16],
  [4,19],[12.6,18.5],[-3.4,20.5],[25,6],[-25,12.5],[-22,21],[19,22]];
// Where the palms stand on their beach: u along the shore and v inland, with the height of each crown.
export const palmTrunks=spots.map(([u,v],i)=>{ const r=mulberry32(5021+i*37); return {u:u+r()-.5,v:v+r()-.5,h:6.4+4.4*r(),seed:9103+i*53}; });

function frond(B,r,root,angle,rise,length,dead) {
  const dx=Math.cos(angle), dz=Math.sin(angle), joints=9, droop=dead ? 1.5 : .62+.5*r(), twist=(r()-.5)*.5;
  const tone=dead ? [.19,.125,.062] : mix3([.052,.098,.026],[.135,.158,.044],r()), pale=scale3(tone,dead ? 1.3 : 1.75);
  const at=t=>{
    const out=length*Math.sin(Math.min(1.35,t*(1.02+.2*droop)))/(1+.12*droop), up=length*(rise*t-droop*t*t);
    return [root[0]+dx*out,root[1]+up,root[2]+dz*out];
  };
  for (let i=0;i<joints;i++) {
    const a=at(i/joints), b=at((i+1)/joints);
    B.cyl(a,b,.034*(1-i/joints)+.006,.034*(1-(i+1)/joints)+.006,4,scale3(pale,.9),7);
    if (!i) continue;
    // Two leaflets to a side at every joint, folded down from the rib and swept towards the tip.
    for (let k=0;k<3;k++) for (const side of [-1,1]) {
      if (dead && r()<.4) continue;
      const t=(i+k/3+.15*r())/joints, base=at(t), span=length*(.10+.27*Math.sin(Math.PI*Math.min(1,t*.92+.06)))*(.85+.3*r());
      const wide=.036+.020*r(), fall=span*(.34+.4*r()+(dead ? .4 : 0)), ahead=span*(.42+.35*t);
      const sx=-dz*side, sz=dx*side, tip=[base[0]+sx*span+dx*ahead,base[1]-fall+twist*side*span*.4,base[2]+sz*span+dz*ahead];
      const mid=[lerp(base[0],tip[0],.45),lerp(base[1],tip[1],.45)+.13*span,lerp(base[2],tip[2],.45)];
      const l=[mid[0]-dx*wide,mid[1],mid[2]-dz*wide], m=[mid[0]+dx*wide,mid[1],mid[2]+dz*wide], n=norm3([sx*.35,1,sz*.35]);
      const root2=scale3(tone,.55), end=scale3(pale,.8+.4*r());
      B.tri(base,m,l,[root2,tone,tone],coastMaterial.grassBlade,[n,n,n]);
      B.tri(l,m,tip,[tone,tone,end],coastMaterial.grassBlade,[n,n,n]);
    }
  }
}

/** B collects a woodland mesh; place(u,v) gives a point of the beach on its island as [x, height, z]; seaward is the unit vector to the water. */
export function addPalms(B,place,seaward) {
  for (const {u,v,h,seed} of palmTrunks) {
    const r=mulberry32(seed), [x,y,z]=place(u,v), first=B.count, turn=(r()-.5)*1.7, lean=h*(.16+.3*r());
    const lx=seaward[0]*Math.cos(turn)-seaward[1]*Math.sin(turn), lz=seaward[0]*Math.sin(turn)+seaward[1]*Math.cos(turn);
    // It leans for the light over the water, then turns up to it.
    const at=t=>[x+lx*lean*Math.sin(t*1.45),y-.25+(h+.25)*t,z+lz*lean*Math.sin(t*1.45)], rings=17;
    for (let i=0;i<rings;i++) {
      const t=i/rings, girth=(.135+.13*Math.exp(-t*13)-.045*t)*(.94+.1*r()), shade=(i%2 ? .8 : 1)*(.85+.3*r());
      B.cyl(at(t),at((i+1)/rings),girth*1.06,girth*.93,8,scale3([.150,.128,.100],shade),7);
    }
    const top=at(1), green=16+Math.floor(5*r());
    B.crowns.push(top[0],top[1]+.2,top[2],2.9);
    for (let i=0;i<green;i++) frond(B,r,top,i*2.4+.4*r(),1.0-.95*(i/green)+.12*r(),2.7+1.1*r(),false);
    for (let i=0;i<3;i++) frond(B,r,top,r()*TAU,-.1,1.9+.6*r(),true);
    for (let i=0;i<4+Math.floor(4*r());i++) {
      const a=r()*TAU, nut=[top[0]+.21*Math.cos(a),top[1]-.24-.14*r(),top[2]+.21*Math.sin(a)], tint=r()<.5 ? [.16,.17,.05] : [.17,.105,.05];
      B.cyl([nut[0],nut[1]-.12,nut[2]],nut,.045,.108,7,tint,7,true);
      B.cyl(nut,[nut[0],nut[1]+.11,nut[2]],.108,.04,7,tint,7,true);
    }
    B.rooted(first,y);
  }
}
