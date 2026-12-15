import { BufferAttribute, CircleGeometry, CylinderGeometry, ExtrudeGeometry, LatheGeometry, Shape, Vector2, Vector3 } from 'three';
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import { TAU, add3, lerp, mix3, scale3, smooth } from '../../core/math.js';
import { vesselMaterial } from '../materials.js';
import { frames, stem } from './sloop-hull.js';
import { bevelledBeam, shapedTimber } from './timber.js';
import { layCord, roundStock } from './fittings.js';
import { addGeometry } from './to-mesh.js';

const capSection=[[-.076,-.008],[.018,-.008],[.021,-.003],[.018,0],[-.074,0],[-.078,-.002]];
const bladeOutline=[[.13,.043],[.12,-.16],[-.60,-.275],[-.91,-.37],[-1.04,-.24],[-.93,.039]];
const hoodProfile=[[.142,.130],[.158,.148],[.087,.209],[.082,.209],[.072,.229],[.061,.242]];
const brass=[.158,.119,.062],pane=[.47,.326,.166];
const white=[1,1,1];

function quarterKnees(mesh,lines,stern,beam,y,oak) {
  for(const side of [-1,1]){
    const width=.28,run=.32;
    const face=new Shape();
    face.moveTo(0,0);face.lineTo(width,0);
    face.quadraticCurveTo(.072,.061,0,run);face.closePath();
    const knee=new ExtrudeGeometry(face,{depth:.026,bevelThickness:.003,bevelSize:.003,bevelSegments:1,curveSegments:5});
    const p=knee.attributes.position;
    for(let i=0;i<p.count;i++){
      const z=stern+.05+p.getY(i),x=side*(lines.halfBeam(z)-.05-p.getX(i));
      const h=side>0?p.getZ(i):.026-p.getZ(i);
      p.setXYZ(i,x,y+.137+h,z);
    }
    addGeometry(mesh,toCreasedNormals(knee),oak,15);
  }
  const cap=bevelledBeam({width:2*beam+.022,height:.036,length:.095,bevel:.006});
  addGeometry(mesh,cap.translate(0,y+.182,stern+.0065),oak,vesselMaterial.transom);
}

/** Worn rail caps, clinched roves and stem shoe. Length and coaming in metres. */
export function buildRailWear(mesh,lines,{length,coaming},{wornOak,iron}) {
  const stern=-length/2,beam=lines.halfBeam(stern),y=lines.deck(stern);
  for(const side of [-1,1]){
    const cap=shapedTimber({section:capSection,steps:32,frame:(offset,drop,t)=>{
      const z=length*side*(t-.5),w=lines.halfBeam(z);
      // Taper the whole section into the stem, keeping the hollow bevel.
      const f=(.021-offset)/.099,rise=coaming+.005*f;
      const x=w+lerp(.021,-.078*smooth(0,.1,w),f);
      const rubbed=smooth(-.7,.8,Math.sin(2.7*z+side))*smooth(.25,1,w);
      const grain=offset<-.068?1.31:.73;
      return {point:[side*x,lines.deck(z)+rise+drop,z],
        tint:scale3(wornOak,drop<-.004?.62:grain+.58*rubbed)};
    }});
    addGeometry(mesh,cap,white,15);
    for(const z of frames)for(const dy of [-.07,.068]){
      const from=[side*(lines.halfBeam(z)+.005),lines.deck(z)+dy,z];
      const rove=roundStock({from,to:add3(from,[side*.008,0,0]),radius:.014,tip:.012,sides:7});
      addGeometry(mesh,rove,dy>0?[.084,.044,.026]:[.104,.034,.012],vesselMaterial.forgedIron);
    }
  }
  quarterKnees(mesh,lines,stern,beam,y,wornOak);
  const shoe=([h,d,r])=>[0,h,d-stern+.80*r];
  for(let i=1;i<stem.length;i++){
    const strip=roundStock({from:shoe(stem[i-1]),to:shoe(stem[i]),
      radius:stem[i-1][2]*.4,tip:stem[i][2]*.4,sides:6,open:true});
    addGeometry(mesh,strip,iron,2);
  }
}

/** A tapered blade in the local stock frame. Grip and tip are also used by the helmsman. */
export function buildRudder(mesh,carrier,stock,{oak,wornOak,iron}) {
  const profile=new Shape(bladeOutline.map(([height,aft])=>new Vector2(height,aft)));
  const blade=new ExtrudeGeometry(profile,{depth:.076,bevelOffset:-.010,bevelSize:.010,bevelThickness:.010,bevelSegments:1});
  const p=blade.attributes.position;
  for(let i=0;i<p.count;i++){
    const z=p.getY(i),thickness=.32+.68*smooth(-.275,-.038,z);
    p.setXYZ(i,(p.getZ(i)-.038)*thickness,p.getX(i),z);
  }
  addGeometry(mesh,toCreasedNormals(blade),oak,5);
  for(const h of [-.35,-.06]){
    const from=add3(stock,[0,h,0]);
    const bracket=roundStock({from,to:add3(from,[0,0,.102]),radius:.074,tip:.052,open:true});
    addGeometry(carrier,bracket,iron,2);
    const gudgeon=roundStock({from:[0,h-.055,0],to:[0,h+.051,0],radius:.066,open:true});
    addGeometry(mesh,gudgeon,iron,2);
  }
  // Offset the grip to starboard so the shaft clears the seated helmsman's hip at full lock.
  const heel=[0,.18,.40],tip=[.35,.32,1.16];
  addGeometry(mesh,roundStock({from:[0,.04,0],to:heel,radius:.064,tip:.045,sides:9}),oak,15);
  addGeometry(mesh,roundStock({from:heel,to:tip,radius:.046,tip:.031,sides:9}),wornOak,15);
  const strap=roundStock({from:[0,.172,.354],to:[0,.189,.449],radius:.053,tip:.05,sides:10});
  addGeometry(mesh,strap,iron,vesselMaterial.forgedIron);
  return {tip,grip:mix3(heel,tip,.8)};
}

