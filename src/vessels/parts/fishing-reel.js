import { LatheGeometry, SphereGeometry, Vector2 } from 'three';
import { TAU, add3, cross3, lerp, norm3, scale3 } from '../../core/math.js';
import { addGeometry } from './to-mesh.js';

export const METAL=3, LACQUER=14, WINDING=19;
// Metres in the rod's own frame: +z runs to the tip and the reel hangs under the seat at -y.
// The rod's vertex stage turns the crank about these two pivots, [y, z].
export const crankPivot={spinning:[-.104,.068],wheel:[-.074,.070]};
export const crankPin=[-.047,-.034], knobX=[.040,.078];
const brass=[.285,.165,.052], bronze=[.072,.054,.036], steel=[.42,.43,.41], walnut=[.150,.066,.031], thread=[.40,.46,.37];

/** Turn a profile of [radius, station] about z, or about x. */
export function turned(mesh,profile,tint,material,{at=[0,0,0],across=false,sides=28,flutes=0,depth=0}={}) {
  const shape=new LatheGeometry(profile.map(([r,z])=>new Vector2(Math.max(r,1e-5),z)),sides);
  // Lathe profiles stand on y. Lay them along the working axis.
  if(across)shape.rotateZ(-Math.PI/2); else shape.rotateX(Math.PI/2);
  if(flutes){
    const {position:p}=shape.attributes;
    for(let i=0;i<p.count;i++){
      const u=across?p.getY(i):p.getX(i), v=across?p.getZ(i):p.getY(i), k=1-depth*(.5+.5*Math.cos(flutes*Math.atan2(v,u)));
      if(across)p.setXYZ(i,p.getX(i),u*k,v*k); else p.setXYZ(i,u*k,v*k,p.getZ(i));
    }
    shape.computeVertexNormals();
  }
  addGeometry(mesh,shape.translate(...at),tint,material);
}

/** A bar of oval section through the given points. Each is [centre, half-width, half-height]. */
export function bar(mesh,points,tint,material,sides=10) {
  const rows=points.map(([c,w,h],i)=>{
    const before=points[Math.max(0,i-1)][0], after=points[Math.min(points.length-1,i+1)][0];
    const along=norm3(after.map((v,k)=>v-before[k])), side=norm3(cross3(Math.abs(along[1])>.92?[0,0,1]:[0,1,0],along)), up=cross3(along,side);
    return Array.from({length:sides+1},(_,j)=>{
      const a=TAU*j/sides;
      return add3(c,add3(scale3(side,w*Math.cos(a)),scale3(up,h*Math.sin(a))));
    });
  });
  mesh.grid(rows,rows.map(row=>row.map(()=>tint)),material);
}
const wire=(mesh,points,r,tint)=>bar(mesh,points.map(p=>[p,r,r]),tint,METAL,7);

function crank(mesh,[py,pz],hub) {
  const [dy,dz]=crankPin, [k0,k1]=knobX;
  turned(mesh,[[0,hub-.004],[.0105,hub-.004],[.0110,hub+.006],[.0065,k0-.004],[.0060,k0+.001],[0,k0+.002]],brass,METAL,{at:[0,py,pz],across:true,sides:18});
  bar(mesh,[0,.25,.75,1].map(t=>[[k0-.004,py+dy*t,pz+dz*t],lerp(.0075,.0050,t),.0022]),brass,METAL,12);
  turned(mesh,[[0,k0-.005],[.0055,k0-.005],[.0062,k0+.001],[.0095,k0+.005],[.0125,k0+.018],[.0108,k0+.030],[.0070,k1-.004]],walnut,LACQUER,{at:[0,py+dy,pz+dz],across:true,sides:20});
  turned(mesh,[[.0072,k1-.005],[.0066,k1-.001],[0,k1]],brass,METAL,{at:[0,py+dy,pz+dz],across:true,sides:20});
}

