// The iron grate over the hearth and the fish on it, for as long as CampCooking has a round going.
// Campsite metres, as in camp-furniture.js.
import {BufferGeometry,Color,CylinderGeometry,DoubleSide,Float32BufferAttribute,Group,Mesh,MeshStandardMaterial,Quaternion,Vector3} from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {clamp,smooth} from '../../core/math.js';
import {fishingSpecies} from '../../fishing/species.js';
import {FishingVisual} from '../../voyage/aboard.js';
import {disposeCampProps} from './camp-assets.js';

// The grate clears the last of the four logs. Its legs stand in the ash, inside the stones.
const HEIGHT=.43, LONG=.31, WIDE=.18, GAP=.062/2, WIRE=.0045;
const TURN_SECONDS=.6;

function makeGrate(ground) {
  const parts=[], up=new Vector3(0,1,0), turn=new Quaternion();
  const bar=(a,b,radius,tint)=>{
    const run=b.clone().sub(a), g=new CylinderGeometry(radius,radius,run.length(),7,1).toNonIndexed();
    g.applyQuaternion(turn.setFromUnitVectors(up,run.normalize()));
    const middle=a.clone().lerp(b,.5), colour=new Color(tint);
    g.translate(middle.x,middle.y,middle.z);
    const colours=new Float32Array(g.attributes.position.count*3);
    for(let i=0;i<colours.length;i+=3)colour.toArray(colours,i);
    g.setAttribute('color',new Float32BufferAttribute(colours,3));
    parts.push(g);
  };
  const at=(x,z,y=HEIGHT)=>new Vector3(x,y,z);
  for(const side of [-1,1]) {
    bar(at(-LONG,side*WIDE),at(LONG,side*WIDE),.008,0x3a3430);
    bar(at(side*LONG,-WIDE),at(side*LONG,WIDE),.008,0x3a3430);
    for(const end of [-1,1]) {
      const x=end*LONG,z=side*WIDE;
      bar(at(x,z,HEIGHT+.006),at(x*1.07,z*1.12,ground(x,z)-.03),.0085,0x352c27);
    }
  }
  const count=Math.round(2*LONG/GAP);
  for(let i=1;i<count;i++) {
    const x=-LONG+2*LONG*i/count;
    bar(at(x,-WIDE),at(x,WIDE),WIRE,i%3?0x45403b:0x4d3a2d);
  }
  const geometry=mergeGeometries(parts);
  for(const part of parts)part.dispose();
  return new Mesh(geometry,new MeshStandardMaterial({vertexColors:true,roughness:.62,side:DoubleSide}));
}

// The catch itself, the mesh of the same species in the water, at the length of its weight.
// Its UV runs across the two flanks (+1 is the side first put to the fire) and along the body.
function makeFish({id,kg}) {
  const species=fishingSpecies.find(fish=>fish.id===id), flat=species.shape==='flatfish';
  const {p,n,c,m}=FishingVisual.buildFish(species);
  const across=i=>flat ? -p[i+1] : p[i];
  let half=0;
  for(let i=0;i<p.length;i+=3)if(m[i/3]===1)half=Math.max(half,Math.abs(across(i)));
  const uv=[];
  for(let i=0;i<p.length;i+=3)uv.push(across(i)/half,p[i+2]);
  const geometry=new BufferGeometry();
  for(const [name,values,size] of [['position',p,3],['normal',n,3],['color',c,3],['uv',uv,2]])
    geometry.setAttribute(name,new Float32BufferAttribute(values,size));
  // A fish longer than the grate is shown at the length that fits.
  const length=Math.min(Math.cbrt(kg/species.mass),2*LONG-.04);
  const mesh=new Mesh(geometry,new MeshStandardMaterial({vertexColors:true,roughness:.46,side:DoubleSide}));
  mesh.scale.setScalar(length);
  mesh.userData.roast=[0,0,GAP/length,1];
  return {mesh,rest:HEIGHT+WIRE+half*length,down:flat ? 0 : -Math.PI/2};
}

export function makeCampGrill(ground,prepare) {
  const group=new Group(), laid=new Group();
  laid.rotation.y=Math.PI/2+.16;
  group.add(makeGrate(ground),laid);group.visible=false;
  prepare(group);
  let round=null,fish=null,side=0,turned=-Infinity;
  function clear() {
    if(fish)disposeCampProps(fish.mesh);
    laid.clear();fish=null;
  }
  return {
    group,
    update(next,elapsed) {
      group.visible=!!next;
      if(next!==round) {
        clear();round=next;side=0;turned=-Infinity;
        if(round){fish=makeFish(round);laid.add(fish.mesh);prepare(laid);}
      }
      if(!round)return;
      if(round.side!==side){side=round.side;turned=elapsed;}
      const t=clamp((elapsed-turned)/TURN_SECONDS,0,1), over=smooth(0,1,t);
      fish.mesh.rotation.z=fish.down+Math.PI*(side ? over : 1+over);
      fish.mesh.position.y=fish.rest+.11*Math.sin(Math.PI*t);
      [fish.mesh.userData.roast[0],fish.mesh.userData.roast[1]]=round.faces;
    },
    dispose() {clear();disposeCampProps(group);}
  };
}
