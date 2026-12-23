import { BufferAttribute, CircleGeometry, CylinderGeometry, ExtrudeGeometry, LatheGeometry, Shape, Vector2, Vector3 } from 'three';
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import { TAU, add3, lerp, mix3, scale3, smooth } from '../../core/math.js';
import { vesselMaterial } from '../materials.js';
import { frames, sloopStock, stem } from './sloop-hull.js';
import { bevelledBeam, shapedTimber } from './timber.js';
import { addSpar, boardCut, buttedStations, sawn, sweptTimber, wander } from './aged-timber.js';
import { layCord, roundStock } from './fittings.js';
import { addGeometry } from './to-mesh.js';

const capSection=[[-.076,-.008],[.018,-.008],[.021,-.003],[.018,0],[-.074,0],[-.078,-.002]];
// Half thickness (fraction of 76 mm) and place across one plank of the blade.
const bladeSection=[[-.5,.04],[-.42,0],[.42,0],[.5,.04],[.5,.96],[.42,1],[-.42,1],[-.5,.96]];
const hoodProfile=[[.142,.130],[.158,.148],[.087,.209],[.082,.209],[.072,.229],[.061,.242]];
const brass=[.158,.119,.062],pane=[.47,.326,.166];
const white=[1,1,1], {rust}=sloopStock;

function quarterKnees(mesh,lines,stern,beam,y) {
  for(const side of [-1,1]){
    const width=.28,run=.32;
    const face=new Shape();
    face.moveTo(0,0);face.lineTo(width,0);
    face.quadraticCurveTo(.072,.061,0,run);face.closePath();
    const knee=new ExtrudeGeometry(face,{depth:.026,bevelThickness:.003,bevelSize:.003,bevelSegments:1,curveSegments:5});
    const solid=sawn(knee,{seed:6700+(side>0?9:0),grain:'x',coat:.25,rub:.3}), p=solid.attributes.position;
    for(let i=0;i<p.count;i++){
      const z=stern+.05+p.getY(i),x=side*(lines.halfBeam(z)-.05-p.getX(i));
      const h=side>0?p.getZ(i):.026-p.getZ(i);
      p.setXYZ(i,x,y+.137+h,z);
    }
    addGeometry(mesh,toCreasedNormals(solid),white,vesselMaterial.agedTimber);
  }
  const cap=sawn(bevelledBeam({width:2*beam+.022,height:.036,length:.095,bevel:.008}),{seed:6720,grain:'x',coat:.1,rub:.42});
  addGeometry(mesh,cap.translate(0,y+.182,stern+.0065),white,vesselMaterial.agedTimber);
}

/** Worn rail caps, clinched roves and stem shoe. Length and coaming in metres. */
export function buildRailWear(mesh,lines,{length,coaming}) {
  const stern=-length/2,beam=lines.halfBeam(stern),y=lines.deck(stern);
  for(const side of [-1,1]){
    // Three lengths of rail. The one by the shrouds, where nets and hands come aboard, has been renewed.
    const joints=[stern,-1.31,1.12+.3*side,length/2];
    for(let k=0;k<3;k++){
      const run=joints[k+1]-joints[k], knots=buttedStations(run,.11,.005), last=knots.length-1;
      const seed=6740+k*17+(side>0?60:0), fresh=side<0&&k===1;
      const cap=shapedTimber({section:capSection,steps:last,frame:(offset,drop,t)=>{
        const n=Math.round((side>0?t:1-t)*last), z=joints[k]+run*knots[n], w=lines.halfBeam(z);
        const sunk=n===0&&k>0 || n===last&&k<2;
        // Taper the whole section into the stem, keeping the hollow bevel.
        const f=(.021-offset)/.099,rise=coaming+.005*f;
        // Sheets, nets and mooring lines have worn hollows in the outer edge.
        const gnawed=offset>.01?.016*smooth(.25,1,wander(z*3.7,side+31))*smooth(.2,.6,w):0;
        const x=w+lerp(.021,-.078*smooth(0,.1,w),f)-gnawed;
        const rubbed=.42+.38*wander(z*1.3,side+6)+(gnawed>.002?.35:0);
        return {point:[side*x,lines.deck(z)+rise+drop-(sunk?.004:0)+(fresh?.0025:0),z],
          tint:[.10,sunk?-.6:drop<-.004?-.3:rubbed,fresh?.8:.12+.1*k],cut:boardCut(seed,z,f)};
      }});
      addGeometry(mesh,cap,white,vesselMaterial.agedTimber);
    }
    // Roves of the clenched nails, sunk nearly flush.
    for(const z of frames)for(const dy of [-.07,.068]){
      const from=[side*(lines.halfBeam(z)+.004),lines.deck(z)+dy,z];
      const rove=roundStock({from,to:add3(from,[side*.0065,0,0]),radius:.0115,tip:.009,sides:7});
      addGeometry(mesh,rove,dy>0?[.084,.044,.026]:[.104,.034,.012],vesselMaterial.rustedIron);
    }
  }
  quarterKnees(mesh,lines,stern,beam,y);
  const shoe=sweptTimber({rows:stem.map(([h,d,r])=>[h,d-stern+.80*r,r*.36]),seed:0,history:rust,sides:8});
  addGeometry(mesh,shoe,white,vesselMaterial.rustedIron);
}