/** Fixed-spool reel. Returns the first vertices of the spool, the rotor and the crank. */
function spinningReel(mesh,firstGuide) {
  const [y,z]=crankPivot.spinning, axis=[0,-.106,0], count=()=>mesh.p.length/3;
  bar(mesh,[[[0,-.0160,.074],.0055,.030],[[0,-.026,.073],.0050,.017],[[0,-.052,.069],.0055,.0125],[[0,-.076,.068],.0088,.0165],[[0,-.090,.068],.0145,.0230]],bronze,METAL,16);
  addGeometry(mesh,new SphereGeometry(1,26,18).scale(.0195,.0265,.0350).translate(0,y,z),bronze,METAL);
  turned(mesh,[[0,-.0255],[.0125,-.0250],[.0165,-.0215],[.0175,-.010],[.0175,.014],[.0150,.0235],[.0105,.0265],[0,.027]],brass,METAL,{at:[0,y,z],across:true,sides:26});
  const spool=count();
  turned(mesh,[[.0225,.120],[.0325,.122],[.0335,.1385],[.0372,.1400],[.0378,.1420],[.0368,.1438],[.0275,.1444]],brass,METAL,{at:axis,sides:36});
  turned(mesh,[[.0274,.1440],[.0282,.1520],[.0286,.1620],[.0282,.1720],[.0274,.1800]],thread,WINDING,{at:axis,sides:36});
  turned(mesh,[[.0275,.1795],[.0368,.1802],[.0384,.1822],[.0380,.1850],[.0335,.1882],[.0190,.1890]],brass,METAL,{at:axis,sides:36});
  turned(mesh,[[.0195,.1885],[.0200,.1965],[.0165,.2010],[.0060,.2025],[0,.2030]],bronze,METAL,{at:axis,sides:60,flutes:10,depth:.10});
  const rotor=count();
  turned(mesh,[[.010,.0985],[.0245,.0990],[.0325,.1045],[.0352,.1130],[.0350,.1195],[.0320,.1212],[.0230,.1212]],bronze,METAL,{at:axis,sides:34});
  for(const s of [-1,1]){
    bar(mesh,[[[s*.0335,-.106,.108],.0050,.0105],[[s*.0410,-.106,.122],.0032,.0100],[[s*.0445,-.106,.146],.0028,.0078],[[s*.0455,-.106,.163],.0034,.0052]],bronze,METAL,12);
    turned(mesh,[[0,-.003],[.0056,-.003],[.0062,0],[.0056,.003],[0,.003]],brass,METAL,{at:[s*.0462,-.106,.160],across:true,sides:16});
  }
  wire(mesh,Array.from({length:19},(_,i)=>{
    const a=Math.PI*i/18;
    return [.0462*Math.cos(a),-.106-.0305*Math.sin(a),.160+.0530*Math.sin(a)];
  }),.00165,steel);
  // The line leaves the roller for the first guide.
  turned(mesh,[[.0026,-.0052],[.0046,-.0050],[.0036,0],[.0046,.0050],[.0026,.0052]],steel,METAL,{at:[.0498,-.106,.160],across:true,sides:16});
  wire(mesh,[[.0498,-.1023,.160],firstGuide],.00052,thread);
  const handle=count();
  crank(mesh,[y,z],.028);
  return [spool,rotor,handle];
}

/** Drum reel with side plates and a star drag, for lifting heavy fish and deep lines. */
function wheelReel(mesh,firstGuide) {
  const [y,z]=crankPivot.wheel, at=[0,y,z], count=()=>mesh.p.length/3;
  bar(mesh,[[[0,-.0155,z],.0050,.031],[[0,-.0200,z],.0060,.024],[[0,-.0290,z],.0240,.0100]],bronze,METAL,16);
  for(const s of [-1,1]){
    const plate=[[.012,.0385],[.0335,.0385],[.0350,.0365],[.0445,.0360],[.0465,.0380],[.0465,.0425],[.0440,.0445],[.0355,.0445]].map(([r,x])=>[r,s*x]);
    turned(mesh,plate,brass,METAL,{at,across:true,sides:40});
    turned(mesh,[[.0356,.0440],[.0300,.0462],[.0150,.0470],[0,.0470]].map(([r,x])=>[r,s*x]),walnut,LACQUER,{at,across:true,sides:36});
    for(let k=0;k<4;k++){
      const a=TAU*(k+.5)/4;
      addGeometry(mesh,new SphereGeometry(.0024,8,6).scale(.5,1,1).translate(s*.0458,y+.0265*Math.cos(a),z+.0265*Math.sin(a)),steel,METAL);
    }
  }
  for(let k=0;k<6;k++){
    const a=TAU*(k+.25)/6;
    turned(mesh,[[.0026,-.038],[.0020,-.034],[.0020,.034],[.0026,.038]],brass,METAL,{at:[0,y+.0430*Math.cos(a),z+.0430*Math.sin(a)],across:true,sides:10});
  }
  turned(mesh,[[.030,.0465],[.0305,.0500],[.0220,.0530],[0,.0532]],bronze,METAL,{at,across:true,sides:32});
  wire(mesh,[[0,y+.004,z+.0275],[0,y+.012,z+.110],firstGuide],.00065,thread);
  const spool=count();
  for(const s of [-1,1])turned(mesh,[[.010,.0325],[.0370,.0330],[.0385,.0310],[.0372,.0295],[.0250,.0290]].map(([r,x])=>[r,s*x]),brass,METAL,{at,across:true,sides:36});
  turned(mesh,[[.0262,-.0292],[.0274,-.014],[.0278,0],[.0274,.014],[.0262,.0292]],thread,WINDING,{at,across:true,sides:36});
  const handle=count();
  // The star behind the handle sets the drag.
  turned(mesh,[[.004,.0525],[.0215,.0530],[.0215,.0560],[.004,.0565]],brass,METAL,{at,across:true,sides:50,flutes:5,depth:.52});
  const shift=.022, first=mesh.p.length;
  crank(mesh,[y,z],.034);
  for(let i=first;i<mesh.p.length;i+=3)mesh.p[i]+=shift;
  return [spool,handle,handle];
}

export const addFishingReel=(mesh,wheel,firstGuide)=>(wheel?wheelReel:spinningReel)(mesh,firstGuide);
export const reelKnob=wheel=>(knobX[0]+knobX[1])/2+(wheel?.022:0);

export { brass, bronze, steel };
