import { chartedPlaceName, worldWords } from '../i18n/world-places.js';
import namesZh from '../i18n/ship-fittings.zh.js';
import {
  DEPARTURE, SeaRegions, chartedLandmarks, chartedWorldLand, devilReef, inkSeaMark,
  pineLandingWater, sleeperBank, tabletSite, templeSite
} from './geography.js';
import { placePoint, worldDatum } from './layout.js';

/* ============================================================
   main: renderer, systems, input, HUD, loop
   ============================================================ */
// Coordinates are metres from a chart mark (or the departure point). Courses
// are compass degrees, clockwise from north; orbit is relative to the hull.
// The cape scenes look at the lighthouse from the bay, south-east of the tower.
const original=(key,values)=>worldWords(key,values,'zh');
const southIceVantage={kind:'south-ice-vantage',...placePoint('south-ice-vantage')};
const capeCourse = { site:'lighthouse', dx:192, dz:-140, hour:14.25, course:94, orbit:22, distance:15 };
const glassLagoon = {
  ...placePoint('home-bay-shore'), name:original('glass-lagoon'), radius:25,
  description:original('note.glass-lagoon')
};
const campRoadstead = {
  ...pineLandingWater, name:original('scene.pine-camp'), symbol:'pines', radius:15,
  description:original('note.pine-camp')
};
const turtleReef = {
  ...placePoint('turtle-reef'), name:original('scene.turtle-reef'),symbol:'verdant-atoll',radius:14,
  description:original('note.turtle-reef')
};
const sceneCatalog = [
  {id:'turtle-reef',title:turtleReef.name,waterMark:turtleReef,weather:original('scene-weather.light-breeze'),hour:15.50,course:326,
    view:2,deckEye:[.72,1.55,1.15],deckFov:51,orbit:-5,pitch:.030,speed:0,area:0},
  { id:'pine-camp', title:campRoadstead.name, waterMark:campRoadstead, dx:4, dz:-3,
    weather:original('scene-weather.light-breeze'), hour:16.6, course:75, orbit:-24, distance:10, pitch:.13, speed:.35, area:0 },
  { id:'glass-lagoon', title:glassLagoon.name, waterMark:glassLagoon, dx:6,dz:-17, weather:original('scene-weather.light-breeze'), hour:13.30,
    course:297.5,orbit:40,distance:13,pitch:.36,speed:1.25,frameY:.06 },
  { id:'01', title:original('scene.01'), ...capeCourse, course:20, orbit:-42, minFrameAspect:1.65, weather:original('scene-weather.clear') },
  { id:'02', title:original('scene.02'), ...capeCourse, weather:original('scene-weather.calm'), speed:.55 },
  { id:'03', title:original('scene.03'), ...capeCourse, course:119, orbit:60, minFrameAspect:1.65, weather:original('scene-weather.overcast') },
  { id:'04', title:original('scene.04'), ...capeCourse, orbit:37, minFrameAspect:1.65, weather:original('scene-weather.downpour'), area:.40 },
  { id:'05', title:original('scene.05'), ...capeCourse, weather:original('scene-weather.thick-fog'), speed:1.1 },
  { id:'06', title:original('scene.06'), site:'arch', dx:99, dz:114, ship:'junk', weather:original('scene-weather.clear'), hour:17.96, course:127, orbit:32, distance:11, pitch:.05, frameX:.40, frameY:.21, minFrameAspect:16/9 },
  { id:'07', title:original('scene.07'), site:'needles', dx:220, dz:-30, ship:'corsair', weather:original('scene-weather.overcast'), hour:7.14, course:39, orbit:40, view:1, vistaRange:58, frameX:.52, frameY:.28, minFrameAspect:16/9 },
  { id:'08', title:original('scene.08'), site:'pines', dx:171, dz:-57, weather:original('scene-weather.morning-mist'), hour:6.41, course:7, orbit:-120, distance:10.6, pitch:.04, frameY:.14, minFrameAspect:1.52, frameX:-.52 },
  { id:'09', title:original('scene.09'), site:'lighthouse', dx:120, dz:180, weather:original('scene-weather.clear'), hour:23, course:116, view:2, orbit:-9, minFrameAspect:1.52 },
  { id:'10', title:original('scene.10'), dx:-5730, dz:-4170, ship:'junk', hour:16.25, course:17, orbit:-27, pitch:-.008, distance:13, frameX:-.30, frameY:.03, minFrameAspect:1.15 },
  { id:'11', title:original('scene.11',{vessel:namesZh['repairShip-catamaran']}), dx:2100, dz:-380, ship:'catamaran', weather:original('scene-weather.clear'), hour:14.3, course:87, orbit:32, distance:12, speed:4.3 },
  { id:'12', title:original('scene.12',{vessel:namesZh['repairShip-corsair']}), dx:-700, dz:1280, ship:'corsair', weather:original('scene-weather.clear'), hour:17.73, course:25, orbit:37, distance:11.35, pitch:-.043, frameX:-.31, frameY:.255, minFrameAspect:1.30 },
  { id:'13', title:original('scene.13'), dx:-181, dz:-6306, weather:original('scene-weather.clear'), hour:3.8, course:130, orbit:0, view:1, vistaRange:69, frameX:.38 },
  { id:'14', title:original('scene.14'), region:SeaRegions.places.find(sea=>sea.id==='star-tide'), weather:original('scene-weather.clear'), hour:3.8, course:94, orbit:55, pitch:.07, distance:7.4, speed:4.3, frameX:.06 },
  { id:'15', title:original('scene.15'), dx:1700, dz:2500, weather:original('scene-weather.light-breeze'), hour:6.28, course:110, view:2, orbit:57, pitch:-.03, minFrameAspect:1.04 },
  { id:'16', title:original('scene.16'), dx:8260, dz:-7914, ship:'junk', weather:original('scene-weather.clear'), hour:5.86, course:148, orbit:143, view:1, vistaRange:36, vistaEye:4.2, frameX:.08 },
  { id:'17', title:original('scene.17'), site:'sleeper', dx:591, dz:782, weather:original('scene-weather.fog-swell'), hour:7.45, course:205, orbit:156, view:1, vistaRange:19, vistaEye:3.3, frameX:.55, frameY:-.02, minFrameAspect:16/9 },
  { id:'18', title:original('scene.18'), site:'dagon', dx:395, dz:-450, ship:'junk', weather:original('scene-weather.downpour'), hour:13.5, course:12, orbit:-12, view:2, deckEye:[-1.58,2.78,-4.85], pitch:.15, area:.72, minFrameAspect:1.4 },
  { id:'19', title:original('scene.19'), site:'temple', dx:3, dz:16, weather:original('scene-weather.clear'), hour:12.6 },
  { id:'20', title:original('scene.20'), site:'temple', dx:3, dz:16, weather:original('scene-weather.downpour'), hour:12.6 },
  { id:'fishing-ledge', title:original('scene.fishing-ledge'), site:'lighthouse', dx:9, dz:103, course:271, orbit:80, distance:10, pitch:.025, weather:original('scene-weather.clear'), hour:7.18, speed:0, area:0 },
  { id:'north-ice-approach', title:original('scene.north-ice-approach'), dx:-4034, dz:worldDatum.north-3529, weather:original('scene-weather.clear'), hour:12.0, course:68.07, orbit:12, distance:17, pitch:-.035 },
  { id:'ink-sea', title:inkSeaMark.name, waterMark:inkSeaMark, weather:original('scene-weather.overcast'), hour:12.8, course:153, orbit:23, distance:14.5, pitch:.12, frameX:.09, speed:2.7, minFrameAspect:1.32 },
  { id:'south-ice-approach', title:original('scene.south-ice-approach'), site:'south-ice-vantage', weather:original('scene-weather.clear'), hour:11.4, course:111.93, orbit:12, distance:17, pitch:-.035 },
  { id:'glacier-approach', title:original('scene.glacier-approach'), site:'twin-ridge-glacier', dx:-3177, dz:-2330, weather:original('scene-weather.clear'), hour:12.8, course:296.93, orbit:-12, distance:17, pitch:-.035 },
  { id:tabletSite.kind, mythSite:tabletSite, title:original('scene.dagon-tablet'), dx:18, dz:117, weather:original('scene-weather.overcast'), hour:6.32, course:114, orbit:27, area:.32, speed:1.3, view:1, vistaRange:22, vistaEye:1.85, frameX:.25, frameY:.055, minFrameAspect:1.45 },
  { id:devilReef.kind, mythSite:devilReef, title:original('scene.devil-reef'), dx:16, dz:73, weather:original('scene-weather.overcast'), hour:5.54, course:85, orbit:-79, speed:.9, view:2, deckEye:[-1.06,1.45,-2.6], deckFov:48, pitch:.085, minFrameAspect:.60 },
];
const glacierOutlet=chartedWorldLand.find(I=>I.glacier);
const sceneSites=[...chartedLandmarks,glacierOutlet,southIceVantage];
// These starting views are for the game's chart and practice mode.
const regionalViews={
  'cloud-mirror':{hour:8.15,course:270,orbit:23,distance:16,pitch:.115,frameX:-.23,speed:1.6},
  'rose-swell':{dx:2200,dz:600,hour:17.74,course:255,orbit:4,distance:16,pitch:.12,frameX:.27,speed:2.7},
  'star-tide':{hour:.80,course:76,orbit:50,distance:11,pitch:.15,frameX:.15,speed:3.4},
  'flying-fish':{dx:1400,dz:900,hour:14.40,course:92,orbit:35,distance:13,pitch:.13,frameX:.18,speed:3.0},
  'lantern-gyre':{hour:23.40,course:85,orbit:42,distance:13,pitch:.12,frameX:.24,speed:2.3},
  'squall-passage':{hour:14.20,course:322,orbit:3,distance:14,pitch:.23,frameX:.19,speed:2.7},
  'verdant-atoll':{hour:15.60,course:35,orbit:18,distance:14,pitch:.14,frameX:.24,speed:2.1},
  'polar-drift':{hour:9.60,course:316,orbit:27,distance:15,pitch:.13,frameX:.20,speed:2.1},
  'south-coral':{hour:10.2,course:215,orbit:34,distance:15,pitch:.13,frameX:.20,speed:2.6},
  'copper-current':{hour:7.6,course:340,orbit:43,distance:16,pitch:.15,frameX:.19,speed:2.6},
  'roaring-westerlies':{hour:14.2,course:275,orbit:43,distance:16,pitch:.12,frameX:.23,speed:2.9},
  'south-polar-drift':{hour:21,course:180,orbit:33,distance:15,pitch:.16,frameX:.19,speed:2.5}
};
for (const region of SeaRegions.places) {
  sceneCatalog.push({id:region.id, title:chartedPlaceName(region,'zh'), region, ...regionalViews[region.id]});
  if(region.id==='polar-drift'){
    sceneCatalog.push({id:'polar-night',title:original('scene.polar-night'),region,weather:original('scene-weather.clear'),hour:23.05,
      dx:glacierOutlet.x-region.x-275,dz:glacierOutlet.z-region.z-2345,
      course:335,orbit:-25,distance:15,pitch:-.075,frameX:.37,speed:1.8});
  }
}
// This origin is used by the real voyage and by the shell's far-entry shortlist.
function sceneOrigin(voyage) {
  const station = voyage?.site === 'temple' ? templeSite : voyage?.site === 'sleeper' ? sleeperBank :
    voyage?.waterMark || voyage?.mythSite || voyage?.region || sceneSites.find(i => i.kind === voyage?.site) || DEPARTURE;
  return {x:station.x + (voyage?.dx || 0), z:station.z + (voyage?.dz || 0)};
}

export { capeCourse, glassLagoon, sceneCatalog, sceneOrigin };
