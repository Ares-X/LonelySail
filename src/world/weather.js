import sceneLabels, { authoredPlace, authoredWeather } from '../core/scene-identifiers.js';
import { Boat } from '../vessels/boat-state.js';
import { Globe, HARBOURS, SeaRegions, elderBanks, homeBayShore, inkSeaMark, sleeperBank } from './geography.js';
import { northernFog, placePoint, places, weatherRiskOverlays, worldDatum } from './layout.js';
import { isVoyagePreview } from '../voyage/catalog.js';
import { makeTexture, writeTexture } from '../render/gpu.js';
import { angWrap, clamp, lerp, mix3, smooth, bearingDeg } from '../core/math.js';
import { SHOWER_INV_WIDTH } from '../shaders/sky.js';
import { Waves } from './waves.js';
import { Sky } from './sky.js';
import { S } from '../voyage/state.js';
import { seaClimateAt, seasonPhaseAt } from './climate.js';
import { polarFogAt } from './polar-passages.js';
import { OVR, rlyehFront } from './weather-presets.js';

// A clear horizon contains only the charted reefs. Regional fog, downpours and
// storm fronts uncover the offshore fields. This gate also drives the deep-water trace.
function elderWeather(w) {
  return Math.max(smooth(.26,.50,w.fogA),smooth(.40,.86,w.rain),smooth(.46,.87,w.storm));
}

/* ---------------- World fields: climate & weather tied to position ---------------- */
function ihash(ix, iz, s) {
  let h = Math.imul(ix | 0, 374761393) ^ Math.imul(iz | 0, 668265263) ^ Math.imul(s | 0, 2246822519);
  h = Math.imul(h ^ (h >>> 13), 1274126177); h ^= h >>> 16; return (h >>> 0) / 4294967296;
}
function vnJ(x, z, s) {
  const ix = Math.floor(x), iz = Math.floor(z), fx = x - ix, fz = z - iz;
  const ux = fx * fx * (3 - 2 * fx), uz = fz * fz * (3 - 2 * fz);
  const a = ihash(ix, iz, s), b = ihash(ix + 1, iz, s), c = ihash(ix, iz + 1, s), d = ihash(ix + 1, iz + 1, s);
  return a + (b - a) * ux + (c - a) * uz + (a - b - c + d) * ux * uz;
}
function fbmJ(x, z, s, oct) {
  let a = 0.5, t = 0, n = 0;
  for (let i = 0; i < oct; i++) { t += a * vnJ(x, z, s + i * 101); n += a; const x2 = 1.6 * x - 1.2 * z + 3.1; z = 1.2 * x + 1.6 * z + 1.7; x = x2; a *= 0.5; }
  return t / n;
}
const SEED = 7;
const Field = {
  drift(t) { return [t * 8, t * 13]; },
  // In coordinates travelling with the air mass, a broad cloud shield wraps a narrower rain band.
  // Blend the two adjacent images near the date line. Weather can drift
  // through that meridian without revealing a change of noise seed.
  periodic(x,z,t,sampler){
    const local=Globe.dx(x-worldDatum.x), center=worldDatum.x+local;
    const first=sampler(center,z,t), blend=.5*smooth(.42,.50,Math.abs(local)/Globe.width);
    if(blend>0){
      const other=sampler(center-Math.sign(local)*Globe.width,z,t);
      for(const k of Object.keys(first)) first[k]=lerp(first[k],other[k],blend);
    }
    return first;
  },
  air(x,z){return this.periodic(x,z,0,this.airBand);},
  airBand(x, z) {
    const bend = fbmJ(x / 14500, z / 14500, SEED + 2, 3);
    const phase = ((x - worldDatum.x) * .48 + (z - worldDatum.z) * .88) / 8500 + .46 + .32 * (bend - .5);
    const edge = Math.abs(phase - Math.round(phase));
    const shield = 1 - smooth(.13, .345, edge);
    const moisture = 1 - fbmJ(x / 7700, z / 7700, SEED + 4, 3);
    const storm = (1 - smooth(.032, .165, edge)) * lerp(.44, 1, smooth(.26, .58, moisture));
    const patches = smooth(.32, .72, fbmJ(x / 2600, z / 2600, SEED + 3, 4));
    const cover = lerp(.05 + .60 * patches, .91 + .09 * moisture, shield);
    return { cover, storm };
  },
  sample(wx, wz, t) {
    const drift=this.drift(t);
    return {...this.air(wx-drift[0],wz-drift[1]),...this.periodic(wx,wz,t,this.waterFields)};
  },
  waterFields(wx,wz,t){
    const d=Field.drift(t), latitude=Math.abs(Globe.latitude(wz));
    const current=smooth(.32,.68,fbmJ(wx/24000,wz/24000,SEED+1,3));
    return {
      warm: .68*(1-smooth(.16,.86,latitude))+.32*current,
      fog: smooth(0.58, 0.74, fbmJ((wx - d[0] * 0.5) / 4200, (wz - d[1] * 0.5) / 4200, SEED + 5, 3)),
      calm: smooth(0.6, 0.74, fbmJ(wx / 4600, wz / 4600, SEED + 6, 3)),
      cirr: fbmJ(wx / 7000 + t / 4000, wz / 7000, SEED + 7, 2),
      whale: smooth(0.42, 0.62, fbmJ(wx / 8000, wz / 8000, SEED + 9, 2)),
      archi: smooth(0.45, 0.68, fbmJ(wx / 11000, wz / 11000, SEED + 10, 3)),
      windN: fbmJ(wx / 9000 + t / 2500, wz / 9000, SEED + 11, 2),
      swellN: fbmJ(wx / 20000, wz / 20000, SEED + 12, 2),
    };
  }
};

