import { UI } from '../voyage/aboard.js';
import { Activity } from '../voyage/activity.js';
import { Boat } from '../vessels/boat-state.js';
import { byId, closeDeckTools, settle, toast } from '../ui/dom.js';
import { Globe } from '../world/geography.js';
import { Islands } from '../world/coastlines.js';
import { angWrap, bearingDeg, clamp, lerp, mix3, smooth } from '../core/math.js';
import { Waves } from '../world/waves.js';
import { Weather } from '../world/weather.js';
import { unfoldPaper } from '../audio/voyage-audio.js';
import { Chart, bearingText, speedReading } from '../navigation/chart.js';
import { shipClock } from '../input/helm.js';
import {
  fishBehaviour, fishBehaviourNotes, fishRetrieveHint, fishingBedAt, fishingBedNames, fishingConditions,
  fishingGroundAt, fishingGrounds, fishingHours, fishingLayers, fishingPeriods, fishingRarities, fishingWeathers
} from './grounds-and-gear.js';
import { fishingBaits, fishingSpecies } from './species.js';
import { Fishing, specimenVisualSeed } from './angling.js';
import { buildTunaSurface } from './landed-tuna-visual.js';
import { FirstBiteLesson } from './first-bite-lesson.js';
import { buildFlatfishSurface, flatfishInk, landedFlatfishProfiles } from './landed-flatfish-visual.js';
import { FishingRodMotion, FishingVisual } from './tackle-renderer.js';
import { landedFishFor } from './landed-fish-models.js';
import enCatch from '../i18n/fish-catch.en.js';
import zhCatch from '../i18n/fish-catch.zh.js';
import { FishingSound, FishingStation, fishingSplash, toggleFishing } from './station-and-sound.js';
import { S } from '../voyage/state.js';
import { Ledger } from '../storage/ledger.js';
import { readLocal, removeLocal, voyageProgressPrefix, writeLocal } from '../storage/keys.js';

/* ---------- tackle, fishing controls and the catch journal ---------- */
const lureBaitIds=new Set(fishingBaits.filter(bait=>bait.method==='lure').map(bait=>bait.id));
const lureSpecies=new Set(fishingSpecies.filter(fish=>fish.food.some(id=>lureBaitIds.has(id))));

