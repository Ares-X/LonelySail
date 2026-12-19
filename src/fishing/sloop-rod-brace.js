import { M4, add3, cross3, norm3, scale3 } from '../core/math.js';

const upperArm=.335, forearm=.292;
const minus=(a,b)=>a.map((v,i)=>v-b[i]);

// A braced angler plants both feet inside the starboard cockpit. Work in
// hull coordinates: the same arms and rod heel together before rendering.
function sloopRodBrace(hull) {
  const z=-2.58, x=.59;
  const feet=[[x,hull.walkable(x,z-.15),z-.15],[x,hull.walkable(x,z+.15),z+.15]];
  const y=(feet[0][1]+feet[1][1])*.5+1.14;
  return {feet, shoulders:[[.96,y,z+.185],[.88,y,z-.185]]};
}

function elbowAt(shoulder,wrist,pole) {
  const span=minus(wrist,shoulder), length=Math.hypot(...span);
  // Do not stretch a sleeve to fix an unreachable handle pose.
  if(length>=upperArm+forearm || length<=upperArm-forearm)return null;
  const axis=scale3(span,1/length), a=(upperArm**2-forearm**2+length**2)/(2*length);
  const plane=norm3(cross3(cross3(axis,pole),axis));
  return add3(add3(shoulder,scale3(axis,a)),scale3(plane,Math.sqrt(upperArm**2-a*a)));
}

// The original cork glove ends at this cuff. The other cuff follows the
// actual crank pin, not a second copy of the rigid cork glove arm.
function sloopRodArms(brace,rod,crankAngle) {
  const pinY=-.045*Math.cos(crankAngle)+.041*Math.sin(crankAngle);
  const pinZ=-.045*Math.sin(crankAngle)-.041*Math.cos(crankAngle);
  const wrists=[M4.xform(rod,[-.111,-.067,-.111]),M4.xform(rod,[.174,-.147+pinY,.082+pinZ])];
  const elbows=wrists.map((wrist,i)=>elbowAt(brace.shoulders[i],wrist,[.12,-1,i===0?.34:-.34]));
  return elbows.every(Boolean)?{shoulders:brace.shoulders,elbows,wrists}:null;
}

export { sloopRodArms, sloopRodBrace };

// Keep the line already on the spool. It lengthens only if the caller has
// actually released line. During the lift the wrists lower to keep the same
// length when the fish swings inward or comes down to the sole.
function braceSloopRod(brace,rod,along,force,paid,axis,crankAngle,winding,sample) {
  const extension=force/160;
  const length=winding ? Math.min(along-extension,paid) : paid;
  const tip=add3(rod.tip,scale3(axis,length+extension-along));
  // A hand can change the rod pitch around the loaded guide. It cannot
  // move the guide sideways or bend the line to gain reach.
  for(const angle of [0,-.07,.07,-.14,.14]){
    const shape=angle===0 ? rod : sample(rod.yaw,rod.pitch+angle);
    const shift=minus(tip,shape.tip);
    const grip=add3(shape.grip,shift);
    const model=M4.trs(grip,shape.yaw,shape.pitch,shape.roll);
    const arms=sloopRodArms(brace,model,crankAngle);
    if(arms)return {grip,tip,model,arms,length,shift,yaw:shape.yaw,pitch:shape.pitch,roll:shape.roll};
  }
  return null;
}

export { braceSloopRod };
