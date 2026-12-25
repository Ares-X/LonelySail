import { M4, clamp, lerp, smooth } from '../core/math.js';

// The sculpt lies along +z with its back at +y: 15 m from the notch of the flukes to the snout. A spine of 16 stations,
// one a metre from z=-8 to z=7, bends it (humpback.vert.wgsl). The voyage reads the same spine for the blowhole, the
// flukes and the splashes, so nothing it places on the whale can part from the skin.
export const STATIONS=16, TAIL=-8, SNOUT=7;
const MIDDLE=-TAIL;
export const BLOWHOLE=[0,1.36,4.15], FLUKES=[0,.1,-7.4];
// Half breadth and half depth of the trunk at each station, from the packed model.
export const girth=[.2,.3,.36,.34,.56,.86,1.15,1.53,1.72,1.78,1.8,1.78,1.7,1.29,1.02,.72];
const GIRTH=girth.reduce((sum,r)=>sum+r*r,0);

export function newBody() {
  return {
    // Each station's pitch, bearing and roll against the middle of the body, eased toward what the whale is doing.
    pitch:new Float32Array(STATIONS), yaw:new Float32Array(STATIONS),
    // Where the stations stand in the whale's own frame, as the shader takes them: x y z roll, pitch yaw - -.
    spine:new Float32Array(STATIONS*8),
    // Port and starboard fin raised from rest, both swept back, and the lag of the fluke tips.
    fins:new Float32Array(4), phase:0, run:0
  };
}

// The tail drives the swim: a wave that starts behind the fins and grows toward the flukes.
export function swimPitch(z,phase,beat) {
  const reach=clamp((2.5-z)/10.5,0,1);
  return beat*reach*reach*Math.sin(phase+.34*z);
}

export function setSpine(body,beat) {
  const {spine,pitch,yaw,phase}=body;
  const angle=i=>pitch[i]+swimPitch(TAIL+i,phase,beat);
  const write=(i,x,y,z)=>{
    const at=i*8;
    spine[at]=x; spine[at+1]=y; spine[at+2]=z; spine[at+4]=angle(i); spine[at+5]=yaw[i];
  };
  write(MIDDLE,0,0,0);
  for(const step of [1,-1]) {
    let x=0,y=0,z=0;
    for(let i=MIDDLE+step;i>=0 && i<STATIONS;i+=step) {
      const p=.5*(angle(i)+angle(i-step)), h=.5*(yaw[i]+yaw[i-step]);
      x+=step*Math.cos(p)*Math.sin(h); y+=step*Math.sin(p); z+=step*Math.cos(p)*Math.cos(h);
      write(i,x,y,z);
    }
  }
}

// A point of the resting sculpt on the bent whale, in the world.
export function bodyPoint(w,[x,y,z]) {
  const {spine}=w.body, t=clamp(z-TAIL,0,STATIONS-1.001), i=Math.floor(t), f=t-i, a=i*8, b=a+8;
  const p=lerp(spine[a+4],spine[b+4],f), h=lerp(spine[a+5],spine[b+5],f), over=z-TAIL-t;
  const sp=Math.sin(p), cp=Math.cos(p), sh=Math.sin(h), ch=Math.cos(h);
  return M4.xform(w.model,[
    lerp(spine[a],spine[b],f)+x*ch-y*sp*sh+over*cp*sh,
    lerp(spine[a+1],spine[b+1],f)+y*cp+over*sp,
    lerp(spine[a+2],spine[b+2],f)-x*sh-y*sp*ch+over*cp*ch
  ]);
}

// Ease every station toward the bend the whale is after. `rate` is how fast such a mass can fold.
export function bendBody(body,bend,turn,dt,rate) {
  const ease=1-Math.exp(-dt*rate);
  for(let i=0;i<STATIONS;i++) {
    const z=TAIL+i;
    body.pitch[i]+=(bend(z)-body.pitch[i])*ease;
    body.yaw[i]+=(turn*z-body.yaw[i])*ease;
  }
}

// How much of the whale stands out of the water, by volume, given the height of the sea about her.
export function airborne(w,sea) {
  const {spine}=w.body, m=w.model, scale=w.scale??1;
  let out=0;
  for(let i=0;i<STATIONS;i++) {
    const at=i*8, r=girth[i];
    const y=m[1]*spine[at]+m[5]*spine[at+1]+m[9]*spine[at+2]+m[13];
    out+=r*r*smooth(-r*scale,r*scale,y-sea);
  }
  return out/GIRTH;
}
