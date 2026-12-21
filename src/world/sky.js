import { authoredNavigation, authoredWeather } from '../core/scene-identifiers.js';
import { DEPARTURE, Globe, devilReef, pineIsland, sleeperBank, tabletSite } from './geography.js';
import { TAU, add3, lerp, mix3, norm3, scale3, smooth } from '../core/math.js';
import { CALM_WIND, Weather, elderWeather } from './weather.js';
import { Eclipse } from './eclipse.js';
import { S } from '../voyage/state.js';

/* ---------------- Sky model (CPU) ---------------- */
const HOME_SUN_ELEVATION = 62 * Math.PI / 180;
const SKYKEYS = [
  { s: -0.40, zen: [0.0018, 0.0032, 0.0085], hor: [0.006, 0.0095, 0.019], glow: [0, 0, 0] },
  { s: -0.20, zen: [0.003, 0.0055, 0.016], hor: [0.014, 0.019, 0.04], glow: [0.01, 0.01, 0.02] },
  { s: -0.10, zen: [0.012, 0.02, 0.06], hor: [0.12, 0.08, 0.12], glow: [0.2, 0.08, 0.06] },
  { s: -0.035, zen: [0.025, 0.04, 0.13], hor: [0.42, 0.19, 0.15], glow: [1.0, 0.3, 0.1] },
  { s: 0.02, zen: [0.045, 0.08, 0.24], hor: [0.78, 0.36, 0.15], glow: [2.2, 0.75, 0.22] },
  { s: 0.10, zen: [0.025, 0.095, 0.24], hor: [0.68, 0.37, 0.19], glow: [1.36, 0.61, 0.23] },
  { s: 0.30, zen: [0.038, 0.17, 0.41], hor: [0.54, 0.65, 0.74], glow: [0.9, 0.7, 0.40] },
  { s: 1.00, zen: [0.041, 0.19, 0.52], hor: [0.45, 0.64, 0.79], glow: [0.67, 0.69, 0.65] },
];
const Sky = {
  fogReach: 0, sunDir: [0, 1, 0], moonDir: [0, -1, 0], zen: [0, 0, 0], hor: [0, 0, 0], glow: [0, 0, 0], sunCol: [0, 0, 0], sunDisk: [0, 0, 0],
  moonCol: [0, 0, 0], moonDisk: [0, 0, 0], fogCol: [0, 0, 0], ambTop: [0, 0, 0], solidSky: [0, 0, 0], ambBot: [0, 0, 0], night: 0, expo: 1, stars: 0, cloudBase: 1250,
  // The moon's disk over the sun's and the earth's shadow over the moon's (eclipse.js), as the sky shaders take them.
  eclipse: [0, 0, 1, 0], moonShadow: [0, 9, 1, 2],
  // Preserve the position at which weather was sampled, before the hull advances.
  lightSample: {},
  update(W, hour) {
    this.sampleSun(W,hour);
    this.updateLighting();
  },
  sampleSun(W, hour) {
    // The sun lingers low after rising and before setting, then climbs fast to its noon height. Below the horizon it keeps
    // the same pace at first and sinks sooner, so the night stays long.
    const arc = Math.sin((hour - 6) / 12 * Math.PI);
    const e = HOME_SUN_ELEVATION * arc * lerp(arc > 0 ? arc**4 : -arc, 1, .28);
    // In this world north is +Z and east is -X. The sun moves east to west.
    const az = Math.PI * (12 - hour) / 12 + 0.35 + Math.PI;
    const ce = Math.cos(e);
    this.sunDir = [ce * Math.sin(az), Math.sin(e), ce * Math.cos(az)];
    // Date changes the common sun vector used by the sky, shadows and water.
    const vesselX=Weather.absX(), vesselZ=Weather.absZ();
    const latitude=Globe.latitude(vesselZ);
    // Keep the established daylight through the two home harbours. At polar
    // latitudes the signed seasonal sun reaches its full astronomical path.
    const highLat=smooth(41/90,66/90,Math.abs(latitude));
    if(highLat>0){
      const lat=latitude*Math.PI/2, hourAngle=(hour-12)*Math.PI/12;
      const dec=24*W.solarSeason*Math.PI/180;
      const meridian=Math.cos(dec)*Math.cos(hourAngle);
      const solar=[Math.cos(dec)*Math.sin(hourAngle),
        Math.sin(lat)*Math.sin(dec)+Math.cos(lat)*meridian,
        Math.cos(lat)*Math.sin(dec)-Math.sin(lat)*meridian];
      this.sunDir=norm3(mix3(this.sunDir,solar,highLat));
    }
    this.night = smooth(0.0, -0.18, this.sunDir[1]);
    // The ship's clock in hours from day 0: the weather clock counts the days, the local clock the hour.
    Eclipse.update(24*Math.round((S.wt/60-hour)/24)+hour,latitude);
    const sample=this.lightSample;
    sample.W=W; sample.hour=hour; sample.az=az; sample.latitude=latitude; sample.highLat=highLat;
    sample.vesselX=vesselX; sample.vesselZ=vesselZ; sample.simT=S.simT;
  },
  updateLighting() {
    const {W,hour,az,latitude,highLat,vesselX,vesselZ,simT}=this.lightSample;
    const s = this.sunDir[1];
    const darkSky=smooth(-.055,-.25,s);
    const polarNight=smooth(66/90,.87,Math.abs(latitude))*darkSky;
    const transparency=(1-smooth(.22,.81,W.skyFog))*(1-smooth(.22,.81,W.rain))*(1-.88*smooth(.46,.96,W.cloud));
    const auroraTime=simT*.024;
    const longitude=Globe.dx(vesselX-DEPARTURE.x)*TAU/Globe.width;
    this.aurora=[Math.sign(latitude)*polarNight*transparency,Math.sin(auroraTime),Math.cos(auroraTime*.66),Math.cos(longitude)];
    let i = 0; while (i < SKYKEYS.length - 2 && s > SKYKEYS[i + 1].s) i++;
    const a = SKYKEYS[i], b = SKYKEYS[i + 1]; const t = smooth(a.s, b.s, s);
    let zen = mix3(a.zen, b.zen, t), hor = mix3(a.hor, b.hor, t), glow = mix3(a.glow, b.glow, t);
    // sun light
    const m = 1 / (Math.max(s, 0) + 0.035);
    let sun = [1.0, 0.96 * Math.exp(-0.055 * m), 0.92 * Math.exp(-0.16 * m)];
    const vis = smooth(-0.025, 0.03, s);
    let sunI = 3.4 * vis;
    // clouds / overcast
    const ov = smooth(.39,.95,W.cloud);
    const wet = .55 * W.storm + .45 * W.rain;
    this.squall = smooth(.26,.88,wet);
    this.stratus = smooth(.64,.92,W.cloud)*(1-smooth(.12,.52,wet))*(1-smooth(.30,.72,W.fogA));
    const overhead = .65*smooth(-.17,.10,s)+.35*smooth(.02,.54,s);
    // At night a storm deck still scatters faint distant light under its base, so wave crests and
    // headlands stand out against it. Unchanged by day (.969 at full overhead light).
    this.cloudIllumination = .15 + .819*overhead;
    this.cloudBase = 1250 - 360 * ov - 480 * wet;
    const bankRange=Math.hypot(Globe.dx(vesselX-sleeperBank.x),vesselZ-sleeperBank.z);
    // A non-convective marine layer scatters skylight from every bearing.
    // Reserve the deep local shelf for the actual fog bank at the offshore ruins.
    const marineLayer=smooth(.38,.91,W.fogA)*(1-smooth(.08,.43,W.storm));
    // Only the outer approach catches low sun through the advecting marine layer.
    this.fogReach=marineLayer*smooth(690,956,bankRange)*(1-smooth(1410,1940,bankRange));
    this.bankCloud=elderWeather(W)*(1-smooth(920,2800,bankRange))*(1-marineLayer*smooth(800,1300,bankRange))*(1-.40*this.fogReach);
    // A low sun's long path through the air warms the horizon under it and leaves the sky above and behind blue.
    // The violet comes after it has set. Evening air carries more dust, so mornings are paler.
    const pineDistance=Math.hypot(Globe.dx(vesselX-pineIsland.x),vesselZ-pineIsland.z);
    // At high latitudes the sun can graze the horizon through midnight or
    // noon. Its rising/setting phase changes gradually at either culmination.
    const dailyRange=lerp(1,Math.cos(latitude*Math.PI*.5),highLat);
    const morning=smooth(-.34,.34,Math.sin(hour*Math.PI/12)*dailyRange);
    this.pineDawn=morning*smooth(.02,.079,s)*(1-smooth(.20,.34,s))*smooth(.15,.31,W.fogA)*
      (1-smooth(.39,.65,W.fogA))*(1-smooth(.09,.36,W.storm))*(1-smooth(310,540,pineDistance));
    const twilight=smooth(-.14,-.025,s)*(1-smooth(.11,.42,s))*
      (1-ov)*(1-wet)*(1-marineLayer)*(1-this.bankCloud);
    if (twilight>0) {
      const height=smooth(-.09,.18,s);
      const upper=mix3(mix3([.036,.072,.160],[.040,.180,.275],height),
                       mix3([.049,.080,.172],[.070,.215,.340],height),morning);
      const lower=mix3(mix3([.440,.185,.125],[.840,.490,.200],height),
                       mix3([.290,.170,.170],[.620,.420,.290],height),morning);
      zen=mix3(zen,upper,twilight*.96); hor=mix3(hor,lower,twilight*.94);
      glow=mix3(glow,mix3([1.55,.52,.15],[1.15,.45,.18],morning),twilight*.91);
      sun=mix3(sun,mix3([1.,.45,.28],[1.,.52,.36],morning),twilight*.68);
      sunI*=1-twilight*lerp(.12,.25,morning);
    }
    if(this.pineDawn>0){
      // Cool diffuse skylight remains visible outside the short forward lobe
      // of the low sun that scatters through the humid shore air.
      zen=mix3(zen,[.17,.26,.425],.69*this.pineDawn);
      hor=mix3(hor,[.36,.39,.42],.76*this.pineDawn);
      glow=mix3(glow,[1.07,.32,.083],.75*this.pineDawn);
    }
    const clearHighSun=smooth(.27,.65,s)*(1-ov)*(1-wet)*(1-marineLayer)*(1-this.bankCloud);
    zen=mix3(zen,[zen[0]*.84,zen[1]*.80,zen[2]*.92],clearHighSun);
    // Humid air scatters more light along the long horizontal sightline.
    // Leave low sun, fog banks and storm lighting to their own profiles.
    const haze=clearHighSun*smooth(.57,.91,W.moisture);
    const dry=clearHighSun*(1-smooth(.15,.51,W.moisture));
    hor=mix3(hor,[.79,.85,.82],haze);
    zen=mix3(zen,[.12,.29,.51],haze);
    hor=mix3(hor,[.28,.47,.65],dry);
    zen=mix3(zen,[.021,.092,.34],dry);
    const grey = (c, d) => {
      const lum = c[0] * .30 + c[1] * .55 + c[2] * .15;
      return scale3([.84, .95, 1.07], lum * (1 - .56 * d));
    };
    zen = mix3(zen, grey(zen, W.dark), ov * .92);
    hor = mix3(hor, grey(hor, W.dark * .75), ov * .88);
    glow = scale3(glow, (1 - .78 * ov) * (1 - .72 * wet));
    if (this.bankCloud > 0) {
      // The local deck intercepts the direct sun while the open horizon still lights the swell.
      const light=lerp(.045,.94,smooth(-.16,.28,s));
      zen=mix3(zen,scale3([.041,.061,.071],light),this.bankCloud*.96);
      hor=mix3(hor,scale3([.145,.193,.203],light),this.bankCloud*.95);
      glow=scale3(glow,1-.95*this.bankCloud);
      this.cloudBase=lerp(this.cloudBase,410,this.bankCloud*.85);
    }
    zen=mix3(zen,scale3([.047,.065,.073],this.cloudIllumination),this.squall*.88);
    hor=mix3(hor,scale3([.124,.167,.177],this.cloudIllumination),this.squall*.88);
    // Inside a marine layer the night is never black: the fog spreads what skylight there is into a cold grey
    // that outlines whatever stands in it.
    const diffuse=mix3([.021,.031,.046],[.29,.331,.349],smooth(-.14,.27,s));
    zen=mix3(zen,scale3(diffuse,.76),marineLayer*.96);
    hor=mix3(hor,diffuse,marineLayer*.98);
    glow=scale3(glow,1-.97*marineLayer);
    const mistLight=this.fogReach*smooth(-.02,.10,s)*(1-smooth(.31,.68,s));
    zen=mix3(zen,[.36,.30,.22],.72*mistLight);
    hor=mix3(hor,[.093,.099,.097],.90*mistLight);
    glow=add3(glow,scale3([.43,.25,.095],.56*mistLight));
    const transmission = Math.exp(-.25 * W.cloud - 1.7 * ov - 1.55 * wet - 2.6*this.bankCloud - 3.2*marineLayer);
    // In an eclipse the sunlight left is what the moon leaves of the disk; the sky draws the disk's uncovered part at full
    // brightness (sky-layers.wgsl sunAndAureole).
    const [,,sunLeft,corona]=Eclipse.sun;
    sunI *= transmission * (1 - .5 * W.skyFog) * (1 - .66*this.stratus) * sunLeft;
    this.sunCol = scale3(sun, sunI);
    this.sunDisk = scale3(sun, 26 * vis * transmission * (1 - .8 * W.skyFog) * sunLeft);
    this.eclipse = [Eclipse.sun[0], Eclipse.sun[1], sunLeft, corona * vis * transmission * (1 - .8 * W.skyFog)];
    // Preserve the low full-moon arc at home, but rise at local sunset.
    // Shadows and water choose the higher light, even during polar daylight.
    const moonElevation=-.32*Math.asin(s)/HOME_SUN_ELEVATION;
    const moonAzimuth=az+Math.PI, moonHorizontal=Math.cos(moonElevation);
    this.moonDir=[moonHorizontal*Math.sin(moonAzimuth), Math.sin(moonElevation), moonHorizontal*Math.cos(moonAzimuth)];
    // In the earth's shadow the moon keeps only a dim copper light; the sky draws the shadow across its disk.
    const moonLeft=Eclipse.moon[2];
    this.moonShadow = Eclipse.moon;
    const mvis = smooth(-0.02, 0.08, this.moonDir[1]) * smooth(0.05, -0.12, s) * moonLeft;
    const moonHeight=smooth(.025,.28,this.moonDir[1]);
    this.moonCol = scale3(mix3([.97,.86,.74],[.93,.95,1.0],moonHeight),.055*mvis*transmission);
    this.moonDisk = scale3(mix3([1.0,.84,.69],[1.0,.98,.93],moonHeight),1.17*mvis*transmission);
    zen = add3(zen, scale3([.0012,.0023,.0054], mvis*(1-ov)));
    hor = add3(hor, scale3([.0018,.0030,.0062], mvis*(1-ov)));
    // A low ragged roof over the strait; a strip of warm light reaches
    // the sea beyond the rain. Pale salt haze over the western swell.
    const day=smooth(-.13,.24,s);
    const passage=W.squallWater*day;
    const west=W.westerly*day;
    const ice=W.iceShelf;
    // Airglow is spread by the lowest clouds even when the moon is hidden.
    const airglow=this.night*(1-.55*mvis*transmission);
    hor=add3(hor,scale3([.009,.016,.027],airglow));
    zen=add3(zen,scale3([.001,.002,.004],airglow));
    const overcast=smooth(.15,.82,W.cloud);
    zen=mix3(zen,[.046,.043,.079],passage*(.31+.55*overcast));
    hor=mix3(hor,[.59,.39,.22],passage*(.29+.48*overcast));
    this.cloudBase*=1-.46*passage;
    hor=mix3(hor,[.45,.73,.65],west*.76);
    zen=mix3(zen,[.054,.18,.17],west*(.31+.47*overcast));
    // A cool sky above the volcanic reach is reflected in the ridges.
    zen=mix3(zen,[.07,.13,.37],day*W.ink*.59);
    hor=mix3(hor,[.41,.52,.79],day*W.ink*.52);
    // Ice blink is diffuse. It stays after the low sun and moon disappear.
    const blink=ice*(.56+.34*overcast);
    hor=mix3(hor,mix3([.028,.056,.075],[.54,.78,.86],day),blink);
    zen=mix3(zen,mix3([.003,.008,.019],[.07,.17,.28],day),blink*.8);
    // Under the moon's shadow the sky darkens toward a deep blue; the sky shader rings the horizon in amber light from the
    // sunlit air beyond the shadow (sky-layers.wgsl eclipseRing). A few bright stars come out in totality.
    const shade=1-sunLeft, deep=smooth(.6,1,shade)*vis;
    if (shade>0) {
      zen=add3(scale3(zen,sunLeft),scale3([.003,.0065,.024],deep));
      hor=add3(scale3(hor,sunLeft),scale3([.006,.008,.016],deep));
      glow=scale3(glow,sunLeft);
    }
    // anti-solar horizon: cooler, pink-violet near sunset (belt of Venus), same as horizon at midday
    const low = smooth(0.35, 0.0, Math.abs(s)) * (1 - ov) * (1-this.bankCloud);
    const lum = hor[0] * 0.3 + hor[1] * 0.55 + hor[2] * 0.15;
    const nightHaze = [lum * .55 + zen[0], lum * .55 + zen[1], lum * .70 + zen[2]];
    const twilightHaze = [lum * .78 + zen[0] * .6, lum * .62 + zen[1] * .6, lum * .82 + zen[2] * .8];
    this.horAnti = mix3(hor, mix3(nightHaze, twilightHaze, smooth(-.095, -.025, s)), low);
    if (twilight>0) {
      const set=smooth(.03,-.06,s);
      const anti=mix3(mix3(zen,hor,.16),[.185,.130,.235],set*.8);
      this.horAnti=mix3(this.horAnti,anti,twilight*.87);
    }
    this.horAnti=mix3(this.horAnti,[.265,.315,.39],.62*this.pineDawn);
    // Low cloud over these outer shoals catches a strip of dawn below its base.
    // The sky probe, waves and diffuse light use the same local weather window.
    const nearShoal=site=>1-smooth(280,1250,Math.hypot(Globe.dx(vesselX-site.x),vesselZ-site.z));
    const tabletReach=nearShoal(tabletSite), reefReach=nearShoal(devilReef);
    this.mythReef=reefReach>tabletReach ? 1 : 0;
    this.mythBank=Math.max(tabletReach,reefReach)*smooth(.57,.91,W.cloud)
      *smooth(-.38,-.15,s)*(1-smooth(.25,.50,s))*(1-.85*smooth(.48,.92,W.fogA));
    if(this.mythBank>.001){
      const cold=this.mythReef, bank=this.mythBank;
      const illumination=lerp(.52,1.,smooth(-.145,.11,s));
      const ceiling=mix3([.047,.054,.060],[.026,.041,.055],cold);
      const opening=mix3([.167,.156,.136],[.099,.123,.139],cold);
      zen=mix3(zen,scale3(ceiling,illumination),bank);
      hor=mix3(hor,scale3(opening,illumination),bank);
      this.horAnti=mix3(this.horAnti,scale3(opening,.74*illumination),bank);
      glow=scale3(glow,1-.78*bank);
      this.cloudBase=lerp(this.cloudBase,lerp(570,380,cold),bank);
    }
    this.zen = zen; this.hor = hor; this.glow = glow;
    this.stars = Math.max(this.night, .3*smooth(.97,1,shade)*vis) * transmission * (1-W.skyFog) * (1-.48*mvis);
    const turn=(hour-.8)*Math.PI/12, poleLat=latitude*Math.PI*.5;
    this.starFrame=[Math.cos(turn),Math.sin(turn),Math.sin(poleLat),Math.cos(poleLat)];
    // fog colour: horizon with a bit of grey
    this.fogCol = mix3(mix3(hor, this.horAnti, 0.5), scale3(add3(hor, zen), 0.55), 0.35);
    this.fogCol = add3(this.fogCol, scale3(glow, 0.12));
    this.ambTop = add3(scale3(zen, 0.95), scale3(mix3(hor,this.horAnti,.56*twilight), 0.45));
    this.ambBot = scale3(add3(hor, W.water), 0.18);
    // The sea reflects diffuse skylight on a moonless night. Keep a cool
    // distinction between the wave face, the rail and the line of the sky.
    this.ambTop=add3(this.ambTop,scale3([.014,.023,.038],airglow));
    this.ambBot=add3(this.ambBot,scale3([.002,.004,.007],airglow));
    // A high sun fills the shade with light off the sea. A low sun gives less, and what there is comes warm off canvas and timber.
    const lowFill=twilight*smooth(-.03,.06,s);
    this.solidSky=this.ambTop.map((c,i)=>c*(1-[.22,.42,.54][i]*lowFill));
    const sideLight=smooth(-.18,-.045,s)*(1-smooth(.14,.58,s))*(1-.85*ov)*(1-marineLayer);
    this.horizonBias=hor.map((c,i)=>sideLight*(.36*(c-this.horAnti[i])+.12*glow[i]));
    this.expo = W.expo * (1-.15*this.bankCloud) * lerp(1.0, 2.15, Math.max(this.night, deep)) * lerp(1, 1.1, smooth(0.15, -0.05, s) * (1 - this.night));
  }
};

