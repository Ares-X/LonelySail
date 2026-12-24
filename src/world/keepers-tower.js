import { Globe } from './geography.js';
import { Islands, islHeightJ } from './coastlines.js';
import { fitted, northernTowers, towerState } from './northern-lighthouse-sites.js';
import { lighthouseForms } from './lighthouse-forms.js';
import { contactPiers } from './landmarks.js';
import { MooringPosts } from './mooring-posts.js';
import { MeshBuilder } from '../vessels/geometry.js';
import { CampShore } from '../voyage/aboard.js';
import { Waves } from './waves.js';
import { S } from '../voyage/state.js';

// A northern tower a captain can enter, mend and light. The building is in lighthouse-forms.js.
class KeepersTower {
  constructor(tower) {
    this.tower=tower;
    this.form=lighthouseForms[tower.sea];
    this.berth=tower.berth || tower.water;
    // The form's u axis runs from the tower towards the berth, unless the form fixes it.
    const toBerth=Math.atan2(this.berth[1]-tower.z,Globe.dx(this.berth[0]-tower.x)), turn=this.form.turn ?? toBerth;
    this.axes=[Math.cos(turn),Math.sin(turn)];
    this.done=[];   // Steps of the repair finished on this visit. Nothing is spent until the lamp burns.
    this.night=0;   // Seconds of a night watched from ashore, while the voyage clock stands still.
    this.meshes={};
    this.begun={};  // Work on the fittings begun on this visit, as steps finished. A lot is spent with its last step.
    this.posts=tower.piles && new MooringPosts(tower.piles);
    this.landings={};
  }
  get lit() { return towerState(this.tower)==='relit'; }
  // How far a fitting has come: the steps finished, all of them once its lot is spent.
  progress(id) {
    const {work}=this.tower.fittings.find(fitting=>fitting.id===id);
    return fitted(this.tower,id) ? work : work.slice(0,this.begun[id] || 0);
  }
  // The posts hold a boat once they are mended and the steps are laid.
  get moorings() { return this.posts && fitted(this.tower,'mooring') ? this.posts : null; }
  get shore() { return this.island ||= Islands.worldLand.find(I=>I.id===this.tower.owner); }
  world(u,v) {
    const [c,s]=this.axes;
    return {x:this.tower.x+c*u-s*v,z:this.tower.z+s*u+c*v};
  }
  local(x,z) {
    const [c,s]=this.axes, dx=Globe.dx(x-this.tower.x), dz=z-this.tower.z;
    return {u:c*dx+s*dz,v:c*dz-s*dx};
  }
  ground(u,v) {
    const {x,z}=this.world(u,v), {shore}=this;
    return islHeightJ(shore,Globe.dx(x-shore.x),z-shore.z);
  }
  // Where the captain's boots are: the turf, or the stones laid over it.
  footing(u,v) {
    const ground=this.ground(u,v), {quay}=this.form;
    return quay && this.progress('mooring').includes('steps') ? Math.max(ground,quay(u,v)) : ground;
  }
  // What stands off the tower, in the island's own metres.
  outwork() {
    const {outwork}=this.form, done=this.posts ? this.progress('mooring') : [], {shore}=this;
    return this.landings[done.length] ||= outwork.build((x,z)=>islHeightJ(shore,x,z),shore,this,done);
  }
  mesh() {
    const {lit}=this, done=lit ? this.tower.steps : this.done;
    return this.meshes[lit ? 'lit' : done.join()] ||= this.build(done,lit);
  }
  build(done,lit) {
    const B=new MeshBuilder(), foot=this.ground(0,0)-.35;
    this.form.build(B,{done,lit,ground:(u,v)=>this.ground(u,v)-foot});
    const [c,s]=this.axes;
    for (const list of [B.p,B.n]) for (let i=0;i<list.length;i+=3) {
      const u=list[i], v=list[i+2];
      list[i]=c*u-s*v; list[i+2]=s*u+c*v;
    }
    return B.build();
  }
  install(light,flash) {
    const {tower,form,shore}=this;
    // How far a tree on this shore would stand from the tower or from the way up to it.
    shore.keptClear=(x,z)=>{
      const {u,v}=this.local(shore.x+x,shore.z+z);
      return Math.hypot(u-Math.min(form.landing[0],Math.max(0,u)),v);
    };
    if (form.outwork) {
      Object.defineProperty(shore,'outwork',{get:()=>this.outwork()});
      contactPiers.push(form.outwork.pier || this.posts.pier);
    }
    light.lens=form.lens;
    Object.defineProperties(light,{
      mesh:{get:()=>this.mesh()},
      power:{value:()=>flash(S.simT+this.night)},
      // The burner stays alight between flashes. On the ground after dark the captain's own lantern is the nearer light.
      near:{value:()=>{
        const hand=CampShore.active && CampShore.place.lantern;
        if(hand && hand[3]>.02) return hand;
        return this.lit ? [Globe.dx(tower.x-Waves.originX),light.h+form.lens,tower.z-Waves.originZ,1] : null;
      }}
    });
  }
}

export const keepersTowers=northernTowers.map(tower=>new KeepersTower(tower));
