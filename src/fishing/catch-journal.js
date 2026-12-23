import { anglingReadout, anglingText } from '../i18n/angling.js';
import { UI } from '../voyage/aboard.js';
import { Activity } from '../voyage/activity.js';
import { Boat } from '../vessels/boat-state.js';
import { byId, closeDeckTools, settle, toast } from '../ui/dom.js';
import { Globe, chartedWorldLand } from '../world/geography.js';
import { Islands } from '../world/coastlines.js';
import { angWrap, bearingDeg, clamp, lerp, mix3, smooth } from '../core/math.js';
import { Waves } from '../world/waves.js';
import { Weather } from '../world/weather.js';
import { unfoldPaper } from '../audio/voyage-audio.js';
import { Chart, bearingText, speedReading } from '../navigation/chart.js';
import { shipClock } from '../input/helm.js';
import {
  feedingWeight, fishBehaviour, fishBehaviourNotes, fishRetrieveHint, fishingBedAt, fishingBedNames, fishingConditions,
  fishingGroundAt, fishingGrounds, fishingHours, fishingPeriods, fishingRarities, fishingWeathers
} from './grounds-and-gear.js';
import { fishingBaits, fishingSpecies } from './species.js';
import { journalText as j, fishName, habitatNote, baitName, baitNote, journalChoice } from '../i18n/fishing-journal.js';
import { Fishing, specimenVisualSeed } from './angling.js';
import { MeshGeometry } from '../vessels/mesh-geometry.js';
import { buildLandedCoastalSilver, landedSilverProfiles } from './sand-whiting-visual.js';
import { buildSparidSurface, landedSparidProfiles } from './landed-sparid-visual.js';
import { buildTunaSurface } from './landed-tuna-visual.js';
import { FirstBiteLesson } from './first-bite-lesson.js';
import { buildFlatfishSurface, flatfishInk, landedFlatfishProfiles } from './landed-flatfish-visual.js';
import enCatch from '../i18n/fish-catch.en.js';
import zhCatch from '../i18n/fish-catch.zh.js';
import { FishingRodMotion, FishingVisual } from './tackle-renderer.js';
import { FishingSound, FishingStation, fishingSplash, toggleFishing } from './station-and-sound.js';
import { S } from '../voyage/state.js';
import { Ledger } from '../storage/ledger.js';
import { readLocal, removeLocal, voyageProgressPrefix, writeLocal } from '../storage/keys.js';

/* ---------- tackle, fishing controls and the catch journal ---------- */
const lureBaitIds=new Set(fishingBaits.filter(bait=>bait.method==='lure').map(bait=>bait.id));
const lureSpecies=new Set(fishingSpecies.filter(fish=>fish.food.some(id=>lureBaitIds.has(id))));

// A mounted specimen uses the exact hull, fins, opercula and eyes of the fish
// that was landed. Project just the selected specimen into paper and ink;
// browsing the book does not allocate sailing meshes or touch the live GL state.
function drawFishPlate(canvas, fish, unlocked, visualSeed, pixels) {
  const rect=pixels || canvas.getBoundingClientRect(), dpr=pixels ? 1 : clamp(window.devicePixelRatio||1,1.5,2);
  const w=Math.round(rect.width*dpr), h=Math.round(rect.height*dpr);
  if (!w || !h) return;
  const key=[fish.id,unlocked,w,h,visualSeed].join('/');
  if (canvas.dataset.plate===key) return;
  const flat=unlocked && Object.hasOwn(landedFlatfishProfiles,fish.id);
  const tuna=unlocked && fish.id==='bluefin';
  const sparid=unlocked && Object.hasOwn(landedSparidProfiles,fish.id);
  const silver=unlocked && Object.hasOwn(landedSilverProfiles,fish.id);
  const mesh=sparid ? buildSparidSurface(fish.id,true) :
    silver ? buildLandedCoastalSilver(new MeshGeometry(),fish.id,true) :
    flat ? buildFlatfishSurface(fish.id,true) :
    tuna ? buildTunaSurface(fish.id,true) : FishingVisual.buildFish(fish);
  // Use the same authored coat as the net view. A stock pattern would
  // paint a second set of bars across a fish with its own markings.
  const profile=sparid ? landedSparidProfiles[fish.id] : silver ? landedSilverProfiles[fish.id] : null;
  const pattern=profile && !profile.flankPattern ? 0 : FishingVisual.skinPattern(fish);
  const {p:pos,index}=mesh, chartRGB=[0,0,0];
  const marking=FishingVisual.skinMarking(visualSeed);
  const xyz=new Float32Array(pos.length), tone=new Float32Array(pos.length);
  const tilt=fish.shape==='flatfish'?1.40:fish.shape==='eel'?.96:fish.shape==='flying'?.54:.19;
  const ct=Math.cos(tilt), st=Math.sin(tilt), eel=fish.shape==='eel';
  let x0=Infinity,x1=-Infinity,y0=Infinity,y1=-Infinity;
  for(let i=0;i<pos.length;i+=3) {
    const z=pos[i+2], x=pos[i]+(eel?.16*(.45-z)*Math.sin((.40-z)*12-1.15):0);
    const y=pos[i+1], forward=ct*x+st*y;
    // A slight three-quarter angle separates the near pectoral from the far fin.
    const px=-z+.09*forward, py=-ct*y+st*x-.065*z;
    xyz[i]=px;xyz[i+1]=py;xyz[i+2]=forward+.09*z;
    x0=Math.min(x0,px);x1=Math.max(x1,px);y0=Math.min(y0,py);y1=Math.max(y1,py);
    const nx=mesh.n[i], ny=mesh.n[i+1], nz=mesh.n[i+2];
    const light=.78+.29*Math.abs(.70*nx+.63*ny+.32*nz);
    if (flat && mesh.m[i/3]>=11) tone[i]=light*mesh.c[i+2];
    else for(let c=0;c<3;c++) tone[i+c]=Math.pow(Math.min(1,mesh.c[i+c]*light),1/2.2)*255;
  }
  const scale=Math.min(w*.91/(x1-x0),h*.84/(y1-y0));
  for(let i=0;i<xyz.length;i+=3) {
    xyz[i]=(xyz[i]-(x0+x1)*.5)*scale+w*.5;xyz[i+1]=(xyz[i+1]-(y0+y1)*.5)*scale+h*.5;
  }
  canvas.width=w;canvas.height=h;
  const ctx=canvas.getContext('2d'), img=ctx.createImageData(w,h), rgba=img.data;
  const depth=new Float32Array(w*h).fill(-Infinity);
  const entries=index ? index.length : xyz.length/3;
  for(let face=0;face<entries;face+=3) {
    const i=3*(index ? index[face] : face);
    const j=3*(index ? index[face+1] : face+1);
    const k=3*(index ? index[face+2] : face+2);
    const ax=xyz[i],ay=xyz[i+1],bx=xyz[j],by=xyz[j+1],cx=xyz[k],cy=xyz[k+1];
    const dx1=bx-ax,dy1=by-ay,dx2=cx-ax,dy2=cy-ay,det=dx1*dy2-dy1*dx2;
    if (Math.abs(det)<.00001) continue;
    const left=Math.max(0,Math.floor(Math.min(ax,bx,cx))),right=Math.min(w-1,Math.ceil(Math.max(ax,bx,cx)));
    const top=Math.max(0,Math.floor(Math.min(ay,by,cy))),bottom=Math.min(h-1,Math.ceil(Math.max(ay,by,cy)));
    const mat=mesh.m[i/3];
    for(let y=top;y<=bottom;y++) for(let x=left;x<=right;x++) {
      const u=((x+.5-ax)*dy2-(y+.5-ay)*dx2)/det, v=(dx1*(y+.5-ay)-dy1*(x+.5-ax))/det, a=1-u-v;
      if (Math.min(a,u,v)<-.00001) continue;
      const idx=y*w+x, out=4*idx, near=a*xyz[i+2]+u*xyz[j+2]+v*xyz[k+2];
      if (near<=depth[idx]) continue;
      depth[idx]=near;rgba[out+3]=255;
      if (!unlocked) continue;
      if(flat && (mat===11 || mat===12)) {
        const col=mesh.c;
        flatfishInk(a*col[i]+u*col[j]+v*col[k],a*col[i+1]+u*col[j+1]+v*col[k+1],1/scale,mat===11,chartRGB);
        const light=a*tone[i]+u*tone[j]+v*tone[k];
        for(let c=0;c<3;c++)rgba[out+c]=Math.pow(chartRGB[c]*light,1/2.2)*255;
        continue;
      }
      const bodyZ=a*pos[i+2]+u*pos[j+2]+v*pos[k+2], z=bodyZ+marking[0], fy=a*pos[i+1]+u*pos[j+1]+v*pos[k+1];
      let wash=1;
      if (mat===1) {
        const flank=smooth(-.32,-.20,z)*(1-smooth(.23,.33,z));
        if (pattern===1 || pattern===2 || pattern===7 || pattern===8 || pattern===13) {
          const frequency=pattern===2?46:pattern===7?63:pattern===8?78:pattern===13?49:112;
          const phase=frequency*z+(pattern===1?2.2*Math.sin(47*fy+19*z):pattern===13?2.4*Math.sin(12*fy)+2.57:14*fy);
          const bars=smooth(-.26,.65,Math.sin(phase));
          wash-=bars*(pattern===13?.72*(1-smooth(.28,.47,Math.abs(z-.04))):.36*flank*(pattern===7?1:smooth(-.035,.055,fy)));
        } else if(pattern===9) {
          const sx=a*pos[i]+u*pos[j]+v*pos[k];
          wash=.82+.30*smooth(-.5,.8,Math.sin(57*sx+15*z+Math.sin(39*z))*Math.sin(78*z-22*sx));
        } else if(pattern===3 || pattern===4 || pattern===6) {
          const row=Math.floor(fy*47), col=Math.floor(z*40+row*.44);
          const seed=Math.sin(col*35.3+row*79.4)*3854, j=seed-Math.floor(seed);
          const dx=z*40+row*.44-col-.5,dy=fy*47-row-.5;
          wash-=.50*flank*(1-smooth(.04+.10*j,.12+.12*j,Math.hypot(dx+(j-.5)*.38,dy)));
        } else if(pattern===5) wash-=.32*flank*(1-smooth(-.06,0,fy))*smooth(.30,.90,Math.cos(126*fy+5*z));
        else if(pattern===11 || pattern===12) {
          const line=1-smooth(.001,.005,Math.abs(fy-.012-.018*smooth(-.2,.16,z)));
          const spot=pattern===11?1-smooth(.65,1,Math.hypot((z-.17)/.041,(fy-.042)/.027)):0;
          wash+= (pattern===12?.17*line:-.62*Math.max(spot,.62*line))*flank;
        }
        // Tiny overlapping scale arcs follow the long axis of the side.
        const row=Math.floor(fy*77), lx=z*88+(row%2)*.5, ly=fy*77-row;
        const arc=Math.abs(Math.hypot(lx-Math.floor(lx)-.5,(ly-.28)*.82)-.50);
        wash*=1+.11*flank*(1-smooth(.01,.13,arc))*smooth(145,390,scale);
      }
      // On the bluefin the closed jaw and gill cover sit flush with the head.
      // Ink their edges in body coordinates, independent of the specimen spots.
      if (tuna && mat===8 && bodyZ>.20) {
        const lip=Math.abs(fy-.009+.19*(.50-bodyZ));
        const gill=Math.abs(bodyZ-.246-4.6*fy*fy);
        const seam=(1-smooth(.001,.004,lip))*smooth(.36,.39,bodyZ);
        const rim=(1-smooth(.0008,.003,gill))*(1-smooth(.058,.079,Math.abs(fy)));
        wash-=.59*Math.max(seam,rim);
      }
      if (tuna && mat===3) wash+=3*(1-smooth(.002,.005,Math.hypot(bodyZ-.396,fy-.054)));
      if ((mat===1 || mat===8) && marking[3]>0) {
        const qx=(bodyZ-marking[1])/marking[3];
        if (qx>=-1 && qx<2.2) {
          const height=pattern===9?a*pos[i]+u*pos[j]+v*pos[k]:fy;
          const qy=(height-marking[2])/(.22*marking[3])+qx*(.35+marking[0]*21);
          const flecks=Math.max(1-smooth(.40,1,qx*qx+qy*qy),.76*(1-smooth(.08,.64,(qx-1.36)**2+(qy-.75)**2)));
          wash*=Math.pow(1-.43*flecks*(pattern===9?smooth(0,.02,fy):1),1/2.2);
        }
      }
      for(let c=0;c<3;c++) rgba[out+c]=(a*tone[i+c]+u*tone[j+c]+v*tone[k+c])*wash;
    }
  }
  // On paper leave a fine continuous key line. Cross-hatching is anchored to
  // the printed plate rather than the screen so it stays the same weight at 2×.
  const ink=[37,60,57], pen=Math.max(1,Math.round(scale*.0018)), pitch=Math.max(3,scale*.014);
  for(let y=pen;y<h-pen;y++) for(let x=pen;x<w-pen;x++) {
    const k=y*w+x, out=k*4;
    if(!rgba[out+3]) continue;
    const edge=depth[k-pen]===-Infinity || depth[k+pen]===-Infinity || depth[k-w*pen]===-Infinity || depth[k+w*pen]===-Infinity;
    const stroke=(x+y*.54+2*Math.sin(y/pitch*.53))/pitch;
    const hatch=1-smooth(.025,.16,Math.abs(stroke-Math.round(stroke)));
    if(unlocked) {
      const dark=1-(rgba[out]*.21+rgba[out+1]*.71+rgba[out+2]*.08)/255;
      const opacity=edge?.65:.25*hatch*dark;
      for(let c=0;c<3;c++) rgba[out+c]=lerp(rgba[out+c],ink[c],opacity);
    } else {
      for(let c=0;c<3;c++) rgba[out+c]=ink[c]+(edge?0:15+12*(1-hatch));
      rgba[out+3]=edge?223:183;
    }
  }
  ctx.putImageData(img,0,0);
  canvas.dataset.plate=key;
}