/* One-line sky reading for the log and the HUD. */
function skyReading(W, sunY=Sky.sunDir[1]) {
  if (W.lightning > .46) return ['storm',authoredWeather('freeWeatherThunderstorm')];
  if (W.wind > 21) return ['tempest',authoredWeather('freeWeatherStorm')];
  if (W.snow > .05 && W.snow >= W.rain) return ['drizzle',authoredNavigation('chartForecastSnow')];
  if (W.rain > .90) return ['downpour',authoredWeather('freeWeatherDownpour')];
  if (W.rain > .62) return ['heavyRain',authoredWeather('freeWeatherHeavyRain')];
  if (W.rain > .25) return ['rain',authoredWeather('freeWeatherModerateRain')];
  if (W.rain > .05) return ['drizzle',authoredWeather('freeWeatherLightRain')];
  if (W.fogA > .42) return ['fog',authoredNavigation('chartForecastFog')];
  if (W.wind >= 13.9) return ['gale',authoredWeather('freeWeatherStrongWind')];
  if (W.wind < CALM_WIND) return ['calm',authoredWeather('freeWeatherCalm')];
  if (W.wind < 3.4) return ['breeze',authoredWeather('freeWeatherLightBreeze')];
  if (W.cloud > .77) return ['overcast',authoredWeather('freeWeatherOvercast')];
  if (W.cloud > .47) return ['cloud',authoredNavigation('chartForecastCloud')];
  return sunY < -.05 ? ['night',authoredNavigation('chartForecastNight')] : ['clear',authoredWeather('freeWeatherClear')];
}

export { Sky, skyReading };
