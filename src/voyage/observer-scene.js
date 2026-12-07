// The site calls the same fleet, chart, sailing dynamics and follow camera as a voyage.
// Only the director's routes and composition belong to the observer.
const ObserverScene = {
  passages: {
    polar:   {route:'polar-night',    fair:'微风', wet:'阴天', blend:[0,.29], orbit:-29, distance:21, pitch:.015},
    dusk:    {route:'06',             fair:'晴朗', wet:'阴天', blend:[0,.44], orbit:34,  distance:20, pitch:.04},
    lagoon:  {route:'glass-lagoon',   fair:'微风', wet:'晨间薄雾', blend:[0,.72], orbit:46, distance:19, pitch:.24},
    tempest: {route:'squall-passage', fair:'大风', wet:'风暴', blend:[.55,1], orbit:-46, distance:21, pitch:.07},
    squall:  {route:'04',             fair:'大雨', wet:'雷暴', blend:[.68,1], orbit:44,  distance:21, pitch:.06}
  },
  preset:{name:'',f:{}},
  helm:{steer:0,sail:0,sheet:0,spill:false,ahead:false},
  present({id,hour,weather,phase}) {
    const shot=this.passages[id];
    if (!shot || ![hour,weather,phase].every(Number.isFinite)) throw Error('Invalid observer passage');
    this.shot=shot;
    const route=voyages.find(v=>v.id===shot.route);
    const mark=route.waterMark || route.region || Islands.landmarks.find(island=>island.kind===route.site) || DEPARTURE;
    const pearl=FLEET.find(ship=>ship.id==='black-pearl');
    Boat.ship=pearl; vessel=vesselMeshes(pearl);
    Object.assign(Boat,{x:0,z:0,y:0,vy:0,v:0,yawRate:0,pitch:0,pv:0,roll:0,rv:0,rudder:0,
      u:route.speed || 2.7,heading:-route.course*radiansPerDegree,area:route.area ?? 1,
      sheet:.9,autoTrim:true,spill:0,waterShip:null,airRig:null});
    Waves.originX=mark.x+(route.dx || 0); Waves.originZ=mark.z+(route.dz || 0);
    // Time only moves forward across camera cuts so cached effects can expire normally.
    S.simT+=100+phase; S.wt+=100+phase;
    this.course=Boat.heading;
    Islands.timer=0; Islands.update(0);
    Trail.reset(); Spray.p.fill(0); Spray.pointSpan=0; Spray.sheetCount=0; Spray.deckBursts.length=0;
    const fair=OVR.find(p=>p.name===shot.fair),wet=OVR.find(p=>p.name===shot.wet);
    const blend=lerp(...shot.blend,clamp(weather,0,1));
    // The weather system advects and evolves this mixture exactly like its authored presets.
    if (!OVR.includes(this.preset)) OVR.push(this.preset);
    this.preset.name=wet.name;
    for (const key in NATURAL_PREVIEW) {
      if (key!=='amount') this.preset.f[key]=lerp(fair.f[key] ?? 0,wet.f[key] ?? 0,blend);
    }
    Weather.hour=(hour%24+24)%24; Weather.hourTgt=null; Weather.init(this.preset);
    Sky.update(Weather.cur,Weather.hour); WMap.build();
    Waves.windAng=Weather.windBearing(Weather.cur.storm); Waves.settled=false;
    advanceSeaState(0,Weather.cur,Waves.windAng,Weather.absX(),Weather.absZ()); Waves.update(S.simT);
    Boat.y=Waves.height(0,0);
    this.shotTime=0; this.phase=phase;
    Object.assign(Cam,{mode:0,encounter:false,first:true,ty:Boat.y,dist:shot.distance,pitch:shot.pitch,
      frameX:-.46,minFrameAspect:0,helmFollow:0,departureFraming:0});
    Storm.strike=null; Storm.pending=null; Storm.flash=0; Storm.timer=2+.9*weather;
    Storm.kind=null; Storm.remainingKinds=['crack'];
    // Settle the actual hydrostatics and cloth before showing the first frame.
    for (let i=0;i<18;i++) this.tick(1/30);
    Cam.first=true; Cam.update(0);
  },
  tick(seconds) {
    const dt=Math.min(seconds,.18);
    if (!(dt>0) || !this.shot) return;
    this.shotTime+=dt;
    const wind=advanceVoyageSea(dt), w=Weather.cur;
    this.helm.steer=clamp(angWrap(this.course-Boat.heading)*1.6-.9*Boat.yawRate,-1,1);
    const {slam,landing}=advanceVoyageHull(dt,dt,w,this.helm,true);
    rebaseVoyage(landing);
    updateVoyageWaterEffects(dt,wind,slam,landing);
    const aspect=RT.w/RT.h;
    Cam.frameY=aspect<1.06?-.32:.02;
    Cam.yawRest=Cam.yawOff=this.shot.orbit*radiansPerDegree+Math.sin((this.phase+this.shotTime)*.13)*.07-
      (voyage ? 0 : Boat.ship.followQuarter || 0);
    Cam.update(dt);
    updateVoyageLantern(w); Sky.updateLighting();
    const previous=Storm.strike;
    Storm.update(Math.min(seconds,.5),w,seconds);
    if (Storm.strike && Storm.strike!==previous) {
      // Place the game's generated channel beside the rig, at a real position in the rain.
      // Both the scene and the reflection then see exactly the same strike and depth.
      const strike=Storm.strike, range=Math.max(1250,strike.y*2.85);
      const horizontal=Math.hypot(Cam.dir[0],Cam.dir[2]);
      const x=Cam.dir[0]/horizontal,z=Cam.dir[2]/horizontal;
      const screenX=aspect<1.06?-.51:-.05;
      const side=(screenX+Cam.proj[8])*Math.tan(Cam.fov*.5)*aspect;
      strike.x=Waves.originX+Cam.pos[0]+(x-z*side)*range;
      strike.z=Waves.originZ+Cam.pos[2]+(z+x*side)*range;
      Storm.pending=null;
    }
  }
};