/** The octagonal lantern remains lit on its carrier when the vented hood is removed. */
export function buildSternLantern(cover,carrier,centre,transomY,{iron,oak}) {
  const [x,y,z]=centre,size=.68;
  const point=(r,h,a=0)=>[x+size*r*Math.sin(a),y+size*h,z+size*r*Math.cos(a)];
  const hook=roundStock({from:[.72,1.306,z],to:[x,1.306,z],radius:.018,tip:.014,sides:6,open:true});
  addGeometry(carrier,hook,iron,2);
  addGeometry(carrier,roundStock({from:[.72,transomY,z],to:[.72,1.38,z],radius:.030,tip:.023,sides:7,open:true}),oak,15);
  for(const [lo,hi,r0,r1,tint] of [[-.185,-.155,.077,.124,brass],[-.155,-.124,.124,.101,iron]]){
    addGeometry(carrier,roundStock({from:point(0,lo),to:point(0,hi),radius:r0*size,tip:r1*size}),tint,2);
  }
  const glass=new CylinderGeometry(.14*size,.099*size,.254*size,8,1,true).toNonIndexed();
  const colors=new BufferAttribute(new Float32Array(glass.attributes.position.count*3),3);
  for(let i=0;i<colors.count;i++)colors.setXYZ(i,...scale3(pane,.89+.09*Math.cos(Math.floor(i/6)*2)));
  glass.setAttribute('color',colors);
  addGeometry(carrier,glass.translate(x,y+.003*size,z),white,3);
  for(let i=0;i<8;i++){
    const a=i*TAU/8;
    const bar=roundStock({from:point(.099,-.124,a),to:point(.14,.130,a),radius:.009*size,tip:.008*size,sides:6,open:true});
    addGeometry(carrier,bar,brass,2);
    if(i%2===0){
      const stud=roundStock({from:point(.055,.23,a),to:point(.055,.259,a),radius:.008*size,tip:.005*size,sides:5,open:true});
      addGeometry(cover,stud,brass,2);
    }
  }
  const hood=new LatheGeometry(hoodProfile.map(([r,h])=>new Vector2(size*r,size*h)),8);
  const shade=toCreasedNormals(hood.translate(x,y,z));
  const tint=new BufferAttribute(new Float32Array(shade.attributes.position.count*3),3);
  // The copper rims and the iron skirt share a profile, with a sharp change of metal.
  for(let i=0;i<tint.count;i+=3){
    const mid=(shade.attributes.position.getY(i)+shade.attributes.position.getY(i+1)+shade.attributes.position.getY(i+2))/3;
    const metal=mid>y+size*.148 && mid<y+size*.209?iron:brass;
    for(let j=0;j<3;j++)tint.setXYZ(i+j,...metal);
  }
  shade.setAttribute('color',tint);
  addGeometry(cover,shade,white,2);
  for(const [r,h,sign] of [[.142,.130,1],[.061,.242,-1]]){
    addGeometry(cover,new CircleGeometry(size*r,8).rotateX(sign*Math.PI/2).translate(...point(0,h)),brass,2);
  }
  const lid=roundStock({from:point(0,.253),to:point(0,.269),radius:.081*size,tip:.042*size});
  addGeometry(cover,lid,iron,2);
}

/** Counter-wound coir fender, hanging between the original two rail eyes. */
export function hangFender(mesh,lines,station) {
  const middle=t=>{
    const z=station+(t-.5)*.59,sag=Math.sin(Math.PI*t);
    return [-lines.halfBeam(z)-.042-.063*sag,lines.deck(z)+.08-.071*sag,z];
  };
  const radius=t=>.025+.078*Math.pow(Math.max(0,Math.sin(Math.PI*t)),.62);
  const profile=Array.from({length:11},(_,i)=>new Vector2(radius(i/10)*.95,i/10));
  const body=new LatheGeometry(profile,12),p=body.attributes.position;
  for(let i=0;i<p.count;i++){
    const [x,y,z]=middle(p.getY(i));
    p.setXYZ(i,x+p.getX(i),y-p.getZ(i),z);
  }
  addGeometry(mesh,toCreasedNormals(body),[.125,.089,.052],0);
  for(const hand of [-1,1])for(let strand=0;strand<6;strand++){
    const points=Array.from({length:37},(_,i)=>{
      const t=i/36,c=middle(t),a=TAU*(strand/6+hand*1.5*t);
      const r=radius(t)+.007*hand*Math.cos(18*Math.PI*t);
      return new Vector3(c[0]+r*Math.cos(a),c[1]+r*Math.sin(a),c[2]);
    });
    layCord(mesh,{points,radius:.014,segments:36,sides:5,tone:hand<0?.063:.109});
  }
  for(const t of [0,1]){
    const [x,y,z]=middle(t),end=t?1:-1,rail=-lines.halfBeam(z),cap=lines.deck(z)+.218;
    const throat=new Vector3(x+.006,y+.045,z+end*.038);
    const points=[new Vector3(x,y,z),throat,new Vector3(rail-.029,cap,z+end*.064),
      new Vector3(rail+.064,cap+.014,z+end*.074),new Vector3(rail+.095,cap-.04,z+end*.069),
      new Vector3(rail+.085,cap-.138,z+end*.024)];
    layCord(mesh,{points,radius:.012,segments:12,tone:.153});
    const whipping=new CylinderGeometry(.021,.022,.036,8);
    addGeometry(mesh,whipping.translate(throat.x,throat.y,throat.z),[.086,.063,.041],2);
  }
}
