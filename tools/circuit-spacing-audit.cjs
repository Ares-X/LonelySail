#!/usr/bin/env node
/*
Temporary native QA helper for #732 (Agent: Dots / GPT-6.3 Astra Ultra).
Use only a trusted, reviewed commit from this local repository: the audit
evaluates its game coastline and circuit logic. The input JSON is read-only.
No new runtime, recorder UI, network calls, or CI job.

  node circuit-spacing-audit.cjs --repo "$PWD" --ref "$BUILD_SHA" --self-test
  node circuit-spacing-audit.cjs --repo "$PWD" --ref "$BUILD_SHA" --ew "$EW_JSON" --ns "$NS_JSON" --grid 50

Run --print-recorder and paste the emitted function into the existing native
QA runner's page.evaluate closure. Create one recorder per fresh test voyage:
  const audit = window.__terminalCircuitAudit = createCircuitRecorder(sailQA, kind);
  audit.observe(true); // then audit.observe() after each existing step()
After the ship actually returns to Home waters, yield so the original Ledger
can commit. The Playwright runner can waitForFunction(
  () => window.__terminalCircuitAudit.hasReceipt()), then page.evaluate(sha =>
  window.__terminalCircuitAudit.finish(sha), exactBuildSha). Save each returned
{ref, kind, receipt, track} as JSON. Only read QA/game-owned state; never use
a player's log or substitute route planning. Stock ocean-atlas tracks are 60s
apart and too sparse. Heading, clock, phase and hull-strike flags are real QA
readings; the strike flag misses some gentle contact. Home radius is not docking.
Report native video and date/cargo/ledger checks separately.

Report tracks[].farRunM (threshold 8,000m) and world.waterFar4 (threshold 10%).
The wrapped #997 50m coastal grid is not exact geodesy. --world-only measures
chart area, not a voyage. Final-loop distances require newly recorded QA runs.
*/
"use strict";
const {execFileSync}=require('node:child_process'),fs=require('node:fs'),process=require('node:process');
if(process.argv.length===3&&process.argv[2]==='--print-recorder'){
 console.log(createCircuitRecorder.toString());
 return;
}
const args={};for(let i=2;i<process.argv.length;i++){
 const key=process.argv[i];if(!key.startsWith('--'))throw Error("Expected an explicit option");
 if(key==='--self-test'||key==='--world-only'){args[key]=true;continue;}
 if(!['--repo','--ref','--ew','--ns','--grid'].includes(key)||!process.argv[i+1]||process.argv[i+1].startsWith('--'))throw Error('Bad option or missing value: '+key);
 args[key]=process.argv[++i];
}
const repo=args['--repo']??process.cwd(),wanted=args['--ref'];
// This CLI executes expressions from its trusted local game checkout. Do not supply an unreviewed commit.
if(!/^[a-f0-9]{40}$/.test(wanted??''))throw Error('Use the full commit SHA of the exact trusted release/next or reviewed QA candidate source');
const ref=execFileSync('git',['-C',repo,'rev-parse','--verify',wanted+'^{commit}'],{encoding:'utf8'}).trim();
if(!/^[a-f0-9]{40}$/.test(ref))throw Error("Unexpected git ref output");
const src=k=>execFileSync('git',['-C',repo,'show',ref+':'+k],{encoding:'utf8',maxBuffer:3000000});

