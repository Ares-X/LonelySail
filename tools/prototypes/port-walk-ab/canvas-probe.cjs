// node demo-check.cjs canvas-2d.html > ops.json   (only node builtins)
const fs=require("node:fs"), assert=require("node:assert/strict"), vm=require("node:vm"), zlib=require("node:zlib"), crypto=require("node:crypto");
const html=fs.readFileSync(process.argv[2],"utf8"), script=html.match(/<script>([\s\S]*?)<\/script>/)[1], commands={};
let capture=true, count=0, tick, now=0, touchCapture=0;
const canvases=[];
const keys={};
const node=(properties={})=>({...properties,events:{},addEventListener(k,v){this.events[k]=v},setPointerCapture(){touchCapture++}});
const layers=["screen","ground","dock","roof","grade","rear","shell"];
const methods=["beginPath","closePath","moveTo","lineTo","quadraticCurveTo","fill","stroke","fillRect","ellipse","save","restore","translate","rotate","scale","clip","fillText","drawImage"];
function makeCanvas(){
 const id=layers[canvases.length];assert(id);let ops=[];commands[id]=ops;
 const ctx=new Proxy({},{
 get(o,k){if(k==="setCommands")return a=>{ops=a;commands[id]=a};if(k==="createLinearGradient"||k==="createRadialGradient")return (...args)=>({type:k,args,stops:[],addColorStop(x,color){this.stops.push([x,color])}});
  if(methods.includes(k))return (...args)=>{if(capture)ops.push([k,...args.map(a=>a?.tag?a.tag:a)]);};
  return o[k];},
 set(o,k,v){if(capture)ops.push(["set",k,v]);o[k]=v;return true;}
 });
 const n={tag:id,getContext:()=>ctx};canvases.push(n);return n;
}
const elements={"#scene":makeCanvas(),"#action":node({textContent:"",hidden:true}),"#status":node({textContent:""})};
const touch=["KeyW","KeyA","KeyS","KeyD"].map(key=>node({dataset:{key}}));
const document={querySelector:k=>elements[k],querySelectorAll:()=>touch,createElement:makeCanvas,addEventListener:(k,v)=>keys[k]=v};
const ctx={document,window:node(),innerWidth:1200,innerHeight:760,performance:{now:()=>now},requestAnimationFrame:f=>{tick=f},matchMedia:()=>({matches:false})};
vm.createContext(ctx);new vm.Script(script,{filename:"canvas-2d.html"}).runInContext(ctx);
const snap=()=>JSON.parse(JSON.stringify(ctx.window.demoSnapshot()));
const event=(code)=>({code,repeat:false,preventDefault(){}});
const press=k=>keys.keydown(event(k)), release=k=>keys.keyup(event(k));
const step=(n=1)=>{capture=false;for(let i=0;i<n;i++){now+=1000/60;tick(now)}};
const a=[...commands.screen];delete commands.screen;
const pictures={F0:a}, snapshots={F0:snap()};
function picture(name){capture=true;const store=[];elements["#scene"].getContext().setCommands(store);now+=1000/60;tick(now);pictures[name]=store;snapshots[name]=snap();capture=false;}
const hold=(key,n)=>{press(key);step(n);release(key)};
const approach=(key,name,val)=>{const pos=()=>snap()[name];const start=pos();const sign=Math.sign(val-start);press(key);let i=0;for(;i<240&&(pos()-val)*sign<-.022;i++) step(1);release(key); assert(Math.abs(pos()-val)<.071,"reach "+name+"="+val+": "+pos());};
const checks=[];
const pass=(s,v)=>{assert(v,s);checks.push(s)};
press("KeyE");pass("far key E does not open",!snap().doorOpen);
approach("KeyD","x",1.6);approach("KeyW","z",-.32);approach("KeyD","x",2.2);press("KeyE");
pass("outside 1.25m Euclidean interaction reach",!snap().doorOpen);
approach("KeyW","z",-.20);press("KeyE");pass("inside 1.25m reach opens",snap().doorOpen);press("KeyE");
approach("KeyA","x",1.60);approach("KeyW","z",.61);approach("KeyD","x",2.20);hold("KeyW",48);snapshots.blocked=snap();
pass("closed door blocks physical entry and action visible",snap().z<.82&&!snap().inside&&!elements["#action"].hidden);
press("KeyE");step(26);
pass("near key E opens to same shared pivot",snap().doorOpen&&snap().swing>1.48);picture("F1");
approach("KeyW","z",3.2);hold("KeyD",45);snapshots.tableStop=snap();
pass("desk blocks x; floor collision stays when roof invisible",snap().x>2.86&&snap().x<2.96&&snap().inside&&snap().roofOpacity<.06);
approach("KeyA","x",2.2);approach("KeyS","z",2.32);approach("KeyD","x",5.14);approach("KeyW","z",4.14);step(18);picture("F2");
pass("went behind desk through true interior",snap().x>5&&snap().z>4&&snap().inside);
approach("KeyS","z",2.36);approach("KeyA","x",2.2);approach("KeyS","z",.54);press("KeyE");step(25);
pass("can exit and close from dock side",!snap().doorOpen&&!snap().inside&&snap().entered);
approach("ArrowDown","z",-2.5);approach("ArrowLeft","x",-2);step(50);picture("F3");
pass("return to dock brings roof back",snap().z<-2.46&&snap().x<-1.94&&snap().roofOpacity>.99);
const b=touch[0], before=snap().z;b.events.pointerdown({preventDefault(){},pointerId:7});step(7);b.events.pointercancel();const after=snap().z;step(12);
pass("coarse pointer handler moves and cancellation releases",Math.abs(after-before-7*2.4/60)<1e-6&&snap().z===after&&touchCapture===1);
approach("KeyS","z",-2.50);hold("KeyD",300);snapshots.eastBound=snap();pass("east edge caps player center at +7.50",snap().x===7.50);
const fourCache=Object.fromEntries(Object.entries(commands).filter(([k])=>k!=="screen"));
console.log(JSON.stringify({sha:crypto.createHash("sha256").update(html).digest("hex"),gitBlob:crypto.createHash("sha1").update("blob "+Buffer.byteLength(html)+"\0").update(html).digest("hex"),bytes:Buffer.byteLength(html),gzip:zlib.gzipSync(html).length,brotli:zlib.brotliCompressSync(html).length,checks,snapshots,caches:fourCache,frames:pictures,ops:{cache:Object.fromEntries(Object.entries(fourCache).map(([k,v])=>[k,v.length])),frame:Object.fromEntries(Object.entries(pictures).map(([k,v])=>[k,{recordedOps:v.length,bakedBlits:v.filter(q=>q[0]==="drawImage").length,drawAndStroke:v.filter(q=>["fill","stroke","fillRect","fillText","drawImage"].includes(q[0])).length}]))}}));
