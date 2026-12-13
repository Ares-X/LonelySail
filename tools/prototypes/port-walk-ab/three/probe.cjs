const assert=require('node:assert/strict'),vm=require('node:vm');
function mock(){
  const eventTarget=()=>({events:{},addEventListener(k,f){(this.events[k]??=[]).push(f);},dispatch(k,event){for(const f of this.events[k]||[])f(event);}});
  const dom=Object.fromEntries(['#view','#request','#prompt','#status','#backend','#failure','#controls','[data-key="KeyE"]'].map(id=>[id,Object.assign(eventTarget(),{textContent:'',hidden:true,clientWidth:1280,clientHeight:800,append(node){this.child=node;}})]));
  const host=Object.assign(eventTarget(),{tasks:[],devicePixelRatio:1,requestAnimationFrame(fn){this.tasks.push(fn);return this.tasks.length;},cancelAnimationFrame(){}});
  const doc=Object.assign(eventTarget(),{documentElement:{dataset:{}},querySelector(k){return dom[k]??null;}});
  const event=m=>({target:{closest:()=>null},preventDefault(){},...m});
  return {host,doc,dom,event};
}
async function validate(code,capture=()=>{}) {
 const setup=mock();
 const box={document:setup.doc,window:setup.host,setTimeout,performance,console:{log(){},warn(){},error(){}},URL};
 vm.runInNewContext(code,box,{timeout:20000});
 assert.ok(box.LonelySail3D?.boot);
 // This invalid canvas acts only at the browser boundary. Actual WebGL2 remains untested.
 const unavailable=mock();
 const fail=()=>{throw Error('no context');};
 box.LonelySail3D.boot(unavailable.doc,unavailable.host,fail);
 assert.equal(unavailable.host.harborDemo.snapshot().backend,'unavailable');
 assert.equal(unavailable.dom['#failure'].hidden,false);
 const {host,doc,dom,event}=setup;
 let lastScene=null,lastCamera=null;
 class Probe {
  constructor(){this.domElement={setAttribute(){},addEventListener(){}};this.shadowMap={};}
  setSize(w,h){assert.equal(w,1280);assert.equal(h,800);}
  setPixelRatio(v){assert.equal(v,1);}
  render(s,c){s.updateMatrixWorld(true);lastScene=s;lastCamera=c;}
  dispose(){}
 }
 box.LonelySail3D.boot(doc,host,Probe);
 const read=()=>host.harborDemo.snapshot();
 let now=0;
 const ticks=(n)=>{for(let j=0;j<n;j++){const task=host.tasks.shift();assert.ok(task);task(now);now+=1000/60;}};
 const fire=(k,up=false,extra={})=>host.dispatch(up?'keyup':'keydown',event({code:k,repeat:false,...extra}));
 const step=(k,n)=>{fire(k);ticks(n);fire(k,true);};
 const to=(axis,target,key)=>{
   let t=0;fire(key);let value=read()[axis];const sign=Math.sign(target-value);
   while(sign*(target-value)>.0172 && t<400){ticks(1);value=read()[axis];t++;}
   fire(key,true);assert.ok(Math.abs(value-target)<.035,key+' '+axis+' expected '+target+' saw '+value);
 };
 const snapshots=[];
 function seal(name){const s=read();assert.ok(Object.isFrozen(s));snapshots.push({name,s});capture(name,s,lastScene,lastCamera);}
 ticks(3);assert.equal(read().x,-2);assert.equal(read().z,-2.5);seal('spawn');
 const g=lastScene.getObjectByName('shore presentation');const point=(x,z)=>g.localToWorld(lastCamera.position.clone().set(x,.2,z)).project(lastCamera);
 assert.ok(point(-1,-2.5).x>point(-2,-2.5).x && point(-2,-1.5).y>point(-2,-2.5).y);
 fire('KeyE');ticks(25);assert.equal(read().door,0);
 step('KeyD',15);assert.ok(Math.abs(read().x+1.4)<1e-7,'2.40m/s × 0.25 s');to('x',-2,'KeyA');
 to('x',0,'KeyD');to('z',.96,'KeyW');
 step('KeyA',200);assert.equal(read().x,-7.5);to('x',0,'KeyD');to('z',-2.5,'KeyS');to('x',-2,'KeyA');
 to('x',1.59,'ArrowRight');to('z',.61,'ArrowUp');to('x',2.20,'KeyD');
 step('KeyW',22);assert.ok(read().z<.83&&read().z>.68);assert.equal(read().inside,false);seal('closed');
 // Software uses the same published key handlers; do not reposition by mutating state.
 to('z',.64,'ArrowDown');fire('KeyE');ticks(39);assert.ok(read().door<-1.5);seal('threshold');
 to('z',3.20,'KeyW');assert.equal(read().inside,true);
 step('KeyD',100);assert.ok(read().x>=2.88&&read().x<=2.955);seal('table-block');
 to('x',2.20,'KeyA');to('z',4.15,'KeyW');to('x',5.15,'KeyD');ticks(28);seal('inside');
 assert.equal(lastScene.getObjectByName('roof').visible,false);
 fire('KeyQ');ticks(30);assert.ok(read().angle<-.11);seal('inside-turn');
 fire('Digit0');ticks(52);assert.ok(Math.abs(read().angle)<.005);
 to('z',2.35,'KeyS');to('x',2.20,'ArrowLeft');to('z',1.06,'KeyS');fire('KeyE');ticks(23);assert.equal(read().doorOpen,true);
 to('z',-.82,'KeyS');assert.equal(read().returned,true);seal('return');
 assert.equal(lastScene.getObjectByName('roof').visible,true);
 to('z',-.24,'KeyW');fire('KeyE');ticks(12);assert.equal(read().doorOpen,true);
 to('z',-.16,'KeyW');fire('KeyE');ticks(26);assert.equal(read().doorOpen,false);
 to('z',-1.44,'KeyS');step('KeyD',167);assert.equal(read().x,7.50);
 const press=(kind,key,id)=>dom['#controls'].dispatch(kind,event({button:0,pointerId:id,target:{closest:()=>({dataset:{key},disabled:false,setPointerCapture(){}})}}));
 const x=read().x;press('pointerdown','KeyA',5);ticks(8);press('pointercancel','KeyA',5);const after=read().x;ticks(8);
 assert.ok(after<x-.20);assert.equal(read().x,after);
 const z=read().z;fire('KeyW');ticks(5);host.dispatch('blur',event());const stopped=read().z;ticks(12);
 assert.ok(stopped>z+.10);assert.equal(read().z,stopped);
 assert.equal(read().backend,'three-webgl2'); // tests route selection only, Probe is not a WebGL Renderer.
 return {checks:['unavailable states no false rendered UI','spawn and east projects right/north up','remote E no-op','2.40 m/s measured','west center clamps -7.50','closed door blocks','near E opens actual hinge','player passes threshold','table blocks approach','loop around table','limited camera and reset','door leaf does not close into player','returned to pier','roof restored','E range 1.25 m threshold','east center clamps +7.50','pointercancel stops movement','blur releases keyboard'],snapshots};
}
module.exports={validate};