const bare=c=>c.replace(/^import\s+[\s\S]*?\s+from\s+'[^']+';[ \t]*\n/gm,'').replace(/^export\s+\{[\s\S]*?\};/gm,'').replace(/^export\s+(?=(const|function|class|let) )/gm,'');
const make=(c,deps,exports)=>Function(...Object.keys(deps),'"use strict";\n'+c+'\nreturn ({'+exports.trim().split(/\s+/).join(',')+'})')(...Object.values(deps));
const math=make(bare(src('src/core/math.js')),{},'TAU radiansPerDegree clamp lerp smooth mix3 scale3 add3 norm3 cross3 dot3 angWrap mulberry32 inView M4 bearingDeg compassPoint');
const layout=make(bare(src('src/world/layout.js')),math,'worldDatum worldLandGroups places placePoint openWaterClearings homeIslandSurvey');
const geo=make(bare(src('src/world/geography.js')),{...math,...layout},'DEPARTURE Globe HARBOURS harbourNear SeaRegions chartedIsland chartedLandmarks chartedWorldLand coastalBedrock sleeperBank tabletSite');
const polar=make(bare(src('src/world/polar-passages.js')),{...math,...layout,...geo},'polarSeamWater polarShelfBed foldPole crossingPole');
const circuit=make(bare(src('src/voyage/world-circuit.js')),geo,'advanceWorldCircuit');
const official={...polar,...circuit};
const receiptFor={eastWest:'world-circuit:longitude',northSouth:'world-circuit:poles'};
const INF=1e12;
function edline(f,dist,length,v,zb){
 let k=0;v[0]=0;zb[0]=-Infinity;zb[1]=Infinity;
 for(let p=1;p<length;p++){
  let q=v[k],w=((f[p]+p*p)-(f[q]+q*q))/(2*(p-q));
  while(w<=zb[k]){q=v[--k];w=((f[p]+p*p)-(f[q]+q*q))/(2*(p-q));}
  v[++k]=p;zb[k]=w;zb[k+1]=Infinity;
 }
 k=0;
 for(let p=0;p<length;p++){while(zb[k+1]<p)k++;const d=p-v[k];dist[p]=d*d+f[v[k]];}
}
function computeEDT(seed,nx,nz){
 const vert=new Float64Array(nx*nz),result=new Float64Array(nx*nz);
 const n=Math.max(nx*3,nz),f=new Float64Array(n),d=new Float64Array(n),v=new Int32Array(n),zb=new Float64Array(n+1);
 for(let i=0;i<nx;i++){
  for(let j=0;j<nz;j++)f[j]=seed[j*nx+i]?0:INF;
  edline(f,d,nz,v,zb);
  for(let j=0;j<nz;j++)vert[j*nx+i]=d[j];
 }
 for(let j=0;j<nz;j++){
  for(let i=0;i<nx*3;i++)f[i]=vert[j*nx+i%nx];
  edline(f,d,nx*3,v,zb);
  for(let i=0;i<nx;i++)result[j*nx+i]=d[i+nx];
 }
 return result;
}

