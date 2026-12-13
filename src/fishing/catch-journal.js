import { UI } from '../voyage/aboard.js';
import { Activity } from '../voyage/activity.js';
import { Boat } from '../vessels/boat-state.js';
import { byId, closeDeckTools, settle, toast } from '../ui/dom.js';
import { Globe } from '../world/geography.js';
import { angWrap, clamp, lerp, mix3, smooth } from '../core/math.js';
import { Waves } from '../world/waves.js';
import { MeshGeometry } from '../vessels/mesh-geometry.js';
import { Weather } from '../world/weather.js';
import { unfoldPaper } from '../audio/voyage-audio.js';
import { Chart } from '../navigation/chart.js';
import { shipClock } from '../input/helm.js';
import {
  fishBehaviour, fishBehaviourNotes, fishRetrieveHint, fishingBedAt, fishingBedNames, fishingConditions,
  fishingGrounds, fishingHours, fishingLayers, fishingPeriods, fishingRarities, fishingWeathers
} from './grounds-and-gear.js';
import { Fishing, specimenVisualSeed } from './angling.js';
import { FirstBiteLesson } from './first-bite-lesson.js';
import { FishingRodMotion, FishingVisual } from './tackle-renderer.js';
import { fishSkinRecipe } from './fish-appearance.js';
import { flatfishChartPixel, makeFlatfishPaperCoat } from './flatfish-paper-coat.js';
import { buildFlatfishSurface, landedFlatfishProfiles } from './landed-flatfish-visual.js';
import { WGSL } from '../shaders/wgsl/index.js';
import { buildRockfishSurface, landedRockfishProfiles, landedSnapperProfiles } from './landed-rockfish-visual.js';
import { buildTunaSurface, landedTunaProfiles } from './landed-tuna-visual.js';
import { buildTriggerSurface, landedTriggerProfiles } from './landed-trigger-visual.js';
import { buildLandedCoastalSilver, landedSilverProfiles } from './sand-whiting-visual.js';
import { buildRibbonSurface, landedRibbonProfiles } from './landed-ribbon-visual.js';
import { FishingSound, FishingStation, fishingSplash, toggleFishing } from './station-and-sound.js';
import { S } from '../voyage/state.js';
import { Ledger } from '../storage/ledger.js';
import { readLocal, removeLocal, voyageProgressPrefix, writeLocal } from '../storage/keys.js';

/* ---------- tackle, fishing controls and the catch journal ---------- */
// Project the selected specimen into paper and ink. Rockfish and flatfish
// use their authored landing surfaces. An unlocked author plate can also use the landed tuna or coastal profile.
// Browsing the book never allocates a sailing mesh or touches the live GPU.
// Paper version of catchBlotch in fishing-tackle.frag.wgsl.
const fishPlateOchre=[200,159,79];
let flatfishPaperCoat;
function fishPlateBlotch(z,y,cz,cy,rz,ry) {
  return 1-smooth(.72,1,Math.hypot((z-cz)/rz,(y-cy)/ry));
}

