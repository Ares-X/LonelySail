const assert=require('node:assert/strict');
const esbuild=require(process.env.ESBUILD_PATH||'esbuild');
const {outputFiles}=esbuild.buildSync({stdin:{resolveDir:process.cwd(),contents:`
export {direct} from './director.js';
export {joints} from './film/keeper.js';
`},bundle:true,write:false,format:'cjs',platform:'node'});
const api={exports:{}};
new Function('module','exports',outputFiles[0].text)(api,api.exports);
const {direct,joints}=api.exports;
const reach=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
const marks=require('./hut/marks.json');
for(const [f,lid] of marks.Lids)assert.ok(direct(f/24).blink>=lid-1e-5,'lid cue '+f);
assert.ok(direct(6.35).gaze>2.7 && direct(6.35).yaw>-.02,'gaze breaks before head turn');
assert.ok(direct(10).blink>.25 && direct(10).blink<.5,'tired lids');
assert.equal(direct(4).face.focus,1);
assert.equal(direct(4).blink,0);
assert.ok(direct(7.8).gaze>2 && direct(7.8).yaw<0,'gaze must lead the head');
assert.ok(direct(8.15).lookRight>direct(8.15).turn,'head must lead shoulders');
let speed=0,prior;
for(let f=0;f<=240;f++) {
 const s=direct(f/24),{hinge,working}=joints(s),wrist=[s.hx,s.hy];
 if(f>=96&&f<=144)assert.deepEqual(s,direct(4),'human motion at '+f);
 if(f<=190) {
  assert.equal(reach(wrist,[s.lampX,s.lampY]),0);
  assert.ok(Math.abs(reach(working,hinge)-104)<1e-6);
  assert.ok(Math.abs(reach(hinge,wrist)-101)<1e-6);
 }
 if(f>=190) {
   assert.ok(reach(working,hinge)<=104.00001,'upper arm stretched at '+f);
   assert.ok(reach(hinge,wrist)<=101.00001,'forearm stretched at '+f);
   assert.ok(Math.abs(reach([s.iron.x,s.iron.y],[s.tx,s.ty])-110)<1e-6);
   if(f>=216) {
     assert.ok(s.lookRight>.99 && s.headX>s.x && s.tx>s.headX);
     assert.ok(working[0]<hinge[0]&&hinge[0]<s.hx&&hinge[1]>s.hy);
     assert.ok(reach(wrist,[s.iron.x,s.iron.y])<.001);
   }
 }
 if(prior)speed=Math.max(speed,reach(prior,wrist));
 prior=wrist;
}
console.log('241 poses. Hand held to lamp until frame 190. Freeze 96–144. Maximum hand step',speed);
