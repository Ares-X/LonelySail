import { add3, norm3, scale3, smooth } from '../core/math.js';

const sub=(a,b)=>a.map((v,i)=>v-b[i]);
const floatMass=.022, stemEyeHeight=.179;
const gravity=9.81;
// Two ropes are stretched in series. Their combined dry stiffness is 160 N/m.
const guideStiffness=200, leaderStiffness=800;

function liftRig(mouth,eye,fishMass) {
  return {eye, mouth, eyeSpeed:[0,0,0], fishSpeed:[0,0,0], fishMass, load:0};
}

// One free body at each end of the leader. The float pin shares the main
// line and leader, so it changes both spans rather than following the fish
// as a graphic. Rope never transmits compression.
function pull(near,far,limit,invA,invB,compliance,tension) {
  const span=sub(far,near), length=Math.hypot(...span);
  const change=Math.max(-tension,(length-limit-compliance*tension)/(invA+invB+compliance));
  if(change===0)return tension;
  const axis=scale3(span,change/length);
  for(let i=0;i<3;i++){
    if(invA)near[i]+=axis[i]*invA;
    far[i]-=axis[i]*invB;
  }
  return tension+change;
}

function liftRigStep(rig,tip,main,leader,water,dt) {
  const steps=Math.ceil(dt*240), h=dt/steps;
  const invFloat=1/floatMass,invFish=1/rig.fishMass;
  const mainCompliance=1/guideStiffness/(h*h), leaderCompliance=1/leaderStiffness/(h*h);
  for(let j=0;j<steps;j++){
    const oldEye=rig.eye,oldMouth=rig.mouth,axis=norm3(sub(tip,oldMouth));
    const volumeCentre=add3(oldEye,scale3(axis,stemEyeHeight+.04));
    const floatWet=smooth(-.075,.075,water(volumeCentre)-volumeCentre[1]);
    const fishWet=smooth(-.09,.06,water(oldMouth)-oldMouth[1]);
    const accelerate=(p,v,wet,buoy,drag)=>{
      const nextSpeed=scale3(v,Math.exp(-h*drag));
      nextSpeed[1]-=h*gravity*(1-wet*buoy);
      return add3(p,scale3(nextSpeed,h));
    };
    const eye=accelerate(oldEye,rig.eyeSpeed,floatWet,3.6,1.8+floatWet*14);
    const mouth=accelerate(oldMouth,rig.fishSpeed,fishWet,.96,.21*invFish+fishWet*5);
    let linePull=0,leaderPull=0;
    for(let pass=0;pass<6;pass++){
      linePull=pull(tip,eye,main,0,invFloat,mainCompliance,linePull);
      leaderPull=pull(eye,mouth,leader,invFloat,invFish,leaderCompliance,leaderPull);
    }
    rig.eyeSpeed=scale3(sub(eye,oldEye),1/h);
    rig.fishSpeed=scale3(sub(mouth,oldMouth),1/h);
    rig.eye=eye; rig.mouth=mouth; rig.load=linePull/(h*h);
  }
}

// The stem is painted along local Y. Use the eye itself for line attachment
// and orient away from it along the actual loaded float span.
function liftFloatFrame(rig,tip) {
  const up=norm3(sub(tip,rig.eye));
  return {up,centre:add3(rig.eye,scale3(up,stemEyeHeight))};
}
export { liftRig, liftRigStep, liftFloatFrame };
