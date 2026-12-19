import test from 'node:test';
import assert from 'node:assert/strict';
import {projectChart,createChartPlacement,nearbyWater} from './dev-chart-placement.mjs';
import {beginPlacement,initialCoast,initialCell,initialPlace} from './dev-chart-sight.mjs';
const wrap=x=>((x+180)%360+360)%360-180;
test('invert real CSS chart coordinates; no integer rounding, grid lookup or edge snap',()=>{
  const v={w:400,h:300,l:45,r:355,t:18,b:282,cx:-179.5,cz:100,scale:2};
  assert.deepEqual(projectChart(v,202,148.5,wrap),{x:179.5,z:100.75});
  assert.equal(projectChart(v,400,0,wrap),null);
  assert.equal(projectChart({...v,scale:0},200,150,wrap),null);
});
test('paper margins have no world point, cannot select, wrap or move; an interior pick still works',async()=>{
 const v={w:800,h:400,l:148,r:652,t:16,b:384,cx:170,cz:100,scale:2};
 const s=setup();s.c.armChartPick();
 let wrapCount=0;const worldX=x=>{wrapCount++;return wrap(x);};
 for(const [x,y] of [[147.5,200],[652.5,200],[400,15.5],[400,384.5],[652,200],[400,384]]) {
  const point=projectChart(v,x,y,worldX);assert.equal(point,null);
  assert.equal(s.pick(point),false);assert.equal(s.c.state().selectedPosition,null);
  assert.equal((await s.c.placeSelected()).ok,false);assert.equal(s.calls(),0);
 }
 assert.equal(wrapCount,0);
 const interior=projectChart(v,399,198,worldX);
 assert.deepEqual(interior,{x:170.5,z:101});assert.equal(s.pick(interior),true);
 assert.ok((await s.c.placeSelected()).ok);assert.equal(s.calls(),1);
 assert.equal(projectChart({...v,r:NaN},399,198,worldX),null);
});
function setup(){
  let permit=true,allowed=true,water=true,opened=false,onPick,onCancel,calls=0,pos={x:0,z:0},result=true;
  const control=createChartPlacement({lease:()=>permit,canMove:()=>allowed,
    listenPick(pick,cancel){onPick=pick;onCancel=cancel;return ()=>{onPick=null;};},
    openChart(){opened=true;return true;},closeChart(){opened=false;},
    inspect:p=>({point:p,blockedBy:water?null:'land'}),
    async move(p){calls++;if(result===true)pos={...p};return result;},position:()=>pos});
  return {c:control,pick:p=>onPick(p),cancel:()=>onCancel(),opened:()=>opened,calls:()=>calls,deny:()=>{permit=false;},invalid:()=>{water=false;},busy:()=>{allowed=false;},unknown:()=>{result=undefined;}};
}
test('inspect, deliberately place, read back true moved coordinates',async()=>{
 const s=setup();assert.equal(s.c.armChartPick().applied,false);const target={x:-261712.75,z:50016};
 assert.equal(s.pick(target),true);assert.equal(s.opened(),false);assert.equal(s.calls(),0);
 assert.equal((await s.c.placeSelected()).applied,true);assert.deepEqual(s.c.state().placedPosition,target);
});
test('recheck live ship/clearance/lease at commit; never jump to a substitute',async()=>{
 for(const method of ['invalid','deny','busy']){
  const s=setup();s.c.armChartPick();s.pick({x:82,z:16});s[method]();
  assert.equal((await s.c.placeSelected()).ok,false);assert.equal(s.calls(),0);
 }
 const s=setup();s.c.armChartPick();s.cancel();assert.equal(s.pick({x:82,z:16}),false);
 assert.equal((await s.c.placeSelected()).ok,false);
});
test('an unconfirmed first view is not advertised as a completed move',async()=>{
 const s=setup();s.c.armChartPick();s.pick({x:82,z:16});s.unknown();
 assert.equal((await s.c.placeSelected()).reason,'commit-unconfirmed');assert.equal(s.c.state().placedPosition,null);
});
test('initial coast and survey area are not credited; leave and re-enter legitimately',()=>{
 const globe={dx:x=>x},coast={id:'cape',x:0,z:5},survey={column:x=>Math.floor(x/10),row:z=>Math.floor(z/10)};
 beginPlacement(5,5,globe);
 assert.equal(initialCoast(coast,25,true),true);assert.equal(initialCoast(coast,25,false),false);assert.equal(initialCoast(coast,25,true),false);
 assert.equal(initialCell(survey,0,100,60,5,5),true);assert.equal(initialCell(survey,12,100,60,120,0),false);assert.equal(initialCell(survey,0,100,60,5,5),false);
 const sight=(x,z)=>Math.hypot(x,z)<50;
 assert.equal(initialPlace('cape',sight,5,5),true);assert.equal(initialPlace('cape',sight,100,20),false);assert.equal(initialPlace('cape',sight,5,5),false);
});