const seaRiskLevels=[
  null,
  {label:sceneLabels['safe-waters'],chance:0,crest:0,ink:'#36625b'},
  {label:sceneLabels['ordinary-waters'],chance:.05,crest:2.4,ink:'#755d3f'},
  {label:sceneLabels['dangerous-waters'],chance:.25,crest:3.65,ink:'#984a32'},
  {label:sceneLabels['abyssal-waters'],chance:.50,crest:4.7,ink:'#62426a'}
];
const climateBySea=new Map(places.filter(place=>place.kind==='sea').map(({id,climate})=>[id,climate]));
const weatherSeas=new Map(SeaRegions.places.map((area,slot)=>[area.id,{area,slot,climate:climateBySea.get(area.id)}]));
const seasonalSeas=[...weatherSeas.values()].filter(sea=>sea.climate.wetSeason);
const mirrorSea=weatherSeas.get('cloud-mirror'), sunsetSea=weatherSeas.get('rose-swell');
const tideSea=weatherSeas.get('star-tide'), shoalSea=weatherSeas.get('flying-fish');
const gyreSea=weatherSeas.get('lantern-gyre'), passageSea=weatherSeas.get('squall-passage');
const atollSea=weatherSeas.get('verdant-atoll'), polarSea=weatherSeas.get('polar-drift');
const copperSea=weatherSeas.get('copper-current'), roaringSea=weatherSeas.get('roaring-westerlies');
const southIceSea=weatherSeas.get('south-polar-drift');
const riskAnchors={'home-bay-shore':homeBayShore,'sleeper-bank':sleeperBank,'ink-sea':inkSeaMark};
const calmFloors=new Map(weatherRiskOverlays.filter(area=>area.calmFloor!==undefined).map(area=>[area.id,area.calmFloor]));

function riskArea(geometry,{level,stormSeed}) {
  return {...geometry,level,...seaRiskLevels[level],seed:stormSeed};
}
function riskOverlay(config) {
  const {id,name,crossing,innerSea,anchorId,radius}=config;
  if (innerSea) {
    const {area}=weatherSeas.get(innerSea);
    return riskArea({...area,id,name,R:area.inner},config);
  }
  if (crossing) {
    // The whole crossing between the quays is sheltered, with room to tack either side.
    const [home,cape]=crossing.map(placePoint);
    const dx=Globe.dx(cape.x-home.x), dz=cape.z-home.z, half=Math.hypot(dx,dz)/2, R=half+config.endPadding;
    return riskArea({id,name,x:home.x+dx/2,z:home.z+dz/2,R,aspect:config.halfWidth/R,cos:dx/(2*half),sin:dz/(2*half),phase:0},config);
  }
  const {x,z,name:anchorName,along,across}=riskAnchors[anchorId];
  return riskArea({id,name:name??anchorName,x,z,R:radius??along,aspect:across===undefined?1:across/along,cos:1,sin:0,phase:0},config);
}

const SeaRisk = {
  window:360, cell:6400, areas:null,
  openWater:{...seaRiskLevels[2],id:'open-water',name:authoredPlace('open-water'),level:2},
  current:null, severity:0, fronts:[],
  encounterState:{id:0,bearing:0,seconds:0,height:0,impact:false},
  regions() {
    if (this.areas) return this.areas;
    const priority=[0,4,1,2,3];
    this.areas=[
      ...weatherRiskOverlays.map(riskOverlay),
      ...Array.from(weatherSeas.values(),({area,climate})=>riskArea(area,climate.risk))
    ].sort((a,b)=>priority[b.level]-priority[a.level]);
    return this.areas;
  },
  at(x,z) {
    for (const area of this.regions()) {
      const dx=Globe.dx(x-area.x), dz=z-area.z, limit=1.19*area.R;
      if (Math.abs(dx)>limit || Math.abs(dz)>limit) continue;
      if (SeaRegions.metric(area,x,z)<=area.R) return area;
    }
    return this.openWater;
  },
  chance(x,z) { return this.at(x,z).chance; },
  openCell(i,j) {
    const columns=Globe.width/this.cell;
    i=(i%columns+columns)%columns;
    return {id:'open-water',level:2,chance:seaRiskLevels[2].chance,
      x:worldDatum.x-Globe.width*.5+(i+.5)*this.cell,z:worldDatum.z+(j+.5)*this.cell,
      seed:100+i+columns*(j+3),R:this.cell*.5,aspect:1,cos:1,sin:0};
  },
  front(area,t) {
    if (!area.chance) return null;
    const slot=Math.floor(t/this.window);
    if (ihash(area.seed,slot,6179)>=area.chance) return null;
    const age=t-slot*this.window, activity=smooth(0,24,age)*(1-smooth(this.window-28,this.window,age));
    if (activity<=0) return null;
    const offset=area.R*(.44*(age/this.window-.5)+.12*(ihash(area.seed,slot,183)-.5));
    const across=area.R*area.aspect*.34*(ihash(area.seed,slot,553)-.5);
    const along=.74*area.R, wide=along*area.aspect, {cos,sin}=area;
    // How far the turned ellipse reaches east-west and north-south, for the weather map's quick bounds.
    return {area,slot,activity,x:area.x+cos*offset-sin*across,z:area.z+sin*offset+cos*across,along,across:wide,
      reachX:Math.hypot(along*cos,wide*sin),reachZ:Math.hypot(along*sin,wide*cos)};
  },
  strength(front,x,z) {
    if (!front) return 0;
    const {cos,sin}=front.area, dx=Globe.dx(x-front.x), dz=z-front.z;
    const along=(dx*cos+dz*sin)/front.along, across=(-dx*sin+dz*cos)/front.across;
    return front.activity*(1-smooth(.16,1,along*along+across*across));
  },
  forecast(x,z,t=S.wt,area=this.at(x,z)) {
    if (area.id==='open-water') {
      const i=Math.floor((Globe.dx(x-worldDatum.x)+Globe.width*.5)/this.cell);
      const j=Math.floor((z-worldDatum.z)/this.cell);
      area=this.openCell(i,j);
    }
    return this.strength(this.front(area,t),x,z);
  },
  activeFronts(t=S.wt) {
    const fronts=this.regions().map(area=>this.front(area,t)).filter(Boolean);
    for (let j=-3;j<3;j++) for (let i=0;i<Globe.width/this.cell;i++) {
      const front=this.front(this.openCell(i,j),t);
      if (front) fronts.push(front);
    }
    return fronts;
  },
  stormAt(x,z,t=S.wt,area=this.at(x,z)) {
    return this.forecast(x,z,t,area)>.32;
  },
  stormAhead(x,z,dx,dz,speed,range) {
    if (Weather.paused || Weather.ovr>=0 || Weather.openingLee) return false;
    for (const seconds of [0,60,120,180]) {
      const d=Math.min(range,speed*seconds);
      if (this.stormAt(x+dx*d,z+dz*d,S.wt+seconds*Weather.timeFlow*60)) return true;
    }
    return false;
  },
  route(x,z,points) {
    let level=1,storm=false;
    const sample=(x,z)=>{
      const area=this.at(x,z);
      level=Math.max(level,area.level);
      if (!storm) storm=this.stormAt(x,z,S.wt,area);
    };
    sample(x,z);
    for (const point of points) {
      const dx=Globe.dx(point.x-x), dz=point.z-z;
      const steps=Math.max(1,Math.ceil(Math.hypot(dx,dz)/155));
      for (let i=1;i<=steps;i++) sample(x+dx*i/steps,z+dz*i/steps);
      x=point.x;
      z=point.z;
    }
    return {level,storm,...seaRiskLevels[level]};
  },
  encounter(watch) {
    if (!Waves.stormSwell[3] && !Waves.stormSwell[7] && !Waves.rogue &&
        this.current?.level!==4) return null;
    if (Weather.sheltered() || !isVoyagePreview() && this.at(Weather.absX(),Weather.absZ()).level===1) return null;
    return Waves.stormEncounter(this.encounterState,watch);
  }
};