// Only the journal formats these labels; saved records and bite tables keep their IDs.
const rodName=rod=>journalChoice('rod',rod.id,rod.name);
const bedName=id=>journalChoice('bed',id,fishingBedNames[id]);
const groundName=id=>journalChoice('ground',id,fishingGrounds[id]?.name);
const weatherName=id=>journalChoice('weather',id,fishingWeathers[id]);
const periodName=id=>journalChoice('period',id,fishingPeriods[id]);
const hoursName=id=>journalChoice('hours',id,fishingHours[id]);
const rarityName=id=>journalChoice('rarity',id,fishingRarities[id]);
const knownBottomShort=(point,bed,reachable)=>bed?.depth>0 && bed.kind!=='deep' && bed.kind!=='dry' &&
  !(reachable ?? Fishing.canReachBed(point,bed));

function fishingConditionSummary(sea,{period,weather}) {
  let label=weatherName(weather);
  // Match the precipitation draw threshold for display, not the feeding or catch-history key.
  if (Weather.cur.snow>.001) {
    const precipitation=Weather.cur.rain>.001?j('sleet'):j('snow');
    label=weather==='rain' ? precipitation : label+' · '+precipitation;
  }
  return groundName(sea.id) + ' · ' + periodName(period) + j('conditions') + label;
}

