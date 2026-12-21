import { smooth } from '../core/math.js';
import { DEPARTURE, Globe } from './geography.js';

// Eclipses of the sun and the moon (#94). Nothing announces them at sea; the sky (sky.js) shows them.
// Twice in each 48-day year of the weather clock an eclipse season brings one of each, a few days apart, on the local
// ship's clock: the sun's from late morning to early afternoon, the moon's around midnight. The moon's shadow runs along a
// band of latitude: inside it the sun is covered whole, farther off less of it, and beyond some thirty degrees none. The
// earth's shadow falls on the moon wherever it is night. Bands fall within forty-five degrees of the home waters.
// Lengths are in the radii of the disk covered, times in hours of the ship's clock (a minute of play each). The moon's disk
// is a little larger than the sun's, so the sun can be covered whole. These are the game's pace, not the earth's: the
// moon is slowed about the middle so totality on the band's middle lasts some seventy-five seconds of play, with the
// partial phases about three hours of the clock each side; the moon's own totality lasts up to a hundred seconds.
const SEASON_DAYS=24, MOON=1.03, SUN_CONTACT=1+MOON;
const BAND=3.5, REACH=35, HOME_LATITUDE=90*Globe.latitude(DEPARTURE.z);
// The earth's shadow, in moon radii: the dark core and the half shadow about it.
const UMBRA=2.6, PENUMBRA=4.6, MOON_PACE=2;
// The sky in totality: the deep blue of half an hour after sunset overhead, and all round the horizon amber light from the
// sunlit air beyond the shadow, which the low clouds and the sea catch too.
const DUSK_ZENITH=[.006,.015,.05], DUSK_HORIZON=[.06,.042,.03];

// MurmurHash3's finaliser over the season and what is drawn for it.
const hash=(k,salt)=>{
  let h=Math.imul(k,0x9e3779b1)+Math.imul(salt,0x85ebca6b)|0;
  h=Math.imul(h^h>>>16,0x85ebca6b); h=Math.imul(h^h>>>13,0xc2b2ae35); h^=h>>>16;
  return (h>>>0)/4294967296;
};
// The share of a unit disk covered by a disk of radius r whose centre is c away.
function covered(c,r) {
  if (c>=1+r) return 0;
  if (c<=Math.abs(r-1)) return r>=1 ? 1 : r*r;
  const a=Math.acos((c*c+1-r*r)/(2*c)), b=Math.acos((c*c+r*r-1)/(2*c*r));
  return (a+r*r*b-.5*Math.sqrt((-c+1+r)*(c+1-r)*(c-1+r)*(c+1+r)))/Math.PI;
}
// How far the moon has passed the middle of the sun's eclipse, slowed about it.
const solarTrack=hours=>.03198*hours+.04104*hours**3, SOLAR_HALF=3.6;

