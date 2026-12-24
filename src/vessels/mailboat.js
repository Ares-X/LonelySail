import { authoredPlace } from '../core/scene-identifiers.js';
import { Globe } from '../world/geography.js';
import { placePoint } from '../world/layout.js';
import { TAU, angWrap, clamp, lerp, mulberry32, smooth } from '../core/math.js';

// The lost mailboat is saved in chart coordinates, including its paid-out towline.
const MailboatWater = (() => {
  const sites={};
  for (const route of ['mirror','squall']) {
    const id='mail-search-'+route;
    sites[route]={...placePoint(id),name:authoredPlace(id),kind:'sounding',id,R:8,radius:22,
      description:authoredPlace('note.'+id)};
  }
  const ship={length:6.8,beam:2.06,depth:.91,sternTaper:.62};
  const bowAttachmentZ=3.18;
  const ropeLength=line=>line==='long'?20:7.5;
  function spawn(route,seed) {
    const water=sites[route], rng=mulberry32(seed), angle=TAU*rng(), range=88+rng()*68;
    const x=water.x+range*Math.sin(angle), z=water.z+range*Math.cos(angle);
    return {x,z,heading:TAU*rng(),vx:0,vz:0,anchorX:x,anchorZ:z,phase:TAU*rng(),time:0,strain:0,overload:0};
  }
  function step(h,dt,{stage,line,snubber=false},tug,{wind,waveHeight,tugX,tugZ,depthAt,stream=[0,0]}) {
    if (!(dt>0)) return {strain:h.strain,parted:false};
    if (stage!=='tow') {
      if (h.towed) {
        h.anchorX=h.x; h.anchorZ=h.z; h.towed=false;
        h.vx*=.45; h.vz*=.45;
      }
      // A small hove-to craft swings around its sea anchor; it cannot drift out
      // of a notebook full of sightings while the player is away or reads the chart.
      h.time+=dt;
      const phi=h.phase+h.time*.021, along=3.2*Math.sin(phi), across=2.2*Math.cos(phi*.67);
      const dx=Globe.dx(h.anchorX-h.x)+along*Math.sin(wind)+across*Math.cos(wind);
      const dz=h.anchorZ-h.z+along*Math.cos(wind)-across*Math.sin(wind);
      h.vx+=(.15*dx-h.vx)*-Math.expm1(-dt*.65); h.vz+=(.15*dz-h.vz)*-Math.expm1(-dt*.65);
      h.x+=h.vx*dt; h.z+=h.vz*dt;
      h.heading=angWrap(h.heading+angWrap(wind+.52+.34*Math.sin(phi)-h.heading)*-Math.expm1(-dt*.17));
      h.overload=0; h.strain=0; return {strain:0,parted:false};
    }
    h.towed=true;
    const fx=Math.sin(tug.heading), fz=Math.cos(tug.heading), stern=tug.ship.length*.43;
    const tx=tugX-fx*stern, tz=tugZ-fz*stern;
    const dx=Globe.dx(tx-h.x)-bowAttachmentZ*Math.sin(h.heading), dz=tz-h.z-bowAttachmentZ*Math.cos(h.heading);
    const span=Math.max(.01,Math.hypot(dx,dz)), nx=dx/span, nz=dz/span;
    // Pay out freely. Haul hand over hand, pausing when a crest loads the line.
    // Old logs have the requested length only, and start at that length.
    const requested=ropeLength(line);
    h.lineOut ??= requested;
    const haul=.75*(1-smooth(.55,.95,h.strain));
    h.lineOut+=clamp(requested-h.lineOut,-haul*dt,2.4*dt);
    const paidFraction=(h.lineOut-ropeLength('short'))/(ropeLength('long')-ropeLength('short'));
    const stretch=Math.max(0,span-h.lineOut);
    // Her own drag is on the water, which moves with the current.
    const [setX,setZ]=stream, speed=Math.hypot(h.vx-setX,h.vz-setZ), windBeam=Math.abs(Math.sin(h.heading-wind));
    const fore=nx*fx+nz*fz, lateral=nx*fz-nz*fx;
    const separating=tug.u*fore+tug.v*lateral-tug.yawRate*stern*lateral-h.vx*nx-h.vz*nz;
    const pull=clamp(stretch*lerp(.93,.62,paidFraction)+clamp(stretch,0,1)*separating*.86,0,6);
    const drag=.18+.064*speed;
    h.vx+=(nx*pull-(h.vx-setX)*drag)*dt; h.vz+=(nz*pull-(h.vz-setZ)*drag)*dt;
    // The pull on the stern cleat also checks the towing boat and turns her
    // stern toward the load. A light open hull feels this before a frigate does.
    const reaction=Math.min(.23,1800/Math.max(8000,tug.massKg))*pull*dt;
    tug.u-=reaction*fore; tug.v-=reaction*lateral;
    tug.yawRate+=lateral*reaction/(tug.ship.length*.30);
    if (pull>.02) h.heading=angWrap(h.heading+clamp(angWrap(Math.atan2(nx,nz)-h.heading),-1,1)*dt*Math.min(.89,pull*.7));
    let nextX=h.x+h.vx*dt, nextZ=h.z+h.vz*dt;
    // A slack line lets the mailboat turn broadside. Project both waterline
    // boxes onto the four hull axes, then resolve only the shallowest contact.
    const ox=Globe.dx(nextX-tugX), oz=nextZ-tugZ;
    if (Math.hypot(ox,oz)<(ship.length+ship.beam+tug.ship.length+tug.ship.beam)*.5) {
      const sx=Math.sin(h.heading), sz=Math.cos(h.heading);
      let overlap=Infinity, ax,az;
      for (const [x,z] of [[fx,fz],[fz,-fx],[sx,sz],[sz,-sx]]) {
        const distance=ox*x+oz*z;
        const span=tug.ship.length*Math.abs(fx*x+fz*z)+tug.ship.beam*Math.abs(fz*x-fx*z)
          +ship.length*Math.abs(sx*x+sz*z)+ship.beam*Math.abs(sz*x-sx*z);
        const depth=span*.5-Math.abs(distance);
        if (depth<overlap) {
          const sign=distance<0?-1:1;
          overlap=depth; ax=x*sign; az=z*sign;
          if (depth<=0) break;
        }
      }
      if (overlap>0) {
        nextX+=ax*overlap; nextZ+=az*overlap;
        // Keep the tangential slide while removing inward relative velocity.
        const closing=(tug.u*fx+tug.v*fz-h.vx)*ax+(tug.u*fz-tug.v*fx-h.vz)*az;
        if (closing>0) {h.vx+=ax*closing; h.vz+=az*closing;}
      }
    }
    const aground=depthAt(nextX,nextZ)>-.95;
    if (aground) {h.vx=0; h.vz=0;} else {h.x=nextX;h.z=nextZ;}
    const snatch=lerp(1,.45,paidFraction)*Math.min(1.8,waveHeight)*windBeam*smooth(.7,3.6,speed);
    const sharpTurn=Math.abs(tug.yawRate)*Math.abs(tug.u)*lerp(.68,.19,paidFraction);
    const load=(pull/lerp(2.65,3.15,paidFraction)+snatch*.57+sharpTurn)*smooth(0,.48,stretch);
    h.strain+=(load-h.strain)*-Math.expm1(-dt/(snubber?1.55:.72));
    h.overload=clamp(h.overload+dt*(h.strain>1?Math.min(1.7,.58+2*(h.strain-1)):-1.3),0,5);
    return {strain:h.strain,parted:h.overload>=(snubber?3.65:2.9)};
  }
  return {ship,site:id=>sites[id],bowAttachmentZ,ropeLength,spawn,step};
})();

export { MailboatWater };
