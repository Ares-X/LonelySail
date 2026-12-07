/* Water over the junk's rails. Three local stations, positive-X side first. */
const DeckWash = {
  water:new Float64Array(6), wood:new Float64Array(6), head:new Float64Array(6),
  influx:new Float64Array(6), packed:new Float32Array(12), dry:new Float32Array(12),
  rails:null, visible:false,
  reset() {
    this.water.fill(0);
    this.wood.fill(0);
    this.head.fill(0);
    this.influx.fill(0);
    this.packed.fill(0);
    this.visible=false;
  },
  prepare(ship) {
    this.rails=[];
    for(const z of [-junkDeckWashSpan,0,junkDeckWashSpan]){
      const x=fleetHalfBeam(ship,z)*1.015, y=fleetDeck(ship,z)-.04+junkBulwarkHeight(z)+.032;
      this.rails.push([x,y,z],[-x,y,z]);
    }
  },
  update(boat, dt, wind) {
    if(!(dt>0) || boat.ship.id!=='junk') return;
    if(!this.rails) this.prepare(boat.ship);
    this.influx.fill(0);
    const m=boat.model;
    if(boat.waterborne) {
      // Probe the actual outside edge of the bulwark on the same displaced
      // wave surface as the hull, including any regional crest correction.
      for(let i=0;i<this.rails.length;i++){
        const [x,y,z]=this.rails[i], railY=m[13]+m[1]*x+m[5]*y+m[9]*z;
        const waterY=Waves.height(m[12]+m[0]*x+m[4]*y+m[8]*z,m[14]+m[2]*x+m[6]*y+m[10]*z);
        const head=Math.max(0,waterY-railY);
        const entry=clamp((head-this.head[i])/dt,0,3);
        this.head[i]=head;
        // Free film uses a bounded reservoir per cell. A rising crest
        // admits water faster while a steady submerged rail keeps feeding.
        this.influx[i]=Math.min(4,3.1*head*Math.sqrt(head)*(1+.17*entry))*dt;
      }
    } else this.head.fill(0);
    this.advance(m[1],m[9],dt,wind);
  },
  move(from, to, fraction) {
    const moved=Math.min(this.water[from]*fraction,1-this.water[to]);
    this.water[from]-=moved;
    this.water[to]+=moved;
  },
  advance(across, along, dt, wind) {
    let shed=0;
    const water=this.water, wood=this.wood;
    const sideFlow=-Math.expm1(-4.2*Math.abs(across)*dt), lengthFlow=-Math.expm1(-2.7*Math.abs(along)*dt);
    for(let i=0;i<water.length;i++){
      const before=water[i]+this.influx[i];
      water[i]=Math.min(1,before);
      shed+=before-water[i];
    }
    const high=across>=0 ? 0 : 1;
    for(let i=0;i<water.length;i+=2) this.move(i+high,i+1-high,sideFlow);
    for(let side=0;side<2;side++){
      // Walk upstream first. Newly received water cannot cross the next
      // station within the same integrator step.
      if(along>=0){
        this.move(side+2,side,lengthFlow);
        this.move(side+4,side+2,lengthFlow);
      }else{
        this.move(side+2,side+4,lengthFlow);
        this.move(side,side+2,lengthFlow);
      }
    }
    this.visible=false;
    const drying=Math.exp(-(.024+.0017*wind)*dt);
    for(let i=0;i<water.length;i++){
      const lowSide=Math.max(0,i%2===0 ? -across : across);
      const drainage=.57+1.55*lowSide+(i<2 ? .26 : 0);
      const before=water[i], remaining=before*Math.exp(-drainage*dt);
      const soak=-Math.expm1(-5.1*Math.min(1,water[i]*3)*dt);
      wood[i]=(wood[i]+(1-wood[i])*soak)*drying;
      water[i]=remaining>1e-6 ? remaining : 0;
      shed+=before-water[i];
      this.packed[i*2]=wood[i];
      this.packed[i*2+1]=water[i];
      this.visible ||= Math.max(wood[i],water[i])>1e-4;
    }
    return shed;
  }
};
