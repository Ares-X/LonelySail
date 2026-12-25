// What the Egret carries on deck between trips. Everything is made fast, clear of the crew's stations,
// the cargo bed, the tiller and the way along the port side.
import { CircleGeometry, Matrix4, TorusGeometry, Vector3 } from 'three';
import { TAU, lerp, smooth } from '../../core/math.js';
import { vesselMaterial } from '../materials.js';
import { addSpar, agedCord, boardCut, lashing, sawn, wander } from './aged-timber.js';
import { roundStock } from './fittings.js';
import { bevelledBeam, shapedTimber } from './timber.js';
import { sloopStock } from './sloop-hull.js';
import { addGeometry } from './to-mesh.js';

const white=[1,1,1], {rust}=sloopStock, hemp=[.175,.135,.088];

/** A stave bucket, half a hand of water in it, its lanyard made fast to the house. */
function bucket(mesh,[x,y,z]) {
  const height=.25, count=12, radius=h=>lerp(.112,.142,h/height);
  for(let i=0;i<count;i++){
    const a=TAU*i/count, seed=8000+i*4, short=.010*Math.max(0,wander(i*2.3,4));
    const stave=sawn(bevelledBeam({width:.0755,height:height-short,length:.014,bevel:.003}),{seed,grain:'y',coat:.12,rub:.1,stock:i===7?.9:.15,
      wear:(u,h)=>.6*smooth(.09,.12,h)-.4*(1-smooth(-.12,-.06,h))});
    const p=stave.attributes.position;
    for(let k=0;k<p.count;k++){
      const h=p.getY(k)+(height-short)/2, r=radius(h)+p.getZ(k), u=p.getX(k)*radius(h)/.142;
      p.setXYZ(k,x+Math.sin(a)*r+Math.cos(a)*u,y+h,z+Math.cos(a)*r-Math.sin(a)*u);
    }
    stave.computeVertexNormals();
    addGeometry(mesh,stave,white,vesselMaterial.agedTimber);
  }
  for(const h of [.055,.185]){
    const hoop=new TorusGeometry(radius(h)+.009,.0045,5,24).rotateX(Math.PI/2).scale(1,2.2,1);
    addGeometry(mesh,hoop.translate(x,y+h,z),rust,vesselMaterial.rustedIron);
  }
  addGeometry(mesh,new CircleGeometry(radius(.09),14).rotateX(-Math.PI/2).translate(x,y+.09,z),[.030,.034,.032],0);
  // The rope handle has fallen over the side it was last set down on.
  const bail=Array.from({length:9},(_,i)=>{ const a=Math.PI*i/8; return [x+.142*Math.cos(a),y+.225-.03*Math.sin(a),z+.02+.165*Math.sin(a)]; });
  agedCord(mesh,{points:bail,radius:.0075,segments:20,tint:hemp});
  agedCord(mesh,{points:[[x+.14,y+.22,z+.02],[x+.17,y+.06,z-.02],[x+.21,y+.012,z-.10],[x+.17,y+.014,z-.19],[x+.24,y+.05,z-.262],[x+.24,y+.13,z-.27]],radius:.0065,segments:26,tint:hemp});
}

/** The bait and tool box: a two-board lid, rope beckets and a rusted hasp. Two chocks keep it on the sole. */
function toolBox(mesh,at,turn) {
  const w=.37,h=.215,d=.27, place=new Matrix4().makeRotationY(turn).setPosition(...at);
  const board=(seed,size,centre,grain,finish,material=vesselMaterial.agedTimber)=>{
    const piece=sawn(bevelledBeam({width:size[0],height:size[1],length:size[2],bevel:.006}),{seed:8100+seed,grain,coat:.42,...finish});
    addGeometry(mesh,piece.translate(...centre).applyMatrix4(place),white,material);
  };
  for(const side of [-1,1]){
    for(const [k,y] of [[0,.055],[1,.162]]){
      board(k*9+(side>0?4:0),[w,.104,.018],[0,y,side*(d/2-.009)],'x',{coat:.58-.2*k,rub:.1*k,stock:.5});
      board(20+k*9+(side>0?4:0),[.018,.104,d-.04],[side*(w/2-.009),y,0],'z',{coat:.55});
    }
    board(40+side,[.03,.022,d+.03],[side*.14,.008,0],'z',{coat:.2},vesselMaterial.agedTimber);
    const becket=[[.045,.150],[.045,.105],[0,.082],[-.045,.105],[-.045,.150]].map(([q,y],i)=>new Vector3(side*(w/2+(i%4?.020:.002)),y,q).applyMatrix4(place));
    agedCord(mesh,{points:becket,radius:.0075,segments:14,tint:hemp});
    // The lid is sat on more often than it is opened.
    board(50+side,[w+.03,.018,d/2+.008],[0,h+.009+.0015*side,side*(d/4+.006)],'x',{coat:.12,rub:.45,stock:side>0?.78:.6});
    board(60+side,[.026,.014,d-.03],[side*.12,h+.025,0],'z',{coat:.4,rub:.3});
  }
  const hasp=bevelledBeam({width:.036,height:.085,length:.007,bevel:.002}).translate(0,h-.022,d/2+.006).applyMatrix4(place);
  addGeometry(mesh,hasp,rust,vesselMaterial.rustedIron);
}