/** A tapered blade in the local stock frame. Grip and tip are also used by the helmsman. */
export function buildRudder(mesh,carrier,stock,{iron}) {
  // Two planks, drifted together and strapped. The pitch below the load line has kept; above it the wood is bare.
  const trailing=h=>h>-.6?lerp(-.275,-.16,smooth(-.6,.12,h)):h>-.91?lerp(-.37,-.275,(h+.91)/.31):lerp(-.24,-.37,(h+1.04)/.13);
  const thickness=z=>.32+.68*smooth(-.275,-.038,z), seam=-.105;
  for(const after of [false,true]){
    const blade=shapedTimber({section:bladeSection,steps:14,frame:(half,f,t)=>{
      const reach=lerp(-1,.125,t), z=after?lerp(trailing(reach),seam-.001,f):lerp(seam+.001,.041,f);
      const h=lerp(lerp(-1.04,-.93,smooth(-.24,.039,z)),.125,t);
      const wet=1-smooth(-.50,-.36,h), nibbled=after&&f<.05?.012*Math.max(0,wander(h*7,3)):0;
      return {point:[-half*.076*thickness(z),h,z+nibbled],tint:[lerp(.35,1,wet),(f<.02||f>.98?-.5:0)-.35*wet,after?.4:.1],
        cut:boardCut(after?6810:6823,h,f)};
    }});
    addGeometry(mesh,blade,white,vesselMaterial.agedTimber);
  }
  for(const h of [-.35,-.06]){
    const from=add3(stock,[0,h,0]);
    const bracket=roundStock({from,to:add3(from,[0,0,.102]),radius:.074,tip:.052,open:true});
    addGeometry(carrier,bracket,rust,vesselMaterial.rustedIron);
    const gudgeon=roundStock({from:[0,h-.055,0],to:[0,h+.051,0],radius:.066,open:true});
    addGeometry(mesh,gudgeon,iron,vesselMaterial.rustedIron);
    const strap=bevelledBeam({width:.088,height:.044,length:.22,bevel:.004}), p=strap.attributes.position;
    for(let i=0;i<p.count;i++){ const z=p.getZ(i)-.085; p.setXYZ(i,p.getX(i)*thickness(z)+Math.sign(p.getX(i))*.003,h+p.getY(i),z); }
    addGeometry(mesh,strap,rust,vesselMaterial.rustedIron);
  }
  // Offset the grip to starboard so the shaft clears the seated helmsman's hip at full lock.
  const heel=[0,.18,.40],tip=[.35,.32,1.16];
  addSpar(mesh,{from:[0,.04,0],to:heel,radius:t=>lerp(.064,.045,t),seed:6850,finish:()=>[.35,.15,.12],sides:10,steps:4,crook:0},vesselMaterial.agedTimber);
  // Thirty years of one man's hand.
  addSpar(mesh,{from:heel,to:tip,radius:t=>lerp(.046,.031,t)-.0025*smooth(.55,.8,t),seed:6860,finish:t=>[0,.25+.75*smooth(.35,.75,t),.80],sides:10,steps:10,crook:0},vesselMaterial.agedTimber);
  const strap=roundStock({from:[0,.172,.354],to:[0,.189,.449],radius:.053,tip:.05,sides:10});
  addGeometry(mesh,strap,rust,vesselMaterial.rustedIron);
  return {tip,grip:mix3(heel,tip,.8)};
}

/** The octagonal lantern remains lit on its carrier when the vented hood is removed. */
export function buildSternLantern(cover,carrier,centre,transomY,{iron}) {
  const [x,y,z]=centre,size=.68;
  const point=(r,h,a=0)=>[x+size*r*Math.sin(a),y+size*h,z+size*r*Math.cos(a)];
  const hook=roundStock({from:[.72,1.306,z],to:[x,1.306,z],radius:.018,tip:.014,sides:6,open:true});
  addGeometry(carrier,hook,rust,vesselMaterial.rustedIron);
  addSpar(carrier,{from:[.72,transomY,z],to:[.72,1.38,z],radius:t=>lerp(.030,.024,t),seed:6880,finish:()=>[.3,.1,.1],sides:9,steps:5});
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
    addGeometry(mesh,whipping.translate(throat.x,throat.y,throat.z),[.086,.063,.041],vesselMaterial.agedCord);
  }
}
