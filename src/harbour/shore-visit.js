import {byId,calmInterface,setReadout} from '../ui/dom.js';
import {clamp,dot3,M4,norm3} from '../core/math.js';
import {Globe} from '../world/geography.js';
import {Waves} from '../world/waves.js';
import {chartedPlaceName,worldWords} from '../i18n/world-places.js';
import {shores} from '../world/port-shores.js';
import {Snd} from '../audio/soundscape.js';
import {activateVoyageAudio} from '../audio/voyage-audio.js';
import {facing,shoreWalk} from './shore-walk.js';

function footfall(step,planks) {
  if(!Snd.ready || !Snd.ambientLevel || Snd.ctx.state!=='running')return;
  const side=step%2?'A':'B';
  const clip=(planks?'deckStepDry':'campDryStep')+side;
  Snd.playFoley(clip,Snd.ctx.currentTime,side==='A'?.96:1.02,.40,Snd.amb);
}

// A port-office visit holds the existing voyage pause. Only the eye moves,
// never the hull, cargo, pilot, clock or saved sailing camera.
const counters={office:'freight',inn:'market',yard:'shipyard'};
export const ShoreVisit={
  init(office) {
    const panel=this.panel=byId('shore-visit');
    this.office=office;
    byId('shore-back').onclick=()=>panel.close();
    const skip=this.skip=byId('shore-skip');
    skip.onclick=()=>this.go(this.walk.to);
    let start;
    panel.addEventListener('close',()=>{start=null;this.walk=null;});
    panel.addEventListener('keydown',e=>{
      e.stopPropagation();
      if(e.code==='Space' && this.walk) {
        e.preventDefault();
        this.go(this.walk.to);
      } else if(!this.walk && e.code==='KeyW' && !e.repeat && this.ways.getClientRects().length) {
        this.depart(this.ahead);
      } else if(!this.walk && (e.key==='ArrowLeft'||e.key==='ArrowRight')) {
        e.preventDefault();
        this.orient(this.yaw+(e.key==='ArrowLeft'?-.13:.13),this.pitch);
      }
    });
    panel.onpointerdown=e=>{
      if(e.target!==panel || start || this.walk || e.button!==0)return;
      panel.setPointerCapture(e.pointerId);
      start={id:e.pointerId,x:e.clientX,y:e.clientY,yaw:this.yaw,pitch:this.pitch};
    };
    panel.onpointermove=e=>{
      if(start?.id!==e.pointerId || this.walk)return;
      if(Math.hypot(start.x-e.clientX,start.y-e.clientY)>5)start.moved=true;
      this.orient(start.yaw+(start.x-e.clientX)*.004,clamp(start.pitch+(e.clientY-start.y)*.004,-1.1,1.3));
    };
    panel.onpointerup=e=>{
      if(start?.id===e.pointerId && !start.moved && !this.walk && this.ways.getClientRects().length)
        this.depart(this.ahead);
    };
    panel.onlostpointercapture=e=>{if(start?.id===e.pointerId)start=null;};
  },
  prepare(port) {
    this.panel.setAttribute('aria-busy','true');
    this.start=performance.now();
    this.plan=shores[port.id];
    this.port=port;
    byId('shore-back').textContent=worldWords('shore.back');
    this.skip.textContent=worldWords('shore.skip');
    byId('shore-ways').setAttribute('aria-label',worldWords('shore.ways'));
    this.go('pier');
  },
  look(site) {
    this.site=site;
    this.doors=[];
    const {yaw,pitch}=facing(site.eye,site.target);
    this.orient(yaw,pitch);
  },
  orient(yaw,pitch) {
    this.yaw=yaw;
    this.pitch=pitch;
    const {eye,exits,doors}=this.site, c=Math.cos(pitch);
    if(!exits)return;
    const aim=[Math.sin(yaw)*c,Math.sin(pitch),-Math.cos(yaw)*c];
    let nearest, best=-Infinity;
    for(const key of exits) {
      const target=doors[key] || this.plan.sites[key].eye;
      const score=dot3(aim,norm3(target.map((n,i)=>n-eye[i])));
      if(score>best){best=score;nearest=key;}
    }
    this.ahead=nearest;
    setReadout(byId('shore-ahead'),worldWords('shore.ahead',{place:worldWords('shore.'+nearest)}));
  },
  depart(key) {
    if(calmInterface())return this.go(key);
    if(!Snd.ready)activateVoyageAudio();
    // The closed stairwell isn't part of the outdoor walk mesh.
    if (this.key==='lanternRoom'||key==='lanternRoom') {
      const start={...this.site,yaw:this.yaw,pitch:this.pitch}, end=this.plan.sites[key];
      this.walk={to:key,started:performance.now(),duration:1150,step:0,sample:t=>({
        ...(t<.5?start:{...end,...facing(end.eye,end.target)}),step:Math.floor(t*4),fade:Math.sin(Math.PI*t)
      })};
    } else this.walk=shoreWalk(this.plan,this.key,key,this.yaw,this.pitch);
    this.ways.hidden=true;
    this.skip.hidden=false;
    this.skip.focus({preventScroll:true});
    byId('shore-ahead').textContent=worldWords('shore.walking',{place:worldWords('shore.'+key)});
  },
  go(key) {
    this.walk=null;
    this.panel.style.backgroundColor="";
    this.skip.hidden=true;
    this.key=key;
    const site=this.plan.sites[key];
    this.look(site);
    byId('shore-location').textContent=chartedPlaceName(this.port)+' · '+worldWords('shore.'+key);
    const nav=this.ways=byId('shore-ways');
    nav.hidden=false;
    nav.replaceChildren();
    const doors=this.doors;
    // The marker and the keyboard action share a single button. Off-screen
    // destinations remain available when turning away from an entrance.
    function action(key,name,fn) {
      const button=document.createElement('button');
      button.type='button';
      button.textContent=name;
      button.onclick=fn;
      const point=site.doors[key];
      if(point) {
        const pin=document.createElement('span');
        pin.className='shore-door';
        pin.title=name;
        pin.setAttribute('aria-hidden','true');
        pin.hidden=true;
        button.append(pin);
        doors.push({pin,delta:point.map((v,i)=>v-site.eye[i])});
      }
      nav.append(button);
    }
    if(key==='cottage' && this.enterHut) action('hut',worldWords('shore.hut'),this.enterHut);
    if(counters[key]) {
      const tab=counters[key];
      action('counter',worldWords('shore.'+tab),()=>{this.panel.close();this.office.open(tab);});
    }
    for(const next of site.exits) action(next,worldWords('shore.'+next),()=>this.depart(next));
    if(this.panel.open)nav.firstElementChild.focus({preventScroll:true});
  },
  draw(cam,aspect,render,now) {
    const {walk,plan:{origin}}=this;
    let view;
    if(walk) {
      if(now>=walk.started+walk.duration)this.go(walk.to);
      else {
        view=walk.sample((now-walk.started)/walk.duration);
        if(view.fade!=null)this.panel.style.backgroundColor='rgba(10,9,7,'+Math.min(1,1.18*view.fade)+')';
        if(view.step>walk.step) {
          walk.step=view.step;
          footfall(walk.step,view.planks);
        }
      }
    }
    const {eye:[x,y,z],fov}=view || this.site;
    const {yaw,pitch}=view || this;
    const saved={...cam};
    try {
      cam.shoreTime=(now-this.start)*.001;
      cam.pos=[Globe.dx(origin.x-Waves.originX)+x,y,origin.z-Waves.originZ+z];
      const c=Math.cos(pitch);
      cam.dir=[Math.sin(yaw)*c,Math.sin(pitch),-Math.cos(yaw)*c];
      cam.tgt=cam.pos.map((v,i)=>v+cam.dir[i]);
      cam.up=[0,1,0];
      cam.near=.09;
      cam.fov=fov*Math.PI/180;
      cam.updateMatrices(aspect);
      if(!view)for(const {pin,delta} of this.doors) {
        const [u,v,depth]=M4.xdir(cam.view,delta);
        const left=.5-.5*u*cam.proj[0]/depth, top=.5+.5*v*cam.proj[5]/depth;
        pin.hidden=depth>=-cam.near || left<.06 || left>.94 || top<.16 || top>.78;
        if(!pin.hidden) {
          pin.style.left=left*100+'%';
          pin.style.top=top*100+'%';
        }
      }
      return render();
    } finally {
      Object.assign(cam,saved);
    }
  }
};