// The catalogue reads the same species, bite windows and catch records as the rod.
const FishGuide = {
  selected:null, target:null, targetGround:'', targetWeight:0, targetKey:voyageProgressPrefix()+'fishing-target',
  init() {
    const waters=byId('fish-waters'), rarity=byId('fish-rarity'), list=byId('fish-records');
    for (const id of Object.keys(fishingGrounds)) waters.add(new Option(groundName(id),id));
    for (const id of Object.keys(fishingRarities)) rarity.add(new Option(rarityName(id),id));
    const relabel=()=>{
      FishingHUD.controlLabels(Activity.fishing);
      for (const option of waters.options) if (option.value) option.textContent=groundName(option.value);
      for (const option of rarity.options) if (option.value) option.textContent=rarityName(option.value);
      if (byId('fish-book').open) {
        if (!byId('fish-folio').hidden) this.fill();
        else FishingHUD.fillKit();
      }
      if (Activity.fishing!=='off') { FishingHUD.timer=0; FishingHUD.update(0); }
    };
    byId('game-language').addEventListener('change',()=>queueMicrotask(relabel));
    queueMicrotask(relabel);
    for (const id of ['fish-waters','fish-rarity','fish-collection-status']) byId(id).onchange=()=>this.fill(true);
    byId('fish-open-now').onchange=e=>{
      if (e.target.checked) this.previousWater=waters.value;
      else waters.value=this.previousWater || '';
      this.fill(true);
    };
    byId('fish-search').oninput=()=>this.fill(true);
    byId('fish-specimen').onchange=()=>this.detail();
    byId('fish-export-card').onclick=()=>this.exportCard();
    byId('fish-challenge').onclick=()=>{
      if (Activity.fishing!=='landed') return;
      this.track(Fishing.catchFish.species,this.targetGround);
      FishingHUD.update(0);
    };
    byId('fish-save-catch').onclick=()=>{
      const fish=Fishing.catchFish;
      if (Activity.fishing==='landed' && fish.note) this.exportCard(fish.species,fish.note,fish.discovery);
    };
    list.onclick=e=>{
      const row=e.target.closest('[data-species]'); if (!row) return;
      this.showSpecies(Fishing.species.find(f=>f.id===row.dataset.species));
    };
    byId('fish-index-back').onclick=()=>{
      byId('fish-folio').dataset.page='list';
      list.querySelector('[aria-pressed=true]')?.focus();
    };
    byId('fish-track').onclick=()=>{
      const ground=waters.value, alreadyHere=this.target===this.selected && (!ground || ground===this.targetGround);
      this.track(alreadyHere ? null : this.selected,ground);
      this.detail(); FishingHUD.update(0);
    };
    byId('fish-repeat').onclick=()=>{
      this.track(this.target,this.targetGround);
      this.detail(); FishingHUD.update(0);
    };
    byId('fish-reuse').onclick=()=>{
      const choice=this.recordRig(this.selected,waters.value);
      if (!choice) return;
      Fishing.setMethod(choice.method);
      Fishing.chooseBait(choice.bait.id);
      if (choice.depth) Fishing.floatSetting=choice.depth;
      if (choice.sinker) Fishing.sinkerGrams=choice.sinker;
      Fishing.castError='';
      FishingHUD.closeBook(); FishingHUD.update(0);
    };
    byId('fish-prepare').onclick=()=>{
      const choice=this.preparation(this.selected);
      if (!choice) return;
      Fishing.setMethod(choice.method);
      Fishing.chooseBait(choice.bait.id); Fishing.castError='';
      FishingHUD.closeBook(); FishingHUD.update(0);
    };
    byId('fish-mark-ground').onclick=()=>{
      if (!this.selected || !['off','ready'].includes(Activity.fishing) || Fishing.pendingCast) return;
      const ground=this.pageGround(this.selected);
      const place=this.rockMark(this.selected,ground) || this.markFor(ground);
      if (!place) return;
      byId('fish-book').close();
      if (Activity.fishing==='ready') toggleFishing();
      UI.locateOnChart(place);
    };
    // Old targets get their starting weight from the first published ledger.
    if (Ledger.loaded) this.readTarget();
    else addEventListener('ledgerchange',()=>this.readTarget(),{once:true});
    addEventListener('ledgerchange',()=>{
      if (Activity.fishing!=='off' || byId('fish-book').open) Fishing.readLog();
      if (byId('fish-book').open && !byId('fish-folio').hidden) this.fill();
    });
    window.addEventListener('storage',e=>{
      if (e.key!==null && e.key!==this.targetKey) return;
      this.readTarget();
      FishingHUD.update(0);
      if (byId('fish-book').open && !byId('fish-folio').hidden) this.fill();
    });
    new ResizeObserver(()=>this.paint()).observe(byId('fish-plate'));
  },
  bestFor(fish,ground) {
    const record=Fishing.records[fish?.id];
    return (ground ? record?.localBest?.[ground] : record?.bestWeight) || 0;
  },
  track(fish,ground) {
    this.target=fish; this.targetGround=fish ? ground : '';
    this.targetWeight=this.bestFor(fish,ground);
    if (fish) writeLocal(this.targetKey,[fish.id,ground,this.targetWeight].join('@'));
    else removeLocal(this.targetKey);
  },
  readTarget() {
    const [id,ground,weight]=readLocal(this.targetKey,'').split('@');
    this.target=Fishing.species.find(f=>f.id===id) || null;
    this.targetGround=this.target?.grounds[ground]>0 ? ground : '';
    this.targetWeight=Number.isFinite(+weight) && +weight>0 ? +weight : 0;
    if (this.target && weight===undefined) {
      Fishing.readLog();
      this.track(this.target,this.targetGround);
    }
  },
  get goalMet() { return this.bestFor(this.target,this.targetGround)>this.targetWeight; },
  meetsGoal(fish) {
    return this.target===fish.species && (!this.targetGround || this.targetGround===fish.bite.ground) &&
      !this.goalMet && fish.weight>this.targetWeight;
  },
  open() {
    Fishing.readLog();
    byId('fish-specimen').value='';
    const featured=Activity.fishing==='landed' ? Fishing.catchFish.species : this.target;
    if (featured) {
      for (const id of ['fish-search','fish-waters','fish-rarity','fish-collection-status']) byId(id).value='';
      byId('fish-open-now').checked=false;
      this.previousWater=''; this.selected=featured;
    }
    byId('fish-folio').dataset.page=featured?'detail':'list';
    const spot=this.fill(true);
    if (featured) {
      byId('fish-records').querySelector('[aria-pressed=true]')?.scrollIntoView({block:'nearest'});
      byId('fish-name').focus({preventScroll:true});
    }
    return spot;
  },
  boatPoint() { return {x:Weather.absX(),z:Weather.absZ()}; },
  spot(checkFloat=false) {
    const aiming=Activity.fishing==='ready';
    const afterReturn=Activity.fishing==='lost', landed=Activity.fishing==='landed';
    const lastWet=afterReturn && Fishing.target && Fishing.overWater(Fishing.target);
    const boatSide=landed || (afterReturn && !lastWet);
    const point=aiming ? Fishing.castPoint() : (boatSide ? this.boatPoint() : Fishing.target || this.boatPoint());
    const siteLabel=lastWet ? j('lastSite') : boatSide ? j('alongsideWater') : aiming ? j('castPoint') : j('fishingSite');
    const shore=aiming && !Fishing.overWater(point);
    const bed=!shore && Fishing.method==='bottom' ? fishingBedAt(point) : null;
    const exposed=bed?.depth===0 && bed.kind!=='dry';
    let floatDry=false;
    if (checkFloat && aiming && !shore && Fishing.method==='float') {
      const x=point.x-Waves.originX,z=point.z-Waves.originZ;
      floatDry=Waves.height(x,z)<=Islands.heightAt(x,z);
    }
    return {aiming,point,shore,bed,exposed,floatDry,siteLabel,sea:afterReturn || landed ? fishingGroundAt(point) : null};
  },
  syncSite(spot,summary) {
    const {siteLabel,shore,exposed,floatDry}=spot;
    const here=byId('fish-folio-now'), line=floatDry ? j('dryCast',{summary}) :
      siteLabel+'　'+summary+' · '+(shore?j('shoreRocks'):exposed?j('dryWater'):baitName(Fishing.bait));
    if (here.textContent===line) return false;
    here.textContent=line;
    return true;
  },
  fill(resetScroll=false, spot, summary) {
    const now=byId('fish-open-now').checked, waters=byId('fish-waters'), rarity=byId('fish-rarity').value;
    const visible=byId('fish-book').open && !byId('fish-folio').hidden;
    spot ??= this.spot(now && visible);
    const {point,shore,bed,exposed,floatDry}=spot;
    const status=byId('fish-collection-status').value, query=byId('fish-search').value.trim();
    const sea=spot.sea ?? Fishing.location(), here=sea.id, conditions=fishingConditions();
    // Checkbox changes can rebuild while the modal has paused the voyage HUD.
    if (visible) this.syncSite(spot,summary ?? fishingConditionSummary(sea,conditions));
    const reachable=bed && !exposed && Fishing.canReachBed(point,bed);
    const bedKind=bed && (reachable?bed.kind:'deep');
    const openAt=(f,g)=>Fishing.biteWeight(f,g,conditions,null,0,0,'',undefined,undefined,bedKind)>0;
    waters.disabled=now;
    if (now) waters.value=here;
    const ground=waters.value;
    const empty=shore || exposed || floatDry || Fishing.outOfBait;
    const kept=Fishing.species.filter(f=>{
      const found=!!Fishing.records[f.id];
      return (!ground || f.grounds[ground]) && (!rarity || f.rarity===rarity) && fishName(f).toLowerCase().includes(query.toLowerCase()) &&
        (!status || (status==='caught')===found) && (!now || (!empty && openAt(f,ground) && !Fishing.wideHookBlocks(f,f.length[1])));
    });
    const caught=kept.filter(f=>Fishing.records[f.id]), missing=kept.filter(f=>!Fishing.records[f.id]);
    const fish=kept.includes(this.selected) ? this.selected :
      (caught[0] || missing.find(f=>f.grounds[here] && openAt(f,here)) || missing[0]);
    byId('fish-guide-progress').textContent=j('guideCount',{count:Object.keys(Fishing.records).length,total:Fishing.species.length});
    byId('fish-tally').textContent=ground || rarity || status || query ? j('filterCount',{count:caught.length,total:kept.length}) : '';
    const noMatch=!kept.length && !floatDry;
    const bottomShort=noMatch && now && spot.aiming && !empty && !status && !rarity && !query &&
      knownBottomShort(point,bed,reachable);
    byId('fish-bottom-short').hidden=!bottomShort;
    byId('fish-empty').hidden=!noMatch || !!bottomShort;
    const rows=document.createDocumentFragment();
    for (const f of [...caught,...missing]) {
      const record=Fishing.records[f.id], row=document.createElement('li'), btn=document.createElement('button');
      row.dataset.species=f.id; row.dataset.rarity=f.rarity; if(record) row.className='fish-caught';
      btn.type='button'; btn.className='fish-leaf'; btn.setAttribute('aria-pressed',String(f===fish));
      const grade=document.createElement('span'), count=document.createElement('small');
      grade.className='fish-rarity-name'; grade.textContent=rarityName(f.rarity);
      count.textContent=record?j('caughtCount',{count:record.count}):j('undiscovered');
      btn.append(fishName(f),grade,count); row.append(btn); rows.append(row);
    }
    const list=byId('fish-records'), focused=list.contains(document.activeElement);
    const prevTop=list.scrollTop; list.replaceChildren(rows); list.scrollTop=resetScroll?0:prevTop;
    if (focused) list.querySelector('[aria-pressed=true]')?.focus({preventScroll:true});
    if (!fish) byId('fish-folio').dataset.page='list';
    this.selected=fish; this.detail(spot);
    return spot;
  },
  showSpecies(fish) {
    for (const btn of byId('fish-records').querySelectorAll('[aria-pressed=true]')) btn.setAttribute('aria-pressed','false');
    byId('fish-records').querySelector('[data-species="'+fish.id+'"] button').setAttribute('aria-pressed','true');
    const detail=byId('fish-detail');
    byId('fish-folio').dataset.page='detail'; this.selected=fish; this.detail(); detail.scrollTop=0;
    if (matchMedia('(max-width:680px)').matches) byId('fish-name').focus({preventScroll:true});
  },
  paint() {
    const plate=byId('fish-plate');
    if (this.selected && plate.clientWidth && byId('fish-book').open && !byId('fish-folio').hidden) {
      drawFishPlate(plate,this.selected,!!Fishing.records[this.selected.id],specimenVisualSeed(this.specimen));
    }
  },
  chooseSpecimen(record) {
    const choices=[];
    for (const [key,label] of [['latest',j('latest')],['first',j('first')],['heaviest',j('heaviest')]]) {
      const note=record?.[key];
      if (!note) continue;
      const same=choices.find(c=>c.note.at===note.at && c.note.length===note.length &&
        c.note.weight===note.weight && specimenVisualSeed(c.note)===specimenVisualSeed(note));
      if (same) { same.label+=' · '+label; same.shared=true; }
      else choices.push({key,label,note});
    }
    let preferred=choices.find(c=>c.note===(record?.latest || record?.heaviest || record?.first));
    const landed=Activity.fishing==='landed' && Fishing.catchFish;
    if (landed && landed.species===this.selected) {
      const seed=specimenVisualSeed(landed);
      const saved=choices.find(c=>specimenVisualSeed(c.note)===seed && c.note.weight===landed.weight &&
        c.note.length===landed.length && c.note.ground===landed.bite.ground && c.note.hour===landed.bite.hour);
      preferred=saved || {key:'current',label:j('thisCatch'),note:{...landed.bite,length:landed.length,weight:landed.weight,visualSeed:seed}};
      if (saved) saved.label=j('thisCatchAlso')+saved.label;
      else choices.unshift(preferred);
    }
    const select=byId('fish-specimen');
    const choice=select.dataset.species===this.selected.id && choices.find(c=>c.key===select.value) || preferred || choices[0];
    select.dataset.species=this.selected.id;
    if (select.options.length!==choices.length || choices.some((c,i)=>select.options[i].value!==c.key || select.options[i].text!==c.label)) {
      select.replaceChildren(...choices.map(c=>new Option(c.label,c.key)));
    }
    if (choice && select.value!==choice.key) select.value=choice.key;
    byId('fish-keepsake').hidden=!choice;
    select.hidden=choices.length<2;
    this.specimen=choice?.note;
    return choice;
  },
  fightNote(response) {
    const key={'clear-cover':'steeredClear','low-jump':'keptJump','gather-slack':'gatheredSlack',
      'lift-reel':'liftedDive','turn-in':'turnedAcross'}[response];
    return key ? j(key) : '';
  },
  recordTitle(d) {
    if (!d.lengthRecord && !d.weightRecord) return '';
    return j('newRecord')+[d.lengthRecord?j('longest'):'',d.weightRecord?j('heaviestMark'):''].filter(Boolean).join(j('listSep'));
  },
  exportCard(fish=this.selected,note=this.specimen,discovery=null) {
    if (!fish || !note) return;
    const seed=specimenVisualSeed(note), plate=document.createElement('canvas'), card=document.createElement('canvas');
    drawFishPlate(plate,fish,true,seed,{width:1064,height:384});
    card.width=1200; card.height=800;
    const ctx=card.getContext('2d'), ink='#2b453e', muted='#685c44';
    const serif='Georgia, "Songti SC", serif', sans='"PingFang SC", sans-serif';
    ctx.fillStyle='#f5ecd8'; ctx.fillRect(0,0,1200,800);
    ctx.strokeStyle='#9b875e'; ctx.lineWidth=2; ctx.strokeRect(29,29,1142,742);
    ctx.fillStyle=muted; ctx.font='23px '+sans;
    ctx.fillText(j('journalCard'),68,86);
    const memory=[note.takeKind && j('takeName.'+note.takeKind),
      Number.isFinite(note.fightSeconds) && anglingText('playedFor',{seconds:note.fightSeconds}),
      note.tow && j('towRecord',{distance:note.tow})].filter(Boolean);
    ctx.textAlign='right'; ctx.fillText(memory.join(' · '),1132,86,720); ctx.textAlign='left';
    ctx.fillStyle=ink; ctx.font='600 56px '+serif; ctx.fillText(fishName(fish),66,157,650);
    const record=Fishing.records[fish.id];
    const title=discovery ? (discovery.isNew ? j('first') : this.recordTitle(discovery)) :
      note.at===record?.first?.at ? j('first') : note.at===record?.heaviest?.at ? j('record') : '';
    if (title) {
      ctx.textAlign='right'; ctx.fillStyle='#8b542b'; ctx.font='600 27px '+serif;
      ctx.fillText(title,1132,151,394); ctx.textAlign='left';
    }
    const moment=this.fightNote(note.response);
    if (moment) ctx.drawImage(plate,118,168,964,348);
    else ctx.drawImage(plate,68,174);
    ctx.fillStyle='#a49069'; ctx.fillRect(68,566,1064,2);
    const columns=[[68,j('length'),Math.round(note.length*100)+j('cm')],[334,j('weight'),FishingHUD.weight(note.weight)],
      [608,j('ground'),groundName(note.ground)],[895,j('shipClock'),shipClock(note.hour)]];
    for (const [index,[x,label,value]] of columns.entries()) {
      ctx.fillStyle=muted; ctx.font='22px '+sans; ctx.fillText(label,x,610);
      ctx.fillStyle=ink; ctx.font='600 36px '+serif; ctx.fillText(value,x,660,(columns[index+1]?.[0]??1132)-x-16);
    }
    const bait=Fishing.baits.find(b=>b.id===note.bait), rod=Fishing.rods.find(r=>r.id===note.rod);
    const conditions=[weatherName(note.weather),rod&&rodName(rod),bait&&baitName(bait),
      Number.isFinite(note.depth) && note.depth>=0 ? j('biteDepth')+note.depth.toFixed(1)+j('m') : j('noDepth')].filter(Boolean);
    ctx.fillStyle=muted; ctx.font='25px '+sans; ctx.fillText(conditions.join('　·　'),68,730,1064);
    if (moment) {
      ctx.textAlign='center'; ctx.font='italic 23px '+serif;
      ctx.fillText(moment,600,546,1030);
    }
    card.toBlob(blob=>{
      if (!blob) {toast(j('cardFailed')); return;}
      const href=URL.createObjectURL(blob), link=document.createElement('a');
      link.href=href; link.download='lonelysail-'+fish.id+'-'+seed+'.png';
      document.body.append(link); link.click(); link.remove();
      setTimeout(()=>URL.revokeObjectURL(href),1000);
    },'image/png');
  },
  suggestBait(fish) {
    const options=fish.food.map(id=>Fishing.baits.find(b=>b.id===id)).filter(b=>Fishing.baitInStock(b));
    return options.find(b=>b===Fishing.bait) || options.find(b=>Fishing.baitFits(b,Fishing.method)) || options[0];
  },
  selectiveBait(fish,here,conditions) {
    const last=this.lastCatch;
    if (!last || last.species===fish || fish!==this.target || this.goalMet || Fishing.trollSelected ||
        last.bite.ground!==here || (this.targetGround && this.targetGround!==here) ||
        last.bite.bait!==Fishing.baitId || last.bite.method!==Fishing.method ||
        !fish.food.includes(Fishing.baitId) || !feedingWeight(fish,here,conditions) ||
        (Fishing.method==='bottom' && !fish.substrate)) return null;
    // Keep the rig. A bait the last bycatch won't take can still tempt the target.
    return Fishing.baits.find(b=>Fishing.baitFits(b,Fishing.method) && Fishing.baitInStock(b) &&
      fish.food.includes(b.id) && !last.species.food.includes(b.id));
  },
  recordRig(fish,ground) {
    if (!fish || Activity.fishing!=='ready' || Fishing.pendingCast || Fishing.held) return null;
    const note=Fishing.records[fish.id]?.heaviest;
    if (!note || note.trolling || Fishing.trollSelected || (ground && note.ground!==ground)) return null;
    const bait=Fishing.baits.find(b=>b.id===note.bait);
    if (!bait || !Fishing.baitInStock(bait)) return null;
    const method=note.method;
    // Actual bite depth can differ from the stop setting in shoal water.
    const depth=method==='float' && [.5,1.5,3,6].includes(note.floatSetting) ? note.floatSetting : null;
    const sinker=method==='bottom' && [15,45,90].includes(note.sinkerGrams) ? note.sinkerGrams : null;
    if (Fishing.method===method && Fishing.bait===bait && (!depth || depth===Fishing.floatSetting) &&
        (!sinker || sinker===Fishing.sinkerGrams)) return null;
    const setup=[j(method),baitName(bait),depth?depth+j('m'):sinker?sinker+j('g'):''].filter(Boolean).join(' · ');
    return {method,bait,depth,sinker,label:anglingText('reuseRecord',{setup})};
  },
  preparation(fish) {
    if (!fish || Activity.fishing!=='ready' || Fishing.pendingCast) return null;
    const bait=this.selectiveBait(fish,Fishing.location().id,fishingConditions()) || this.suggestBait(fish);
    if (!bait) return null;
    // Fish with no substrate have zero eligibility on a bottom rig.
    if (Fishing.method==='bottom' && !fish.substrate && bait.method==='float')
      return {bait,method:'float',label:j('floatPrep',{bait:baitName(bait)})};
    if (bait!==Fishing.bait) {
      const method=Fishing.baitFits(bait,Fishing.method)?Fishing.method:bait.method;
      return {bait,method,label:method==='lure' && Fishing.method!=='lure' ? j('lurePrep',{bait:baitName(bait)}) : j('switchBait',{bait:baitName(bait)})};
    }
    if (fish.substrate && Fishing.method!=='bottom') {
      const natural=Fishing.baitFits(bait,'bottom') ? bait : Fishing.baits.find(b=>fish.food.includes(b.id) &&
        Fishing.baitFits(b,'bottom') && Fishing.baitInStock(b));
      if (natural) return {bait:natural,method:'bottom',label:j('bottomPrep',{bait:baitName(natural)})};
    }
    return null;
  },
  primaryGround(fish) {
    return Object.entries(fish.grounds).reduce((best,g)=>g[1]>best[1] ? g : best)[0];
  },
  pageGround(fish,spot) {
    const phase=Activity.fishing, filter=byId('fish-waters').value;
    if (fish.grounds[filter]) return filter;
    if (phase==='landed' && fish===Fishing.catchFish.species) return Fishing.catchFish.bite.ground;
    if (fish===this.target && this.targetGround) return this.targetGround;
    const here=(spot?.sea ?? (phase==='lost' ? this.spot().sea :
      phase==='landed' ? fishingGroundAt(this.boatPoint()) : Fishing.location())).id;
    return fish.grounds[here] ? here : this.primaryGround(fish);
  },
  rockMark(fish, ground) {
    if (fish.id!=='pineconefish' || ground!=='star-tide') return null;
    const island=chartedWorldLand.find(land=>land.id==='charted-basalt-chain-1');
    if (!island) return null;
    const x=island.x+373, z=island.z-385, cast=14;
    const hook={x,z:z+cast};
    // The free bamboo rod can cast here; its cast range also gives a
    // conservative depth limit without borrowing the current deck position.
    const rod=Fishing.rods.find(tackle=>tackle.id==='shore');
    if (!rod || cast>rod.range || fishingGroundAt({x,z}).id!==ground || fishingGroundAt(hook).id!==ground ||
        !Chart.canMarkSharedWaypoint(x,z)) return null;
    const bed=fishingBedAt(hook,0);
    if (bed.kind!=='rock' || !Fishing.canReachBed(hook,bed,rod.range)) return null;
    return {id:'star-tide-pineconefish',kind:'waypoint',x,z,R:8,radius:25,
      get name(){return j('rockMarkName');}, get description(){return j('rockMarkNote');}};
  },
  markFor(ground) {
    const id=fishingGrounds[ground].berth || ground;
    return Chart.places.find(place=>place.id===id);
  },
  specimenNote(n) {
    const take=fishBehaviourNotes[n.takeKind] && j('takeName.'+n.takeKind);
    const response=this.fightNote(n.response);
    const actions=[take && Number.isFinite(n.strikeDelay) ? j('strikeRecord',{take,seconds:n.strikeDelay.toFixed(1)}) : take,
      response,Number.isFinite(n.tow) && n.tow>=1 ? j('towRecord',{distance:n.tow}) : ''].filter(Boolean);
    const method=n.trolling?j('troll'):{float:j('float'),lure:j('lure'),bottom:j('bottom')}[n.method];
    const sinker=n.method==='bottom' && Number.isFinite(n.sinkerGrams)?j('sinkerRecord',{grams:n.sinkerGrams}):'';
    const bed=n.method==='bottom' && ['rock','sand','silt'].includes(n.bedKind)?j('comma')+bedName(n.bedKind):'';
    return j('specimenEntry',{water:groundName(n.ground),time:shipClock(n.hour),weather:weatherName(n.weather),method,
      rod:rodName(Fishing.rods.find(rod=>rod.id===n.rod)),bait:baitName(Fishing.baits.find(b=>b.id===n.bait)),sinker,bed,
      depth:Number.isFinite(n.depth)?j('entryDepth',{depth:n.depth.toFixed(1)}):'',length:Math.round(n.length*100),weight:FishingHUD.weight(n.weight),
      actions:actions.length?actions.join(j('periodStop'))+j('periodStop'):''});
  },
  detail(spot) {
    const f=this.selected, el=byId('fish-detail');
    el.hidden=!f; if (!f) return;
    const r=Fishing.records[f.id], found=!!r, home=this.pageGround(f,spot), filter=byId('fish-waters').value;
    const pinned=this.target===f && (!filter || this.targetGround===filter);
    el.dataset.unlocked=String(found);
    byId('fish-name').textContent=fishName(f); byId('fish-seal').textContent=found?j('recorded'):j('undiscovered');
    byId('fish-plate').setAttribute('aria-label',j(found?'plateColour':'plateOutline',{fish:fishName(f)}));
    const specimen=this.chooseSpecimen(r), sample=specimen?.note;
    byId('fish-caption').textContent=sample?specimen.label+' · '+groundName(sample.ground)+
      ' · '+Math.round(sample.length*100)+j('cmSep')+FishingHUD.weight(sample.weight):rarityName(f.rarity)+' · '+groundName(home);
    const facts=byId('fish-facts'), rows=document.createDocumentFragment();
    const add=(label,text)=>{
      const pair=document.createElement('div'), term=document.createElement('dt'), value=document.createElement('dd');
      term.textContent=label; value.textContent=text; pair.append(term,value); rows.append(pair);
    };
    const baits=f.food.map(id=>Fishing.baits.find(b=>b.id===id));
    const note=byId('fish-first-note'); note.hidden=false;
    if (found) {
      add(j('range'),Object.keys(f.grounds).map(groundName).join(j('listSep')));
      add(j('habits'),habitatNote(f));
      add(j('feeding'),j(f.rarity==='common'?'prefers':'only',{list:f.periods.map(p=>periodName(p)+' '+hoursName(p)).join(j('listSep'))}));
      add(j('weather'),j(f.rarity==='rare'?'only':'prefers',{list:f.weather.map(weatherName).join(j('listSep'))}));
      add(j('bait'),baits.map(bait=>baitName(bait)).join(j('listSep')));
      const lure=baits.find(b=>b.id===Fishing.baitId && b.method==='lure') || baits.find(b=>b.method==='lure');
      if (lure) add(j('retrieve'),fishRetrieveHint(f,lure.id));
      add(j('record'),j('personalRecord',{count:r.count,length:Math.round(r.bestLength*100),weight:FishingHUD.weight(r.bestWeight)}));
      if (filter && r.localBest[filter]) add(j('localBest'),FishingHUD.weight(r.localBest[filter]));
      if (r.heaviest && (!r.first || r.heaviest.at!==r.first.at || r.heaviest.weight!==r.first.weight)) add(j('heaviest'),this.specimenNote(r.heaviest));
      if (specimen?.key==='latest' && !specimen.shared) add(j('specimen'),this.specimenNote(sample));
      note.textContent=r.first?j('firstNotes')+this.specimenNote(r.first):j('noFirstNotes');
    } else {
      add(j('fishersNote'),habitatNote(f));
      const when=periodName(f.periods[0]), sky=weatherName(f.weather[0]), bait=baits[0];
      add(j('tryCast'),j(bait.method==='lure'?'tryLure':'tryBait',{sky,when,bait:baitName(bait)}));
      note.textContent=j('landForPlate');
    }
    add(j('feedingDepth'),f.fight==='school' && !f.substrate ?
      anglingText('followShoal') : j('layer.'+(f.layer || 'midwater')));
    if (f.substrate) {
      const natural=baits.find(b=>Fishing.baitFits(b,'bottom'));
      if (natural) add(j('bottomGround'),j('bottomSpot',{bed:bedName(f.substrate),bait:baitName(natural)}));
    }
    const kind=fishBehaviour(f), behaviour=fishBehaviourNotes[kind];
    add(j('readTheTake'),j((Fishing.method!=='float' && behaviour.rodTip?'rodTip.':'tip.')+kind));
    if (pinned) {
      const place=this.targetGround ? groundName(this.targetGround) : j('anyWater');
      const goal=this.targetWeight ? j('beat')+FishingHUD.weight(this.targetWeight) : j('firstGoal');
      add(j('target'),place+' · '+goal+(this.goalMet?j('achieved'):''));
    }
    const choice=this.preparation(f);
    if (Activity.fishing==='ready' && Fishing.wideHookBlocks(f,f.length[1],choice?.method ?? Fishing.method)) {
      add(Fishing.usesWideHook()?j('currentHook'):j('naturalHook'),j('tooWide'));
    }
    facts.replaceChildren(rows);
    const track=byId('fish-track'); track.textContent=pinned?j('untrack'):this.bestFor(f,filter)?j('beatRecord'):j('trackFirst'); track.setAttribute('aria-pressed',String(pinned));
    byId('fish-repeat').hidden=!pinned || !this.goalMet;
    const reuse=byId('fish-reuse'), rig=this.recordRig(f,filter);
    reuse.hidden=!rig;
    if (rig) reuse.textContent=rig.label;
    const prepare=byId('fish-prepare');
    prepare.hidden=!choice;
    if (choice) {
      prepare.textContent=choice.label;
      if (choice.method==='bottom' && Fishing.method==='float' && choice.bait===Fishing.bait &&
          byId('fish-book').open && !byId('fish-folio').hidden) {
        const site=spot ?? this.spot(), bed=!site.shore && fishingBedAt(site.point);
        if (knownBottomShort(site.point,bed)) prepare.textContent+=j('beyondBottom');
      }
    }
    const mark=byId('fish-mark-ground'), rock=this.rockMark(f,home), destination=rock || this.markFor(home);
    mark.hidden=!['off','ready'].includes(Activity.fishing) || !!Fishing.pendingCast || (!rock && Fishing.location().id===home);
    if (!mark.hidden) mark.textContent=j(Activity.fishing==='ready'?'stowAndMark':'chartMark',{place:journalChoice('place',destination.id,destination.name)});
    this.paint();
  },
  targetHint(fish,here,c,spot) {
    if (!fish.grounds[here] || (this.targetGround && this.targetGround!==here)) {
      const ground=this.targetGround || this.primaryGround(fish), water=fishingGrounds[ground];
      return water.berth ? j('findNear',{water:groundName(ground),place:journalChoice('place',this.markFor(ground).id,this.markFor(ground).name)}) : j('findIn',{water:groundName(ground)});
    }
    const {aiming,point,shore,bed:liveBed,exposed}=spot || this.spot();
    if (shore) return j('aimOffshore');
    if (exposed) return j('dryWater');
    if (Fishing.phase==='wait' && Fishing.method==='float' && Fishing.waterGearHint) return anglingReadout(Fishing.waterGearHint);
    if (fish.rarity!=='common' && !fish.periods.includes(c.period)) {
      const hour=Math.floor(Weather.hour);
      for (let delta=1;delta<=24;delta++) {
        const h=(hour+delta)%24;
        if (fish.periods.includes(fishingConditions(h).period))
          return j(hour+delta>=24?'feedTomorrow':'feedToday',{time:shipClock(h)});
      }
    }
    if (fish.rarity==='rare' && !fish.weather.includes(c.weather)) return j('waitFor')+fish.weather.map(weatherName).join(j('or'));
    if (Fishing.outOfBait || !fish.food.includes(Fishing.baitId)) {
      const bait=this.suggestBait(fish);
      return bait?j('switchBait',{bait:baitName(bait)}):j('restock')+baitName(Fishing.baits.find(b=>b.id===fish.food[0]));
    }
    const hookWarning=Fishing.wideHookBlocks(fish,fish.length[1],Fishing.method)
      ? (Activity.fishing==='ready'?j('changeHook'):j('changeNext')) : '';
    const alternative=aiming && !hookWarning && this.selectiveBait(fish,here,c);
    if (alternative) return anglingText('avoidBycatch',{fish:fishName(this.lastCatch.species),bait:baitName(alternative)});
    if (Fishing.method==='bottom') {
      if (!fish.substrate) return lureSpecies.has(fish) ? j('midwater') :
        j('suspendBait');
      let bed=liveBed;
      if (aiming) {
        bed=FishingLead.readingAt(point);
        if (!bed) return j('soundFor')+bedName(fish.substrate);
        const reach=Fishing.bottomReach(point);
        if (bed.kind==='deep') {
          const last=j('lastSounding')+FishingLead.describe(bed);
          return reach>bed.depth+.25 ? j('longerLine',{last}) : j('shallower',{last});
        }
        if (!Fishing.canReachBed(point,bed,reach)) return j('lineMayNotReach',{depth:bed.depth.toFixed(1)});
      } else {
        if (Fishing.bottomState==='short') return j('shortGround');
        if (Fishing.bottomState==='sinking') return j('waitSinker');
      }
      return bed.kind===fish.substrate?(hookWarning || j('feedingNow')):
        j(aiming?'lastBed':'thisBed',{bed:bedName(bed.kind),preferred:bedName(fish.substrate)});
    }
    if (Fishing.method==='lure' && !Fishing.trollSelected) {
      const technique=fishRetrieveHint(fish,Fishing.baitId);
      if (technique) return technique;
    }
    if (aiming && !hookWarning && Fishing.method==='float' && this.targetWeight) {
      const best=Fishing.records[fish.id]?.heaviest;
      if (fish.fight==='school' && !fish.substrate) return anglingText('followShoal');
      if (fish.trophy && !fish.substrate) return anglingText('huntEdge');
      if (best?.ground===here && best.method==='float' && Number.isFinite(best.depth))
        return anglingText('bestBite',{time:shipClock(best.hour),bait:baitName(Fishing.baits.find(b=>b.id===best.bait)),depth:best.depth.toFixed(1)});
    }
    return hookWarning || j('lookFor')+habitatNote(fish);
  },
  updateNote(phase,here,conditions,spot) {
    const d=Fishing.discovery, line=byId('fish-target-note');
    let text='';
    if (phase==='landed' && d) {
      const target=d.pursuit && this.target===Fishing.catchFish.species && this.goalMet;
      text=[target?j('targetCaught'):'',d.isNew?j('firstUnlock'):this.recordTitle(d)].filter(Boolean).join('　');
      const fish=Fishing.catchFish, bite=fish.bite;
      const extras=[];
      if (this.target===fish.species && !this.goalMet && this.targetWeight &&
          (!this.targetGround || bite.ground===this.targetGround)) {
        const grams=Math.round((this.targetWeight-fish.weight)*1000);
        extras.push(grams>0 ? anglingText('shortRecord',{gap:FishingHUD.weight(grams/1000)}) : anglingText('levelRecord'));
      }
      const former=[];
      if (d.lengthRecord && Math.round(fish.length*100)>Math.round(d.previousLength*100))
        former.push(Math.round(d.previousLength*100)+j('cm'));
      if (d.weightRecord && FishingHUD.weight(fish.weight)!==FishingHUD.weight(d.previousWeight))
        former.push(FishingHUD.weight(d.previousWeight));
      if (former.length) extras.push(anglingText('formerBest',{value:former.join(' / ')}));
      if (Fishing.alongside(fish)) {
        extras.push(anglingText('playedFor',{seconds:bite.fightSeconds}));
        if (Fishing.towedMetres>=1) extras.push(j('towRecord',{distance:Math.round(Fishing.towedMetres)}));
      } else if (d.isNew || target) {
        if (bite.bedKind) extras.push(bedName(bite.bedKind));
        if (Number.isFinite(bite.depth)) extras.push(j('biteDepth')+bite.depth.toFixed(1)+j('m'));
        if (bite.takeKind) extras.push(j('takeName.'+bite.takeKind));
      }
      const moment=this.fightNote(fish.note?.response);
      if (moment && !Fishing.alongside(fish)) extras.push(moment);
      text=[text,...extras].filter(Boolean).join(' · ');
    } else if (phase==='lost' && Fishing.missedTake) {
      text=j('takeName.'+Fishing.missedTake)+' · '+anglingText(Fishing.method==='float'?'lateFloat':'lateBottom');
    } else if (this.target && ['ready','wait','retrieve'].includes(phase)) {
      text=this.goalMet ? j('recordPursuit',{fish:fishName(this.target)}) :
        j('tracking')+fishName(this.target)+(this.targetWeight?j('beatSep')+FishingHUD.weight(this.targetWeight):'')+' · '+this.targetHint(this.target,here,conditions,spot);
    }
    line.hidden=!text; if (line.textContent!==text) line.textContent=text;
  }
};

