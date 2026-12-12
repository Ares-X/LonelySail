import { Globe, tabletSite } from './geography.js';
import { fleetHalfBeam } from '../vessels/hull-geometry.js';

// Convex side projection of the east toe above y = 0.12 m.
// Metres relative to the charted site, measured from the common [20.3, 4.1]
// basal splinter in buildDagonTablet. This footprint does not flatten the seabed.
const foot = [
  [10.485,29.850], [11.055,29.685], [12.761,29.335], [13.158,29.311], [23.568,31.256],
  [24.041,31.371], [27.514,32.544], [28.198,34.704], [28.079,34.846], [26.158,36.200],
  [26.081,36.200], [19.489,35.364], [16.434,34.518], [11.090,33.038]
];

function edges(points) {
  return points.map(([x,z],i)=>{
    const [u,v]=points[(i+1)%points.length], dx=u-x, dz=v-z, length=Math.hypot(dx,dz);
    return [-dz/length,dx/length];
  });
}
const axes=edges(foot);

export function dagonFootContact(wx,wz,sinH,cosH,ship) {
  const x=Globe.dx(wx-tabletSite.x),z=wz-tabletSite.z;
  const reach=ship.length*.5+ship.beam+ship.hullOffset;
  if(x<10-reach || x>29+reach || z<29-reach || z>37+reach) return null;

  // Sample the narrowing planks near the bow as well as midships.
  // The stem projects beyond the waterplane and the planking stands outside it.
  const half=ship.length*.5;
  const stations=[half*1.035,half*.99,half*.94,half*.86,half*.65,0,-half*.65,-half];
  const widthAt=long=>long>half ? 0 : ship.hullOffset+fleetHalfBeam(ship,long)+ship.beam*.025;
  const side=sign=>stations.flatMap(long=>{
    const width=widthAt(long);
    if(sign<0 && width===0)return [];
    return [[sinH*long+cosH*width*sign,cosH*long-sinH*width*sign]];
  });
  const hull=[...side(1),...side(-1).reverse()];
  let contact=null;
  for(const [ax,az] of [...axes,...edges(hull)]){
    let rockLo=Infinity,rockHi=-Infinity,hullLo=Infinity,hullHi=-Infinity;
    const projections=[];
    for(const [u,v] of foot){
      const dot=(u-x)*ax+(v-z)*az;
      rockLo=Math.min(rockLo,dot);rockHi=Math.max(rockHi,dot);
    }
    for(const [u,v] of hull){
      const dot=u*ax+v*az;
      projections.push(dot);hullLo=Math.min(hullLo,dot);hullHi=Math.max(hullHi,dot);
    }
    const positive=hullHi-rockLo,negative=rockHi-hullLo;
    if(positive<=0||negative<=0)return null;
    const depth=Math.min(positive,negative);
    if(contact && depth>=contact.depth)continue;
    const sign=positive<negative?1:-1, extreme=sign>0?hullHi:hullLo;
    let rx=0,rz=0,count=0;
    for(const [i,dot] of projections.entries())if(Math.abs(dot-extreme)<1e-6){
      rx+=hull[i][0];rz+=hull[i][1];count++;
    }
    contact={nx:sign*ax,nz:sign*az,depth,lever:sign*(rz*ax-rx*az)/count};
  }
  return contact;
}