const Eclipse={
  // The k-th season's two eclipses: the hour of the ship's clock each is deepest at (counted from day 0), the latitude the
  // sun's is total along, how far the moon passes from the middle of the earth's shadow, and how dark the shadow is
  // (Danjon's scale, 1 dark brown to 3.5 bright copper).
  season(k) {
    const day=k*SEASON_DAYS+3+Math.floor(16*hash(k,1));
    const moonDay=day+(hash(k,2)<.5 ? -1 : 1)*(3+Math.floor(5*hash(k,3)));
    return {
      sun:{peak:24*day+11.5+hash(k,4),band:HOME_LATITUDE+90*(hash(k,5)-.5)},
      moon:{peak:24*moonDay+23.2+1.6*hash(k,6),miss:3.2*hash(k,7),danjon:1+2.5*hash(k,8)}
    };
  },
  // sun: [along, across] the moon's centre from the sun's in sun radii, the sunlight left, the corona's strength.
  // moon: [along, across] the earth's shadow from the moon's centre in moon radii, the moonlight left, Danjon's scale.
  sun:[0,0,1,0], moon:[0,9,1,2],
  // Under the moon's shadow the sky darkens with the sunlight left, toward late dusk in totality. zen, hor and glow are
  // changed in place.
  // daylight: the sun above the horizon; clear: the sky's clearness toward the sun, which the corona shows through.
  // Returns how deep in the shadow the sky is, for the stars and the exposure.
  dim(zen,hor,glow,daylight,clear) {
    const left=this.sun[2];
    this.sun[3]*=daylight*clear;
    if (left>=1) return 0;
    const deep=smooth(.6,1,1-left)*daylight;
    for (let i=0;i<3;i++) { zen[i]=zen[i]*left+DUSK_ZENITH[i]*deep; hor[i]=hor[i]*left+DUSK_HORIZON[i]*deep; glow[i]*=left; }
    return deep;
  },
  // time: the weather clock (60 a ship hour); hour: the local ship's clock; latitude: the vessel's, from -1 to 1.
  update(time,hour,latitude) {
    // The weather clock counts the days, the local clock the hour.
    const hours=shipHours(time,hour);
    this.sun=[0,0,1,0]; this.moon=[0,9,1,2];
    const k=Math.floor(hours/24/SEASON_DAYS);
    for (let i=k-1;i<=k+1;i++) {
      const {sun,moon}=this.season(i);
      const p=hours-sun.peak;
      if (Math.abs(p)<SOLAR_HALF) {
        const off=Math.abs(90*latitude-sun.band);
        const across=off<BAND ? (MOON-1)*off/BAND : MOON-1+(off-BAND)/(REACH-BAND)*(SUN_CONTACT-(MOON-1));
        const along=solarTrack(p), light=1-covered(Math.hypot(along,across),MOON);
        if (across<SUN_CONTACT) this.sun=[along,across,light,1-Math.min(1,light/.003)];
      }
      const q=hours-moon.peak;
      if (Math.abs(q)<3) {
        const along=MOON_PACE*q, c=Math.hypot(along,moon.miss), dark=covered(c,UMBRA);
        const light=(1-dark)*(1-.5*covered(c,PENUMBRA))+dark*.012*moon.danjon;
        this.moon=[-along,-moon.miss,light,moon.danjon];
      }
    }
  }
};

// The sky and the almanac must agree at midnight, including after a rest
// or a change of longitude. The clock reads local hours, not UTC.
function shipHours(time,hour) {
  return 24*Math.round((time/60-hour)/24)+hour;
}

export function nextEclipse(time,hour) {
  const now=shipHours(time,hour), k=Math.floor(now/24/SEASON_DAYS);
  let next=null;
  // A lunar eclipse can fall outside the season containing its solar one.
  for(let i=k-1;i<=k+1;i++){
    const {sun,moon}=Eclipse.season(i);
    for(const event of [sun,moon]){
      if(event.peak<=now || (next && event.peak>=next.peak))continue;
      const days=Math.floor(event.peak/24)-Math.floor(now/24);
      if(days>5)continue;
      next={...event,days,kind:event===sun?'solar':moon.miss<=UMBRA-1?'lunar':'partial'};
    }
  }
  return next;
}

// A faint corona also exists just outside totality. Use disk geometry for
// contact and the rendered light for visibility, not a near-black threshold.
export function visibleTotality(sky,withinFrame) {
  const [x,y,left,corona]=Eclipse.sun;
  if(left===0 && Math.hypot(x,y)<=MOON-1 && corona>.25 && sky.sunDir[1]>.03 && withinFrame(sky.sunDir))
    return 'solarTotality';
  const [u,v,moonlight]=Eclipse.moon;
  if(Math.hypot(u,v)<=UMBRA-1 && sky.moonDir[1]>.03 && sky.moonDisk[0]>.25*moonlight && withinFrame(sky.moonDir))
    return 'lunarTotality';
}

export { Eclipse };