const leadDepthLabel=depth=>depth>0 && depth<.05 ? j('underTenth') : depth.toFixed(1)+j('m');
const leadMarkRadius=1.5;
const leadMarkDistance=(a,b)=>Math.hypot(Globe.dx(a.x-b.x),a.z-b.z);

// The sounding lead can be recovered and cast again. Bearings are worked out
// afresh from the rail, so a saved sounding denotes a place, not an aim angle.
const soundingOnShore=Symbol('sounding-on-shore');
const FishingLead={
  stage:null, marks:[], depth:0, elapsed:0, retainedMark:null,
  get progress() { return clamp(this.elapsed/this.duration,0,1); },
  get winding() {
    // Match the eased haul path: the handle gathers speed and slows as the lead reaches the tip.
    const t=this.progress; return 7*t*(1-t);
  },
  readingAt(point) {
    let closest, distance=leadMarkRadius;
    for (const mark of this.marks) {
      const d=leadMarkDistance(mark,point);
      if (d<distance) { closest=mark; distance=d; }
    }
    return closest;
  },
  describe(m) {
    const depth=leadDepthLabel(m.depth);
    return m.kind==='deep'?j('leadDepth',{depth}):depth+' · '+bedName(m.kind);
  },
  beginStage(stage,duration) { this.stage=stage; this.elapsed=0; this.duration=duration; },
  start() {
    const f=Fishing;
    if (f.phase!=='ready' || f.pendingCast || f.held) return;
    const mark=f.castPoint();
    if (!f.overWater(mark)) { f.castError=soundingOnShore; FishingHUD.update(0); return; }
    this.mark=mark; this.depth=0; this.measured=false; this.bedY=null; this.sample=null; this.retainedMark=null;
    this.chartBedY=Islands.chartDepth(mark.x,mark.z);
    f.castError=''; f.angle=FishingStation.bearing; f.target={...mark}; f.distance=f.plannedRange;
    this.beginStage('cast',.84);
    f.transition('sound',j('leadAway')); FishingHUD.update(0);
    byId('fish-action').focus({preventScroll:true});
  },
  leadY(surface) {
    const {x,z}=this.mark;
    return Math.max(this.chartBedY,this.bedY ?? (surface ?? Waves.height(x-Waves.originX,z-Waves.originZ))-this.depth);
  },
  tipPoint(arm) {
    const p=FishingRodMotion.hanging(arm), t=this.progress;
    const wet=[this.mark.x-Waves.originX,this.leadY(),this.mark.z-Waves.originZ];
    if (this.stage==='cast') {
      const a=smooth(.30,1,t), lead=mix3(p,wet,a);
      lead[1]+=3.2*a*(1-a); return lead;
    }
    if (this.stage==='haul') {
      const [wx,y,wz]=this.haulFrom;
      return mix3([wx-Waves.originX,y,wz-Waves.originZ],p,smooth(0,1,t));
    }
    return wet;
  },
  retrieve() {
    if (this.stage==='haul') return;
    const pos=this.tipPoint(FishingRodMotion.pose());
    this.haulFrom=[pos[0]+Waves.originX,pos[1],pos[2]+Waves.originZ];
    this.beginStage('haul',.65+this.depth/9);
    Fishing.message=this.measured?j('markSaved'):j('leadHome');
  },
  update(dt) {
    this.elapsed+=dt;
    if (this.stage==='cast' && this.progress>=1) {
      const {x,z}=this.mark, wet=Waves.height(x-Waves.originX,z-Waves.originZ)>this.chartBedY;
      if (wet) fishingSplash(x,z,.34);
      this.beginStage('drop',Fishing.lineCapacity/3.6);
      Fishing.message=wet?j('leadDropping'):j('leadDry');
    } else if (this.stage==='drop') {
      const {x,z}=this.mark;
      const surface=Waves.height(x-Waves.originX,z-Waves.originZ);
      const bed=fishingBedAt(this.mark,surface);
      // A trough can expose charted shallows. A dry lead has no water depth to record.
      if (bed.depth===0) {
        this.depth=0;
        Fishing.message=j('leadDry');
        return;
      }
      if (this.depth===0) Fishing.message=j('leadDropping');
      const reach=Fishing.bottomReach(this.mark);
      this.depth=Math.min(this.depth+dt*3.6,bed.depth,reach);
      this.dropY=this.leadY(surface);
      if (this.depth<Math.min(bed.depth,reach)) return;
      const sounded={...this.mark,depth:this.depth,kind:Fishing.canReachBed(this.mark,bed,reach)?bed.kind:'deep'};
      const old=this.readingAt(sounded);
      // A shorter, inconclusive sounding cannot replace a known bed at the same point.
      const shorter=old && old.kind!=='deep' && sounded.kind==='deep' && sounded.depth<old.depth &&
        leadMarkDistance(old,sounded)===0;
      if (shorter) this.retainedMark=old;
      else {
        if (old) this.marks.splice(this.marks.indexOf(old),1);
        this.marks.unshift(sounded); if (this.marks.length>8) this.marks.pop();
        this.measured=true;
      }
      if (sounded.kind!=='deep') {
        this.bedY=surface-sounded.depth;
        FishingSound.play('lead-seat');
      }
      // Keep the measurement, not the moving lead animation, during the haul.
      this.sample={depth:sounded.depth,span:deployedLineSpan(sounded,this.dropY)};
      Fishing.message=sounded.kind==='deep'?j('leadShort'):
        {rock:j('leadRock'),sand:j('leadSand'),silt:j('leadSilt')}[sounded.kind];
      this.beginStage('read',1.35);
    } else if (this.stage==='read' && this.progress>=1) this.retrieve();
    else if (this.stage==='haul') {
      if (this.progress>=1) { this.stage=null; Fishing.reset(); }
      else FishingSound.spool(this.winding,.18);
    }
  },
  aimAt(mark) {
    if (Fishing.trollSelected) return null; // The line goes astern rather than to a saved bearing.
    const origin=FishingStation.origin, dx=Globe.dx(mark.x-origin.x), dz=mark.z-origin.z;
    const range=Math.hypot(dx,dz);
    if (range<4.5 || range>Fishing.rod.range+.5) return null;
    const bearing=Math.atan2(dx,dz), neutral=FishingStation.bearing+FishingStation.aim;
    let course=bearing;
    // Correct for the same crosswind the currently fitted rig experiences.
    for (let i=0;i<2;i++) {
      const p=Fishing.castPoint(origin,course,Math.round(range));
      course+=angWrap(bearing-Math.atan2(p.x-origin.x,p.z-origin.z));
    }
    const aim=angWrap(neutral-course);
    if (Math.abs(aim)>FishingStation.aimLimit) return null;
    return {aim,range:Math.round(range)};
  },
  fillMarks() {
    const select=byId('fish-sound-marks'), options=[new Option(j('pickSounding'),'')];
    for (const [i,mark] of this.marks.entries()) {
      const aim=this.aimAt(mark);
      if (!aim) continue;
      const degrees=Math.round(Math.abs(aim.aim)*180/Math.PI);
      const direction=degrees<4?j('ahead'):(aim.aim>0?j('right'):j('left'))+degrees+'°';
      options.push(new Option(direction+' '+aim.range+j('mSep')+this.describe(mark),String(i)));
    }
    byId('fish-sound-log').hidden=options.length===1;
    select.replaceChildren(...options);
  }
};
// Reading a take belongs to the line, float and rod, not a change of HUD state.
function fishingDisplayPhase(phase) {
  return phase==='bite' ? (Fishing.method==='lure' ? 'retrieve' : 'wait') : phase;
}