// Project a selected specimen in paper and ink without uploading a sailing mesh.
// Some fishbook plates predate the dedicated landed meshes; don't present
// those plates as a close view of this catch.
function drawFishPlate(canvas, fish, unlocked, visualSeed, pixels) {
  const rect=pixels || canvas.getBoundingClientRect(), dpr=pixels ? 1 : clamp(window.devicePixelRatio||1,1.5,2);
  const w=Math.round(rect.width*dpr), h=Math.round(rect.height*dpr);
  if (!w || !h) return;
  const key=[fish.id,unlocked,w,h,visualSeed].join('/');
  if (canvas.dataset.plate===key) return;
  const flat=unlocked && Object.hasOwn(landedFlatfishProfiles,fish.id);
  const tuna=unlocked && fish.id==='bluefin';
  const mesh=flat ? buildFlatfishSurface(fish.id,true) :
    tuna ? buildTunaSurface(fish.id,true) : FishingVisual.buildFish(fish);
  const {p:pos,index}=mesh, pattern=FishingVisual.skinPattern(fish), chartRGB=[0,0,0];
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

const exposedBottomHint='这里暂时没水，等浪回来';
const knownBottomShort=(point,bed,reachable)=>bed?.depth>0 && bed.kind!=='deep' && bed.kind!=='dry' &&
  !(reachable ?? Fishing.canReachBed(point,bed));

function fishingConditionSummary(sea,{period,weather}) {
  let label=fishingWeathers[weather];
  // Match the precipitation draw threshold for display, not the feeding or catch-history key.
  if (Weather.cur.snow>.001) {
    const precipitation=Weather.cur.rain>.001?'雨夹雪':'降雪';
    label=weather==='rain' ? precipitation : label+' · '+precipitation;
  }
  return sea.name + ' · ' + fishingPeriods[period] + ' · 船边海况：' + label;
}

// The catalogue reads the same species, bite windows and catch records as the rod.
const FishGuide = {
  selected:null, target:null, targetGround:'', targetWeight:0, targetKey:voyageProgressPrefix()+'fishing-target',
  init() {
    const waters=byId('fish-waters'), rarity=byId('fish-rarity'), list=byId('fish-records');
    for (const [id,g] of Object.entries(fishingGrounds)) waters.add(new Option(g.name,id));
    for (const [id,label] of Object.entries(fishingRarities)) rarity.add(new Option(label,id));
    for (const id of ['fish-waters','fish-rarity','fish-collection-status']) byId(id).onchange=()=>this.fill(true);
    byId('fish-open-now').onchange=e=>{
      if (e.target.checked) this.previousWater=waters.value;
      else waters.value=this.previousWater || '';
      this.fill(true);
    };
    byId('fish-search').oninput=()=>this.fill(true);
    byId('fish-specimen').onchange=()=>this.detail();
    byId('fish-export-card').onclick=()=>this.exportCard();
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
    byId('fish-prepare').onclick=()=>{
      const choice=this.preparation(this.selected);
      if (!choice) return;
      Fishing.setMethod(choice.method);
      Fishing.chooseBait(choice.bait.id); Fishing.castError='';
      FishingHUD.closeBook(); FishingHUD.update(0);
    };
    byId('fish-mark-ground').onclick=()=>{
      const place=this.markFor(this.pageGround(this.selected));
      if (!place || !['off','ready'].includes(Activity.fishing) || Fishing.pendingCast) return;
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
    const siteLabel=lastWet ? '上回钓位' : boatSide ? '船边水域' : aiming ? '预计落点' : '所在钓位';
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
    const here=byId('fish-folio-now'), line=floatDry ? '预计落点暂时没水，等浪回来。　'+summary :
      siteLabel+'　'+summary+' · '+(shore?'岸礁':exposed?exposedBottomHint:Fishing.bait.name);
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
      return (!ground || f.grounds[ground]) && (!rarity || f.rarity===rarity) && f.name.includes(query) &&
        (!status || (status==='caught')===found) && (!now || (!empty && openAt(f,ground) && !Fishing.wideHookBlocks(f,f.length[1])));
    });
    const caught=kept.filter(f=>Fishing.records[f.id]), missing=kept.filter(f=>!Fishing.records[f.id]);
    const fish=kept.includes(this.selected) ? this.selected :
      (caught[0] || missing.find(f=>f.grounds[here] && openAt(f,here)) || missing[0]);
    byId('fish-guide-progress').textContent='已收录 '+Object.keys(Fishing.records).length+' / '+Fishing.species.length+' 种';
    byId('fish-tally').textContent=ground || rarity || status || query ? '已获 '+caught.length+' / '+kept.length : '';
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
      grade.className='fish-rarity-name'; grade.textContent=fishingRarities[f.rarity];
      count.textContent=record?'已钓 '+record.count+' 尾':'待发现';
      btn.append(f.name,grade,count); row.append(btn); rows.append(row);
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
    for (const [key,label] of [['latest','最近一尾'],['first','首获'],['heaviest','最重一尾']]) {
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
      preferred=saved || {key:'current',label:'本次鱼获',note:{...landed.bite,length:landed.length,weight:landed.weight,visualSeed:seed}};
      if (saved) saved.label='本次鱼获 · '+saved.label;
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
  exportCard() {
    const fish=this.selected, note=this.specimen;
    if (!fish || !note) return;
    const seed=specimenVisualSeed(note), plate=document.createElement('canvas'), card=document.createElement('canvas');
    drawFishPlate(plate,fish,true,seed,{width:1064,height:384});
    card.width=1200; card.height=800;
    const ctx=card.getContext('2d'), ink='#2b453e', muted='#685c44';
    const serif='Georgia, "Songti SC", serif', sans='"PingFang SC", sans-serif';
    ctx.fillStyle='#f5ecd8'; ctx.fillRect(0,0,1200,800);
    ctx.strokeStyle='#9b875e'; ctx.lineWidth=2; ctx.strokeRect(29,29,1142,742);
    ctx.fillStyle=muted; ctx.font='23px '+sans;
    ctx.fillText('孤帆　／　随船鱼谱',68,86);
    ctx.fillStyle=ink; ctx.font='600 56px '+serif; ctx.fillText(fish.name,66,157);
    ctx.drawImage(plate,68,174);
    ctx.fillStyle='#a49069'; ctx.fillRect(68,566,1064,2);
    const columns=[[68,'体长',Math.round(note.length*100)+' 厘米'],[334,'重量',FishingHUD.weight(note.weight)],
      [608,'钓获海域',fishingGrounds[note.ground].name],[895,'船钟',shipClock(note.hour)]];
    for (const [x,label,value] of columns) {
      ctx.fillStyle=muted; ctx.font='22px '+sans; ctx.fillText(label,x,610);
      ctx.fillStyle=ink; ctx.font='600 36px '+serif; ctx.fillText(value,x,660);
    }
    const bait=Fishing.baits.find(b=>b.id===note.bait), rod=Fishing.rods.find(r=>r.id===note.rod);
    const conditions=[fishingWeathers[note.weather],rod?.name,bait?.name,
      Number.isFinite(note.depth) && note.depth>=0 ? '咬钩水深 '+note.depth.toFixed(1)+' 米' : '咬钩水深未记'].filter(Boolean);
    ctx.fillStyle=muted; ctx.font='25px '+sans; ctx.fillText(conditions.join('　·　'),68,730,1064);
    card.toBlob(blob=>{
      if (!blob) {toast('鱼获纪念卡未能生成。'); return;}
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
  preparation(fish) {
    if (!fish || Activity.fishing!=='ready' || Fishing.pendingCast) return null;
    const bait=this.suggestBait(fish);
    if (!bait) return null;
    // Fish with no substrate have zero eligibility on a bottom rig.
    if (Fishing.method==='bottom' && !fish.substrate && bait.method==='float')
      return {bait,method:'float',label:'用'+bait.name+'浮漂钓'};
    if (bait!==Fishing.bait) {
      const method=Fishing.baitFits(bait,Fishing.method)?Fishing.method:bait.method;
      return {bait,method,label:method==='lure' && Fishing.method!=='lure' ? '用'+bait.name+'路亚' : '换用'+bait.name};
    }
    if (fish.substrate && Fishing.method!=='bottom') {
      const natural=Fishing.baitFits(bait,'bottom') ? bait : Fishing.baits.find(b=>fish.food.includes(b.id) &&
        Fishing.baitFits(b,'bottom') && Fishing.baitInStock(b));
      if (natural) return {bait:natural,method:'bottom',label:'用'+natural.name+'沉底钓'};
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
  markFor(ground) {
    const id=fishingGrounds[ground].berth || ground;
    return Chart.places.find(place=>place.id===id);
  },
  specimenNote(n) {
    const take=fishBehaviourNotes[n.takeKind]?.takeName;
    const response={'clear-cover':'反向侧牵，把鱼带离了礁坡','low-jump':'压低竿尖，接住了跃回水里的鱼','gather-slack':'鱼折回时收住了松线'}[n.response];
    const actions=[take && Number.isFinite(n.strikeDelay) ? take+'，吃牢后 '+n.strikeDelay.toFixed(1)+' 秒扬竿' : take,
      response,Number.isFinite(n.tow) && n.tow>=1 ? '遛鱼位移记录 '+n.tow+' 米' : ''].filter(Boolean);
    const method=n.trolling?'拖钓':{float:'浮漂',lure:'路亚',bottom:'沉底钓'}[n.method];
    const sinker=n.method==='bottom' && Number.isFinite(n.sinkerGrams)?'、'+n.sinkerGrams+' 克铅坠':'';
    const bed=n.method==='bottom' && ['rock','sand','silt'].includes(n.bedKind)?'，'+fishingBedNames[n.bedKind]:'';
    return fishingGrounds[n.ground].name+'，船钟 '+shipClock(n.hour)+'，'+fishingWeathers[n.weather]+'。'+
      method+'，'+Fishing.rods.find(rod=>rod.id===n.rod).name+'配'+Fishing.baits.find(b=>b.id===n.bait).name+sinker+bed+
      (Number.isFinite(n.depth)?'，咬钩水深 '+n.depth.toFixed(1)+' 米':'')+'，'+Math.round(n.length*100)+' 厘米、'+FishingHUD.weight(n.weight)+'。'+
      (actions.length ? actions.join('。')+'。' : '');
  },
  detail(spot) {
    const f=this.selected, el=byId('fish-detail');
    el.hidden=!f; if (!f) return;
    const r=Fishing.records[f.id], found=!!r, home=this.pageGround(f,spot), filter=byId('fish-waters').value;
    const pinned=this.target===f && (!filter || this.targetGround===filter);
    el.dataset.unlocked=String(found);
    byId('fish-name').textContent=f.name; byId('fish-seal').textContent=found?'已入册':'待发现';
    byId('fish-plate').setAttribute('aria-label',f.name+(found?'的彩色标本图':'的待发现轮廓'));
    const specimen=this.chooseSpecimen(r), sample=specimen?.note;
    byId('fish-caption').textContent=sample?specimen.label+' · '+fishingGrounds[sample.ground].name+
      ' · '+Math.round(sample.length*100)+' 厘米 · '+FishingHUD.weight(sample.weight):fishingRarities[f.rarity]+' · '+fishingGrounds[home].name;
    const facts=byId('fish-facts'), rows=document.createDocumentFragment();
    const add=(label,text)=>{
      const pair=document.createElement('div'), term=document.createElement('dt'), value=document.createElement('dd');
      term.textContent=label; value.textContent=text; pair.append(term,value); rows.append(pair);
    };
    const baits=f.food.map(id=>Fishing.baits.find(b=>b.id===id));
    const note=byId('fish-first-note'); note.hidden=false;
    if (found) {
      add('栖息海域',Object.keys(f.grounds).map(id=>fishingGrounds[id].name).join('、'));
      add('习性',f.habitat+'。');
      add('取食时段',(f.rarity==='common'?'偏好':'仅在')+f.periods.map(p=>fishingPeriods[p]+' '+fishingHours[p]).join('、'));
      add('天气',(f.rarity==='rare'?'仅在':'偏好')+f.weather.map(w=>fishingWeathers[w]).join('、'));
      add('用饵',baits.map(b=>b.name).join('、'));
      const lure=baits.find(b=>b.id===Fishing.baitId && b.method==='lure') || baits.find(b=>b.method==='lure');
      if (lure) add('路亚手法',fishRetrieveHint(f,lure.id));
      add('个人纪录',r.count+' 尾 · 最长 '+Math.round(r.bestLength*100)+' 厘米 · 最重 '+FishingHUD.weight(r.bestWeight));
      if (filter && r.localBest[filter]) add('此海纪录',FishingHUD.weight(r.localBest[filter]));
      if (r.heaviest && (!r.first || r.heaviest.at!==r.first.at || r.heaviest.weight!==r.first.weight)) add('最重一尾',this.specimenNote(r.heaviest));
      if (specimen?.key==='latest' && !specimen.shared) add('所选标本',this.specimenNote(sample));
      note.textContent=r.first?'首获笔记　'+this.specimenNote(r.first):'旧航程已有钓获，首获时的钓况未记载。';
    } else {
      add('渔人线索',f.habitat+'。');
      const when=fishingPeriods[f.periods[0]], sky=fishingWeathers[f.weather[0]], bait=baits[0];
      add('试钓一竿',sky+'的'+when+'，'+(bait.method==='lure'?'抛':'挂')+bait.name+'试试。');
      note.textContent='把鱼遛到船边，便能为这一页补上色彩和首获笔记。';
    }
    add('觅食水层',fishingLayers[f.layer || 'midwater']);
    if (f.substrate) {
      const natural=baits.find(b=>Fishing.baitFits(b,'bottom'));
      if (natural) add('沉底钓位','用测深铅找'+fishingBedNames[f.substrate]+'，挂'+natural.name+'。坠子触底后看竿尖吃重。');
    }
    const behaviour=fishBehaviourNotes[fishBehaviour(f)];
    add('读口控竿',Fishing.method==='float'?behaviour.tip:behaviour.rodTip || behaviour.tip);
    if (pinned) {
      const place=this.targetGround ? fishingGrounds[this.targetGround].name : '不限海域';
      const goal=this.targetWeight ? '超过 '+FishingHUD.weight(this.targetWeight) : '钓起第一尾';
      add('追钓目标',place+' · '+goal+(this.goalMet?' · 已达成':''));
    }
    const choice=this.preparation(f);
    if (Activity.fishing==='ready' && Fishing.wideHookBlocks(f,f.length[1],choice?.method ?? Fishing.method)) {
      add(Fishing.usesWideHook()?'当前鱼钩':'改用真饵后','这种鱼的大个体也吞不下宽门钩。想钓它，请在钓具里换成标准钩。');
    }
    facts.replaceChildren(rows);
    const track=byId('fish-track'); track.textContent=pinned?'取消追钓':this.bestFor(f,filter)?'挑战最重纪录':'追第一尾'; track.setAttribute('aria-pressed',String(pinned));
    byId('fish-repeat').hidden=!pinned || !this.goalMet;
    const prepare=byId('fish-prepare');
    prepare.hidden=!choice;
    if (choice) {
      prepare.textContent=choice.label;
      if (choice.method==='bottom' && Fishing.method==='float' && choice.bait===Fishing.bait &&
          byId('fish-book').open && !byId('fish-folio').hidden) {
        const site=spot ?? this.spot(), bed=!site.shore && fishingBedAt(site.point);
        if (knownBottomShort(site.point,bed)) prepare.textContent+='（预计触不到底）';
      }
    }
    const mark=byId('fish-mark-ground'), destination=this.markFor(home);
    mark.hidden=!['off','ready'].includes(Activity.fishing) || !!Fishing.pendingCast || Fishing.location().id===home;
    if (!mark.hidden) mark.textContent=(Activity.fishing==='ready'?'收竿标记':'海图标记')+destination.name;
    this.paint();
  },
  targetHint(fish,here,c,spot) {
    if (!fish.grounds[here] || (this.targetGround && this.targetGround!==here)) {
      const ground=this.targetGround || this.primaryGround(fish), water=fishingGrounds[ground];
      return '去'+(water.berth ? this.markFor(ground).name+'附近的' : '')+water.name+'找它';
    }
    const {aiming,point,shore,bed:liveBed,exposed}=spot || this.spot();
    if (shore) return '落点在岸礁上，移开竿尖';
    if (exposed) return exposedBottomHint;
    if (Fishing.phase==='wait' && Fishing.method==='float' && Fishing.waterGearHint) return Fishing.waterGearHint;
    if (fish.rarity!=='common' && !fish.periods.includes(c.period)) {
      const hour=Math.floor(Weather.hour);
      for (let delta=1;delta<=24;delta++) {
        const h=(hour+delta)%24;
        if (fish.periods.includes(fishingConditions(h).period))
          return '船钟'+(hour+delta>=24?'明日 ':' ') + shipClock(h)+' 进入取食时段';
      }
    }
    if (fish.rarity==='rare' && !fish.weather.includes(c.weather)) return '等'+fish.weather.map(w=>fishingWeathers[w]).join('或');
    if (Fishing.outOfBait || !fish.food.includes(Fishing.baitId)) {
      const bait=this.suggestBait(fish);
      return bait?'换用'+bait.name:'回港补充'+Fishing.baits.find(b=>b.id===fish.food[0]).name;
    }
    const hookWarning=Fishing.wideHookBlocks(fish,fish.length[1],Fishing.method)
      ? (Activity.fishing==='ready'?'宽门钩太大，先换标准钩':'宽门钩太大，下一竿换标准钩') : '';
    if (Fishing.method==='bottom') {
      if (!fish.substrate) return lureSpecies.has(fish) ? '这条鱼在水层里截食，可改用浮漂或路亚' :
        '可改用浮漂，把钩饵悬在图鉴所列的觅食水层';
      let bed=liveBed;
      if (aiming) {
        bed=FishingLead.readingAt(point);
        if (!bed) return '先探预计落点，留意'+fishingBedNames[fish.substrate];
        const reach=Fishing.bottomReach(point);
        if (bed.kind==='deep') {
          const last='上回'+FishingLead.describe(bed);
          return reach>bed.depth+.25 ? last+'，这次余线更长，可以重新探底' : last+'，试试浅坡或换一支线更长的竿';
        }
        if (!Fishing.canReachBed(point,bed,reach)) return '附近上回测得 '+bed.depth.toFixed(1)+' 米深，按这个读数，余线可能够不到底';
      } else {
        if (Fishing.bottomState==='short') return '余线已尽，收回换个浅钓位';
        if (Fishing.bottomState==='sinking') return '铅坠还在下沉，等线停下来';
      }
      return bed.kind===fish.substrate?(hookWarning || '鱼口已开，钩饵落稳后看竿尖吃重'):
        (aiming?'附近上回测到':'这里是')+fishingBedNames[bed.kind]+'，它更常在'+fishingBedNames[fish.substrate]+'找食';
    }
    return hookWarning || '渔人线索：'+fish.habitat+'。';
  },
  updateNote(phase,here,conditions,spot) {
    const d=Fishing.discovery, line=byId('fish-target-note');
    let text='';
    if (phase==='landed' && d) {
      const target=d.pursuit && this.target===Fishing.catchFish.species && this.goalMet;
      text=[target?'追钓成功':'',d.isNew?'首次钓获 · 已解锁图鉴':d.lengthRecord || d.weightRecord?
        '个人新纪录 · '+[d.lengthRecord?'最长':'',d.weightRecord?'最重':''].filter(Boolean).join('、'):''].filter(Boolean).join('　');
    } else if (this.target && ['ready','wait','retrieve'].includes(phase)) {
      text=this.goalMet ? this.target.name+' · 追钓目标已达成，可在图鉴挑战新纪录' :
        '追钓'+this.target.name+(this.targetWeight?' · 超过 '+FishingHUD.weight(this.targetWeight):'')+' · '+this.targetHint(this.target,here,conditions,spot);
    }
    line.hidden=!text; if (line.textContent!==text) line.textContent=text;
  }
};

const leadDropMessage='测铅正在下沉。';
const leadExposedMessage='这里暂时没水，等浪回来，或收回测铅。';
const leadDepthLabel=depth=>depth>0 && depth<.05 ? '不足 0.1 米' : depth.toFixed(1)+' 米';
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
    return m.kind==='deep'?'下探 '+depth+'仍未触底':depth+' · '+fishingBedNames[m.kind];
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
    f.transition('sound','测铅出手。'); FishingHUD.update(0);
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
    Fishing.message=this.measured?'已记下测点，正在收铅。':'收回测铅。';
  },
  update(dt) {
    this.elapsed+=dt;
    if (this.stage==='cast' && this.progress>=1) {
      const {x,z}=this.mark, wet=Waves.height(x-Waves.originX,z-Waves.originZ)>this.chartBedY;
      if (wet) fishingSplash(x,z,.34);
      this.beginStage('drop',Fishing.lineCapacity/3.6);
      Fishing.message=wet?leadDropMessage:leadExposedMessage;
    } else if (this.stage==='drop') {
      const {x,z}=this.mark;
      const surface=Waves.height(x-Waves.originX,z-Waves.originZ);
      const bed=fishingBedAt(this.mark,surface);
      // A trough can expose charted shallows. A dry lead has no water depth to record.
      if (bed.depth===0) {
        this.depth=0;
        Fishing.message=leadExposedMessage;
        return;
      }
      if (this.depth===0) Fishing.message=leadDropMessage;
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
      Fishing.message=sounded.kind==='deep'?'绳已放尽，测铅仍未着底。':
        {rock:'坠尖碰到硬面，轻提时敲了两下。',sand:'铅底擦过砂砾，提起时利落松开。',silt:'铅脚陷进软泥，提起来稍有黏滞。'}[sounded.kind];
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
    const select=byId('fish-sound-marks'), options=[new Option('选择测过的落点','')];
    for (const [i,mark] of this.marks.entries()) {
      const aim=this.aimAt(mark);
      if (!aim) continue;
      const degrees=Math.round(Math.abs(aim.aim)*180/Math.PI);
      const direction=degrees<4?'正前方':(aim.aim>0?'右':'左')+degrees+'°';
      options.push(new Option(direction+' '+aim.range+' 米 · '+this.describe(mark),String(i)));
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
const deployedLineLabel=span=>'线长约 '+span.toFixed(1)+' 米';
const soundingLineLabel=(depth,span)=>'探深 '+leadDepthLabel(depth)+' · '+deployedLineLabel(span);

function fishingWaterMessage() {
  if (FishingStation.pierInSight) return '船和浮漂之间有码头。按 F 收竿，挪船后再抛。';
  if (Fishing.method==='bottom') {
    if (Fishing.bottomExposed) return exposedBottomHint;
    if (Fishing.bottomState==='short') return '线已放尽，收回换钓位。';
    if (Fishing.bottomState==='sinking') return '铅坠仍在下沉。';
  }
  if (Fishing.waterGearHint) return Fishing.waterGearHint;
  if (Fishing.currentFeed?.pool.length===0) return '眼下没有鱼吃这种饵。可收竿换饵，或等鱼情转变。';
  if (Fishing.take?.elapsed<0) return Fishing.take.retryMessage;
  if (FirstBiteLesson.needsReminder) return Fishing.method==='float' ?
    '漂尖轻点时先等，沉下去不再回浮时再扬竿。' : '竿尖轻颤时先等，持续吃重时再扬竿。';
  return Fishing.method==='float' ? '留意浮漂。' : Fishing.method==='bottom' ? '留意竿尖。' : '留意钓线与竿尖。';
}

// These dedicated landed meshes already expose the same CPU surface as the
// plate. For unlisted recipes keep the existing live close-up, not a stand-in.
function hasCatchPlate(species) {
  return !landedFishFor(species.id) || species.id==='bluefin' || Object.hasOwn(landedFlatfishProfiles,species.id);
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
    const preview=byId('fish-catch-preview'), plate=byId('fish-catch-plate');
    preview.onclick=()=>{
      const fish=Fishing.catchFish;
      if (Activity.fishing!=='landed' || !fish || !hasCatchPlate(fish.species)) return;
      const open=plate.hidden;
      // A dedicated mesh in this set uses the authored neutral coat at the rail.
      if(open)drawFishPlate(plate,fish.species,true,landedFishFor(fish.species.id)?undefined:fish.visualSeed,{width:480,height:168});
      this.showCatchPlate(open);
    };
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
    // The secondary touch already sets the angle on pointerdown, even if it also produces a click.
    pump.onclick=e=>{if (e.pointerType!=='touch' || e.isPrimary!==false) changeLift();};
    pump.onpointerdown=e=>{if (e.pointerType==='touch' && !e.isPrimary) {e.preventDefault(); changeLift();}};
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
    byId('fish-book-title').textContent = tackle ? '随船钓具' : '鱼类图鉴';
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
      el.replaceChildren(...list.map(item => new Option(item.name, item.id)));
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
    byId('fish-rod-note').textContent = Fishing.rod.note+' 总线长 '+Fishing.lineCapacity+' 米。';
    const bait = Fishing.bait;
    byId('fish-bait-note').textContent = Fishing.trollSelected ?
      '浅潜米诺可重复使用。拖过鱼群，引竹荚鱼追饵。换饵改回路亚。' :
      (bait.method==='float' ? '随船 '+(Ledger.state?.fishMarket.bait[bait.id]??'…')+' 份，每抛用一份。' : '可重复使用。')+bait.note;
    const water = Fishing.location();
    byId('fish-water-note').textContent = water.hint;
    FishingLead.fillMarks();
  },
  updateConditions(openedSpot) {
    const conditions=fishingConditions(), sea=Fishing.location(), summary=fishingConditionSummary(sea,conditions);
    const display = fishingDisplayPhase(Activity.fishing), book=byId('fish-book');
    const spot=book.open && !byId('fish-folio').hidden ? openedSpot ?? FishGuide.spot(byId('fish-open-now').checked) : null;
    FishGuide.updateNote(display,sea.id,conditions,spot);
    const reading = display === 'landed' ? sea.name + ' · ' + fishingRarities[Fishing.catchFish.species.rarity] + '鱼获' :
      ['ready','cast','wait','retrieve'].includes(display) ? summary : sea.name;
    const water = byId('fish-water');
    if (water.textContent !== reading) water.textContent = reading;
    if (!book.open) return;
    const kit = byId('fish-water-title');
    if (!byId('fish-fitting').hidden && kit.textContent !== summary) kit.textContent = summary;
    // Compare the wet/dry label, not changing wave depth, before refilling.
    const folioSummary=spot?.sea ? fishingConditionSummary(spot.sea,conditions) : summary;
    if (spot && FishGuide.syncSite(spot,folioSummary) && byId('fish-open-now').checked) FishGuide.fill(false,spot,folioSummary);
  },
  weight(kg) { return kg < 1 ? Math.round(kg * 1000) + ' 克' : +kg.toFixed(2) + ' 千克'; },
  outsideLine() { return '在外 '+Fishing.lineOut.toFixed(1)+'/'+Fishing.lineCapacity+' 米'; },
  reelRate() {
    const {windRate,payoutRate}=Fishing, rate=payoutRate-windRate;
    if (rate>.16) return ' · '+(windRate>0?'净出线 ':'泄力出线 ')+rate.toFixed(1)+' 米/秒';
    return rate<-.16 ? ' · '+(payoutRate>0?'净收线 ':'收线 ')+(-rate).toFixed(1)+' 米/秒' : '';
  },
  syncReelStatus(netBusy) {
    const live=byId('fish-reel-status');
    const status=Fishing.held ? (Fishing.assistSlipping?'辅助卸力中':'收线键已按住') :
      (live.textContent?'收线键已松开':'');
    if (live.textContent!==status) live.textContent=status;
    if (netBusy) return;
    const button=byId('fish-verb');
    const label=Fishing.assistSlipping ? '辅助卸力中' :
      Fishing.lineAssist && Fishing.held && Fishing.windRate>0 ? '收线中' : '按住收线';
    if (button.textContent!==label) button.textContent=label;
  },
  showCatchPlate(open) {
    const button=byId('fish-catch-preview');
    byId('fish-catch-plate').hidden=!open;
    const chinese=document.documentElement.dataset.gameLanguage==='zh';
    button.lang=chinese?'zh-Hans':'en';
    button.textContent=(chinese?zhCatch:enCatch)[open?'close':'view'];
    button.setAttribute('aria-expanded',String(open));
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
      const preview=byId('fish-catch-preview');
      const leavingPreview=previous==='landed' && document.activeElement===preview;
      this.phase = phase; panel.dataset.phase = display; panel.hidden = !active;
      if (phase==='landed' || previous==='landed') {
        preview.hidden=!(phase==='landed' && Fishing.catchFish && hasCatchPlate(Fishing.catchFish.species));
        this.showCatchPlate(false);
      }
      if (active) closeDeckTools();
      if (phase!=='fight') this.sideKeys.clear();
      if (previous==='fight') {
        byId('fish-reel-status').textContent='';
        // A lost fight ends the old press. Its eventual pointer-up must not cast a new rig.
        if (phase==='lost') this.pointer=null;
      }
      if (phase==='ready' || phase==='fight') {
        const fight=phase==='fight';
        byId('fish-aim').setAttribute('aria-label',fight?'侧向控竿':'抛投方向');
        for (const [id,side,key,arrow] of [['fish-left','左','A','‹'],['fish-right','右','D','›']]) {
          const button=byId(id), label=fight?'向'+side+'侧带竿':'向'+side+'瞄准';
          button.textContent=fight?side+'带':arrow;
          button.title=label+(fight?'（'+key+'）':side==='左'?'（←）':'（→）');
          button.setAttribute('aria-label',label);
          if (!fight) button.removeAttribute('aria-pressed');
        }
      }
      const hud=byId('hud');
      hud.classList.toggle('fishing-active', active);
      hud.classList.toggle('fishing-tow-touch', Fishing.towingHelm);
      const nav = byId('fish-open');
      nav.setAttribute('aria-pressed', String(active)); nav.title = active ? '收竿返航（F）' : '船钓（F）';
      nav.querySelector('.fish-nav-label').textContent = active ? '收竿返航' : '钓鱼';
      if (phase === 'ready') FishingStation.fightView = null;
      byId('fish-view').hidden = !FishingStation.heavyFight;
      FirstBiteLesson.phaseChanged(phase);
      if (!active) {
        if (leavingPreview) nav.focus({preventScroll:true});
        if (byId('fish-book').open) byId('fish-book').close();
        this.release(); return;
      }
      if (previous === 'off' || leavingPreview) action.focus({preventScroll:true});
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
    const waiting=bottom ? (Fishing.bottomExposed ? '暂时露底' :
      {sinking:'铅坠下沉',holding:'定底候口',rolling:'铅坠走底',short:'余线已尽'}[Fishing.bottomState]) : '候漂';
    const titles = {ready: Fishing.trollSelected?'船尾拖钓':bottom?'沉底钓':Fishing.method==='float'?'浮漂垂钓':'路亚抛投', cast:'抛竿入水', wait:waiting, retrieve:Fishing.troll?'船尾拖钓':'引鱼追饵', fight:'遛鱼', lost:Fishing.lineBroken?'断线':Fishing.recoveredLure?'拟饵已收回':'空钩'};
    const verbs = {ready:Fishing.held ? '松手抛竿' : '抛竿 · 可按住蓄力', cast:'出线中', wait:bottom && Fishing.bottomState==='short'?'收回换钓位':'提竿', retrieve:Fishing.troll?'吃重时扬竿':'按住收饵', fight:'按住收线', landed:'再钓一竿', lost:'重新备竿'};
    const catchFish = Fishing.catchFish;
    const heavy = FishingStation.heavyFight;
    const taught=phase==='bite' && !byId('fish-first-bite').hidden;
    const title = taught ? '现在扬竿' : landed && catchFish ? catchFish.species.name : heavy
      ? (Fishing.fightClass === 'giant' ? '巨物上钩' : '大鱼走水') : titles[display];
    byId('fish-tow').hidden = !heavy;
    if (heavy) {
      byId('fish-view').querySelector('.tool-label').textContent = FishingStation.chaseActive() ? '回到船舷' : '船尾视角';
      const drag = byId('fish-drag'), setting = ['松','中','紧'][Fishing.dragIndex];
      drag.value = Fishing.dragIndex; drag.setAttribute('aria-valuetext',setting);
      byId('fish-drag-read').value = setting;
      byId('fish-haul').textContent = Fishing.towedMetres.toFixed(1) + ' 米';
      const heel = Math.round(Boat.roll*180/Math.PI);
      byId('fish-heel').textContent = (heel > 0 ? '右倾 ' : heel < 0 ? '左倾 ' : '横倾 ') + Math.abs(heel) + '°';
    }
    this.landingCue=cue;
    const land=byId('fish-land');
    const netBusy=Number.isFinite(rail?.netAge), handling=rail && Fishing.alongside(catchFish);
    land.hidden=!rail;
    if (rail) {
      land.querySelector('span').textContent=handling?'稳鱼':'抄网';
      land.title=handling?'在水中扶稳鱼身（N）':'把网口送到鱼头前（N）';
      land.dataset.open=String(cue);
      land.disabled=netBusy || rail.stage==='scoop';
    }
    const stageTitle=phase==='sound'?'测铅探底':rail?'近舷搏鱼':title;
    const stage=byId('fish-stage');
    if (stage.textContent!==stageTitle) { stage.textContent=stageTitle; settle(stage); }
    const retrieving=this.canAdjustReelSpeed, speedButton=byId('fish-speed'), twitch=byId('fish-twitch');
    speedButton.hidden=!retrieving; twitch.hidden=!Fishing.canTwitch;
    if (retrieving) speedButton.textContent='轮速 · '+['慢','中','快'][Fishing.reelGear];
    const stock=Ledger.state?.fishMarket.bait[Fishing.baitId];
    // The camera faces astern. Show the bow bearing while the helm is live.
    const tow = Fishing.troll && phase==='retrieve'
      ? ' · 船首 '+bearingText(bearingDeg(-Boat.heading))+' · '+speedReading()+' 节 · 帆 '+Math.round(Boat.area*100)+'%' : '';
    byId('fish-rig').textContent = Fishing.rod.name + ' · ' + Fishing.bait.name +
      (Fishing.bait.method==='float' && stock!==undefined ? ' ×'+stock : '')+(bottom?' · '+Fishing.sinkerGrams+' 克铅':'')+tow;
    let reading='';
    if (landed && catchFish) reading=Math.round(catchFish.length*100)+' 厘米 · '+this.weight(catchFish.weight);
    else if (Fishing.measuringCast) reading='蓄力 '+Math.round(Fishing.chargeProgress*100)+'%';
    else if (!ready && !result) {
      reading=Math.round(Fishing.distance)+' 米';
      if (retrieving || Fishing.troll) reading+=' · '+(Fishing.lureDepth<.05?'表层':'饵深 '+Fishing.lureDepth.toFixed(1)+' 米');
      if (display==='wait') {
        if (bottom) reading=deployedLineLabel(deployedLineSpan(Fishing.target,Fishing.sinkerY));
        reading+=' · 钩深 '+Fishing.hookDepth.toFixed(1)+' 米';
      }
    }
    if (rail) reading='距舷 '+Fishing.distance.toFixed(1)+' 米';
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
    const empty=ready && Fishing.outOfBait;
    // A rejected sounding is about the planned point, not a persistent cast failure.
    if (ready && Fishing.castError===soundingOnShore && Fishing.overWater(Fishing.castPoint())) Fishing.castError='';
    const castError=Fishing.castError===soundingOnShore?'测点在岸上。请把落点移到水面。':Fishing.castError;
    const message = taught ? '' : ready ? castError || (Fishing.pendingCast ?
      '等待抛竿，本次落点已锁定（设定 '+Number(Fishing.pendingCast.range.toFixed(1))+' 米）。' : Fishing.measuringCast ?
      '预计落点 '+Fishing.plannedRange.toFixed(1)+' 米 · 松手送竿' : empty?'这种饵已用尽。到港口补给，或在钓具里换饵、改用路亚。':FishingStation.aimHint()) : (display==='wait' || display==='retrieve') ? fishingWaterMessage() : Fishing.fightTensionHint || Fishing.message;
    byId('fish-message').textContent = S.clockSlowed ? message+' 帧率过低，动作暂时放慢。' : message;
    byId('fish-sound-row').hidden=!ready;
    byId('fish-sound').disabled=!!Fishing.pendingCast || Fishing.held;
    const sounded=ready && FishingLead.readingAt(Fishing.pendingCast?.point ?? Fishing.castPoint()), note=byId('fish-sound-note');
    note.hidden=!sounded;
    if (sounded) {
      const retained=sounded===FishingLead.retainedMark;
      note.textContent=(retained?'此前实测　':'附近测点，上次实测　')+FishingLead.describe(sounded)+(retained?'；上次未触底':'');
    }
    byId('fish-range-control').hidden = !ready;
    if (ready) {
      const range = byId('fish-range');
      range.max = Fishing.rod.range; range.value = Fishing.castRange;
      byId('fish-range-read').value = Fishing.castRange + ' 米';
    }
    byId('fish-aim').hidden=!((ready && !Fishing.trollSelected) || phase==='fight');
    byId('fish-kit').hidden = !ready; byId('fish-journal').hidden = !(ready || result);
    byId('fish-kit').disabled=byId('fish-journal').disabled=!!Fishing.pendingCast || (ready && Fishing.held);
    byId('fish-load').hidden = phase !== 'fight';
    const pump=byId('fish-pump');
    pump.hidden=phase!=='fight';
    if (phase === 'fight') {
      pump.textContent=Fishing.liftTarget>=.5?'落竿 ↓':'抬竿 ↑';
      byId('fish-left').setAttribute('aria-pressed',String(Fishing.sideTarget<-.5));
      byId('fish-right').setAttribute('aria-pressed',String(Fishing.sideTarget>.5));
      const load = Math.round(Fishing.tension * 100), gauge = byId('fish-load').querySelector('[role=meter]');
      const slack=Fishing.looseLine>0 && rail?.stage!=='scoop';
      byId('fish-line-slack').hidden=!slack;
      gauge.style.setProperty('--load', load + '%'); gauge.setAttribute('aria-valuenow', String(load));
      gauge.setAttribute('aria-valuetext',load+'%'+(slack?'，钓线已松':''));
      byId('fish-force').textContent = rail ? load+'%' : load+'% · 鱼力 '+Math.round(Fishing.stamina*100)+'%';
    }
    action.disabled = phase === 'cast' || !!Fishing.pendingCast || (empty && !Fishing.held);
    action.dataset.held = String(Fishing.held);
    if (phase==='fight') this.syncReelStatus(netBusy);
    action.querySelector('kbd').hidden=netBusy;
    if (taught) byId('fish-verb').textContent=Fishing.held?'松手扬竿':'扬竿';
    else if (phase==='sound') { byId('fish-verb').textContent=FishingLead.stage==='haul'?'收铅中':'收回测铅'; action.disabled=FishingLead.stage==='haul'; }
    else if (netBusy) byId('fish-verb').textContent=rail.stage==='scoop' ? (handling?'沿舷量鱼':'提网回舷') : (handling?'稳鱼中':'抄网中');
    else if (phase!=='fight') byId('fish-verb').textContent = landed && Fishing.alongside(catchFish) ? '放流' : verbs[display];
  }
};

export { FishGuide, FishingHUD, FishingLead, drawFishPlate };