function drawFishPlate(canvas, fish, unlocked, visualSeed, pixels) {
  const rect=pixels || canvas.getBoundingClientRect(), dpr=pixels ? 1 : clamp(window.devicePixelRatio||1,1.5,2);
  const w=Math.round(rect.width*dpr), h=Math.round(rect.height*dpr);
  if (!w || !h) return;
  const flatfish=Object.hasOwn(landedFlatfishProfiles,fish.id);
  const tuna=unlocked&&landedTunaProfiles[fish.id]?.paper===true;
  const coastal=unlocked&&landedSilverProfiles[fish.id]?.paper===true;
  const snapper=unlocked&&landedSnapperProfiles[fish.id]?.paper===true;
  const trigger=unlocked&&landedTriggerProfiles[fish.id]?.paper===true;
  const ribbon=unlocked&&landedRibbonProfiles[fish.id]?.paper===true;
  const rockfish=Object.hasOwn(landedRockfishProfiles,fish.id);
  const key=[fish.id,unlocked,w,h,tuna || coastal || snapper || trigger || ribbon || (flatfish||rockfish)&&unlocked ? '' : visualSeed].join('/');
  if (canvas.dataset.plate===key) return;
  const mesh=flatfish ? buildFlatfishSurface(fish.id,true)
    : rockfish || snapper ? buildRockfishSurface(fish.id,!snapper)
    : tuna ? buildTunaSurface(fish.id,true)
    : trigger ? buildTriggerSurface(fish.id,false)
    : ribbon ? buildRibbonSurface(fish.id,false)
    : coastal ? buildLandedCoastalSilver(new MeshGeometry(),fish.id,false) : FishingVisual.buildFish(fish);
  const authored=rockfish||flatfish||tuna||coastal||snapper||trigger||ribbon;
  const pos=mesh.p;
  const index=mesh.index===undefined && mesh.indices instanceof Uint16Array
    && mesh.indices.length>0 && mesh.indices.length%3===0
    && mesh.indices.every(i=>i<pos.length/3) ? mesh.indices : mesh.index;
  const pattern=authored ? fishSkinRecipe.plain : FishingVisual.skinPattern(fish);
  const marking=authored ? FishingVisual.neutralMarking : FishingVisual.skinMarking(visualSeed);
  const sampleChart=flatfish&&unlocked
    ? (flatfishPaperCoat??=makeFlatfishPaperCoat(WGSL['fishing-tackle'].frag)) : null;
  const chartRGB=sampleChart ? [0,0,0] : null;
  const explicitBlotches=pattern===fishSkinRecipe.edgedFlankBlotch || pattern===fishSkinRecipe.goldenBackBlotches;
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
    const lane=mesh.m[i/3];
    // These faces need the light at the pixel, after sampling the author chart.
    if(flatfish && (lane===11 || lane===12)) tone[i]=light;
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
    const mat=mesh.m[i/3], chart=sampleChart && (mat===11 || mat===12);
    const col=mesh.c;
    const chartPixel=chart ? flatfishChartPixel(dx1,dy1,dx2,dy2,det,
      col[j]-col[i],col[k]-col[i],col[j+1]-col[i+1],col[k+1]-col[i+1]) : 0;
    for(let y=top;y<=bottom;y++) for(let x=left;x<=right;x++) {
      const u=((x+.5-ax)*dy2-(y+.5-ay)*dx2)/det, v=(dx1*(y+.5-ay)-dy1*(x+.5-ax))/det, a=1-u-v;
      if (Math.min(a,u,v)<-.00001) continue;
      const idx=y*w+x, out=4*idx, near=a*xyz[i+2]+u*xyz[j+2]+v*xyz[k+2];
      if (near<=depth[idx]) continue;
      depth[idx]=near;rgba[out+3]=255;
      if (!unlocked) continue;
      if(chart) {
        // Signed author X and pageU are not RGB. Interpolate them before sampling.
        sampleChart(a*col[i]+u*col[j]+v*col[k],a*col[i+1]+u*col[j+1]+v*col[k+1],
          a*col[i+2]+u*col[j+2]+v*col[k+2],chartPixel,mat,chartRGB);
        const light=a*tone[i]+u*tone[j]+v*tone[k];
        for(let c=0;c<3;c++) rgba[out+c]=Math.pow(Math.min(1,chartRGB[c]*light),1/2.2)*255;
        continue;
      }
      const bodyZ=a*pos[i+2]+u*pos[j+2]+v*pos[k+2], z=bodyZ+marking[0], fy=a*pos[i+1]+u*pos[j+1]+v*pos[k+1];
      let wash=1,ochre=0;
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
        if (pattern===fishSkinRecipe.edgedFlankBlotch) {
          const mark=fishPlateBlotch(bodyZ,fy,-.083,-.026,.060,.031);
          const border=fishPlateBlotch(bodyZ,fy,-.083,-.026,.079,.043);
          ochre=.34*border*(1-mark);
          wash*=Math.pow(1-.70*mark,1/2.2);
        } else if(pattern===fishSkinRecipe.goldenBackBlotches) {
          ochre=.56*Math.max(fishPlateBlotch(bodyZ,fy,.208,.122,.062,.031),
            fishPlateBlotch(bodyZ,fy,.015,.126,.067,.030),fishPlateBlotch(bodyZ,fy,-.164,.080,.057,.026));
        }
        // Tiny overlapping scale arcs follow the long axis of the side.
        const row=Math.floor(fy*77), lx=z*88+(row%2)*.5, ly=fy*77-row;
        const arc=Math.abs(Math.hypot(lx-Math.floor(lx)-.5,(ly-.28)*.82)-.50);
        wash*=1+.11*flank*(1-smooth(.01,.13,arc))*smooth(145,390,scale);
      }
      if ((mat===1 || mat===8) && marking[3]>0 && pattern!==fishSkinRecipe.ribbonSilver && !explicitBlotches) {
        const qx=(bodyZ-marking[1])/marking[3];
        if (qx>=-1 && qx<2.2) {
          const height=pattern===9?a*pos[i]+u*pos[j]+v*pos[k]:fy;
          const qy=(height-marking[2])/(.22*marking[3])+qx*(.35+marking[0]*21);
          const flecks=Math.max(1-smooth(.40,1,qx*qx+qy*qy),.76*(1-smooth(.08,.64,(qx-1.36)**2+(qy-.75)**2)));
          wash*=Math.pow(1-.43*flecks*(pattern===9?smooth(0,.02,fy):1),1/2.2);
        }
      }
      for(let c=0;c<3;c++) {
        const pigment=(a*tone[i+c]+u*tone[j+c]+v*tone[k+c])*wash;
        rgba[out+c]=ochre?lerp(pigment,fishPlateOchre[c],ochre):pigment;
      }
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

// The catalogue reads the same species, bite windows and catch records as the rod.
const FishGuide = {
  selected:null, target:null, targetGround:'', targetWeight:0, targetKey:voyageProgressPrefix()+'fishing-target',
  init() {
    const waters=byId('fish-waters'), rarity=byId('fish-rarity'), list=byId('fish-records');
    if (!this.compactFolio) {
      this.compactFolio=matchMedia('(max-width:680px)');
      const revealIndex=()=>{
        if (!this.compactFolio.matches && this.deferIndex && byId('fish-book').open && !byId('fish-folio').hidden) this.fill(true);
      };
      if (this.compactFolio.addEventListener) this.compactFolio.addEventListener('change',revealIndex);
      else this.compactFolio.addListener(revealIndex);
    }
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
      if (this.deferIndex) this.fill(true);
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
      Fishing.baitId=choice.bait.id; Fishing.castError='';
      FishingHUD.closeBook(); FishingHUD.update(0);
    };
    byId('fish-mark-ground').onclick=()=>{
      const place=this.markFor(this.pageGround(this.selected));
      if (!place || !['off','ready'].includes(Activity.fishing) || Fishing.pendingCast) return;
      byId('fish-book').close();
      if (Activity.fishing==='ready') toggleFishing();
      UI.locateOnChart(place);
    };
    this.readTarget();
    addEventListener('ledgerchange',()=>{
      if (Activity.fishing!=='off' || byId('fish-book').open) Fishing.readLog();
      if (byId('fish-book').open && !byId('fish-folio').hidden) this.fill();
    });
    addEventListener('fish-record-discarded',event=>{
      if (!byId('fish-book').open || byId('fish-folio').hidden) return;
      if (this.selected?.id===event.detail.id) {
        const select=byId('fish-specimen'), record=Fishing.records[this.selected.id];
        if (this.specimen===event.detail.note) select.value='';
        else {
          // A surviving specimen can become the record's latest/first/heaviest alias.
          const key=['latest','first','heaviest'].find(key=>record?.[key] && record[key]===this.specimen);
          if (key) select.value=key;
        }
      }
      this.fill();
    });
    window.addEventListener('storage',e=>{
      if (e.key!==null && e.key!==this.targetKey && !e.key.startsWith(Fishing.logPrefix)) return;
      if (e.key!==this.targetKey) Fishing.readLog();
      if (e.key===null || e.key===this.targetKey) this.readTarget();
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
    this.deferIndex=!!featured && this.compactFolio.matches;
    this.fill(true);
    if (featured) {
      if (!this.deferIndex) byId('fish-records').querySelector('[aria-pressed=true]')?.scrollIntoView({block:'nearest'});
      byId('fish-name').focus({preventScroll:true});
    }
  },
  fill(resetScroll=false) {
    byId('fish-guide-progress').textContent='已收录 '+Object.keys(Fishing.records).length+' / '+Fishing.species.length+' 种';
    if (this.deferIndex && this.compactFolio.matches && byId('fish-folio').dataset.page==='detail') {
      this.detail(); return;
    }
    const revealing=this.deferIndex;
    this.deferIndex=false;
    const now=byId('fish-open-now').checked, waters=byId('fish-waters'), rarity=byId('fish-rarity').value;
    const status=byId('fish-collection-status').value, query=byId('fish-search').value.trim();
    const here=Fishing.location().id, conditions=fishingConditions();
    const point=Activity.fishing==='ready'?Fishing.castPoint():Fishing.target || {x:Weather.absX(),z:Weather.absZ()};
    const bed=Fishing.method==='bottom' ? fishingBedAt(point) : null;
    const bedKind=bed && (Fishing.canReachBed(point,bed)?bed.kind:'deep');
    const openAt=(f,g)=>Fishing.biteWeight(f,g,conditions,null,0,0,'',undefined,undefined,bedKind)>0;
    waters.disabled=now;
    if (now) waters.value=here;
    const ground=waters.value;
    const empty=Fishing.outOfBait || (now && Activity.fishing==='ready' && !Fishing.overWater(point));
    const kept=Fishing.species.filter(f=>{
      const found=!!Fishing.records[f.id];
      return (!ground || f.grounds[ground]) && (!rarity || f.rarity===rarity) && f.name.includes(query) &&
        (!status || (status==='caught')===found) && (!now || (!empty && openAt(f,ground)));
    });
    const caught=kept.filter(f=>Fishing.records[f.id]), missing=kept.filter(f=>!Fishing.records[f.id]);
    const fish=kept.includes(this.selected) ? this.selected :
      (caught[0] || missing.find(f=>f.grounds[here] && openAt(f,here)) || missing[0]);
    byId('fish-tally').textContent=ground || rarity || status || query ? '已获 '+caught.length+' / '+kept.length : '';
    byId('fish-empty').hidden=kept.length>0;
    const list=byId('fish-records'), focused=list.contains(document.activeElement), prevTop=list.scrollTop;
    const entries=[...caught,...missing], countLabel=f=>Fishing.records[f.id]?'已钓 '+Fishing.records[f.id].count+' 尾':'待发现';
    // A previously built directory may still match after a narrow detail view.
    const reuse=revealing && entries.length===list.children.length && entries.every((f,i)=>{
      const row=list.children[i];
      return row.dataset.species===f.id && row.firstElementChild.lastElementChild.textContent===countLabel(f);
    });
    if (reuse) {
      const previous=list.querySelector('[aria-pressed=true]');
      const next=fish ? list.querySelector('[data-species="'+fish.id+'"] button') : null;
      if (previous!==next) {
        previous?.setAttribute('aria-pressed','false');
        next?.setAttribute('aria-pressed','true');
      }
    } else {
      const rows=document.createDocumentFragment();
      for (const f of entries) {
        const record=Fishing.records[f.id], row=document.createElement('li'), btn=document.createElement('button');
        row.dataset.species=f.id; row.dataset.rarity=f.rarity; if(record) row.className='fish-caught';
        btn.type='button'; btn.className='fish-leaf'; btn.setAttribute('aria-pressed',String(f===fish));
        const grade=document.createElement('span'), count=document.createElement('small');
        grade.className='fish-rarity-name'; grade.textContent=fishingRarities[f.rarity];
        count.textContent=countLabel(f);
        btn.append(f.name,grade,count); row.append(btn); rows.append(row);
      }
      list.replaceChildren(rows);
    }
    list.scrollTop=resetScroll?0:prevTop;
    if (focused) list.querySelector('[aria-pressed=true]')?.focus({preventScroll:true});
    if (!fish) byId('fish-folio').dataset.page='list';
    this.selected=fish; this.detail();
  },
  showSpecies(fish) {
    for (const btn of byId('fish-records').querySelectorAll('[aria-pressed=true]')) btn.setAttribute('aria-pressed','false');
    byId('fish-records').querySelector('[data-species="'+fish.id+'"] button').setAttribute('aria-pressed','true');
    const detail=byId('fish-detail');
    byId('fish-folio').dataset.page='detail'; this.selected=fish; this.detail(); detail.scrollTop=0;
    if (matchMedia('(max-width:680px)').matches) byId('fish-name').focus({preventScroll:true});
  },
  currentSpecimen(species) {
    const fish=Activity.fishing==='landed' ? Fishing.catchFish : null;
    return fish?.species===species ? fish : null;
  },
  paint() {
    const plate=byId('fish-plate');
    if (this.selected && plate.clientWidth && byId('fish-book').open && !byId('fish-folio').hidden) {
      const known=!!Fishing.records[this.selected.id] || !!this.currentSpecimen(this.selected);
      drawFishPlate(plate,this.selected,known,specimenVisualSeed(this.specimen));
    }
  },
  chooseSpecimen(record) {
    const choices=[];
    for (const [key,label] of [['latest','最近一尾'],['first','首获'],['heaviest','最重一尾']]) {
      const note=record?.[key];
      if (!note) continue;
      const same=choices.find(c=>c.note.at===note.at && c.note.length===note.length &&
        c.note.weight===note.weight && specimenVisualSeed(c.note)===specimenVisualSeed(note));
      if (same) same.label+=' · '+label;
      else choices.push({key,label,note});
    }
    let preferred=choices.find(c=>c.note===(record?.latest || record?.heaviest || record?.first));
    const landed=this.currentSpecimen(this.selected);
    if (landed) {
      const seed=specimenVisualSeed(landed);
      const saved=choices.find(c=>specimenVisualSeed(c.note)===seed && c.note.weight===landed.weight &&
        c.note.length===landed.length && c.note.ground===landed.bite.ground && c.note.hour===landed.bite.hour);
      preferred=saved || {key:'current',label:'本次鱼获',note:{...landed.bite,length:landed.length,weight:landed.weight,visualSeed:seed}};
      if (saved) {
        saved.key='current';
        saved.label='本次鱼获 · '+saved.label;
      } else choices.unshift(preferred);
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
    const options=fish.food.map(id=>Fishing.baits.find(b=>b.id===id));
    const stocked=b=>b.method==='lure' || Ledger.state?.fishMarket.bait[b.id]>0;
    return options.find(b=>b===Fishing.bait && stocked(b)) || options.find(b=>Fishing.baitFits(b,Fishing.method) && stocked(b)) || options.find(stocked);
  },
  preparation(fish) {
    if (!fish || Activity.fishing!=='ready' || Fishing.pendingCast) return null;
    const bait=this.suggestBait(fish);
    if (!bait) return null;
    if (bait!==Fishing.bait) {
      const method=Fishing.baitFits(bait,Fishing.method)?Fishing.method:bait.method;
      return {bait,method,label:'换用'+bait.name};
    }
    if (fish.substrate && Fishing.method!=='bottom') {
      const natural=Fishing.baitFits(bait,'bottom') ? bait : Fishing.baits.find(b=>fish.food.includes(b.id) &&
        Fishing.baitFits(b,'bottom') && Ledger.state?.fishMarket.bait[b.id]>0);
      if (natural) return {bait:natural,method:'bottom',label:'用'+natural.name+'沉底钓'};
    }
    return null;
  },
  primaryGround(fish) {
    return Object.entries(fish.grounds).reduce((best,g)=>g[1]>best[1] ? g : best)[0];
  },
  pageGround(fish) {
    const filter=byId('fish-waters').value, here=Fishing.location().id;
    if (fish.grounds[filter]) return filter;
    if (Activity.fishing==='landed' && fish===Fishing.catchFish.species) return Fishing.catchFish.bite.ground;
    if (fish===this.target && this.targetGround) return this.targetGround;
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
      response,Number.isFinite(n.tow) && n.tow>=1 ? '鱼拖船走了 '+n.tow+' 米' : ''].filter(Boolean);
    const method={float:'浮漂',lure:'路亚',bottom:'沉底钓'}[n.method];
    const sinker=n.method==='bottom' && Number.isFinite(n.sinkerGrams)?'、'+n.sinkerGrams+' 克铅坠':'';
    const bed=n.method==='bottom' && ['rock','sand','silt'].includes(n.bedKind)?'，'+fishingBedNames[n.bedKind]:'';
    return fishingGrounds[n.ground].name+'，船钟 '+shipClock(n.hour)+'，'+fishingWeathers[n.weather]+'。'+
      method+'，'+Fishing.rods.find(rod=>rod.id===n.rod).name+'配'+Fishing.baits.find(b=>b.id===n.bait).name+sinker+bed+
      (Number.isFinite(n.depth)?'，咬钩水深 '+n.depth.toFixed(1)+' 米':'')+'，'+Math.round(n.length*100)+' 厘米、'+FishingHUD.weight(n.weight)+'。'+
      (actions.length ? actions.join('。')+'。' : '');
  },
  detail() {
    const f=this.selected, el=byId('fish-detail');
    el.hidden=!f; if (!f) return;
    const r=Fishing.records[f.id], found=!!r, home=this.pageGround(f), filter=byId('fish-waters').value;
    const pinned=this.target===f && (!filter || this.targetGround===filter);
    el.dataset.unlocked=String(found);
    const preview=!found && this.currentSpecimen(f);
    byId('fish-name').textContent=f.name; byId('fish-seal').textContent=found?'已入册':preview?'本次鱼获':'待发现';
    byId('fish-plate').setAttribute('aria-label',f.name+(found || preview?'的彩色标本图':'的待发现轮廓'));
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
      note.textContent=r.first?'首获笔记　'+this.specimenNote(r.first):'旧航程已有钓获，首获时的钓况未记载。';
    } else {
      add('渔人线索',f.habitat+'。');
      const when=fishingPeriods[f.periods[0]], sky=fishingWeathers[f.weather[0]], bait=baits[0];
      add('试钓一竿',sky+'的'+when+'，'+(bait.method==='lure'?'抛':'挂')+bait.name+'试试。');
      note.textContent=preview?'鱼获尚未入册。':'把鱼遛到船边，便能为这一页补上色彩和首获笔记。';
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
    facts.replaceChildren(rows);
    const track=byId('fish-track'); track.textContent=pinned?'取消追钓':this.bestFor(f,filter)?'挑战最重纪录':'追第一尾'; track.setAttribute('aria-pressed',String(pinned));
    byId('fish-repeat').hidden=!pinned || !this.goalMet;
    const choice=this.preparation(f), prepare=byId('fish-prepare');
    prepare.hidden=!choice; if (choice) prepare.textContent=choice.label;
    const mark=byId('fish-mark-ground'), destination=this.markFor(home);
    mark.hidden=!['off','ready'].includes(Activity.fishing) || !!Fishing.pendingCast || Fishing.location().id===home;
    if (!mark.hidden) mark.textContent=(Activity.fishing==='ready'?'收竿标记':'海图标记')+destination.name;
    this.paint();
  },
  targetHint(fish,here,c) {
    if (!fish.grounds[here] || (this.targetGround && this.targetGround!==here)) {
      const ground=this.targetGround || this.primaryGround(fish), spot=fishingGrounds[ground];
      return '去'+(spot.berth ? this.markFor(ground).name+'附近的' : '')+spot.name+'找它';
    }
    if (Activity.fishing==='ready' && !Fishing.overWater(Fishing.castPoint())) return '落点在岸礁上，移开竿尖';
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
    if (Fishing.method==='bottom') {
      if (!fish.substrate) return '这条鱼在水层里截食，可改用浮漂或路亚';
      let bed;
      if (Activity.fishing==='ready') {
        const point=Fishing.castPoint();
        bed=FishingLead.readingAt(point);
        if (!bed) return '先探预计落点，留意'+fishingBedNames[fish.substrate];
        const reach=Fishing.bottomReach(point);
        if (bed.kind==='deep') {
          const last='上回'+FishingLead.describe(bed);
          return reach>bed.depth+.25 ? last+'，这次余线更长，可以重新探底' : last+'，试试浅坡或换一支线更长的竿';
        }
        if (!Fishing.canReachBed(point,bed,reach)) return '测过的海床有 '+bed.depth.toFixed(1)+' 米深，这支竿的余线够不到底';
      } else {
        if (Fishing.bottomState==='short') return '余线已尽，收回换个浅钓位';
        if (Fishing.bottomState==='sinking') return '铅坠还在下沉，等线停下来';
        bed=fishingBedAt(Fishing.target);
      }
      return bed.kind===fish.substrate?'鱼口已开，钩饵落稳后看竿尖吃重':
        '这里是'+fishingBedNames[bed.kind]+'，它更常在'+fishingBedNames[fish.substrate]+'找食';
    }
    return '鱼口已开，'+(Fishing.school?.predator===fish?'试投饵鱼群外缘':Fishing.school?.species===fish?'前方就是它的鱼群':'试投'+fish.habitat);
  },
  updateNote(phase,here,conditions) {
    const d=Fishing.discovery, line=byId('fish-target-note');
    let text='';
    if (phase==='landed' && d) {
      const target=d.pursuit && this.target===Fishing.catchFish.species && this.goalMet;
      text=[target?'追钓成功':'',d.isNew?'首次钓获 · 已解锁图鉴':d.lengthRecord || d.weightRecord?
        '个人新纪录 · '+[d.lengthRecord?'最长':'',d.weightRecord?'最重':''].filter(Boolean).join('、'):''].filter(Boolean).join('　');
    } else if (this.target && ['ready','wait','retrieve'].includes(phase)) {
      text=this.goalMet ? this.target.name+' · 追钓目标已达成，可在图鉴挑战新纪录' :
        '追钓'+this.target.name+(this.targetWeight?' · 超过 '+FishingHUD.weight(this.targetWeight):'')+' · '+this.targetHint(this.target,here,conditions);
    }
    line.hidden=!text; if (line.textContent!==text) line.textContent=text;
  }
};

// The sounding lead can be recovered and cast again. Bearings are worked out
// afresh from the rail, so a saved sounding denotes a place, not an aim angle.
const FishingLead={
  stage:null, marks:[], depth:0, elapsed:0,
  get progress() { return clamp(this.elapsed/this.duration,0,1); },
  get winding() {
    // Match the eased haul path: the handle gathers speed and slows as the lead reaches the tip.
    const t=this.progress; return 7*t*(1-t);
  },
  readingAt(point) {
    return this.marks.find(m=>Math.hypot(Globe.dx(m.x-point.x),m.z-point.z)<1.5);
  },
  describe(m) {
    return m.kind==='deep'?'放线 '+m.depth.toFixed(1)+' 米仍未触底':m.depth.toFixed(1)+' 米 · '+fishingBedNames[m.kind];
  },
  beginStage(stage,duration) { this.stage=stage; this.elapsed=0; this.duration=duration; },
  start() {
    const f=Fishing;
    if (f.phase!=='ready' || f.pendingCast || f.held) return;
    const mark=f.castPoint();
    if (!f.overWater(mark)) { f.castError='测点在岸上。请把落点移到水面。'; FishingHUD.update(0); return; }
    this.mark=mark; this.depth=0; this.measured=false; this.bedY=null;
    f.castError=''; f.angle=FishingStation.bearing; f.target={...mark}; f.distance=f.plannedRange;
    this.beginStage('cast',.84);
    f.transition('sound','测铅出手。'); FishingHUD.update(0);
    byId('fish-action').focus({preventScroll:true});
  },
  tipPoint(arm) {
    const p=FishingRodMotion.hanging(arm), t=this.progress;
    const x=this.mark.x-Waves.originX,z=this.mark.z-Waves.originZ;
    const wet=[x,this.bedY ?? Waves.height(x,z)-this.depth,z];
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
      fishingSplash(this.mark.x,this.mark.z,.34);
      this.beginStage('drop',Fishing.lineCapacity/3.6);
      Fishing.message='放线探底，留意绳上米记。';
    } else if (this.stage==='drop') {
      const bed=fishingBedAt(this.mark), reach=Fishing.bottomReach(this.mark);
      this.depth=Math.min(this.depth+dt*3.6,bed.depth,reach);
      if (this.depth<Math.min(bed.depth,reach)) return;
      const sounded={...this.mark,depth:this.depth,kind:Fishing.canReachBed(this.mark,bed,reach)?bed.kind:'deep'};
      const old=this.readingAt(sounded);
      if (old) this.marks.splice(this.marks.indexOf(old),1);
      this.marks.unshift(sounded); if (this.marks.length>8) this.marks.pop();
      this.measured=true;
      if (sounded.kind!=='deep') {
        this.bedY=Waves.height(sounded.x-Waves.originX,sounded.z-Waves.originZ)-sounded.depth;
        FishingSound.play('lead-seat');
      }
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
    if (Math.abs(aim)>1.08) return null;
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

function fishingWaterMessage() {
  if (Fishing.method==='bottom' && Fishing.bottomState==='short') return '线已放尽，收回换钓位。';
  if (Fishing.method==='bottom' && Fishing.bottomState==='sinking') return '铅坠仍在下沉。';
  if (Fishing.waterGearHint) return Fishing.waterGearHint;
  if (Fishing.currentFeed?.pool.length===0) return '眼下没有鱼吃这种饵。可收竿换饵，或等鱼情转变。';
  return Fishing.method==='float' ? '留意浮漂。' : Fishing.method==='bottom' ? '留意竿尖。' : '留意钓线与竿尖。';
}

const FishingHUD = {
  phase: 'off', timer: 0, pointer: null, releaseTap:null, sideKeys:new Set(),
  get canAdjustReelSpeed() { return fishingDisplayPhase(Activity.fishing)==='retrieve'; },
  sideKey(code,down) {
    if (down) this.sideKeys.add(code); else this.sideKeys.delete(code);
    Fishing.sideTarget=Number(this.sideKeys.has('KeyD'))-Number(this.sideKeys.has('KeyA'));
  },
  init() {
    const action = byId('fish-action'), book = byId('fish-book');
    FishGuide.init();
    FirstBiteLesson.init(toggleFishing);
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
      else if (book.open && byId('fish-open-now').checked) FishGuide.fill();
      else if (book.open) FishGuide.detail();
      this.update(0);
    });
    byId('fish-speed').onclick = () => {
      Fishing.reelGear=(Fishing.reelGear+1)%3; action.focus({preventScroll:true}); this.update(0);
    };
    byId('fish-twitch').onclick = () => { Fishing.twitch(); action.focus({preventScroll:true}); this.update(0); };
    byId('fish-view').onclick = () => { FishingStation.toggleView(); action.focus(); };
    const pump=byId('fish-pump');
    const land=byId('fish-land');
    const useLandingGear=()=>{
      Fishing.tryLand(); this.update(0); action.focus({preventScroll:true});
    };
    land.onclick=useLandingGear;
    // A second thumb can dip the net while the first keeps hold of the reel.
    land.onpointerdown=e=>{
      if (e.pointerType==='touch' && !e.isPrimary) { e.preventDefault(); useLandingGear(); }
    };
    const changeLift=()=>{
      if (Activity.fishing!=='fight') return;
      Fishing.liftTarget=Fishing.liftTarget>=.5?0:1; this.update(0); action.focus({preventScroll:true});
    };
    // Browsers synthesize a click from the primary finger only. Let a second
    // thumb change rod angle while the first keeps turning the reel.
    pump.onclick=changeLift;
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
    const outsideTap=(e,tap)=>Math.hypot(e.clientX-tap.x,e.clientY-tap.y)>10;
    action.onpointerdown = e => {
      if (e.button!==0 || this.pointer!==null || Fishing.held) return;
      const secondary=e.pointerType==='touch' && !e.isPrimary;
      const releaseTap=secondary && Activity.fishing==='landed' && Fishing.alongside(Fishing.catchFish);
      if (!e.isPrimary && !(secondary && (Activity.fishing==='fight' || releaseTap))) return;
      e.preventDefault(); action.focus(); action.setPointerCapture(e.pointerId);
      this.pointer = e.pointerId;
      if (releaseTap) this.releaseTap={fish:Fishing.catchFish,x:e.clientX,y:e.clientY};
      else Fishing.actionDown();
      this.update(0);
    };
    action.onpointermove = e => {
      if (e.pointerId===this.pointer && this.releaseTap && outsideTap(e,this.releaseTap)) this.releaseTap=null;
    };
    action.onlostpointercapture = action.onpointercancel = action.onpointerup = e => {
      if (e.pointerId!==this.pointer) return;
      const tap=this.releaseTap, up=e.type==='pointerup';
      if (tap && up && !outsideTap(e,tap) && Activity.fishing==='landed' &&
          Fishing.catchFish===tap.fish && action.contains(document.elementFromPoint(e.clientX,e.clientY))) Fishing.actionDown();
      this.release(up);
    };
    // Keyboard Enter and assistive technology can activate without a pointer.
    action.onkeydown = e => {
      if (e.key==='Enter' && e.repeat && ['landed','lost','ready'].includes(Activity.fishing)) e.preventDefault();
    };
    action.onclick = e => {
      if (e.detail !== 0 || Fishing.held) return;
      Fishing.actionDown(); Fishing.actionUp(true); this.update(0);
    };
    byId('fish-float-depth').onchange = e => { Fishing.floatSetting=Number(e.target.value); };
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
    for (const method of ['float','lure','bottom']) byId('fish-method-' + method).onclick = () => {
      Fishing.castError=''; Fishing.setMethod(method); this.fillKit(); this.update(0);
    };
    byId('fish-rod').onchange = e => {
      Fishing.rodId = e.target.value; this.fillKit(); this.update(0);
    };
    byId('fish-bait').onchange = e => {
      Fishing.castError=''; Fishing.baitId = e.target.value; this.fillKit(); this.update(0);
    };
  },
  release(playerRelease=false) {
    if (this.pointer === null) return;
    this.pointer = this.releaseTap = null; Fishing.actionUp(playerRelease); this.update(0);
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
    if (tackle) this.fillKit();
    else FishGuide.open();
    this.updateConditions();
    if (tackle) FishingSound.play('kit');
    else unfoldPaper(false,'folio');
  },
  fillKit() {
    const select = (id, list, selected) => {
      const el = byId(id);
      el.replaceChildren(...list.map(item => new Option(item.name, item.id)));
      el.value = selected;
    };
    for (const method of ['float','lure','bottom']) {
      byId('fish-method-' + method).setAttribute('aria-pressed', String(Fishing.method === method));
    }
    select('fish-rod', Fishing.rods.filter(rod=>!rod.price || Ledger.state?.fishMarket.rods.includes(rod.id)), Fishing.rodId);
    select('fish-bait', Fishing.baits.filter(bait => Fishing.baitFits(bait,Fishing.method)), Fishing.baitId);
    byId('fish-float-fitting').hidden=Fishing.method!=='float';
    byId('fish-float-depth').value=String(Fishing.floatSetting);
    byId('fish-line-assist').value=Fishing.lineAssist?'on':'off';
    byId('fish-bottom-fitting').hidden=Fishing.method!=='bottom';
    byId('fish-sinker').value=String(Fishing.sinkerGrams);
    byId('fish-rod-note').textContent = Fishing.rod.note;
    const bait = Fishing.bait;
    byId('fish-bait-note').textContent = (bait.method==='float' ? '随船 '+(Ledger.state?.fishMarket.bait[bait.id]??'…')+' 份，每抛用一份。' : '可重复使用。')+bait.note;
    const water = Fishing.location();
    byId('fish-water-note').textContent = water.hint;
    FishingLead.fillMarks();
  },
  updateConditions() {
    const conditions=fishingConditions(), {period, weather}=conditions;
    const sea = Fishing.location(), summary = sea.name + ' · ' + fishingPeriods[period] + ' · ' + fishingWeathers[weather];
    const display = fishingDisplayPhase(Activity.fishing);
    FishGuide.updateNote(display,sea.id,conditions);
    const reading = display === 'landed' ? sea.name + ' · ' + fishingRarities[Fishing.catchFish.species.rarity] + '鱼获' :
      ['ready','cast','wait','retrieve'].includes(display) ? summary : sea.name;
    const water = byId('fish-water');
    if (water.textContent !== reading) water.textContent = reading;
    if (!byId('fish-book').open) return;
    const kit = byId('fish-water-title');
    if (!byId('fish-fitting').hidden && kit.textContent !== summary) kit.textContent = summary;
    if (!byId('fish-folio').hidden) {
      const aiming=Activity.fishing==='ready', dry=aiming && !Fishing.overWater(Fishing.castPoint());
      const here=byId('fish-folio-now'), line=(aiming?'预计落点　':'所在钓位　')+summary+' · '+(dry?'岸礁':Fishing.bait.name);
      if (here.textContent !== line) {
        here.textContent = line;
        if (byId('fish-open-now').checked) FishGuide.fill();
      }
    }
  },
  weight(kg) { return kg < 1 ? Math.round(kg * 1000) + ' 克' : +kg.toFixed(2) + ' 千克'; },
  update(dt) {
    const phase = Activity.fishing, changed = this.phase !== phase, display = fishingDisplayPhase(phase);
    if (!changed && phase === 'off') {
      if (byId('fish-book').open && (this.timer-=dt)<=0) { this.timer=.5; this.updateConditions(); }
      return;
    }
    const action = byId('fish-action'), panel = byId('fishing-hud');
    if (changed) {
      const active = phase !== 'off', previous = this.phase;
      this.phase = phase; panel.dataset.phase = display; panel.hidden = !active;
      if (active) closeDeckTools();
      if (phase!=='fight') this.sideKeys.clear();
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
      byId('hud').classList.toggle('fishing-active', active);
      const nav = byId('fish-open');
      nav.setAttribute('aria-pressed', String(active)); nav.title = active ? '收竿返航（F）' : '船钓（F）';
      nav.querySelector('.fish-nav-label').textContent = active ? '收竿返航' : '钓鱼';
      if (phase === 'ready') FishingStation.fightView = null;
      byId('fish-view').hidden = !FishingStation.heavyFight;
      FirstBiteLesson.phaseChanged(phase);
      if (!active) {
        if (byId('fish-book').open) byId('fish-book').close();
        this.release(); return;
      }
      if (previous === 'off') action.focus({preventScroll:true});
    }
    this.timer -= dt;
    if (!changed && dt > 0 && this.timer > 0) return;
    this.timer = .1;
    this.updateConditions();
    const ready = phase === 'ready', landed = phase === 'landed', result = landed || phase === 'lost';
    const bottom=Fishing.method==='bottom';
    const waiting=bottom?{sinking:'铅坠下沉',holding:'定底候口',rolling:'铅坠走底',short:'余线已尽'}[Fishing.bottomState]:'候漂';
    const titles = {ready: bottom?'沉底钓':Fishing.method==='float'?'浮漂垂钓':'路亚抛投', cast:'抛竿入水', wait:waiting, retrieve:'引鱼追饵', fight:'遛鱼', lost:'空钩'};
    const verbs = {ready:Fishing.held ? '松手抛竿' : '抛竿 · 可按住蓄力', cast:'出线中', wait:bottom && Fishing.bottomState==='short'?'收回换钓位':'提竿', retrieve:'按住收饵', fight:'按住收线', landed:'再钓一竿', lost:'重新备竿'};
    const catchFish = Fishing.catchFish;
    const heavy = FishingStation.heavyFight;
    const title = landed && catchFish ? catchFish.species.name : heavy
      ? (Fishing.fightClass === 'giant' ? '巨物拖舟' : '大鱼走水') : titles[display];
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
    const rail=phase==='fight' && Fishing.rail, land=byId('fish-land');
    land.hidden=!rail;
    if (rail) {
      const handling=Fishing.alongside(catchFish);
      land.querySelector('span').textContent=handling?'稳鱼':'抄网';
      land.title=handling?'在水中扶稳鱼身（N）':'把网口送到鱼头前（N）';
      land.dataset.open=String(Fishing.canLand);
      land.disabled=Number.isFinite(rail.netAge) || rail.stage==='scoop';
    }
    const stageTitle=phase==='sound'?'测铅探底':rail?'近舷搏鱼':title;
    const stage=byId('fish-stage');
    if (stage.textContent!==stageTitle) { stage.textContent=stageTitle; settle(stage); }
    const retrieving=this.canAdjustReelSpeed, speedButton=byId('fish-speed'), twitch=byId('fish-twitch');
    speedButton.hidden=!retrieving; twitch.hidden=!Fishing.canTwitch;
    if (retrieving) speedButton.textContent='轮速 · '+['慢','中','快'][Fishing.reelGear];
    const stock=Ledger.state?.fishMarket.bait[Fishing.baitId];
    byId('fish-rig').textContent = Fishing.rod.name + ' · ' + Fishing.bait.name +
      (Fishing.bait.method==='float' && stock!==undefined ? ' ×'+stock : '')+(bottom?' · '+Fishing.sinkerGrams+' 克铅':'');
    let reading='';
    if (landed && catchFish) reading=Math.round(catchFish.length*100)+' 厘米 · '+this.weight(catchFish.weight);
    else if (Fishing.measuringCast) reading='蓄力 '+Math.round(Fishing.chargeProgress*100)+'%';
    else if (!ready && !result) {
      reading=Math.round(Fishing.distance)+' 米';
      if (retrieving) reading+=' · '+(Fishing.lureDepth<.05?'表层':'饵深 '+Fishing.lureDepth.toFixed(1)+' 米');
      if (display==='wait') reading+=' · 钩深 '+Fishing.hookDepth.toFixed(1)+' 米';
    }
    if (rail) reading='距舷 '+Fishing.distance.toFixed(1)+' 米';
    if (heavy) {
      if (!rail) reading='在外 '+Fishing.lineOut.toFixed(1)+' 米';
      if (Fishing.payoutRate>.16) reading+=' · 泄力出线 '+Fishing.payoutRate.toFixed(1)+' 米/秒';
      else if (Fishing.windRate>.16) reading+=' · 收线 '+Fishing.windRate.toFixed(1)+' 米/秒';
    }
    if (phase==='sound') reading='放线 '+FishingLead.depth.toFixed(1)+' 米';
    byId('fish-reading').textContent=reading;
    const empty=ready && Fishing.outOfBait;
    const message = ready ? Fishing.castError || (Fishing.measuringCast ?
      '预计落点 '+Fishing.plannedRange.toFixed(1)+' 米 · 松手送竿' : empty?'这种饵已用尽。到港口补给，或在钓具里换饵、改用路亚。':FishingStation.aimHint()) : (display==='wait' || retrieving) ? fishingWaterMessage() : Fishing.message;
    byId('fish-message').textContent = S.clockSlowed ? message+' 帧率过低，动作暂时放慢。' : message;
    byId('fish-sound-row').hidden=!ready;
    byId('fish-sound').disabled=!!Fishing.pendingCast || Fishing.held;
    const sounded=ready && FishingLead.readingAt(Fishing.castPoint()), note=byId('fish-sound-note');
    note.hidden=!sounded;
    if (sounded) note.textContent='此处实测　'+FishingLead.describe(sounded);
    byId('fish-range-control').hidden = !ready;
    if (ready) {
      const range = byId('fish-range');
      range.max = Fishing.rod.range; range.value = Fishing.castRange;
      byId('fish-range-read').value = Fishing.castRange + ' 米';
    }
    byId('fish-aim').hidden=!(ready || phase==='fight');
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
      gauge.style.setProperty('--load', load + '%'); gauge.setAttribute('aria-valuenow', String(load));
      byId('fish-force').textContent = rail ? load+'%' : load+'% · 鱼力 '+Math.round(Fishing.stamina*100)+'%';
    }
    action.disabled = phase === 'cast' || !!Fishing.pendingCast || (empty && !Fishing.held);
    action.dataset.held = String(Fishing.held);
    if (phase==='sound') { byId('fish-verb').textContent=FishingLead.stage==='haul'?'收铅中':'收回测铅'; action.disabled=FishingLead.stage==='haul'; }
    else if (phase==='fight' && Fishing.assistSlipping) byId('fish-verb').textContent='辅助卸力中';
    else if (phase==='fight' && Fishing.lineAssist && Fishing.held && Fishing.windRate>0) byId('fish-verb').textContent='收线中';
    else byId('fish-verb').textContent = landed && Fishing.alongside(catchFish) ? '放流' : verbs[display];
  }
};

export { FishGuide, FishingHUD, FishingLead, drawFishPlate };
