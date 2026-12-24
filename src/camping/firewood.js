import { mulberry32, TAU } from '../core/math.js';
import { S } from '../voyage/state.js';
import { Weather } from '../world/weather.js';

export const ARMFUL=6;
// How many dawns have broken since the ship's clock was set. Each brings a new tide line to walk along.
const dawns=()=>Math.floor((S.wt/60-(Weather.hour+18)%24)/24+.5);

// What the sea and the wind have left along one beach: spars and planks at the last tide mark, dead boughs under
// the trees. The same dawn always lays out the same wood.
function windfall(beach,dawn) {
  const random=mulberry32(Math.imul(dawn+977,0x9e3779b1)^beach.id.length*7919), pieces=[];
  const {strand}=beach;
  for (let i=0;i<strand.count;i++) {
    const u=strand.from+(strand.to-strand.from)*(i+.2+.6*random())/strand.count, level=strand.level+.35*random();
    // Down the beach from the grass until the ground falls to the tide mark.
    let v=strand.top;
    while (v>strand.bottom && beach.ground(u,v)>level) v-=.25;
    if (beach.ground(u,v)<level-.5) continue;
    pieces.push({id:'drift-'+i,kind:'drift',u,v:v+.25,turn:(random()-.5)*1.1,seed:1+Math.floor(random()*90),billets:2});
  }
  beach.trees.filter(({u,v})=>Math.abs(u)<11 && v<10.5).forEach(({u,v},i)=>{
    const a=random()*TAU, away=1.1+random()*.9;
    pieces.push({id:'bough-'+i,kind:'bough',u:u+away*Math.cos(a),v:v+away*Math.sin(a),turn:random()*TAU,
      seed:1+Math.floor(random()*90),billets:1});
  });
  return pieces;
}

// The wood of one beach: what still lies about, what the captain carries and what is stacked by the bench.
export class Firewood {
  carried=0;
  stacked=0;
  constructor(beach) { this.beach=beach; this.refresh(); }
  refresh() {
    const dawn=dawns();
    if (dawn===this.dawn) return;
    this.dawn=dawn; this.taken=new Set();
    this.pieces=windfall(this.beach,dawn);
  }
  get lying() { return this.pieces.filter(({id})=>!this.taken.has(id)); }
  get held() { return this.carried+this.stacked; }
  gather(piece) {
    if (this.taken.has(piece.id) || this.carried>=ARMFUL) return false;
    this.taken.add(piece.id); this.carried=Math.min(ARMFUL,this.carried+piece.billets);
    return true;
  }
  stack() { this.stacked+=this.carried; this.carried=0; }
  spend() {
    if (this.stacked) this.stacked--; else if (this.carried) this.carried--; else return false;
    return true;
  }
  checkpoint() { return {dawn:this.dawn,taken:[...this.taken],held:this.held}; }
  restore(saved) {
    if (!saved || !Number.isInteger(saved.held) || saved.held<0 || saved.held>99 || !Array.isArray(saved.taken)) return;
    this.stacked=saved.held; this.carried=0;
    if (saved.dawn===this.dawn) this.taken=new Set(saved.taken.filter(id=>this.pieces.some(piece=>piece.id===id)));
  }
}
