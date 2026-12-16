import assert from 'node:assert/strict';
import {registerHooks} from 'node:module';
import {test} from 'node:test';
import {angWrap, M4} from '../src/core/math.js';
import {DEPARTURE, Globe} from '../src/world/geography.js';
import {crossingPole, foldPole, polarFogAt, polarMouths, splitPolarCargo} from '../src/world/polar-passages.js';
import {crossPolarFrame} from '../src/voyage/polar-crossing.js';
import {advanceWorldCircuit, validWorldCircuit} from '../src/voyage/world-circuit.js';

const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-7,[a,b]);

test('only an outward crossing in one of the four polar channels changes meridian',()=>{
  for(const {pole,side,x,z} of polarMouths){
    assert.equal(Globe.latitude(pole),side);
    assert.equal(polarFogAt(x,z),0);
    assert.equal(polarFogAt(x,pole),1);
    assert.equal(crossingPole(x,pole-side*.08,x,pole+side*.02),pole);
    assert.equal(crossingPole(x,pole+side*.02,x,pole-side*.08),null);
    assert.equal(crossingPole(x,pole-side*.08,x,pole),null);
    assert.equal(crossingPole(x+250,pole-side*.08,x+251,pole+side*.02),null);
    assert.equal(crossingPole(x+Globe.width,pole-side*.08,x+Globe.width,pole+side*.02),pole);
    const p={x,z:pole+side*.02,heading:.83,u:4.26,v:-.41,wind:[.84,-12]};
    const across=foldPole(p,pole), back=foldPole(across,pole);
    near(Math.abs(Globe.dx(across.x-x)),Globe.width/2);
    near(across.z,pole-side*.02);
    near(Math.abs(angWrap(across.heading-p.heading)),Math.PI);
    assert.deepEqual(across.wind,[-.84,12]);
    assert.deepEqual([across.u,across.v],[p.u,p.v]);
    near(back.heading,p.heading);
    assert.deepEqual({...back,heading:p.heading},p);
  }
});

test('a voyage on either meridian needs both poles to make the polar journal; a longitude lap is separate',()=>{
  let {trip}=advanceWorldCircuit(null,true,0,null);
  let north=advanceWorldCircuit(trip,false,0,Globe.zMax);
  assert.deepEqual(advanceWorldCircuit(north.trip,true,0,Globe.zMax).notes,[]);
  north={trip:JSON.parse(JSON.stringify(north.trip))};
  assert.ok(validWorldCircuit(north.trip));
  assert.equal(validWorldCircuit({...north.trip,xRun:'0'}),false);
  const opposite=advanceWorldCircuit(north.trip,false,0,Globe.zMin);
  assert.deepEqual(advanceWorldCircuit(opposite.trip,true,0,null).notes,['poles']);
  for(const direction of [-1,1]){
    const lon=advanceWorldCircuit(trip,false,direction*(Globe.width-200),null);
    assert.deepEqual(advanceWorldCircuit(lon.trip,true,direction*190,null).notes,['longitude']);
  }
  const outbound={x:DEPARTURE.x,z:Globe.zMax+.04,heading:0,u:2.2,v:0,wind:[0,8]};
  const northDest=foldPole(outbound,Globe.zMax);
  const homeDest=foldPole({...northDest,z:Globe.zMin-.04},Globe.zMin);
  near(homeDest.x,DEPARTURE.x);
  near(homeDest.heading,outbound.heading);
});

test('a half-transferred tab fix cannot replace the last complete ship-and-cargo save',()=>{
  for(const {x,pole,side} of polarMouths){
    const former={x,z:pole-side*3};
    const crossed=foldPole({...former,z:pole+side*.2,heading:0,u:2,v:.1,wind:[0,-9]},pole);
    assert.equal(splitPolarCargo(crossed,former),true);
    assert.equal(splitPolarCargo(crossed,{x:crossed.x+.1,z:crossed.z}),false);
    assert.equal(splitPolarCargo(former,former),false);
    assert.equal(splitPolarCargo(crossed,{x,z:side>0?Globe.zMin+2:Globe.zMax-2}),false);
  }
  assert.equal(Boolean(splitPolarCargo(DEPARTURE,null)),false);
});

