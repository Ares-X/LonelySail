import test from 'node:test';
import assert from 'node:assert/strict';
import { nextVoyageChoices, renderNextVoyage } from '../src/harbour/next-voyage.js';

const account=()=>({
  freight:{cargo:null,lensInstalled:false,voyages:{}},
  fogVoyage:{active:null},offshoreMail:{active:null,log:{}},
  mailRelay:{active:null},weatherSurvey:{active:null},
  fishMarket:{order:null,hold:{}}
});
const ctx=(overrides={})=>({preview:false,portId:'home',nearestPortId:'home',
  grade:1,condition:100,affordableShip:null,knownMarks:['pine-camp','cloud-mirror'],...overrides});
const ids=(a,c)=>nextVoyageChoices(a,c).map(x=>x.id);

test('new captain gets three actual optional actions, no account writes',()=>{
  const a=account(), before=JSON.stringify(a);
  assert.deepEqual(ids(a,ctx()),['first-light','fishing','camp']);
  assert.equal(JSON.stringify(a),before);
});
test('cape cannot accept the home lighthouse shipment',()=>{
  const c=nextVoyageChoices(account(),ctx({portId:'cape'}));
  assert.equal(c[0].mark,'home');
  assert.equal(c[0].tab,undefined);
});
test('on the sea do not recommend buying or selling at a nonexistent port',()=>{
  const a=account();
  a.fishMarket.hold.sardine={count:2};
  const c=nextVoyageChoices(a,ctx({portId:null,nearestPortId:'cape',condition:40}));
  assert.deepEqual(c.map(x=>x.id),['return','journal']);
  assert.equal(c[0].mark,'cape');
});
test('all active commissions use the existing owner desks, never create new goals',()=>{
  const a=account();
  a.freight.cargo={id:'cargo'}; a.fogVoyage.active={id:'fog'};
  a.mailRelay.active={id:'relay'}; a.weatherSurvey.active={id:'weather'};
  a.fishMarket.order={id:'meal'};
  const c=nextVoyageChoices(a,ctx());
  assert.deepEqual(c.map(x=>x.tab),['freight','freight','mail']);
  assert.equal(c.length,3);
  a.freight.cargo=null; a.fogVoyage.active=null; a.mailRelay.active=null;
  assert.deepEqual(ids(a,ctx()),['survey-active','meal-active']);
  a.weatherSurvey.active=null; a.offshoreMail.active={id:'mail'};
  assert.deepEqual(ids(a,ctx()),['mail-active','meal-active']);
});
test('practice has no formal suggestions even with active account state',()=>{
  const a=account(); a.freight.cargo={id:'test'};
  assert.deepEqual(nextVoyageChoices(a,ctx({preview:true})),[]);
});
test('repair takes precedence over affordable purchase',()=>{
  assert.equal(ids(account(),ctx({condition:65,affordableShip:{name:'丹霞',price:240}}))[0],'repair');
  assert.equal(ids(account(),ctx({affordableShip:{name:'丹霞',price:240}}))[0],'ship');
});
test('completed first light leads to actual available activities, not a fake new quest',()=>{
  const a=account(); a.freight.lensInstalled=true;
  assert.equal(ids(a,ctx())[0],'first-mail');
  assert.equal(ids(a,ctx({grade:2}))[0],'outer-freight');
  a.freight.voyages.offshore=true; a.offshoreMail.log.mirror={};
  assert.equal(ids(a,ctx({grade:3}))[0],'wind-mail');
  a.offshoreMail.log.squall={};
  assert.equal(ids(a,ctx({grade:3}))[0],'seamanship');
});
test('fish in hold and existing map marks determine the offered real actions',()=>{
  const a=account(); a.fishMarket.hold.sardine={count:1};
  assert.deepEqual(ids(a,ctx({knownMarks:[],grade:1})),['first-light','fish-hold','journal']);
  assert.equal(nextVoyageChoices(a,ctx({knownMarks:['cloud-mirror'],grade:2}))[2].mark,'cloud-mirror');
});
test('rendered buttons dispatch only the selected action and free exit',()=>{
  const doc={createElement(tag){
    return {tag,children:[],dataset:{},textContent:'',setAttribute(){},append(...nodes){this.children.push(...nodes);}};
  }};
  const root=doc.createElement('div'); root.ownerDocument=doc;
  const choices=nextVoyageChoices(account(),ctx());
  const calls=[];
  renderNextVoyage(root,choices,choice=>calls.push(choice));
  assert.deepEqual(calls,[]);
  const section=root.children[0];
  for (const row of section.children.slice(2,-1)) row.children[1].onclick();
  section.children.at(-1).onclick();
  assert.deepEqual(calls,[...choices,{close:true}]);
});
