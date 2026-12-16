import { DEPARTURE, Globe } from '../world/geography.js';
import { Chart } from '../navigation/chart.js';
import { EncounterNetwork } from './encounter-network.js';

const EncounterInvite = {
  read(hash) {
    const match=/^#sail-with=1,([a-f\d-]{36}),(-?\d{1,7}),(-?\d{1,7})$/i.exec(hash);
    if (!match || !EncounterNetwork.id.test(match[1])) return null;
    const [x,z]=[Number(match[2]),Number(match[3])];
    return Chart.canMarkCommunityWaypoint(x,z) ? {code:match[1].toLowerCase(),x,z} : null;
  },

  departureNear({x,z}) {
    for (let i=0;i<8;i++) {
      const bearing=i*Math.PI/4;
      const spawnX=Globe.xNear(Math.round(x+76*Math.sin(bearing)),DEPARTURE.x);
      const spawnZ=Math.round(z+76*Math.cos(bearing));
      if (Chart.canMarkCommunityWaypoint(spawnX,spawnZ) && Globe.clearLeg(x,z,spawnX,spawnZ)) {
        return {x:spawnX,z:spawnZ,heading:Math.atan2(Globe.dx(x-spawnX),z-spawnZ)};
      }
    }
    return null;
  },

  meetingAt(boatX,boatZ) {
    const x=Globe.xNear(Math.round(boatX),DEPARTURE.x), z=Math.round(boatZ);
    const meeting={x,z};
    return Chart.canMarkCommunityWaypoint(x,z) && this.departureNear(meeting) ? meeting : null;
  },

  link(code,{x,z}) {
    const url=new URL('/',location.origin);
    url.searchParams.set('practice','companion');
    url.hash=`sail-with=1,${code},${x},${z}`;
    return url.href;
  }
};

export { EncounterInvite };
