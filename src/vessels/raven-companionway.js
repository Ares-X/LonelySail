// Night Raven shop-fit witness, in Y-up ship-local metres. Source of coordinates is the
// actual c334 port approach and raised quarterdeck, not edited art or an alternate hull.
export function ravenCompanionway({x=-.77, frontZ=-2.09, landingZ=-3.56,
  floorY=.89908, landingY=2.2942013793103446}={}) {
  const positions=[], colors=[], tags=[];
  const oak=[.156,.101,.066], tread=[.265,.188,.130], arris=[.316,.239,.164], soot=[.051,.046,.035];
  const rise=(landingY-floorY)/6, going=(frontZ-landingZ)/6;
  function face(q, c, tag, invert=false) {
    for(const i of invert ? [0,2,1,0,3,2] : [0,1,2,0,2,3]) { positions.push(...q[i]); colors.push(...c); }
    tags.push(tag,tag);
  }
  function solid(a,b, shades, tag, bottom=true, top=true, invert=false) {
    if(bottom) face([...a].reverse(),shades[0],tag,invert);
    if(top) face(b,shades[1],tag,invert);
    for(let i=0;i<4;i++){ const n=(i+1)%4;face([a[i],a[n],b[n],b[i]],shades[2+i%2],tag,invert); }
  }
  function timber(x0,x1, y0,y1, z0,z1, c, tag) {
    const q=y=>[[x0,y,z1],[x1,y,z1],[x1,y,z0],[x0,y,z0]];
    solid(q(y0),q(y1),[c,c,c,c],tag);
  }
  function string(x, ay,az, by,bz, hw, hh, c, tag) {
    const l=Math.hypot(by-ay,bz-az), ry=(az-bz)*hh/l, rz=(by-ay)*hh/l;
    const q=(yy,zz)=>[[x-hw,yy-ry,zz-rz],[x+hw,yy-ry,zz-rz],
      [x+hw,yy+ry,zz+rz],[x-hw,yy+ry,zz+rz]];
    solid(q(ay,az),q(by,bz),[c,c,c,c],tag,true,true,true);
  }
  const treadLedger=[];
  for(let i=0;i<6;i++){
    const z=frontZ-i*going,y=floorY+(i+1)*rise,nose= z+.010;
    const back=i===5 ? landingZ : z-going;
    const section=(y,lo,hi)=>[[x-.36,y,hi],[x+.36,y,hi],[x+.36,y,lo],[x-.36,y,lo]];
    const narrow=section(y,back+.004,nose-.010), wide=section(y-.014,back,nose);
    // Keep no internal face at the change in section; the top keeps a real worn 14 mm bevel.
    const tag=`tread-${i+1}`;
    solid(section(y-.041,back,nose),wide,[oak,oak,oak,oak],tag,true,false);
    solid(wide,narrow,[tread,tread,arris,oak],tag,false,true);
    treadLedger.push({xRange:[x-.36,x+.36],trueTopY:y,supportZ:[back+.004,nose-.010]});
  }
  for(const side of [-1,1]){
    const q=x+side*.38, baseTag=side===-1?'port':'inner';
    string(q,floorY+.057,frontZ+.048,landingY-.079,landingZ+.009,.043,.048,oak,baseTag+' stringer');
    timber(q-.048,q+.048,floorY-.006,floorY+.095,frontZ-.036,frontZ+.106,oak,baseTag+' shoe');
    timber(q-.045,q+.045,landingY-.157,landingY-.031,landingZ-.011,landingZ+.094,oak,baseTag+' landing cleat');
    for(const i of [0,2,5]){
      const z=frontZ-(i+.32)*going,y=floorY+(i+1)*rise;
      timber(q-.036,q+.036,y-.038,y+.742,z-.027,z+.027,oak,baseTag+' newel '+i);
      timber(q-.038,q+.038,y-.037,y+.020,z-.031,z+.031,soot,baseTag+' collar '+i);
    }
    string(q,floorY+rise+.740,frontZ-.0784,landingY+.740,landingZ+.185,
      .038,.032,oak,baseTag+' handrail');
  }
  return { positions, colors, tags, treadLedger };
}