/** Boathook and sweep, laid along the starboard bulwark and lashed to its frames. */
function poles(mesh,lines) {
  const rest=(z,inboard,up)=>[lines.halfBeam(z)-inboard,lines.deckSurface(z)+up,z];
  const hookEnd=rest(2.12,.165,.150), butt=rest(-.18,.205,.118);
  addSpar(mesh,{from:butt,to:hookEnd,radius:t=>lerp(.0185,.0165,t),seed:8200,sides:9,steps:9,crook:.012,
    finish:t=>[.12,.25+.5*smooth(.25,.05,t),.25]});
  // Socket, spike and the hook itself.
  const [x,y,z]=hookEnd;
  addGeometry(mesh,roundStock({from:[x+.006,y,z-.09],to:[x,y,z+.01],radius:.0205,tip:.0185}),rust,vesselMaterial.rustedIron);
  addGeometry(mesh,roundStock({from:[x,y,z+.01],to:[x-.012,y,z+.12],radius:.012,tip:.004}),rust,vesselMaterial.rustedIron);
  agedCord(mesh,{points:[[x,y,z+.02],[x-.02,y+.02,z+.05],[x-.055,y+.035,z+.045],[x-.068,y+.030,z+.005]],radius:.0085,segments:10,tint:rust},vesselMaterial.rustedIron);
  const grip=rest(-.30,.165,.168), neck=rest(1.36,.225,.170), tip=rest(2.02,.265,.172);
  addSpar(mesh,{from:grip,to:neck,radius:t=>lerp(.019,.024,smooth(0,.2,t)),seed:8210,sides:9,steps:8,crook:.006,finish:t=>[.05,.85*smooth(.22,.08,t)+.1,.3]});
  const blade=shapedTimber({section:[[-.5,-.35],[-.44,-.5],[.44,-.5],[.5,-.35],[.5,.35],[.44,.5],[-.44,.5],[-.5,.35]],steps:6,frame:(u,v,t)=>{
    const wide=lerp(.044,.112,smooth(0,.35,t)), thick=lerp(.040,.013,smooth(0,.4,t)), at=neck.map((a,i)=>lerp(a,tip[i],t));
    const chewed=t===1?.012*wander(u*5,3):0;
    return {point:[at[0]-v*thick*.8+u*wide*.55,at[1]+u*wide*.83+v*thick*.55,at[2]+chewed],tint:[.05,t>.8?.4:.05,.3],cut:boardCut(8223,1.6+.66*t,u+.5)};
  }});
  addGeometry(mesh,blade,white,vesselMaterial.agedTimber);
  for(const station of [.12,1.20]){
    const a=rest(station,.195,.142), b=rest(station+.05,.195,.142);
    lashing(mesh,{at:a,along:b.map((v,i)=>v-a[i]),radius:.047,turns:4,rope:.0065,tint:hemp});
  }
}

/** The old hawser, flaked down by the stem. Each turn lies where the last one let it. */
function hawser(mesh,lines) {
  const points=Array.from({length:86},(_,i)=>{
    const a=i*.385, turn=a/TAU, r=.182-.020*(turn%3)+.007*wander(turn*2.7,3);
    const x=.27+r*Math.cos(a), z=2.62+.93*r*Math.sin(a);
    return new Vector3(x+.010*wander(turn*1.3,8),lines.deckSurface(z)+.018+.026*Math.floor(turn/2.999)+.004*wander(i*.6,1),z);
  });
  // Its end leaves the top turn along the lay and drops to the boards outside the coil.
  points.push(...[[.20,.128,2.765],[.105,.10,2.725],[.045,.035,2.64],[.035,.014,2.54],[.06,.014,2.44],[.03,.014,2.36],[-.05,.014,2.34],[-.12,.014,2.40]].map(([x,h,z])=>new Vector3(x,lines.deckSurface(z)+h,z)));
  agedCord(mesh,{points,radius:.0135,segments:640,sides:8,tint:[.150,.118,.080],cutEnds:true});
}

export function stowDeckGear(mesh,lines) {
  bucket(mesh,[-.50,lines.deckSurface(1.98),1.98]);
  toolBox(mesh,[.63,lines.cockpit.sole(-.64)+.012,-.64],.09);
  poles(mesh,lines);
  hawser(mesh,lines);
}