// The simulation budgets straight distance from the grip. Do not label
// vertical depth or horizontal cast range as the paid-out line.
function deployedLineSpan(point, y) {
  const [x,gy,z]=FishingStation.grip;
  return Math.hypot(Globe.dx(point.x-Waves.originX-x),gy-y,point.z-Waves.originZ-z);
}
const deployedLineLabel=span=>j('lineLength',{span:span.toFixed(1)});
const soundingLineLabel=(depth,span)=>j('depthRead')+leadDepthLabel(depth)+' · '+deployedLineLabel(span);

function fishingWaterMessage() {
  if (FishingStation.pierInSight) return j('pierHint');
  if (Fishing.method==='bottom') {
    if (Fishing.bottomExposed) return j('dryWater');
    if (Fishing.bottomState==='short') return j('lineOut');
    if (Fishing.bottomState==='sinking') return j('sinkerStill');
  }
  if (Fishing.waterGearHint) return anglingReadout(Fishing.waterGearHint);
  if (Fishing.currentFeed?.pool.length===0) return j('noFish');
  if (Fishing.take?.elapsed<0) return anglingReadout(Fishing.take.retryMessage);
  if (Fishing.method==='lure' && Fishing.lureMotionHint) return anglingReadout(Fishing.lureMotionHint);
  if (FirstBiteLesson.needsReminder) return Fishing.method==='float' ?
    j('floatLesson') : j('tipLesson');
  return Fishing.method==='float' ? j('watchFloat') : Fishing.method==='bottom' ? j('watchTip') : j('watchLine');
}