test('nearby search has a bounded nearest sampled radius, deterministic tie and wrapped longitude',()=>{
 let probes=0;
 assert.equal(nearbyWater({x:0,z:0},x=>x,()=>{probes++;return null;}),false);
 assert.equal(probes,320);
 const origin={x:179,z:0};
 const proposal=nearbyWater(origin,wrap,p=>p.x<0 && p.z>0 && Math.hypot(wrap(p.x-origin.x),p.z)>60.01?
   {point:p,blockedBy:null,depthMetres:12}:null);
 assert.equal(proposal.distance,120);
 assert.ok(Math.abs(Math.hypot(wrap(proposal.spot.point.x-origin.x),proposal.spot.point.z)-120)<1e-9);
 assert.ok(proposal.spot.point.x<0);
});
function withRecommendation(){
 let pick,moved=[],water=true,lease=true,hullFree=true,position={x:0,z:0};
 const original={x:0,z:50};
 const control=createChartPlacement({lease:()=>lease,canMove:()=>hullFree,openChart:()=>true,closeChart(){},
   listenPick(fn){pick=fn;return ()=>{};},
   inspect:p=>({point:p,blockedBy:p.z<=50?'land':null}),
   inspectNearby:p=>water && p.z>=110?{point:p,blockedBy:null,depthMetres:18}:null,wrap:x=>x,
   move:async p=>{moved.push(p);position=p;return true;},position:()=>position});
 assert.equal(control.armChartPick().ok,true);assert.equal(pick(original),true);
 return {control,original,moved,pick,dry:()=>{water=false;},deny:()=>{lease=false;},busy:()=>{hullFree=false;}};
}
test('search and choose leave the boat alone; only explicit place can move to that exact candidate',async()=>{
 const {control,original,moved}=withRecommendation();
 assert.equal((await control.placeSelected()).ok,false);
 assert.equal(control.searchNearby().ok,true);
 const recommendation=control.state().nearbySuggestion;
 const point=recommendation.spot.point;
 assert.deepEqual(point,{x:0,z:110});assert.equal(recommendation.distance,60);
 assert.equal((await control.placeSelected()).ok,false);
 assert.equal(control.chooseNearby({x:0,z:109},true).ok,false);
 assert.equal(control.chooseNearby(point,true).ok,true);
 assert.deepEqual(control.state().originalPosition.point,original);
 assert.deepEqual(control.state().selectedPosition.point,point);
 assert.deepEqual(moved,[]);
 assert.equal(control.chooseNearby(point,false).ok,true);
 assert.equal((await control.placeSelected()).ok,false);
 assert.deepEqual(moved,[]);
 assert.equal(control.chooseNearby(point,true).ok,true);
 assert.deepEqual(await control.placeSelected(),{ok:true,applied:true,point});
 assert.deepEqual(moved,[point]);
});
test('if the recommendation, hull state or lease changes do not switch to a substitute',async()=>{
 for(const broken of ['dry','deny','busy']){
  const s=withRecommendation(),c=s.control;
  c.searchNearby();
  assert.equal(c.chooseNearby(c.state().nearbySuggestion.spot.point,true).ok,true);
  s[broken]();
  assert.equal((await c.placeSelected()).ok,false);
  assert.deepEqual(s.moved,[]);
  assert.deepEqual(c.state().originalPosition.point,s.original);
 }
 const stale=withRecommendation(),c=stale.control;
 c.searchNearby();const old=c.state().nearbySuggestion.spot.point;
 c.armChartPick();stale.pick({x:20,z:55});
 assert.equal(c.searchNearby().ok,false);
 assert.equal(c.chooseNearby(old,true).ok,false);
 assert.deepEqual(stale.moved,[]);
});