function routeAudit(rows, geo, official, at, {kind,err=0,stride=25}){
 const {Globe,harbourNear,DEPARTURE}=geo,{crossingPole,foldPole,advanceWorldCircuit}=official;
 const check=(arg,why)=>{if(!arg)throw Error(why)};
 check(kind==='eastWest'||kind==='northSouth','Bad track type');
 check(Array.isArray(rows)&&rows.length>1,'Need real ordered samples, not an aggregate');
 let trip=advanceWorldCircuit(null,true,0,null).trip;
 const poles=[],notes=[];let travelled=0,unstable=0,dry=0,far=[0,0,0],max=[0,0,0],began=0,longest=null,maxInputGap=0,maxMetres=0,maxChordDeficit=0;
 const pos=(a,dx,dz,t)=>({x:a.x+dx*t,z:a.z+dz*t});
 const valid=o=>o&&[o.x,o.z,o.sim,o.sailed,o.heading,o.hour].every(Number.isFinite)&&o.z>=Globe.zMin&&o.z<=Globe.zMax&&
    typeof o.ground==='boolean'&&typeof o.phase==='string'&&o.phase.length>0&&
    o.harbour===(harbourNear(o.x,o.z)?.id??null);
 check(rows.every(valid),'Invalid or missing recorded phase, ground, position, clock, or port');
 check(rows[0].harbour==='home'&&rows.at(-1).harbour==='home','Not a return to the Home harbour area');
 check(!rows.some(p=>p.ground||p.phase!=='aboard'),'Recorded hull-strike flag or non-aboard in the chosen track');
 function add(a,b,len,parent,arm){
  const dx=Globe.dx(b.x-a.x),dz=b.z-a.z,dist=Math.hypot(dx,dz);if(dist<1e-9)return;
  const n=Math.ceil(dist/stride),unit=len/n;
  for(let i=0;i<n;i++){
   const o=pos(a,dx,dz,(i+.5)/n),q=at(o.x,o.z);
   const before=travelled;travelled+=unit;
   check(typeof q.onLand==='boolean'&&Number.isFinite(q.shoreM),'Missing shore field');
   if(q.onLand)dry+=unit;
   for(let level=0;level<3;level++){
    const threshold=2500+[err,0,-err][level];
    if(!q.onLand&&q.shoreM>threshold){
     if(level===1&&far[level]===0)began=before;
     far[level]+=unit;
     if(far[level]>max[level]){
      max[level]=far[level];
      if(level===1) longest={startM:began,endM:travelled,midpoint:o,trackIndex:parent,arm};
     }
    }else far[level]=0;
   }
  }
 }
 for(let i=1;i<rows.length;i++){
  const a=rows[i-1],b=rows[i],dt=b.sim-a.sim,ds=b.sailed-a.sailed,raw=Globe.dx(b.x-a.x);
  const assert=(good,why)=>check(good,i+': '+why);
  assert(dt>0&&dt<=5.001&&ds>=0&&ds<=25.001,'Sparse, reversed or reset trajectory; sample every simulated second (≤5 s and ≤25 m)');
  maxInputGap=Math.max(maxInputGap,dt);maxMetres=Math.max(maxMetres,ds);
  let unwrapped=b,first=b,last=a,pole=null;
  if(Math.abs(raw)>Globe.width/4){
   const edge=b.z>Globe.zCenter?Globe.zMax:Globe.zMin;
   unwrapped={x:a.x+Globe.dx(b.x-Globe.width/2-a.x),z:2*edge-b.z};
   assert(crossingPole(a.x,a.z,unwrapped.x,unwrapped.z)===edge,'Large jump does not match either legal polar mouth');
   const fence=(edge-a.z)/(unwrapped.z-a.z);
   assert(fence>=0&&fence<=1,'Invalid crossing fraction');
   first=pos(a,unwrapped.x-a.x,unwrapped.z-a.z,fence);
   last=foldPole({x:first.x,z:edge,heading:0,u:0,v:0,wind:[0,0]},edge);
   pole=edge;poles.push(edge===Globe.zMax?'north':'south');
  }
  const dx=Globe.dx(unwrapped.x-a.x),dz=unwrapped.z-a.z,chord=Math.hypot(dx,dz);
  assert(chord<=ds+.15 && ds<=chord+3.0,'Measured ship metres do not match dense geo samples; do not count a relocation');
  maxChordDeficit=Math.max(maxChordDeficit,ds-chord);
  if(chord>0||ds>0){
   if(chord<1e-6){unstable+=ds;}
   else if(pole===null)add(a,b,ds,i,'normal');
   else {const left=Math.hypot(Globe.dx(first.x-a.x),first.z-a.z),right=Math.max(0,chord-left);add(a,first,ds*left/chord,i,'before-fold');add(last,b,ds*right/chord,i,'after-fold');}
  }
  const update=advanceWorldCircuit(trip,harbourNear(b.x,b.z)?.id==='home',dx,pole);
  trip=update.trip;notes.push(...update.notes);
 }
 const target=kind==='eastWest'?'longitude':'poles';
 check(notes.filter(n=>n===target).length===1,'No single matching completion under the original world-circuit logic');
 check(kind==='eastWest'?poles.length===0:poles.length===2&&new Set(poles).size===2,'Unexpected polar count or repeatedly crossing the same pole');
 check(!notes.includes(kind==='eastWest'?'poles':'longitude'),'Both voyage receipts emitted; do not reuse a loop');
 check(unstable<=1,'Too much measured travel in zero-length recorded samples');
 const round=x=>Math.round(x*1000)/1000, [lower,estimate,upper]=max.map(round);
 const verdict=dry>0?'dry-route':max[2]<=8000?'pass':max[0]>8000?'fail':'borderline-refine';
 return {kind,notes,poles,trackLengthM:round(rows.at(-1).sailed-rows[0].sailed),surveyLengthM:round(travelled),sampleCount:rows.length,
    maxSampleGapSeconds:round(maxInputGap),maxSampleGapM:round(maxMetres),maxChordDeficitM:round(maxChordDeficit),drySurveyM:round(dry),
    farRunM:{lower,estimate,upper},longest,verdict,basis:'track-weighted dense chart sample, not native shoal collision'};
}

