import {byId} from '../ui/dom.js';
import {clamp,M4} from '../core/math.js';
import {Globe} from '../world/geography.js';
import {Waves} from '../world/waves.js';
import {shores} from '../world/port-shores.js';

// A port-office visit holds the existing voyage pause. Only the eye moves,
// never the hull, cargo, pilot, clock or saved sailing camera.
const counters={office:['货运栈桥','freight'],inn:['进饭馆','market'],yard:['船匠工坊','shipyard']};
export const ShoreVisit={
  init(office) {
    const panel=this.panel=byId('shore-visit');
    this.office=office;
    byId('shore-back').onclick=()=>panel.close();
    panel.addEventListener('keydown',e=>{
      e.stopPropagation();
      if(e.key==='ArrowLeft'||e.key==='ArrowRight') {
        e.preventDefault();
        this.yaw+=e.key==='ArrowLeft'?-.13:.13;
      }
    });
    let start;
    panel.onpointerdown=e=>{
      if(e.target!==panel || start)return;
      panel.setPointerCapture(e.pointerId);
      start={id:e.pointerId,x:e.clientX,y:e.clientY,yaw:this.yaw,pitch:this.pitch};
    };
    panel.onpointermove=e=>{
      if(start?.id!==e.pointerId)return;
      this.yaw=start.yaw+(start.x-e.clientX)*.004;
      this.pitch=clamp(start.pitch+(e.clientY-start.y)*.004,-1.1,1.3);
    };
    panel.onlostpointercapture=e=>{if(start?.id===e.pointerId)start=null;};
  },
  prepare(port) {
    this.start=performance.now();
    this.plan=shores[port.id];
    this.go('pier');
  },
  look(site) {
    this.site=site;
    this.doors=[];
    const [a,b,c]=site.eye, [x,y,z]=site.target;
    this.yaw=Math.atan2(x-a,c-z);
    this.pitch=Math.atan2(y-b,Math.hypot(x-a,z-c));
  },
  go(key) {
    const site=this.plan.sites[key];
    this.look(site);
    byId('shore-location').textContent=this.plan.title+' · '+site.name;
    const nav=byId('shore-ways');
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
    if(key==='cottage' && this.enterHut) action('hut','进小屋',this.enterHut);
    if(counters[key]) {
      const [name,tab]=counters[key];
      action('counter',name,()=>{this.panel.close();this.office.open(tab);});
    }
    for(const next of site.exits) action(next,this.plan.sites[next].name,()=>this.go(next));
    if(this.panel.open)nav.firstElementChild.focus({preventScroll:true});
  },
  draw(cam,aspect,render,now) {
    const {eye:[x,y,z],fov}=this.site, {origin}=this.plan;
    const saved={...cam};
    try {
      cam.shoreTime=(now-this.start)*.001;
      cam.pos=[Globe.dx(origin.x-Waves.originX)+x,y,origin.z-Waves.originZ+z];
      const c=Math.cos(this.pitch);
      cam.dir=[Math.sin(this.yaw)*c,Math.sin(this.pitch),-Math.cos(this.yaw)*c];
      cam.tgt=cam.pos.map((v,i)=>v+cam.dir[i]);
      cam.up=[0,1,0];
      cam.near=.09;
      cam.fov=fov*Math.PI/180;
      cam.updateMatrices(aspect);
      for(const {pin,delta} of this.doors) {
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