/* ---------------- Weather state ---------------- */

const SHELTER_WIND_MAX = 9.5;
const CALM_WIND = .7; // m/s, upper bound of the calm weather reading
const W_NUM = ['pressure', 'turn', 'wind', 'swell', 'chop', 'ripple', 'cloud', 'dark', 'cirrus', 'rain', 'snow', 'iceSeason', 'solarSeason', 'lightning', 'mist', 'fog', 'skyFog', 'bio', 'rainbow', 'fish', 'expo', 'sat', 'warm', 'moisture', 'waterC', 'storm', 'fogA', 'ink', 'westerly', 'squallWater', 'iceShelf'];
const W_VEC = ['water', 'sss', 'shallow', 'lift', 'gain'];
const mixClimate = (w, cold, temp, warm) => w < 0.5 ? mix3(cold, temp, w * 2) : mix3(temp, warm, (w - 0.5) * 2);
const NATURAL_PREVIEW = {amount:0, cover:0, storm:0, fog:0, calm:0, windOffset:0, swellOffset:0, electric:0};
const Weather = {
  cur: null, F: null, hour: 16.4, hourTgt: null, hourRate: 0, timeFlow: 1 / 60, clockPace: 1, paused: false,
  ovr: -1, timer: 0, mood: 'sunset', natural: null, farStorm: 0, showers: new Float32Array(24), showerStorm: new Float32Array(24),
  // Premultiplied preset contributions let a new choice start at any point in a passing front.
  preview: {...NATURAL_PREVIEW}, lead: {}, skyMix: [0,0,0,0],
  // Ship hours per simulated second. A fast passage covers water quicker than the clock turns.
  // Crest and storm warnings read timeFlow: sighting either one brings the passage back to 1x.
  get clockFlow() { return this.timeFlow*this.clockPace; },
  absX() { return Waves.originX + Boat.x; }, absZ() { return Waves.originZ + Boat.z; },
  // The free skipper's first watch runs on player time, even under the
  // passage pilot. Let the local front build gradually after ten minutes.
  firstWatch:Infinity,
  get openingLee() {
    return this.ovr<0 ? 1-smooth(600,660,this.firstWatch) : 0;
  },
  limitDeparture(w) {
    const lee=this.openingLee;
    if (!lee) return;
    w.wind=Math.min(w.wind,lerp(32,SHELTER_WIND_MAX,lee));
    w.swell=Math.min(w.swell,lerp(6,1.1,lee));
    w.storm=Math.min(w.storm,lerp(1,.32,lee));
    w.lightning=Math.min(w.lightning,1-lee);
  },
  sheltered() {
    return SeaRisk.current?.level===1 && this.ovr<0 && this.preview.amount<=.025 && !Waves.surge;
  },
  stormPractice() {
    if (!isVoyagePreview()) return 0;
    const name=OVR[this.ovr]?.name;
    return name===authoredWeather('freeWeatherStorm') || name===authoredWeather('freeWeatherThunderstorm') ? this.preview.amount : 0;
  },
  openWaterWindBearing(t, windNoise, storm, strait, prevailing=0) {
    const offshore=prevailing+.4*Math.sin(t/900)+.6*(windNoise-.5)+.32*storm;
    const {area:passage}=passageSea;
    // X increases westward. Westerlies drive along the eastbound strait axis.
    const eastbound=Math.atan2(-passage.cos,-passage.sin);
    return offshore+strait*angWrap(eastbound-offshore)*.85;
  },
  // The fog pilot's passage bends the local breeze and lays its own mist. FogVoyage.init takes this over.
  escort: {localWind:()=>0, fairWater:()=>0, mist:()=>0},
  passingShower:null,
  windBearing(storm) {
    const open=this.openWaterWindBearing(S.wt,this.F.windN,storm,SeaRegions.weights[passageSea.slot],this.F.prevailing)+(this.passingShower?.turn ?? 0);
    return open+(this.cur?.turn ?? 0)+angWrap(this.escort.localWind()-open)*this.escort.fairWater();
  },
  naturalAt(x,z,t,weights,lee=0,visible=null) {
    const d=Field.drift(t), local=Field.sample(x,z,t), climate=seaClimateAt(x,z,t,weights);
    const mirror=weights[mirrorSea.slot], sunset=weights[sunsetSea.slot], tide=weights[tideSea.slot];
    const gyre=weights[gyreSea.slot], passage=weights[passageSea.slot], atoll=weights[atollSea.slot], polar=weights[polarSea.slot];
    const fair=1-smooth(.18,.68,local.storm);
    // A sheltered surface can keep a long swell. The arriving storm still builds its own wind sea.
    const mirrorTargets=mirrorSea.climate.fairWeatherTargets;
    local.calm=lerp(local.calm,mirrorTargets.calm,mirror*fair);
    local.swellN=lerp(local.swellN,mirrorTargets.swellNoise,mirror*fair);
    local.windN=lerp(local.windN,mirrorTargets.windNoise,mirror*fair);
    local.warm=climate.warm;
    local.moisture=climate.moisture;
    local.waterC=climate.waterC;
    // The star tide drives luminous wakes, night feeding and the bell theme together.
    local.bio=tide;
    local.swellN=lerp(local.swellN,sunsetSea.climate.fairWeatherTargets.swellNoise,sunset*fair);
    // An unobstructed westerly fetch keeps running between the local fronts.
    local.swellN=lerp(local.swellN,roaringSea.climate.longSwell,weights[roaringSea.slot]);
    // The gyre shelters a rolling swell. The reef breaks the incoming swell
    // while its tidal channels and the polar current remain open to the wind.
    local.calm=lerp(local.calm,.38,gyre*fair);
    // Offshore rain still reaches the lagoon, but the island ring takes the
    // wind out of its squalls before the shallow water can build a wind sea.
    local.storm*=1-.72*atoll;
    local.cover=lerp(local.cover,.24+.32*local.cover,atoll);
    local.calm=lerp(local.calm,.57,atoll*(1-.55*local.storm));
    local.swellN=lerp(local.swellN,.19,atoll);
    if(polar>0){
      const regionalX=Globe.xNear(x,polarSea.area.x);
      const drift=fbmJ((regionalX-d[0]*.28)/1300,(z-d[1]*.28)/1300,2707,2);
      local.fog=lerp(local.fog,.21+.35*drift,polar);
      local.windN=lerp(local.windN,.64,polar);
    }
    if(passage>0){
      const port=passageSea.area, dx=Globe.dx(x-port.x), dz=z-port.z;
      const travelX=-port.cos, travelZ=-port.sin;
      const along=travelX*dx+travelZ*dz, cross=-travelZ*dx+travelX*dz, travel=t*10.6;
      let rain=0, shield=0;
      // A train of finite showers crosses the passage. The first gaps still
      // carry swell left by the preceding storm. The shafts in the sky use
      // the very same moving centres and radii as the rain on the deck.
      const nearest=Math.round((along-travel)/2700), row=Math.round(cross/2240);
      for(let j=row-2;j<=row+2;j++) for(let i=nearest-2;i<=nearest+2;i++){
        const jitter=ihash(i,j,1907);
        const a=i*2700+travel+440*(jitter-.5)+380*Math.sin(j*1.9);
        const b=j*2240+600*(ihash(i,j,571)-.5)+240*Math.sin(a*.00047);
        const offsetX=travelX*a-travelZ*b-dx, offsetZ=travelZ*a+travelX*b-dz;
        const range=Math.hypot(offsetX,offsetZ), width=550+440*ihash(i,j,814);
        const strength=.69+.24*jitter;
        rain=Math.max(rain,(1-smooth(width*.18,width*1.8,range))*strength);
        shield=Math.max(shield,(1-smooth(width*.65,width*2.8,range))*strength);
        if(visible && range<6500){
          const metric=SeaRegions.metric(port,x+offsetX,z+offsetZ);
          const wet=strength*passage*(1-smooth(5300,6500,range))*(1-smooth(port.inner*port.inner,port.R*port.R,metric*metric));
          if(wet>.015) visible.push({dx:offsetX,dz:offsetZ,range,width,strength:wet,storm:CALM,score:wet/(1+range/5200)});
        }
      }
      local.storm=lerp(local.storm,.17+.29*local.storm+.40*rain,passage);
      local.cover=Math.max(local.cover,.50*passage+.48*shield);
      local.calm*=1-passage;
    }
    const {latitude,season,localSeason,current,moisture}=climate;
    let wetInfluence=0;
    for(const {slot,climate:{wetSeason:{weight,fade}}} of seasonalSeas)
      wetInfluence=Math.max(wetInfluence,weights[slot]*weight*(1-smooth(fade[0],fade[1],Math.abs(latitude))));
    const monsoon=localSeason*wetInfluence;
    const wet=Math.max(0,monsoon), dry=Math.max(0,-monsoon);
    // Moisture favours existing cloudy air. Wet months retain clear gaps,
    // and the dangerous offshore fronts below still cross in either season.
    const shower=smooth(.22,.68,local.cover);
    local.storm=local.storm*(1-.57*dry)+wet*(.12+.31*shower);
    local.cover=clamp(local.cover+.16*(moisture-.54),0,1);
    local.fog=Math.max(local.fog,copperSea.climate.marineFog*weights[copperSea.slot],
      Math.max(0,-current)*.70*(1-smooth(.26,.44,Math.abs(latitude))));
    local.cover=lerp(local.cover,.88,wet*(.28+.24*shower))*(1-.36*dry);
    local.fog=lerp(local.fog,.52,.76*wet*(.35+.65*shower))*(1-.52*dry);
    local.seasonDeck=Math.abs(monsoon)*.65;
    local.iceSeason=localSeason*smooth(.49,.71,Math.abs(latitude));
    local.solarSeason=season;
    for (const bank of elderBanks) {
      const range=Math.hypot(Globe.dx(x-bank.x),z-bank.z);
      if (range<1190) {
        const front=.58+.42*Math.cos(t*.013+bank.phase);
        local.fog=Math.max(local.fog,front*(1-smooth(360,1190,range)));
      }
    }
    local.storm*=1-.88*lee; local.cover=lerp(local.cover,.27,lee); local.windN=lerp(local.windN,.59,lee);
    local.calm=lerp(local.calm,.09,lee); local.swellN=lerp(local.swellN,.47,lee);
    const area=SeaRisk.at(x,z);
    let berthRange=Infinity;
    for(const port of HARBOURS) berthRange=Math.min(berthRange,Math.hypot(Globe.dx(port.x-x),port.z-z));
    const offshore=smooth(550,2400,berthRange);
    local.prevailing=climate.windAngle*offshore;
    local.tradeCalm=lerp(1,climate.calm,offshore);
    local.riskArea=area;
    local.wall=this.events?.field(x,z,t,area);
    local.frontSeverity=SeaRisk.forecast(x,z,t,area);
    local.storm=Math.max(Math.min(local.storm,.60),.99*local.frontSeverity);
    local.cover=Math.max(local.cover,.98*local.frontSeverity);
    if (area.level===1) {
      local.storm=Math.min(local.storm,.46);
      const calmFloor=calmFloors.get(area.id);
      if (calmFloor!==undefined) local.calm=Math.max(local.calm,calmFloor);
      local.swellN=Math.min(local.swellN,.20);
    } else if (area.level===4) {
      local.fog=Math.max(local.fog,.63);
    }
    // The fog bank follows latitude, not a moving storm or the prologue escort.
    const {south,north,fade}=northernFog;
    const fog=smooth(south-fade,south,z)*(1-smooth(north,north+fade,z));
    local.fog=Math.max(local.fog,fog);
    return local;
  },
  sampleNatural() {
    const x=this.absX(), z=this.absZ(), d=Field.drift(S.wt), visible=[];
    this.natural=this.naturalAt(x,z,S.wt,SeaRegions.sample(x,z),this.escort.fairWater(),visible);
    SeaRisk.current=this.natural.riskArea;
    SeaRisk.severity=this.natural.frontSeverity*(1-this.openingLee);
    SeaRisk.fronts=SeaRisk.activeFronts();
    const sd = Sky.sunDir, l = Math.hypot(sd[0],sd[2]) || 1;
    // Rain occupies finite cores inside the wider weather front. Their
    // centres travel with its air mass, independently of the viewing angle.
    const ax=x-d[0], az=z-d[1], unit=3500, ci=Math.floor(ax/unit), cj=Math.floor(az/unit);
    this.farStorm=0;
    for (const front of SeaRisk.fronts) {
      const dx=Globe.dx(front.x-x), dz=front.z-z, range=Math.hypot(dx,dz);
      if (range>14500 || SeaRisk.at(front.x,front.z).id!==front.area.id) continue;
      const strength=front.activity*(1-smooth(9200,14500,range));
      const width=Math.min(front.along,front.across)*.60;
      // The same charge that lets the front throw lightning builds its cloud into a thunderhead. The front advances
      // along its area's axis, and the storm's shelf cloud leads it.
      const charge=smooth(.25,.70,front.activity);
      visible.push({front,dx,dz,range,width,strength,storm:[charge,front.area.cos,front.area.sin,0],score:strength/(1+range/5200)});
    }
    for(let j=cj-3;j<=cj+3;j++) for(let i=ci-3;i<=ci+3;i++){
      const cx=unit*(i+.17+.66*ihash(i,j,161)), cz=unit*(j+.17+.66*ihash(i,j,193));
      const dx=cx-ax, dz=cz-az, range=Math.hypot(dx,dz);
      if(range>9400) continue;
      const shelter=SeaRisk.at(cx+d[0],cz+d[1]).level===1;
      const wet=Math.min(Field.air(cx,cz).storm,shelter ? .46 : .65);
      const strength=smooth(.25,.80,wet)*(1-smooth(6300,9400,range));
      if(strength<.015) continue;
      const width=680+720*ihash(i,j,207);
      visible.push({dx,dz,range,width,strength,storm:CALM,score:strength/(1+range/6500)});
      const anti=-(dx*sd[0]+dz*sd[2])/(Math.max(1,range)*l);
      this.farStorm=Math.max(this.farStorm,strength*smooth(.62,.86,anti)*smooth(800,1900,range));
    }
    const cell=this.passingShower;
    if(cell){
      const dt=S.simT-cell.at;
      cell.x+=cell.vx*dt; cell.z+=cell.vz*dt; cell.at=S.simT;
      const dx=Globe.dx(cell.x-x), dz=cell.z-z, range=Math.hypot(dx,dz), width=cell.width;
      const strength=smooth(0,5,S.simT-cell.start)*(1-smooth(117,146,S.simT-cell.start));
      visible.push({dx,dz,range,width,strength:1.7*strength,storm:CALM,score:2});
      // The small wet core and the broader cloud shield share the atlas position.
      const wet=strength*(1-smooth(.34,1.17,range/width));
      const shade=strength*(1-smooth(.9,1.92,range/width));
      const n=this.natural;
      n.storm=Math.max(n.storm,.61*wet);
      n.cover=lerp(n.cover,Math.max(.91,n.cover),shade);
      if(wet>.42)cell.crossed=true;
      const lee=cell.crossed ? strength*(1-shade) : 0;
      cell.turn=.46*lee;
      n.cover*=1-.64*lee;
    }
    visible.sort((a,b)=>b.score-a.score);
    const cores=visible.slice(0,6).sort((a,b)=>b.range-a.range);
    this.events?.sample(x,z,cores);
    this.showers.fill(0); this.showerStorm.fill(0);
    cores.forEach((c,k)=>{this.showers.set([c.dx,c.dz,c.width,c.strength],4*k); this.showerStorm.set(c.storm,4*k);});
    this.nearestShower=cores.reduce((near,c)=>Math.min(near,c.range-c.width/SHOWER_INV_WIDTH),32000);
  },
  advancePreview(dt) {
    const p = this.preview, lead = this.lead, goal = OVR[this.ovr]?.f;
    const h = dt / 5.2, decay = Math.exp(-h);
    for (const key in p) {
      const target = goal ? (key === 'amount' ? 1 : goal[key] ?? 0) : 0;
      const upstream = lead[key] - target;
      p[key] = target + (p[key] - target + upstream*h) * decay;
      lead[key] = target + upstream*decay;
    }
    this.F=this.mixField(this.natural,SeaRegions.weights,p,this.skyMix);
  },
  mixField(n,weights,p,m) {
    // The cloud shield arrives ahead of the wet core and outlasts the last shower.
    const shield = .91 * smooth(.035, .52, p.storm);
    m[0] = lerp(p.amount,1,shield); m[1] = lerp(p.cover,1,shield);
    m[2] = p.amount; m[3] = p.storm;
    // Feed a fair-weather break in the local cloud deck to the world-map sampler
    // and the atmosphere together. A selected weather preset retains precedence.
    const free=(1-m[0])*(1-smooth(.18,.68,n.storm));
    const mirror=mirrorSea.climate.fairWeatherSky, sunset=sunsetSea.climate.fairWeatherSky;
    const tide=tideSea.climate.fairWeatherSky, shoal=shoalSea.climate.fairWeatherSky;
    const mw=weights[mirrorSea.slot], sw=weights[sunsetSea.slot], tw=weights[tideSea.slot], fw=weights[shoalSea.slot];
    m[0]+=free*(mirror.weight*mw+sunset.weight*sw+tide.weight*tw+shoal.weight*fw);
    m[1]+=free*(mirror.weight*mirror.cloudTarget*mw+sunset.weight*sunset.cloudTarget*sw+
      tide.weight*tide.cloudTarget*tw+shoal.weight*shoal.cloudTarget*fw);
    // The deck and the sky see the same succession of local cloud shields.
    const regionalCover=(1-m[0])*Math.max(weights[passageSea.slot]*.86+weights[atollSea.slot]*.82,n.seasonDeck);
    m[0]+=regionalCover; m[1]+=regionalCover*n.cover;
    return { ...n, cover: n.cover*(1-m[0])+m[1], storm: n.storm*(1-p.amount)+p.storm,
      calm: n.calm*(1-p.amount)+p.calm, fog: n.fog*(1-p.amount)+p.fog };
  },
  conditions(F,weights,p,h,mist,sheltered) {
    const s = F.storm, calm = F.calm * (1 - s);
    const o = {};
    o.storm = s; o.warm = F.warm; o.moisture=F.moisture; o.waterC=F.waterC;
    const passage=weights[passageSea.slot]*(1-p.amount);
    const breeze = 5.8*passage + 2.6 + 6.5 * F.windN + 2.2 * smooth(.52, .94, F.cover);
    o.wind = Math.max(0, lerp(lerp(breeze, 0.45, calm)*lerp(F.tradeCalm,1,p.amount), 19, s) + p.windOffset);
    o.swell = lerp(0.2 + 1.1 * F.swellN, 0.12, calm * 0.8) + 2.6 * s + .80*passage + p.swellOffset;
    o.turn=0; o.pressure=1015-5*s;
    if(!sheltered)this.events?.apply(o,F,p);
    if (sheltered) {
      o.wind=Math.min(o.wind,SHELTER_WIND_MAX);
      o.swell=Math.min(o.swell,.55);
    }
    o.cloud = F.cover;
    const precipitation = smooth(.36, .93, s);
    o.iceSeason = F.iceSeason*(1-p.amount);
    o.solarSeason = F.solarSeason*(1-p.amount);
    o.snow = precipitation*smooth(.18,.86,-o.iceSeason);
    o.rain = precipitation-o.snow;
    const chargedCloud = (1-p.amount)*smooth(.25,.70,F.frontSeverity)+p.electric;
    o.lightning = chargedCloud * smooth(.45,.92,s) * smooth(.24,.88,o.rain);
    const morning = smooth(4.3, 5.8, h) * smooth(9.8, 7.6, h);
    const seaMist = F.fog * (.65 + .7 * morning) * (1.15 - .5 * F.warm) + morning * .3 * (1 - F.warm);
    o.fogA = Math.max(mist,clamp(Math.max(seaMist,p.fog*.95),0,1)*(1-.6*s));
    return o;
  },
  forecastAt(x,z,t,hour) {
    const weights=SeaRegions.sample(x,z,new Float32Array(SeaRegions.places.length));
    const natural=this.naturalAt(x,z,t,weights);
    const field=this.mixField(natural,weights,NATURAL_PREVIEW,[0,0,0,0]);
    const conditions=this.conditions(field,weights,NATURAL_PREVIEW,hour,0,natural.riskArea.level===1);
    const wind=this.openWaterWindBearing(t,field.windN,conditions.storm,weights[passageSea.slot],field.prevailing);
    return {...conditions, windFrom:bearingDeg(Math.PI-wind-conditions.turn)};
  },
  compute(F) {
    const p=this.preview, o=this.conditions(F,SeaRegions.weights,p,this.hour,this.escort.mist(),this.sheltered());
    const polarFog=polarFogAt(this.absX(),this.absZ());
    o.fogA=Math.max(o.fogA,polarFog);
    o.snow=Math.max(o.snow,.84*polarFog);
    o.rain*=1-polarFog;
    const s=F.storm, fogA=o.fogA;
    o.chop = 0.45 + 0.5 * smooth(3, 16, o.wind);
    o.ripple = lerp(0.03, 1, smooth(0.4, 4, o.wind));
    o.dark = .27 * smooth(.54,.93,F.cover) + .71 * s;
    o.cirrus = F.cirr * (1 - .83 * F.cover);
    // At full marine fog the near rigging retains contrast while the cape, a
    // few hundred metres away, becomes a soft silhouette against the horizon.
    // Fog droplets scatter light to every side; rain murk dims the distance without glowing around a lamp.
    o.mist = .00370*Math.pow(fogA,1.5)+.0040*smooth(.71,.97,fogA)*(1-s);
    o.fog = .00001+o.mist+s*.0011+.052*polarFog;
    o.skyFog = Math.max(fogA * 0.92, s * 0.55);
    o.bio = F.bio;
    o.fish = smooth(0.4, 0.7, F.warm) * (1 - s);
    // rainbow: rain shaft in the antisolar direction, sun shining here
    const influence = 1 - smooth(2500, 19000, 3500);
    const distantRain = this.farStorm * (1 - p.amount * influence) + p.storm * influence;
    o.rainbow = smooth(.20, .61, distantRain) * (1 - smooth(.2, .45, s)) * smooth(.85, .55, F.cover);
    // A warm shelf reads green through the blue sky reflection. Cold water
    // loses saturation first, without recolouring the foam or the whole frame.
    const tint=mixClimate(smooth(7,26,F.waterC), [.023,.055,.059], [.006,.042,.072], [0,.185,.147]);
    o.water = mix3(tint, [.01,.035,.04], s);
    // Ocean and atmosphere share the same soft borders, including the
    // narrow volcanic trough inside the much broader passage weather.
    const dx=Globe.dx(this.absX()-inkSeaMark.x), dz=this.absZ()-inkSeaMark.z;
    const along=(.86*dx+.51*dz)/inkSeaMark.along, across=(.86*dz-.51*dx)/inkSeaMark.across;
    o.ink=1-smooth(.11,1,along*along+across*across);
    o.westerly=SeaRegions.weights[roaringSea.slot];
    o.squallWater=SeaRegions.weights[passageSea.slot]*(1-o.ink);
    o.iceShelf=SeaRegions.weights[southIceSea.slot];
    o.water=mix3(o.water,[.008,.149,.099],o.westerly);
    o.water=mix3(o.water,[.013,.107,.154],o.iceShelf);
    // Light through shallow water over sand. Temperate coasts, a 20 degree harbour
    // included, carry plankton and silt that keep the water a greyed blue-green;
    // only the clear warm seas past about 24 degrees glow turquoise over the sand.
    const clear = F.warm < .5 ? F.warm : .5 + .5 * smooth(.7, .95, F.warm);
    o.sss = mix3(mixClimate(clear, [0.05, 0.19, 0.16], [0.05, 0.19, 0.19], [0.02, 0.48, 0.4]), [0.06, 0.2, 0.17], s);
    o.shallow = mixClimate(clear, [0.05, 0.16, 0.13], [0.08, 0.22, 0.21], [0.12, 0.6, 0.52]);
    o.expo = 1.0 + 0.25 * s + 0.1 * fogA;
    o.sat = 1.1 - 0.38 * s - 0.25 * fogA;
    o.lift = [0.004, 0.005, 0.014]; o.gain = [lerp(1, 0.94, s), 1, lerp(1, 1.02, s)];
    return o;
  },
  init(preset) {
    this.lastSolarX=this.absX();
    // Authored voyages and recovered scenes carry their sky into the first frame.
    // The open sea starts on the local forecast when no preset was requested.
    if (preset) {
      this.setOverride(OVR.indexOf(preset));
      Object.assign(this.preview, preset.f, {amount:1});
    }
    Object.assign(this.lead, this.preview);
    this.sampleNatural(); this.advancePreview(0);
    this.cur = this.compute(this.F);
  },
  setOverride(i) { if (i === -1 || OVR[i]) this.ovr = i; },
  jumpHour(h) {
    let dh = h - this.hour; if (dh < 0) dh += 24;
    this.hourTgt = h; this.hourRate = Math.max(dh / 8, 0.05);
  },
  update(dt, frontDt=dt) {
    this.timer -= dt;
    if (this.timer <= 0) { this.timer = .25; this.sampleNatural(); }
    this.advancePreview(frontDt);
    const target = this.compute(this.F), k = -Math.expm1(-dt / .8);
    for (const n of W_NUM) this.cur[n] = lerp(this.cur[n], target[n], k);
    for (const n of W_VEC) this.cur[n] = mix3(this.cur[n], target[n], k);
    if (this.sheltered()) {
      // A queued offshore strike may still be audible. The local cloud above
      // the shelter never charges, even as the previous sea state settles.
      this.cur.lightning=0;
      this.cur.wind=Math.min(this.cur.wind,SHELTER_WIND_MAX);
      this.cur.swell=Math.min(this.cur.swell,.55);
    }
    this.limitDeparture(this.cur);
    const solarX=this.absX(), longitudeHours=-24*Globe.dx(solarX-this.lastSolarX)/Globe.width;
    this.lastSolarX=solarX;
    if (this.hourTgt !== null) {
      let d = this.hourTgt - this.hour; if (d < 0) d += 24;
      const step = this.hourRate * dt;
      if (d <= step || d > 23.9) { this.hour = this.hourTgt; this.hourTgt = null; } else this.hour += step;
    } else if (!this.paused) this.hour += this.clockFlow * dt+longitudeHours;
    this.hour = (this.hour + 24) % 24;
    // musical mood from the conditions
    const c = this.cur, sy = Sky.sunDir[1];
    let m;
    if (c.storm > 0.5) m = 'storm';
    else if (sy < -0.1) m = (c.bio > 0.4 ? 'night' : 'starry');
    else if (c.fogA > 0.5) m = 'fog';
    else if (sy < 0.16) m = 'sunset';
    else if (c.wind < 1.6) m = 'mirror';
    else if (c.rainbow > 0.3) m = 'afterrain';
    else m = 'day';
    this.mood = m;
  }
};