function synthetic(){ 
 const {Globe,DEPARTURE:d}=geo;
 const check=(p,why)=>{if(!p)throw Error(why);};
 const row=(x,z,sim,sailed)=>({x,z,sim,sailed,hour:12,heading:0,harbour:geo.harbourNear(x,z)?.id??null,phase:'aboard',ground:false});
 const makeRows=()=>[row(d.x,d.z,0,0)];
 const trace=(rows,endX,endZ,{folded=0}={})=>{
  const from=rows.at(-1);
  if(folded){rows.push(row(endX,endZ,from.sim+1,from.sailed+folded));return;}
  // Use continuous local x within this motion, canonicalizing the sample as the actual chart does.
  const len=Math.hypot(endX-from.x,endZ-from.z),n=Math.ceil(len/18);
  for(let i=1;i<=n;i++){const p=i/n;
    rows.push(row(Globe.xNear(from.x+(endX-from.x)*p,d.x),from.z+(endZ-from.z)*p,from.sim+i,from.sailed+p*len));
  }
 };
 const ew=makeRows();trace(ew,d.x+Globe.width,d.z);
 const ns=makeRows(),anti=d.x-Globe.width/2;
 trace(ns,d.x,Globe.zMax-5);trace(ns,anti,Globe.zMax-5,{folded:10});
 trace(ns,anti,Globe.zMin+5);trace(ns,d.x,Globe.zMin+5,{folded:10});trace(ns,d.x,d.z);
 const at=(d)=>(x,z)=>({shoreM:d(x,z),onLand:false});
 const ewAt=(span)=>at((x)=>Math.abs(Globe.dx(x-anti))<span?3200:1500);
 const nsAt=(span)=>at((x,z)=>Globe.zMax-z<span?3200:1500);
 const totalEW=routeAudit(ew,geo,official,ewAt(3100),{kind:'eastWest'});
 const longEW=routeAudit(ew,geo,official,ewAt(4200),{kind:'eastWest'});
 const totalNS=routeAudit(ns,geo,official,nsAt(3100),{kind:'northSouth'});
 const longNS=routeAudit(ns,geo,official,nsAt(4200),{kind:'northSouth'});
 check(totalEW.verdict==='pass'&&totalEW.trackLengthM===Globe.width&&longEW.verdict==='fail'&&longEW.farRunM.estimate>8000,'longitude/far gate');
 check(totalNS.verdict==='pass'&&totalNS.trackLengthM===2*Globe.zSpan&&longNS.verdict==='fail'&&longNS.farRunM.estimate>8000,'polar/far gate (fold must not reset long run)');
 const unknown=routeAudit(ew,geo,official,at((x)=>Math.abs(Globe.dx(x-anti))<4200?2530:1500),{kind:'eastWest',err:70.7});
 check(unknown.verdict==='borderline-refine','uncertain band must not pass');
 const spoof=ew.map(row=>({...row})),j=100;
 spoof[j].x=Globe.xNear(spoof[j].x+Globe.width/2,d.x);spoof[j].harbour=geo.harbourNear(spoof[j].x,spoof[j].z)?.id??null;
 let rejects=false;
 try{routeAudit(spoof,geo,official,ewAt(3100),{kind:'eastWest'});}catch(e){rejects=/legal polar mouth/.test(e.message);}
 check(rejects,'nonpolar warp should be rejected');
 const missing=ew.map(p=>({...p}));delete missing[1].ground;
 let missingRejected=false;
 try{routeAudit(missing,geo,official,ewAt(3100),{kind:'eastWest'});}catch(e){missingRejected=/missing recorded phase, ground/.test(e.message);}
 check(missingRejected,'a trace without a ground flag must fail');
 delete missing[1].phase; missing[1].ground=false;
 let phaseRejected=false;
 try{routeAudit(missing,geo,official,ewAt(3100),{kind:'eastWest'});}catch(e){phaseRejected=/missing recorded phase, ground/.test(e.message);}
 check(phaseRejected,'a trace without a phase must fail');
 const repeated=makeRows();
 trace(repeated,d.x,Globe.zMax-5);trace(repeated,anti,Globe.zMax-5,{folded:10});
 trace(repeated,d.x,Globe.zMax-5,{folded:10});trace(repeated,d.x,d.z);
 let repeatRejected=false;
 try{routeAudit(repeated,geo,official,nsAt(3100),{kind:'northSouth'});}catch(e){repeatRejected=/completion/.test(e.message);}
 check(repeatRejected,'same pole twice is not dual-pole voyage');
 return {east:{metres:totalEW.trackLengthM,pass:totalEW.farRunM,fail:longEW.farRunM},poles:{metres:totalNS.trackLengthM,pass:totalNS.farRunM,fail:longNS.farRunM,foldOrder:totalNS.poles},uncertain:unknown.farRunM,rejectNonpolarWarp:rejects,rejectRepeatPole:repeatRejected,rejectMissingPhase:phaseRejected,rejectMissingGround:missingRejected};
}

