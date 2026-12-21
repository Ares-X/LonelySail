import { M4, clamp, add3, cross3, norm3, scale3 } from '../core/math.js';

const upperArm=.335, forearm=.292;
const minus=(a,b)=>a.map((v,i)=>v-b[i]);

// A braced angler plants both feet inside the starboard cockpit. Work in
// hull coordinates: the same arms and rod heel together before rendering.
function rodBrace(hull,base) {
  const x=base[0]+.59,z=base[2]-2.58;
  const feet=[z-.15,z+.15].map(at=>[x,hull.cockpit?hull.walkable(x,at):base[1]+.503,at]);
  const y=(feet[0][1]+feet[1][1])*.5+1.14;
  return {feet,shoulders:[[x+.37,y,z+.185],[x+.29,y,z-.185]]};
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
function rodArms(brace,rod,crankAngle) {
  const pinY=-.045*Math.cos(crankAngle)+.041*Math.sin(crankAngle);
  const pinZ=-.045*Math.sin(crankAngle)-.041*Math.cos(crankAngle);
  const wrists=[M4.xform(rod,[-.111,-.067,-.111]),M4.xform(rod,[.174,-.147+pinY,.082+pinZ])];
  const centre=scale3(add3(...wrists),.5);
  // Follow the handle with the upper body, keeping the feet planted.
  const lean=scale3([
    clamp(centre[0]-brace.shoulders[0][0],-.14,.18),
    clamp(centre[1]-brace.shoulders[0][1]+.14,-.57,.37),
    clamp(centre[2]-brace.feet[0][2],-.16,.10)
  ],brace.flex);
  const shoulders=brace.shoulders.map(p=>add3(p,lean));
  const elbows=wrists.map((wrist,i)=>elbowAt(shoulders[i],wrist,[.12,-1,i===0?.34:-.34]));
  return elbows.every(Boolean)?{shoulders,elbows,wrists}:null;
}

export { rodArms, rodBrace };

// Keep the line already on the spool. It lengthens only if the caller has
// actually released line. During the lift the wrists lower to keep the same
// length when the fish swings inward or comes down to the sole.
function braceRod(brace,rod,along,force,paid,axis,crankAngle,sample) {
  const extension=force/160;
  const length=paid;
  const tip=add3(rod.tip,scale3(axis,length+extension-along));
  // A hand can change the rod pitch around the loaded guide. It cannot
  // move the guide sideways or bend the line to gain reach.
  for(const angle of [0,-.07,.07,-.14,.14]){
    const shape=angle===0 ? rod : sample(rod.yaw,rod.pitch+angle);
    const shift=minus(tip,shape.tip);
    const grip=add3(shape.grip,shift);
    const model=M4.trs(grip,shape.yaw,shape.pitch,shape.roll);
    const arms=rodArms(brace,model,crankAngle);
    if(arms)return {grip,tip,model,arms,length,shift,yaw:shape.yaw,pitch:shape.pitch,roll:shape.roll};
  }
  return null;
}

export { braceRod };