/* ---------------- Weather map texture (clouds / storms over 80 km) ---------------- */
const WMap = {
  N: 128, size: 80000, cx: 0, cz: 0, tex: null, data: null, builtAt:-Infinity, builtDrift:[0,0],
  init() {
    this.data = new Uint8Array(this.N * this.N * 4);
    this.airBytes = new Uint8Array(this.N * this.N * 2);
    this.builtAt = -Infinity;
    this.tex = makeTexture({label:sceneLabels['weather-map'], size:[this.N, this.N], format:'rgba8unorm'});
  },
  build() {
    // Snap the background in air-mass space (red: cover, green: storm). Regional fronts stay anchored to world
    // geography and move only within their weather window, so they go in blue, laid out as the air stood at this
    // build; the sky reads blue with the drift of this build, not the drift of now, or a front would ride the air
    // downwind between builds and reach the boat ahead of its forecast.
    const N = this.N, D = this.data, cell = this.size / N, drift = Field.drift(S.wt);
    const fronts=SeaRisk.fronts;
    const gridX=Math.round((Weather.absX()-drift[0])/cell);
    const gridZ=Math.round((Weather.absZ()-drift[1])/cell);
    const shiftX=gridX-this.cx/cell, shiftZ=gridZ-this.cz/cell;
    this.cx=gridX*cell; this.cz=gridZ*cell;
    // Air mass values depend only on their snapped cell. A circular cache keeps
    // overlapping rows and columns in place as the map moves across the world.
    const cacheX=((gridX%N)+N)%N, cacheZ=((gridZ%N)+N)%N;
    const hasAir=Number.isFinite(this.builtAt);
    const rowFronts=[];
    for (let j=0;j<N;j++) {
      const z=this.cz+(j+.5-N/2)*cell, wz=z+drift[1];
      const cachedRow=hasAir && j+shiftZ>=0 && j+shiftZ<N;
      const rowOffset=((cacheZ+j)%N)*N;
      rowFronts.length=0;
      for(const front of fronts) if(Math.abs(wz-front.z)<=front.reachZ) rowFronts.push(front);
      for (let i=0;i<N;i++) {
        const x=this.cx+(i+.5-N/2)*cell, wx=x+drift[0], o=(j*N+i)*4;
        const k=(rowOffset+(cacheX+i)%N)*2;
        if(!cachedRow || i+shiftX<0 || i+shiftX>=N) {
          const air=Field.air(x,z);
          this.airBytes[k]=Math.round(air.cover*255);
          this.airBytes[k+1]=Math.round(Math.min(air.storm,.60)*255);
        }
        let storm=0;
        for (const front of rowFronts) {
          if (Math.abs(Globe.dx(wx-front.x))>front.reachX) continue;
          const strength=SeaRisk.strength(front,wx,wz);
          if (strength>storm && SeaRisk.at(wx,wz).id===front.area.id) storm=strength;
        }
        D[o]=this.airBytes[k]; D[o+1]=this.airBytes[k+1]; D[o+2]=Math.round(storm*255); D[o+3]=255;
      }
    }
    writeTexture(this.tex, D, [N, N]);
    this.builtAt=S.wt; this.builtDrift=drift; this.builtFronts=frontKey(fronts);
  },
  update() {
    const d = Field.drift(S.wt);
    // Fronts rise and fade over half a minute at the ends of their window; the map follows each step of that, so a
    // front shows in the sky when the forecast and the deck have it, not up to 50 seconds later.
    if (Math.abs(S.wt-this.builtAt)>50 || frontKey(SeaRisk.fronts)!==this.builtFronts ||
        Math.max(Math.abs(Weather.absX()-d[0]-this.cx),Math.abs(Weather.absZ()-d[1]-this.cz))>this.size*.085) this.build();
    this.approach(d);
  },
  // The sky reads the front coming at the boat from this map: the air drifts past at (8,13) m/s, less the boat's own
  // way. Seconds until the inner cloud shield of a front reaches the boat, seconds since one left it, and the closing
  // speed along the line it comes from. The weather itself (Weather.cur, the forecast) is not touched.
  front: [Infinity, Infinity, 1, 0, 0],
  approach(drift) {
    const N=this.N, cell=this.size/N, air=Field.drift(1), ahead=Boat.fwd();
    const vx=air[0]-ahead[0]*Boat.u, vz=air[1]-ahead[1]*Boat.u, speed=Math.max(1,Math.hypot(vx,vz));
    const ux=-vx/speed, uz=-vz/speed, x0=Weather.absX()-drift[0]-this.cx, z0=Weather.absZ()-drift[1]-this.cz;
    const shiftX=drift[0]-this.builtDrift[0], shiftZ=drift[1]-this.builtDrift[1];
    const texel=(x,z,channel)=>{
      const fx=clamp(x/cell+N/2-.5,0,N-1.001), fz=clamp(z/cell+N/2-.5,0,N-1.001);
      const i=Math.floor(fx), j=Math.floor(fz), a=fx-i, b=fz-j, D=this.data, at=(m,n)=>D[(n*N+m)*4+channel];
      return lerp(lerp(at(i,j),at(i+1,j),a),lerp(at(i,j+1),at(i+1,j+1),a),b)/255;
    };
    const cover=s=>{
      const x=x0+ux*s, z=z0+uz*s;
      return Math.max(texel(x,z,0),.98*texel(x+shiftX,z+shiftZ,2));
    };
    // Distance along a line to where the cover first passes the shield level, refined between the 100 m steps.
    const reach=sign=>{
      let prior=cover(0);
      if(prior>=SHIELD) return 0;
      for(let s=100;s<=7000;s+=100){
        const c=cover(sign*s);
        if(c>=SHIELD) return s-100*(c-SHIELD)/Math.max(c-prior,1e-4);
        prior=c;
      }
      return Infinity;
    };
    this.front=[reach(1)/speed,reach(-1)/speed,speed,ux,uz];
  }
};
const SHIELD=.8;
// Showers outside a thunder front carry no charge and no heading.
const CALM=[0,0,0,0];
const frontKey=fronts=>fronts.map(f=>`${f.area.seed}:${f.slot}:${Math.round(f.activity*10)}`).join();

export { CALM_WIND, Field, NATURAL_PREVIEW, OVR, SeaRisk, WMap, Weather, fbmJ, ihash, rlyehFront, vnJ, elderWeather, seasonPhaseAt };