function terrainModel() {
 const cut=(c,a,b)=>{const i=c.indexOf(a),j=c.indexOf(b,i+a.length);if(i<0||j<0)throw Error("Current CPU source contract changed: "+a);return c.slice(i,j);};
 const steps=make(bare(src('src/world/port-steps.js')),{},'stairFlight lane');
 const shores=make(bare(src('src/world/port-shores.js')),{...steps,...layout},'ground lighthouseFoot nearestLane shores');
 const climate=make(bare(src('src/world/climate.js')),{...math,...layout,...geo},'seaClimateAt seasonPhaseAt');
 const weather=src('src/world/weather.js');
 const fields=make(cut(weather,'function ihash(','const seaRiskLevels'),{...math,...geo,...layout,...climate},'Field fbmJ ihash vnJ');
 const coast=src('src/world/coastlines.js'),skerries=coast.includes('\nconst skerry=')?'const skerry=':'const outerSkerries = ';
 const terrain=make(cut(coast,'const ISL_CELL = ','  update(dt) {')+'};\n'+cut(coast,skerries,'// Sample a section once per bearing'),
       {...math,...geo,...layout,...shores,...climate,...polar,...fields},'Islands ISL_CELL islHeightJ worldCellX');
 terrain.Islands.prepareChart();
 return terrain.Islands;
}
function worldAudit(atHeight,{grid,xMin,zMin,width,zSpan}){
 const nx=width/grid,nz=zSpan/grid;
 if(!Number.isInteger(nx)||!Number.isInteger(nz)||grid<25||grid>100)throw Error("Use a dividing grid of 25–100m; #997 reference: 50m");
 const dry=new Uint8Array(nx*nz);
 let wet=0,unknown=0;
 for(let z=0;z<nz;z++)for(let x=0;x<nx;x++){
  const h=atHeight(xMin+(x+.5)*grid,zMin+(z+.5)*grid);
  if(!Number.isFinite(h))throw Error("Invalid signed coast sample");
  if(h>=0) dry[z*nx+x]=1;
  else {wet++;if(h===-999)unknown++;}
 }
 if(!wet||wet===dry.length)throw Error("Invalid chart mask: need wet and dry");
 const d=computeEDT(dry,nx,nz),err=Math.SQRT2*grid;
 const fraction=t=>{const sq=(t/grid)**2;let n=0;for(let i=0;i<dry.length;i++)if(!dry[i]&&d[i]>sq)n++;return n/wet;};
 const lower=fraction(4000+err),estimate=fraction(4000),upper=fraction(4000-err);
 return {stat:{gridM:grid,xCells:nx,zCells:nz,waterCells:wet,unknownWaterCells:unknown,waterKm2:wet*grid*grid/1000000,
       waterFar4:{lower,estimate,upper},verdict:upper<=.10?'pass':lower>.10?'fail':'borderline-refine',method:'original #997 grid EDT, longitude wrap, no unmodeled 999-m depth'},
    at(x,z){
      const i=((Math.floor((x-xMin)/grid)%nx)+nx)%nx,j=Math.max(0,Math.min(nz-1,Math.floor((z-zMin)/grid)));
      return {onLand:atHeight(x,z)>=0,shoreM:Math.sqrt(d[j*nx+i])*grid};
    },err};
}
function createCircuitRecorder(qa,kind) {
 // Copy from --print-recorder into the running native QA voyage, inside page.evaluate.
 // Observe after each existing physics step. Never step or change game state here.
 const {Boat,Weather,S,harbourAt,VoyageSurvival,Ledger,VoyageLog}=qa;
 const receipt={eastWest:'world-circuit:longitude',northSouth:'world-circuit:poles'}[kind];
 if(!receipt)throw Error('Choose eastWest or northSouth');
 const track=[];
 const hasReceipt=()=>Ledger.state?.logbook.voyages.find(v=>v.id===VoyageLog.id)?.events.some(e=>e.id===receipt)===true;
 if(hasReceipt())throw Error('Start a new dedicated QA voyage, not a previously completed log');
 let strike=false,offDeck=null,priorSim=null;
 function observe(force=false) {
  const phase=VoyageSurvival.phase;
  if(!Number.isFinite(S.simT)||!Number.isFinite(S.dist)||!Number.isFinite(Boat.ground)||Boat.ground<0||typeof phase!=='string'||!phase)
    throw Error('Missing original simulation, distance, hull-strike or survival phase');
  if(priorSim!==null&&S.simT<priorSim)throw Error('Native voyage reset');
  priorSim=S.simT;
  strike||=Boat.ground>0; if(phase!=='aboard')offDeck=phase;
  const last=track.at(-1);
  if(!force&&last&&S.simT-last.sim<1-1e-7)return;
  const row={x:Weather.absX(),z:Weather.absZ(),sim:S.simT,sailed:S.dist,heading:Boat.heading,hour:Weather.hour,
    harbour:harbourAt()?.id??null,phase:offDeck??phase,ground:strike};
  if(![row.x,row.z,row.heading,row.hour].every(Number.isFinite))throw Error('Missing original position, course or clock');
  if(last?.sim===row.sim){
   if(last.x!==row.x||last.z!==row.z||last.sailed!==row.sailed)throw Error('Position or distance changed while the simulation was stopped');
   last.ground||=row.ground;
   if(row.phase!=='aboard')last.phase=row.phase;
  }else track.push(row);
  strike=false;offDeck=null;
 }
 function finish(ref) {
  if(!/^[a-f0-9]{40}$/.test(ref)||!hasReceipt())throw Error('Wait for the original voyage-log receipt and supply the exact QA build SHA');
  observe(true);
  if(track.length<2||track[0].harbour!=='home'||track.at(-1).harbour!=='home')
   throw Error('Capture departure and return inside the actual Home harbour radius; not a docking check');
  return {ref,kind,receipt,track};
 }
 return {observe,hasReceipt,finish};
}
function globalSynthetic(){
 const config={grid:50,xMin:0,zMin:0,width:10000,zSpan:10000};
 const clear=worldAudit((x,z)=>x>1500&&x<8500&&z>1500&&z<8500?1:-999,config);
 const bare=worldAudit((x,z)=>x>4850&&x<5150&&z>4850&&z<5150?1:-999,config);
 if(clear.stat.verdict!=='pass'||bare.stat.verdict!=='fail')throw Error("Global 10% gate failed");
 const dry=new Uint8Array(12);dry[0]=1;
 const d=computeEDT(dry,4,3);
 if(d[3]!==1||d[7]!==2)throw Error("EDT failed to wrap longitude");
 return {nearTerrain:clear.stat.waterFar4,fewIslands:bare.stat.waterFar4,longitudinalEDT:true};
}
if(args['--self-test']){
 console.log(JSON.stringify({ref,basis:'synthetic route test; no actual instrument file',tracks:synthetic(),global:globalSynthetic()},null,2));
}else{
 const {Globe,DEPARTURE}=geo;
 const requested=args['--grid']===undefined?50:Number(args['--grid']);
 const read=(key,kind)=>{
   if(!args[key])throw Error('Missing '+key+' native capture');
   const body=JSON.parse(fs.readFileSync(args[key],'utf8'));
   if(body?.ref!==ref||body.kind!==kind||body.receipt!==receiptFor[kind]||!Array.isArray(body.track))
     throw Error(key+' must contain {ref:exact QA candidate SHA,kind,receipt,track} from the named live run');
   return body.track;
 };
 const ew=args['--world-only']?null:read('--ew','eastWest'),ns=args['--world-only']?null:read('--ns','northSouth');
 const Islands=terrainModel(), globe=worldAudit((x,z)=>Islands.chartDepth(x,z),{grid:requested,xMin:DEPARTURE.x-Globe.width/2,zMin:Globe.zMin,width:Globe.width,zSpan:Globe.zSpan});
 const tracks=ew?[routeAudit(ew,geo,official,globe.at,{kind:'eastWest',err:globe.err}),
                  routeAudit(ns,geo,official,globe.at,{kind:'northSouth',err:globe.err})]:null;
 console.log(JSON.stringify({ref,world:globe.stat,tracks,scope:tracks?'Audit of supplied tracks and claimed receipt; attach real native evidence separately; Home radius is not a docking check':'Global grid only; no final voyage'},null,2));
 if(globe.stat.verdict!=='pass'||tracks?.some(t=>t.verdict!=='pass'))process.exitCode=1;
}