// Run the actual coastline, cap height and wave code without the GPU, boot UI
// or external storage; none of these imports participates in the height result.
const root=new URL('../src/',import.meta.url).href;
const stubs={
  'voyage/catalog.js':'export const isVoyagePreview=()=>false;',
  'world/sky.js':'export const Sky={sunDir:[0,1,0]};',
  'ui/dom.js':'toast',
  'render/gpu.js':'bindTexture linear makeIndex makeMesh makeTexture setU writeTexture',
  'world/landmarks.js':'addShoreBoulder buildDagonTablet placeShoreRocks',
  'world/shore-propagation.js':'export const ShorePropagation={correction:()=>0};',
  'vessels/geometry.js':'MeshBuilder',
};
const hook=registerHooks({
  load(url,context,next){
    const stub=stubs[url.slice(root.length)];
    if(stub===undefined)return next(url,context);
    const source=stub.startsWith('export ')?stub:stub.split(' ').map(key=>`export function ${key}(){throw Error('unexpected render dependency: ${key}');}`).join('\n');
    return {format:'module',source,shortCircuit:true};
  }
});
const [{Islands},{Waves},{Boat}]=await Promise.all([
  import('../src/world/coastlines.js'),import('../src/world/waves.js'),import('../src/vessels/boat-state.js')
]);
hook.deregister();

test('real seafloor remains deep along and across each Evernight channel, but not beyond its banks',()=>{
  for(const {id,x,pole,side,z} of polarMouths){
    for(let along=-50;along<=Math.abs(pole-z);along+=10)
      for(let dx=-85;dx<=85;dx+=10)
        assert.ok(Islands.chartDepth(x+dx,pole-side*along)<=-6,[id,dx,along]);
    assert.ok(Islands.chartDepth(x+350,pole+side*8)>0,id);
  }
});

test('wet seams do not continue beyond the fold gate',()=>{
  for(const pole of [Globe.zMin,Globe.zMax]){
    const side=pole===Globe.zMax?1:-1;
    for(let dx=-Globe.width/2;dx<Globe.width/2;dx+=2){
      const x=DEPARTURE.x+dx;
      if(Islands.chartDepth(x,pole)<-.18)
        assert.equal(crossingPole(x,pole-side*.01,x,pole+side*.01),pole,[x,pole]);
    }
  }
});

test('actual wave phase, local wind, boat speed and attached line survive one live frame reorientation',()=>{
  const {x,pole}=polarMouths[0], t=123.4, boat=Boat;
  Object.assign(boat,{x:27,z:9,y:1,pitch:.12,roll:-.08,heading:.16,u:2.43,v:.2,tw:[3.3,4.4],apparent:[-1.2,.33]});
  boat.model=M4.trs([boat.x,boat.y,boat.z],boat.heading,boat.pitch,boat.roll);
  Waves.init(31);
  Waves.originX=x-boat.x; Waves.originZ=pole+.1-boat.z; Waves.windAng=.7;
  Waves.setSea(7,.8,.35,.7);
  const weather={hour:17.5,lastSolarX:x-.07};
  const state={dist:631,simT:t,wt:82,windTravel:[19,13],pendingHullSound:null};
  const camera={pos:[28,5,11],tgt:[26,2,7],dir:[0,0,-1],up:[0,1,0]};
  const fishing={phase:'retrieve',target:{x:x+5,z:pole-7.9},troll:{scope:9.43,waterSpeed:1.8},angle:1.2,runHeading:0};
  const fishingStation={};
  const spray={p:[],v:[],sheets:[],sheetCount:0,deckBursts:[]};
  const trail={pts:[],head:null};
  const before={cargo:{id:'trial',elapsed:73.7,condition:.81},coins:120};
  Waves.update(t);
  const metre=[4.2,-6.0], height=Waves.height(boat.x+metre[0],boat.z+metre[1]);
  const wind=crossPolarFrame({boat,waves:Waves,weather,state,camera,fishing,fishingStation,spray,trail,
    wind:[3.3,4.4],landing:null},pole);
  const east=boat.x+Waves.originX,north=boat.z+Waves.originZ;
  near(Waves.height(boat.x-metre[0],boat.z-metre[1]),height);
  near(fishing.target.x-east,-5); near(fishing.target.z-north,8);
  near(weather.lastSolarX-east,-.07);
  assert.equal(weather.hour,17.5);
  assert.deepEqual([state.dist,state.simT,state.wt],[631,t,82]);
  assert.deepEqual([boat.u,boat.v,...boat.apparent],[2.43,.2,-1.2,.33]);
  assert.deepEqual(boat.tw,wind);
  assert.deepEqual(wind,[-3.3,-4.4]);
  assert.deepEqual(camera.pos,[26,5,7]);
  assert.deepEqual(fishing.troll,{scope:9.43,waterSpeed:1.8});
  assert.deepEqual(before,{cargo:{id:'trial',elapsed:73.7,condition:.81},coins:120});
});


test('registering the southern current keeps its already prepared island and shoreline',()=>{
  const I=Islands.gen(-90,10);
  assert.equal(I?.id,'-90,10');
  assert.ok(Islands.chartDepth(I.x,I.z)>0,'known dry centre');
  assert.ok(Islands.chartDepth(-288312,33176)<-250,'the separate Copper Current sea centre stays open');
});