const FishingHUD = {
  phase: 'off', timer: 0, pointer: null, sideKeys:new Set(),
  reelDistance:'', assistWasSlipping:false, outsideDrag:null,
  get canAdjustReelSpeed() { return !Fishing.troll && fishingDisplayPhase(Activity.fishing)==='retrieve'; },
  sideKey(code,down) {
    if (down) this.sideKeys.add(code); else this.sideKeys.delete(code);
    Fishing.sideTarget=Number(this.sideKeys.has('KeyD'))-Number(this.sideKeys.has('KeyA'));
  },
  init() {
    const action = byId('fish-action'), book = byId('fish-book');
    FishGuide.init();
    FirstBiteLesson.init(toggleFishing,()=>{
      if (book.open && !byId('fish-fitting').hidden) this.fillKit();
    });
    byId('fish-sound').onclick=()=>FishingLead.start();
    byId('fish-sound-marks').onchange=e=>{
      const mark=FishingLead.marks[Number(e.target.value)];
      const preset=e.target.value!=='' && mark && FishingLead.aimAt(mark);
      if (!preset || Activity.fishing!=='ready' || Fishing.pendingCast) return;
      Fishing.setRange(preset.range); FishingStation.aim=preset.aim; Fishing.castError='';
      this.closeBook(); this.update(0);
    };
    window.addEventListener('ledgerchange',()=>{
      if (book.open && !byId('fish-fitting').hidden) this.fillKit();
      this.update(0);
    });
    byId('fish-release').onclick=()=>{ Fishing.releaseCatch(); action.focus({preventScroll:true}); this.update(0); };
    byId('fish-speed').onclick = () => {
      Fishing.reelGear=(Fishing.reelGear+1)%3; action.focus({preventScroll:true}); this.update(0);
    };
    const twitch=byId('fish-twitch'), controls=twitch.parentElement;
    const twitchRod=()=>{ Fishing.twitch(); action.focus({preventScroll:true}); this.update(0); };
    twitch.onclick=twitchRod;
    let twitchTap=null;
    const moved=(e,tap)=>Math.hypot(e.clientX-tap.x,e.clientY-tap.y)>10;
    twitch.onpointerdown=e=>{
      if (e.pointerType!=='touch' || e.isPrimary || e.button!==0 || twitchTap || this.pointer===null ||
          !Fishing.held || !Fishing.canTwitch) return;
      e.preventDefault();
      // Capturing on the non-button wrapper also targets any synthesized click there.
      controls.setPointerCapture(e.pointerId);
      twitchTap={id:e.pointerId,reel:this.pointer,phase:Activity.fishing,target:Fishing.target,x:e.clientX,y:e.clientY};
    };
    controls.addEventListener('pointermove',e=>{
      if (e.pointerId===twitchTap?.id && moved(e,twitchTap)) twitchTap.cancelled=true;
    });
    for (const name of ['pointerup','pointercancel','lostpointercapture']) controls.addEventListener(name,e=>{
      const tap=twitchTap;
      if (e.pointerId===tap?.reel) tap.cancelled=true;
      if (e.pointerId!==tap?.id) return;
      twitchTap=null;
      if (name==='pointerup' && !tap.cancelled && !moved(e,tap) && this.pointer===tap.reel &&
          Fishing.held && Fishing.canTwitch && Activity.fishing===tap.phase && Fishing.target===tap.target &&
          twitch.contains(document.elementFromPoint(e.clientX,e.clientY))) twitchRod();
    });
    byId('fish-view').onclick = () => { FishingStation.toggleView(); action.focus(); };
    const pump=byId('fish-pump');
    const land=byId('fish-land');
    const useLandingGear=(pointerId=null)=>{
      // Route any later click from the consumed second touch to the parent, not the re-enabled button.
      if (Fishing.tryLand() && pointerId!==null) land.parentElement.setPointerCapture(pointerId);
      this.update(0); action.focus({preventScroll:true});
    };
    land.onclick=()=>useLandingGear();
    // A second thumb can dip the net while the first keeps hold of the reel.
    land.onpointerdown=e=>{
      if (e.pointerType==='touch' && !e.isPrimary) { e.preventDefault(); useLandingGear(e.pointerId); }
    };
    const changeLift=()=>{
      if (Activity.fishing!=='fight') return;
      Fishing.liftTarget=Fishing.liftTarget>=.5?0:1; this.update(0); action.focus({preventScroll:true});
    };
    // A second thumb sets the angle on pointerdown. Skip the click from that same touch;
    // browsers report isPrimary=false on every touch click, so compare the pointer itself.
    let secondThumb=null;
    pump.onclick=e=>{if (e.pointerType!=='touch' || e.pointerId!==secondThumb) changeLift();};
    pump.onpointerdown=e=>{
      secondThumb=null;
      if (e.pointerType==='touch' && !e.isPrimary) {e.preventDefault(); secondThumb=e.pointerId; changeLift();}
    };
    byId('fish-drag').oninput = e => {
      Fishing.dragIndex = Number(e.target.value); this.update(0);
    };
    byId('fish-range').oninput = e => {
      Fishing.setRange(Number(e.target.value)); this.update(0);
    };
    for (const [id,side] of [['fish-left',-1],['fish-right',1]]) {
      const button=byId(id);
      const moveRod=()=>{
        if (Activity.fishing==='fight') Fishing.sideTarget=Fishing.sideTarget*side>.5?0:side;
        else FishingStation.adjustAim(side*Math.PI/24);
        action.focus({preventScroll:true}); this.update(0);
      };
      button.onclick=moveRod;
      button.onpointerdown=e=>{
        if (Activity.fishing==='fight' && e.pointerType==='touch' && !e.isPrimary) { e.preventDefault(); moveRod(); }
      };
    }
    action.onpointerdown = e => {
      if ((!e.isPrimary && !(e.pointerType==='touch' && Activity.fishing==='fight')) || e.button!==0 || this.pointer!==null || Fishing.held) return;
      e.preventDefault(); action.focus(); action.setPointerCapture(e.pointerId);
      this.pointer = e.pointerId;
      Fishing.actionDown(); this.update(0);
    };
    action.onlostpointercapture = action.onpointercancel = action.onpointerup = e => {
      if (e.pointerId === this.pointer) this.release(e.type==='pointerup');
    };
    // Keyboard Enter and assistive technology can activate without a pointer.
    action.onclick = e => {
      if (e.detail !== 0 || Fishing.held || (Activity.fishing==='ready' && this.pointer!==null)) return;
      Fishing.actionDown(); Fishing.actionUp(true); this.update(0);
    };
    byId('fish-float-depth').onchange = e => { Fishing.floatSetting=Number(e.target.value); };
    byId('fish-float-weight').onchange = e => { Fishing.heavyFloat=e.target.value==='heavy'; };
    byId('fish-hook-size').onchange = e => { Fishing.wideHook=e.target.value==='wide'; };
    const assistKey=voyageProgressPrefix()+'fishing-line-assist';
    Fishing.lineAssist=readLocal(assistKey)==='on';
    byId('fish-line-assist').onchange=e=>{
      Fishing.lineAssist=e.target.value==='on';
      writeLocal(assistKey,e.target.value);
    };
    byId('fish-sinker').onchange = e => { Fishing.sinkerGrams=Number(e.target.value); this.update(0); };
    byId('fish-use-lure').onclick = () => {
      if (Fishing.rigAdvice) { Fishing.takeAdvice(); action.focus({preventScroll:true}); this.update(0); return; }
      Fishing.replaceEmptyBait(true); action.focus({preventScroll:true}); this.update(0);
    };
    byId('fish-kit').onclick = () => this.openBook(true);
    byId('fish-journal').onclick = () => this.openBook(false);
    byId('fish-book-close').onclick = byId('fish-kit-done').onclick = () => this.closeBook();
    book.oncancel = e => { e.preventDefault(); this.closeBook(); };
    for (const method of ['float','lure','bottom','troll']) byId('fish-method-' + method).onclick = () => {
      Fishing.castError=''; Fishing.setMethod(method); this.fillKit(); this.update(0);
    };
    byId('fish-method-troll').hidden=!Fishing.offersTroll;
    byId('fish-rod').onchange = e => {
      Fishing.rodId = e.target.value; this.fillKit(); this.update(0);
    };
    byId('fish-bait').onchange = e => {
      Fishing.castError=''; Fishing.chooseBait(e.target.value); this.fillKit(); this.update(0);
    };
  },
  release(playerRelease=false) {
    if (this.pointer === null) return;
    this.pointer = null; Fishing.actionUp(playerRelease); this.update(0);
  },
  closeBook() {
    byId('fish-book').close();
    if (Activity.fishing!=='off') byId('fish-action').focus({preventScroll:true});
  },
  openBook(tackle) {
    const book = byId('fish-book');
    if (Fishing.pendingCast || (Activity.fishing==='ready' && Fishing.held) || (tackle ? Activity.fishing!=='ready' : !['off','ready','landed','lost'].includes(Activity.fishing))) return;
    byId('fish-fitting').hidden = !tackle; byId('fish-folio').hidden = tackle;
    byId('fish-book-title').textContent = tackle ? j('tackleTitle') : j('guideTitle');
    byId('fish-guide-progress').hidden=tackle;
    book.showModal();
    let spot;
    if (tackle) this.fillKit();
    else spot=FishGuide.open();
    this.updateConditions(spot);
    if (tackle) FishingSound.play('kit');
    else unfoldPaper(false,'folio');
  },
  fillKit() {
    const select = (id, list, selected) => {
      const el = byId(id);
      el.replaceChildren(...list.map(item => new Option(id==='fish-bait'?baitName(item):rodName(item), item.id)));
      el.value = selected;
    };
    for (const method of ['float','lure','bottom','troll']) {
      byId('fish-method-' + method).setAttribute('aria-pressed', String((Fishing.trollSelected?'troll':Fishing.method) === method));
    }
    select('fish-rod', Fishing.rods.filter(rod=>!rod.price || Ledger.state?.fishMarket.rods.includes(rod.id)), Fishing.rodId);
    select('fish-bait', Fishing.baits.filter(bait => Fishing.baitFits(bait,Fishing.method)), Fishing.baitId);
    byId('fish-float-fitting').hidden=Fishing.method!=='float';
    byId('fish-float-weight-fitting').hidden=Fishing.method!=='float';
    byId('fish-float-weight').value=Fishing.heavyFloat?'heavy':'standard';
    byId('fish-float-depth').value=String(Fishing.floatSetting);
    byId('fish-line-assist').value=Fishing.lineAssist?'on':'off';
    byId('fish-bottom-fitting').hidden=Fishing.method!=='bottom';
    byId('fish-sinker').value=String(Fishing.sinkerGrams);
    byId('fish-hook-fitting').hidden=Fishing.method==='lure' || !!FirstBiteLesson.session;
    byId('fish-hook-size').value=Fishing.wideHook?'wide':'standard';
    byId('fish-rod-note').textContent = j('landClock',{note:journalChoice('rodNote',Fishing.rod.id,Fishing.rod.note),length:Fishing.lineCapacity});
    const bait = Fishing.bait;
    byId('fish-bait-note').textContent = Fishing.trollSelected ?
      j('trollNote') :
      (bait.method==='float' ? j('setUpBait',{stock:Ledger.state?.fishMarket.bait[bait.id]??'…'}) : j('reusable'))+baitNote(bait);
    const water = Fishing.location();
    const target=FishGuide.target;
    const technique=Fishing.method==='lure' && !Fishing.trollSelected && target?.grounds[water.id] &&
      fishRetrieveHint(target,bait.id);
    byId('fish-water-note').textContent = technique ? fishName(target)+' · '+technique : journalChoice('hint',water.id,water.hint);
    FishingLead.fillMarks();
  },
  updateConditions(openedSpot) {
    const conditions=fishingConditions(), sea=Fishing.location(), summary=fishingConditionSummary(sea,conditions);
    const display = fishingDisplayPhase(Activity.fishing), book=byId('fish-book');
    const spot=book.open && !byId('fish-folio').hidden ? openedSpot ?? FishGuide.spot(byId('fish-open-now').checked) : null;
    FishGuide.updateNote(display,sea.id,conditions,spot);
    const reading = display === 'landed' ? groundName(sea.id) + ' · ' + rarityName(Fishing.catchFish.species.rarity) + j('catchSuffix') :
      ['ready','cast','wait','retrieve'].includes(display) ? summary : groundName(sea.id);
    const water = byId('fish-water');
    if (water.textContent !== reading) water.textContent = reading;
    if (!book.open) return;
    const kit = byId('fish-water-title');
    if (!byId('fish-fitting').hidden && kit.textContent !== summary) kit.textContent = summary;
    // Compare the wet/dry label, not changing wave depth, before refilling.
    const folioSummary=spot?.sea ? fishingConditionSummary(spot.sea,conditions) : summary;
    if (spot && FishGuide.syncSite(spot,folioSummary) && byId('fish-open-now').checked) FishGuide.fill(false,spot,folioSummary);
  },
  weight(kg) { return kg < 1 ? Math.round(kg * 1000) + j('g') : +kg.toFixed(2) + j('kg'); },
  outsideLine() { return j('linePaid',{out:Fishing.lineOut.toFixed(1),total:Fishing.lineCapacity}); },
  reelRate() {
    const {windRate,payoutRate}=Fishing, rate=payoutRate-windRate;
    if (rate>.16) return ' · '+(windRate>0?j('netOut'):j('dragOut'))+rate.toFixed(1)+j('perSecond');
    return rate<-.16 ? ' · '+(payoutRate>0?j('netIn'):j('windIn'))+(-rate).toFixed(1)+j('perSecond') : '';
  },
  syncReelStatus(netBusy) {
    const live=byId('fish-reel-status');
    const status=Fishing.held ? (Fishing.assistSlipping?j('assistSlip'):j('holdReel')) :
      (live.textContent?j('releaseReel'):'');
    if (live.textContent!==status) live.textContent=status;
    if (netBusy) return;
    const button=byId('fish-verb');
    const label=Fishing.assistSlipping ? j('assistSlip') :
      Fishing.lineAssist && Fishing.held && Fishing.windRate>0 ? j('winding') : j('holdToReel');
    if (button.textContent!==label) button.textContent=label;
  },
  controlLabels(phase) {
    const active=phase!=='off';
    if (phase==='ready' || phase==='fight') {
      const fight=phase==='fight';
      byId('fish-aim').setAttribute('aria-label',fight?j('sideRod'):j('castDirection'));
      for (const [id,key,arrow] of [['fish-left','A','‹'],['fish-right','D','›']]) {
        const button=byId(id), left=id==='fish-left';
        const label=j(fight?(left?'pullLeft':'pullRight'):(left?'aimLeft':'aimRight'));
        button.textContent=fight?j(left?'leftShort':'rightShort'):arrow;
        button.title=j('keyHint',{label,key:fight?key:left?'←':'→'});
        button.setAttribute('aria-label',label);
        if (!fight) button.removeAttribute('aria-pressed');
      }
    }
    const nav = byId('fish-open');
    nav.setAttribute('aria-pressed', String(active)); nav.title = active ? j('stowKey') : j('fishKey');
    nav.querySelector('.fish-nav-label').textContent = active ? j('stow') : j('fish');
  },
  update(dt) {
    const phase = Activity.fishing, changed = this.phase !== phase, display = fishingDisplayPhase(phase);
    if (!changed && phase === 'off') {
      if (byId('fish-book').open && (this.timer-=dt)<=0) { this.timer=.5; this.updateConditions(); }
      return;
    }
    const slipping=phase==='fight' && Fishing.assistSlipping, slipChanged=this.assistWasSlipping!==slipping;
    this.assistWasSlipping=slipping;
    // Refresh once after a fixed step actually applies the manual clutch setting.
    const drag=FishingStation.heavyFight && !Fishing.rail && !slipping ? Fishing.appliedDrag : null;
    const dragChanged=drag!==null && this.outsideDrag!==null && drag!==this.outsideDrag;
    this.outsideDrag=drag;
    const action = byId('fish-action'), panel = byId('fishing-hud');
    if (changed) {
      const active = phase !== 'off', previous = this.phase;
      this.phase = phase; panel.dataset.phase = display; panel.hidden = !active;
      if (active) closeDeckTools();
      else FishGuide.lastCatch=null;
      if (phase==='landed') {
        const {species,bite}=Fishing.catchFish;
        FishGuide.lastCatch={species,bite};
      }
      if (phase!=='fight') this.sideKeys.clear();
      if (previous==='fight') {
        byId('fish-reel-status').textContent='';
        // A lost fight ends the old press. Its eventual pointer-up must not cast a new rig.
        if (phase==='lost') this.pointer=null;
      }
      this.controlLabels(phase);
      const hud=byId('hud');
      hud.classList.toggle('fishing-active', active);
      hud.classList.toggle('fishing-tow-touch', Fishing.towingHelm);
      if (phase === 'ready') FishingStation.sternView = false;
      FishingStation.catchView=false;
      const inspect=phase==='landed';
      const view=byId('fish-view');
      view.hidden=!(FishingStation.heavyFight || inspect);
      if (!inspect) view.removeAttribute('aria-pressed');
      FirstBiteLesson.phaseChanged(phase);
      if (!active) {
        if (byId('fish-book').open) byId('fish-book').close();
        this.release(); return;
      }
      if (previous === 'off') action.focus({preventScroll:true});
    }
    const rail=phase==='fight' && Fishing.rail;
    const cue=rail ? Fishing.landingCue : null;
    this.timer -= dt;
    if (!changed && cue===this.landingCue && dt > 0 && this.timer > 0) {
      if ((slipChanged || dragChanged) && !Number.isFinite(Fishing.rail?.netAge)) {
        if (slipChanged) this.syncReelStatus(false);
        if (FishingStation.heavyFight) {
          if (dragChanged) this.reelDistance=this.outsideLine();
          byId('fish-reading').textContent=this.reelDistance+this.reelRate();
        }
      }
      return;
    }
    this.timer = .1;
    this.updateConditions();
    const ready = phase === 'ready', landed = phase === 'landed', result = landed || phase === 'lost';
    const bottom=Fishing.method==='bottom';
    const waiting=bottom ? (Fishing.bottomExposed ? j('exposed') :
      {sinking:j('sinking'),holding:j('holding'),rolling:j('rolling'),short:j('short')}[Fishing.bottomState]) : j('watching');
    const titles = {ready: Fishing.trollSelected?j('sternTroll'):bottom?j('bottom'):Fishing.method==='float'?j('floatCast'):j('lureCast'), cast:j('lineCast'), wait:waiting, retrieve:Fishing.troll?j('sternTroll'):j('drawFish'), fight:j('fight'), lost:Fishing.lineBroken?j('broken'):Fishing.recoveredLure?j('recovered'):j('emptyHook')};
    const verbs = {ready:Fishing.held ? j('releaseCast') : j('chargeCast'), cast:j('paying'), wait:bottom && Fishing.bottomState==='short'?j('reposition'):j('lift'), retrieve:Fishing.troll?j('strikeLoad'):j('holdRetrieve'), fight:j('holdToReel'), landed:j('again'), lost:j('readyAgain')};
    const catchFish = Fishing.catchFish;
    const heavy = FishingStation.heavyFight;
    const taught=phase==='bite' && !byId('fish-first-bite').hidden;
    const title = taught ? j('strikeNow') : landed && catchFish ? fishName(catchFish.species) : heavy
      ? (Fishing.fightClass === 'giant' ? j('giant') : j('bigRun')) : titles[display];
    byId('fish-tow').hidden = !heavy;
    const challenge=byId('fish-challenge');
    challenge.hidden=!landed || !catchFish?.note || !!FishGuide.target &&
      (FishGuide.target!==catchFish.species || !!FishGuide.targetGround && FishGuide.targetGround!==catchFish.bite.ground);
    if (!challenge.hidden) {
      challenge.disabled=!!FishGuide.target && !FishGuide.goalMet;
      const label=challenge.disabled ? anglingText('chasingBest',{weight:this.weight(FishGuide.targetWeight)}) : j('beatRecord');
      if (challenge.textContent!==label) challenge.textContent=label;
    }
    const release=byId('fish-release');
    release.hidden=!Fishing.keepPlan;
    release.textContent=j('releaseFish')+' R';
    const save=byId('fish-save-catch');
    save.hidden=!landed || !catchFish?.note;
    if (landed) {
      const caption=anglingText('saveCatch');
      if (save.textContent!==caption) save.textContent=caption;
      const view=byId('fish-view'), label=view.querySelector('.tool-label');
      const chinese=document.documentElement.dataset.gameLanguage==='zh';
      const lang=chinese?'zh-Hans':'en', text=(chinese?zhCatch:enCatch).inspect;
      if(label.lang!==lang) label.lang=lang;
      if(label.textContent!==text) label.textContent=text;
      const pressed=String(FishingStation.catchView);
      if(view.getAttribute('aria-pressed')!==pressed) view.setAttribute('aria-pressed',pressed);
    }
    if (heavy) {
      const label=byId('fish-view').querySelector('.tool-label');
      const lang=document.documentElement.dataset.gameLanguage==='zh'?'zh-Hans':'en';
      const viewText=FishingStation.chaseActive()?j('railView'):j('sternView');
      if(label.lang!==lang) label.lang=lang;
      if(label.textContent!==viewText) label.textContent=viewText;
      const drag = byId('fish-drag'), setting = [j('loose'),j('medium'),j('tight')][Fishing.dragIndex];
      drag.value = Fishing.dragIndex; drag.setAttribute('aria-valuetext',setting);
      byId('fish-drag-read').value = setting;
    }
    this.landingCue=cue;
    const land=byId('fish-land');
    const netBusy=Number.isFinite(rail?.netAge), handling=rail && Fishing.alongside(catchFish);
    land.hidden=!rail;
    if (rail) {
      const lifting=Fishing.rodLanding;
      land.querySelector('span').textContent=lifting?j('switchNet'):handling?j('steady'):j('net');
      land.title=lifting?j('switchNetHint'):handling?j('steadyHint'):j('netHint');
      land.dataset.open=String(cue);
      land.disabled=netBusy || rail.stage==='scoop' || !!(lifting?.rest || lifting?.netRequested);
    }
    const stageTitle=phase==='sound'?j('sounding'):rail?j('atRail'):title;
    const stage=byId('fish-stage');
    if (stage.textContent!==stageTitle) { stage.textContent=stageTitle; settle(stage); }
    const retrieving=this.canAdjustReelSpeed, speedButton=byId('fish-speed'), twitch=byId('fish-twitch');
    speedButton.hidden=!retrieving; twitch.hidden=!Fishing.canTwitch;
    if (retrieving) speedButton.textContent=j('reelSpeed')+[j('slow'),j('mediumSpeed'),j('fast')][Fishing.reelGear];
    const stock=Ledger.state?.fishMarket.bait[Fishing.baitId];
    // The camera faces astern. Show the bow bearing while the helm is live.
    const tow = Fishing.troll
      ? j('bow')+bearingText(bearingDeg(-Boat.heading))+' · '+speedReading()+j('knSail')+Math.round(Boat.area*100)+'%' : '';
    byId('fish-rig').textContent = Fishing.fightHelm ? j('chaseKeys')+speedReading()+j('knots') : rodName(Fishing.rod) + ' · ' + baitName(Fishing.bait) +
      (Fishing.bait.method==='float' && stock!==undefined ? ' ×'+stock : '')+(bottom?' · '+Fishing.sinkerGrams+j('sinkerGram'):'')+tow;
    let reading='';
    if (landed && catchFish) reading=Math.round(catchFish.length*100)+j('cmSep')+this.weight(catchFish.weight);
    else if (Fishing.measuringCast) reading=j('charge')+Math.round(Fishing.chargeProgress*100)+'%';
    else if (!ready && !result) {
      reading=Math.round(Fishing.distance)+j('m');
      if (retrieving || Fishing.troll) reading+=' · '+(Fishing.lureDepth<.05?j('surface'):j('lureDepth')+Fishing.lureDepth.toFixed(1)+j('m'));
      if (display==='wait') {
        if (bottom) reading=deployedLineLabel(deployedLineSpan(Fishing.target,Fishing.sinkerY));
        reading+=j('hookDepth')+Fishing.hookDepth.toFixed(1)+j('m');
      }
    }
    if (rail) reading=Fishing.rodLanding?'':j('railDistance')+Fishing.distance.toFixed(1)+j('m');
    if (heavy) {
      if (!rail) reading=this.outsideLine();
      this.reelDistance=reading;
      reading+=this.reelRate();
    }
    if (phase==='sound') {
      const {stage,mark,depth,dropY,sample}=FishingLead;
      reading=sample ? soundingLineLabel(sample.depth,sample.span) :
        stage==='drop' && depth>0 ? soundingLineLabel(depth,deployedLineSpan(mark,dropY)) : '';
    }
    byId('fish-reading').textContent=reading;
    const shortage=Fishing.castBaitFailure;
    if (ready && shortage?.bait===Fishing.bait && Fishing.castError===shortage.message &&
        Ledger.state.archiveId===shortage.archiveId && Ledger.state.navigation.epoch===shortage.epoch &&
        Ledger.state.revision>shortage.revision && Fishing.baitInStock(shortage.bait)) {
      Fishing.castError='';
      Fishing.castBaitFailure=null;
    }
    const empty=ready && Fishing.outOfBait, spare=empty && Fishing.spareBait;
    const advice=ready && Fishing.rigAdvice;
    byId('fish-use-lure').hidden=!spare && !advice;
    byId('fish-use-lure').textContent=advice ? j('useBait',{bait:baitName(advice.bait)}) : j('useLure');
    // A rejected sounding is about the planned point, not a persistent cast failure.
    if (ready && Fishing.castError===soundingOnShore && Fishing.overWater(Fishing.castPoint())) Fishing.castError='';
    const castError=Fishing.castError===soundingOnShore?j('drySound'):
      shortage && Fishing.castError===shortage.message?anglingText('outOfBait',{bait:baitName(shortage.bait)}):anglingReadout(Fishing.castError);
    const message = taught ? '' : empty ? anglingText('outOfBait',{bait:baitName(Fishing.bait)}) : ready ? castError || (advice ?
      anglingText(advice.party?'partyBait':'schoolBait',{fish:fishName(advice.fish),bait:baitName(Fishing.bait),try:baitName(advice.bait)}) : Fishing.pendingCast ?
      j('castLocked',{range:Number(Fishing.pendingCast.range.toFixed(1))}) : Fishing.measuringCast ?
      j('castEstimate',{range:Fishing.plannedRange.toFixed(1)}) : FishingStation.aimHint()) : (display==='wait' || display==='retrieve') ? fishingWaterMessage() : anglingReadout(Fishing.fightTensionHint || Fishing.message);
    const load=landed && catchFish?.loadWarning;
    const warning=load ? '\n'+anglingText('catchOverload',{load:Number(load.afterKg.toFixed(2)),limit:load.capacityKg}) : '';
    byId('fish-message').textContent = (S.clockSlowed ? message+j('lowFrame') : message)+warning;
    byId('fish-sound-row').hidden=!ready || empty;
    byId('fish-sound').disabled=!!Fishing.pendingCast || Fishing.held;
    const sounded=ready && FishingLead.readingAt(Fishing.pendingCast?.point ?? Fishing.castPoint()), note=byId('fish-sound-note');
    note.hidden=!sounded;
    if (sounded) {
      const retained=sounded===FishingLead.retainedMark;
      note.textContent=(retained?j('previous'):j('nearby'))+FishingLead.describe(sounded)+(retained?j('notBottom'):'');
    }
    byId('fish-range-control').hidden = !ready;
    if (ready) {
      const range = byId('fish-range');
      range.max = Fishing.rod.range; range.value = Fishing.castRange;
      byId('fish-range-read').value = Fishing.castRange + j('m');
    }
    byId('fish-aim').hidden=!((ready && !empty && !Fishing.trollSelected) || phase==='fight');
    byId('fish-kit').hidden = !ready; byId('fish-journal').hidden = !(ready || result);
    byId('fish-kit').disabled=byId('fish-journal').disabled=!!Fishing.pendingCast || (ready && Fishing.held);
    byId('fish-load').hidden = phase !== 'fight';
    const pump=byId('fish-pump');
    pump.hidden=phase!=='fight';
    if (phase === 'fight') {
      pump.textContent=Fishing.liftTarget>=.5?j('lower'):j('raise');
      byId('fish-left').setAttribute('aria-pressed',String(Fishing.sideTarget<-.5));
      byId('fish-right').setAttribute('aria-pressed',String(Fishing.sideTarget>.5));
      const load = Math.round(Fishing.tension * 100), gauge = byId('fish-load').querySelector('[role=meter]');
      const slack=Fishing.looseLine>0 && rail?.stage!=='scoop';
      byId('fish-line-slack').hidden=!slack;
      gauge.style.setProperty('--load', load + '%');
      gauge.style.setProperty('--break', Math.round(Fishing.breakingLoad*100)+'%'); gauge.setAttribute('aria-valuenow', String(load));
      gauge.setAttribute('aria-valuetext',load+'%'+(slack?j('slack'):''));
      byId('fish-force').textContent = rail ? load+'%' : load+j('stamina')+Math.round(Fishing.stamina*100)+'%';
    }
    action.disabled = phase === 'cast' || !!Fishing.pendingCast;
    action.dataset.held = String(Fishing.held);
    if (phase==='fight') this.syncReelStatus(netBusy);
    action.querySelector('kbd').hidden=netBusy;
    if (empty) byId('fish-verb').textContent=spare?j('switchBait',{bait:baitName(spare)}):j('useLure');
    else if (taught) byId('fish-verb').textContent=Fishing.held?j('releaseStrike'):j('strike');
    else if (phase==='sound') { byId('fish-verb').textContent=FishingLead.stage==='haul'?j('hauling'):j('haulLead'); action.disabled=FishingLead.stage==='haul'; }
    else if (netBusy) byId('fish-verb').textContent=rail.stage==='scoop' ? (handling?j('measure'):j('liftNet')) : (handling?j('steadying'):j('netting'));
    else if (phase!=='fight') byId('fish-verb').textContent = landed && Fishing.alongside(catchFish) ? j({hoist:'hoistFish',lash:'lashFish'}[Fishing.keepPlan] ?? 'releaseFish') : verbs[display];
  }
};

export { FishGuide, FishingHUD, FishingLead, drawFishPlate };
