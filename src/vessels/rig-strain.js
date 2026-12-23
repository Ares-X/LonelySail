import { clamp, lerp, mulberry32, smooth } from '../core/math.js';

// Canvas asked for half as much again as the rig is rated for parts in about sixteen seconds.
const tearingLoad=8;

/* Transient spar and rope response. Hull force still comes from sailForces. */
const RigStrain = {
  enabled:new URLSearchParams(location.search).get('rigload')!=='off',
  reducedMotion:matchMedia('(prefers-reduced-motion: reduce)'),
  create(mastPlan,panels,ship,totalArea) {
    if (!mastPlan?.length) return null;
    const masts=mastPlan.slice().sort((a,b)=>a.z-b.z).map(mast=>({...mast,
      invSpan:1/(mast.top-mast.base), area:0, x:0, zForce:0, bendX:0,bendZ:0, load:0, rate:0, use:0, fatigue:0}));
    const field=new Float32Array(12), bend=new Float32Array(12);
    for (const panel of panels) {
      const sail=panel.sail;
      const hoist=sail.z+(sail.headZ ?? 0);
      panel.mast=masts.reduce((nearest,mast)=>Math.abs(hoist-mast.z)<Math.abs(hoist-nearest.z)?mast:nearest);
      panel.mast.area+=panel.plan.area;
    }
    for (const [i,mast] of masts.entries()) {
      // The reference pressure uses the same area/displacement units as fx/fz.
      mast.capacity=72*mast.area/totalArea*ship.drive*(.011/.6125);
      mast.maxBend=Math.min(.28,.022*(mast.top-mast.base));
      field.set([mast.z,mast.base,mast.invSpan,0],i*4);
    }
    return {plan:mastPlan,masts,field,bend,time:0,taut:false,random:mulberry32(0x51a17),
      event:{id:0,time:-Infinity,mast:null,level:0}};
  },
  begin(state) {
    for (const mast of state.masts) {mast.x=0; mast.zForce=0;}
  },
  load(panel,fx,fz) {
    const mast=panel.mast;
    const lever=clamp((panel.y-mast.base)*mast.invSpan,0,1);
    mast.x+=fx*lever; mast.zForce+=fz*lever;
  },
  finish(state,dt) {
    state.time+=dt;
    let peak=null;
    for (let i=0;i<state.masts.length;i++) {
      const mast=state.masts[i], load=Math.hypot(mast.x,mast.zForce);
      // The spar stops bending at its rated load; the canvas can still be asked for more.
      mast.use=load/Math.max(.01,mast.capacity);
      const target=clamp(mast.use,0,1);
      const scale=target*mast.maxBend/Math.max(.001,load);
      const gain=-Math.expm1(-dt/(target>mast.load?.11:.34)), previous=mast.load;
      mast.load+=(target-mast.load)*gain;
      mast.rate=dt>0?(mast.load-previous)/dt:0;
      mast.bendX+=(mast.x*scale-mast.bendX)*gain;
      mast.bendZ+=(mast.zForce*scale-mast.bendZ)*gain;
      state.bend[i*4]=mast.bendX; state.bend[i*4+1]=mast.bendZ;
      if (!peak || mast.load>peak.load) peak=mast;
    }
    const taut=state.taut?peak.load>.38:peak.load>=.64;
    if (taut && !state.taut && state.time-state.event.time>.65) {
      state.event.id++;
      state.event.time=state.time;
      state.event.mast=peak;
      state.event.level=clamp(.43+.23*peak.rate,.38,1);
    }
    state.taut=taut;
  },
  // A tear mended at sea holds, but the seam still spills a little wind.
  hole:torn=>torn ? torn.size*(torn.mended ? .18 : 1) : 0,
  // Canvas works loose while it carries more than the rig is rated for, and recovers once it is
  // eased. Returns the sail that gives way, by its place in the rig, or -1.
  wear(rig,dt,exposed) {
    let parted=-1;
    for (const mast of rig.strain.masts) {
      const over=mast.use-1;
      mast.fatigue=exposed ? clamp(mast.fatigue+dt*(over>0 ? Math.min(over,.6)/tearingLoad : over*.12),0,1) : 0;
      if (mast.fatigue<1) continue;
      let pull=0;
      rig.loads.forEach((panel,i)=>{
        const load=panel.mast===mast ? Math.abs(panel.pressure)*panel.plan.area*panel.open : 0;
        if (load>pull) {pull=load; parted=i;}
      });
      mast.fatigue=.35;
    }
    return parted;
  },
  // How far the warning has come: the canvas shakes and the ropes and timber complain from here on.
  // Easing the sail quiets them at once, though the cloth takes longer to recover.
  warning:mast=>mast ? smooth(.12,.8,mast.fatigue)*smooth(.6,1,mast.load) : 0,
  // Match rigFlexOffset in the vertex shaders. All rest coordinates are in
  // boat space, including sail corners moved by the sheet or halyard.
  offset(strain,y,z) {
    const masts=strain.masts;
    const offset=mast=>{
      const h=clamp((y-mast.base)*mast.invSpan,0,1);
      const weight=h*h*(2-h);
      return [weight*mast.bendX,weight*mast.bendZ];
    };
    if (masts.length===1) return offset(masts[0]);
    const a=masts.length===2 || z<masts[1].z ? masts[0] : masts[1];
    const b=a===masts[0]?masts[1]:masts[2];
    const t=smooth(a.z,b.z,z), left=offset(a), right=offset(b);
    return [lerp(left[0],right[0],t),lerp(left[1],right[1],t)];
  }
};

export { RigStrain };
