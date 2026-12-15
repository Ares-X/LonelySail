// Horizontal reach of the seabed-to-bow rode. Buoyancy still owns heave,
// pitch and roll; a slack line neither steers the bow nor damps the hull.
export function holdAnchorRode(boat,bow,reach,cx,cz,fx,fz,dt) {
  const x=cx+bow*fx,z=cz+bow*fz,span=Math.hypot(x,z);
  if(span<=reach) return;
  const fore=(x*fx+z*fz)/span, side=(x*fz-z*fx)/span, arm=bow*side;
  const beam=boat.ship.beam+2*boat.ship.hullOffset;
  const yawRg2=(boat.ship.length**2+beam**2)/12;
  const radial=fore*boat.u+side*boat.v+arm*boat.yawRate;
  // Critically damp the extension at the fairlead, not the entire boat.
  // The implicit update permits an inward velocity to unload the rode
  // without ever turning its tension into a push.
  const omega=4, damping=2*omega+dt*omega**2;
  const impulse=dt*Math.max(0,omega**2*(span-reach)+damping*radial)/
    ((1+dt*damping)*(1+arm**2/yawRg2));
  boat.u-=impulse*fore;
  boat.v-=impulse*side;
  boat.yawRate-=impulse*arm/yawRg2;
}
