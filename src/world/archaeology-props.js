import { disposeVoyageObject, loadVoyageGLTF } from '../render/scene/index.js';
import { TAU, lerp, norm3, scale3 } from '../core/math.js';
import { pearlFinish } from '../shaders/vessels.js';
import { vesselMaterial } from '../vessels/materials.js';
import { MeshBuilder } from '../vessels/geometry.js';
import { ihash } from '../core/noise.js';
import { Islands } from './coastlines.js';
import { Archaeology } from '../voyage/aboard.js';

/* ---------- Small fixed discoveries: carved stone, worn wood and glazed clay ---------- */
async function loadKilnWreck() {
  const {scene}=await loadVoyageGLTF('assets/archaeology/kiln-wreck.glb');
  try {
    // The shipped model has one baked mesh in site-local metres. Its palette
    // feeds the same wet timber material as the ribs and the broken mast.
    const geometry=scene.children[0]?.geometry;
    const positions=geometry?.getAttribute('position'), normals=geometry?.getAttribute('normal');
    const colours=geometry?.getAttribute('color'), indices=geometry?.index;
    if (!positions || normals?.count!==positions.count || colours?.count!==positions.count ||
        !indices?.count || indices.count%3!==0) throw Error('Invalid kiln wreck hull geometry');
    return {positions,normals,colours,indices};
  } finally {
    disposeVoyageObject(scene);
  }
}

function addKilnWreckHull(builder,hull,ground) {
  const {positions,normals,colours,indices}=hull;
  const slopeX=(ground(2,0)-ground(-2,0))/4, slopeZ=(ground(0,2)-ground(0,-2))/4;
  const vertices=Array.from({length:positions.count},(_,i)=>{
    const x=positions.getX(i), z=positions.getZ(i), ny=normals.getY(i);
    return {
      point:[x,positions.getY(i)+ground(x,z)-.46,z],
      normal:norm3([normals.getX(i)-ny*slopeX,ny,normals.getZ(i)-ny*slopeZ]),
      colour:[colours.getX(i),colours.getY(i),colours.getZ(i)]
    };
  });
  for (let i=0;i<indices.count;i+=3) {
    const a=vertices[indices.getX(i)], b=vertices[indices.getX(i+1)], c=vertices[indices.getX(i+2)];
    builder.tri(a.point,b.point,c.point,[a.colour,b.colour,c.colour],15,[a.normal,b.normal,c.normal]);
  }
}

function buildArchaeologyProp(kind,wreckHull) {
  const b=new MeshBuilder(), tar=[.105,.072,.047], wood=[.293,.199,.118], copper=[.251,.149,.085];
  const basalt=[.210,.204,.191], mortar=[.118,.111,.100], tile=[.68,.66,.54];
  if(kind==='bottle'){
    const glass=[.14,.39,.28], cord=[.531,.347,.173];
    const rings=[[-.58,.083],[-.53,.22],[-.41,.27],[.24,.26],[.38,.17],[.49,.10],[.68,.088]];
    for(let i=1;i<rings.length;i++){
      const [a,r0]=rings[i-1], [z,r1]=rings[i];
      b.cyl([a,.13,0],[z,.13,0],r0,r1,14,glass,vesselMaterial.parcelGlass,true);
    }
    b.cyl([.655,.13,0],[.82,.13,0],.083,.077,10,wood,0,true);
    b.cord([[.54,.16,-.07],[.58,.23,.03],[.62,.12,.11],[.61,.05,-.02],
      [.55,.18,-.08],[.56,.53,-.15],[.73,.66,-.42],[.32,.61,-.49],[.08,.40,-.30]],.029,.85,7);
    b.cyl([.512,.13,0],[.56,.13,0],.116,.116,10,cord,0,true);
  }else if(kind==='light'){
    const octagon=(i,r,y)=>[r*Math.cos(i*TAU/8),y,r*Math.sin(i*TAU/8)];
    b.cyl([0,-.20,0],[0,.48,0],2.25,2.12,8,basalt,0,true);
    for(let ring=0;ring<13;ring++){
      const y=.45+ring*.37, r=2.05-ring*.064;
      for(let j=0;j<8;j++){
        const notch=(j===2 || j===3) && ring>8 || (j===4 && ring>10) || (j===1 && ring>11);
        if(notch)continue;
        const tone=scale3(basalt,.80+.28*ihash(j,ring,261));
        b.quad(octagon(j,r,y),octagon(j+1,r,y),octagon(j+1,r-.037,y+.342),octagon(j,r-.037,y+.342),tone,0);
        if(ring<12) b.quad(octagon(j,r-.055,y+.337),octagon(j+1,r-.055,y+.337),
          octagon(j+1,r-.063,y+.375),octagon(j,r-.063,y+.375),mortar,0);
        b.quad(octagon(j,r-.32,y),octagon(j,r-.32,y+.37),octagon(j+1,r-.32,y+.37),octagon(j+1,r-.32,y),mortar,0);
        b.quad(octagon(j,r,y+.343),octagon(j+1,r,y+.343),octagon(j+1,r-.32,y+.367),octagon(j,r-.32,y+.367),tone,0);
      }
    }
    // The navigation plate sits on the north octagon face, following its taper.
    const plateStart=b.p.length, turn=TAU/16, pc=Math.cos(turn), ps=Math.sin(turn);
    const taper=.064*pc/.37, faceOffset=2.05*pc+.45*taper+.014;
    b.box(-.67,.77,1.64,.67,1.62,1.73,wood,15);
    b.box(-.57,.86,1.72,.57,1.50,1.765,tile,0);
    for(const sign of [-1,0,1])
      b.cyl([sign*.24,1.01,1.776],[sign*.24,1.39,1.776],.036,.036,6,tar,0);
    for(const offset of [-.23,.14])
      b.cyl([-.22,1.12+offset,1.784],[.24,1.12+offset,1.784],.049,.035,6,copper,0);

    for(let i=plateStart;i<b.p.length;i+=3){
      const [x,y,z]=[b.p[i],b.p[i+1],b.p[i+2]];
      const depth=z-1.73+faceOffset-taper*y;
      b.p[i]=pc*x+ps*depth; b.p[i+2]=-ps*x+pc*depth;
      const [nx,ny,nz]=[b.n[i],b.n[i+1],b.n[i+2]];
      const normal=norm3([pc*nx+ps*nz,ny+taper*nz,-ps*nx+pc*nz]);
      b.n[i]=normal[0];b.n[i+1]=normal[1];b.n[i+2]=normal[2];
    }
    b.cyl([-.30,5.16,-.63],[-.30,5.71,-.63],.24,.047,9,copper,0,true);
    b.cyl([-.67,5.09,-.69],[.15,5.09,-.69],.056,.039,7,tar,0);
  }else{
    // Broken ribs lay over an exposed bedrock shelf. Offset the bottom
    // of each rib into its surveyed foothold so none float over the reef.
    const {x,z,yaw}=Archaeology.props.wreck, base=Islands.chartDepth(x,z);
    const cos=Math.cos(yaw),sin=Math.sin(yaw);
    const ground=(x0,z0)=>Islands.chartDepth(x+x0*cos+z0*sin,z-x0*sin+z0*cos)-base;
    const wreckWood=wreckHull?[.222,.154,.101]:wood;
    if (wreckHull) {
      addKilnWreckHull(b,wreckHull,ground);
      const bed=(x0,z0)=>[x0,ground(x0,z0)+.07,z0];
      const keel=[bed(-.27,-4.8),bed(-.35,-1.9),bed(-.28,1.7),bed(-.39,3.8)];
      for (let i=1;i<keel.length;i++) b.cyl(keel[i-1],keel[i],.204,.183,7,tar,15,true);
      // Detached ends of the strakes have sunk into the shelf between the
      // two sections. Keep the exposed shards aligned with the broken keel.
      for (const [a,c,width] of [
        [bed(-2.38,-3.19),bed(-1.94,-2.13),.094],
        [bed(-1.49,-1.83),bed(-2.11,-.66),.074],
        [bed(-1.92,.46),bed(-2.62,1.78),.103],
        [bed(-1.88,1.71),bed(-1.94,2.98),.096],
        [bed(.40,-2.09),bed(.88,-.94),.068]
      ]) b.cyl(a,c,width,.027,5,scale3(wreckWood,.72),15,true);
    }
    const curve=(z0,a,rise)=>{
      const centre=-.7+.16*z0, breadth=2.1+.65*Math.sin(Math.PI*(z0+7)/15);
      const x0=centre+breadth*Math.sin(a);
      return [x0,ground(centre,z0)+.22+rise*(1-Math.cos(a)),z0];
    };
    const iron=[.075,.052,.037];
    for(let i=0;i<12;i++){
      const z0=-7.2+i*1.31;
      if (wreckHull && (z0 < -3 || z0 > 3.6)) continue;
      const start=-1.18-.22*ihash(i,0,475), end=.97+.38*ihash(i,1,475);
      const rise=2.8+.54*ihash(i,2,475);
      for(let j=0;j<12;j++){
        const p=curve(z0,lerp(start,end,j/12),rise), q=curve(z0,lerp(start,end,(j+1)/12),rise);
        b.cyl(p,q,.148,.136,7,i%3===0?tar:wreckWood,15);
      }
      if (wreckHull) {
        // Corroded fastening heads survive on the exposed frame joints.
        for (const a of [-.97,-.68]) {
          const [x0,y0]=curve(z0,a,rise);
          b.cyl([x0-.136,y0,z0],[x0-.159,y0,z0],.030,.023,5,iron,vesselMaterial.forgedIron,true);
        }
        const splitEnd=curve(z0,start,rise), inside=curve(z0,start+.035,rise);
        b.cyl(inside,splitEnd,.145,.122,7,scale3(wreckWood,.98),15,true);
      }
    }
    for(let j=0;j<7;j++){
      if (wreckHull && j!==1 && j!==4 && j!==6) continue;
      const a=lerp(-.98,.75,j/6), start=wreckHull ? -3.22 : -6.55;
      const runs=wreckHull ? 3 : 5;
      for(let i=0;i<runs;i++){
        const z0=start+1.23*i, p=curve(z0,a,3.13), q=curve(z0+1.23,a,3.13);
        b.cyl(p,q,.16,.18,7,scale3(wreckWood,.62+.10*j),15);
      }
    }
    const mastY=ground(-.2,-.87)+.62;
    b.cyl([-.2,mastY,-.87],[-1.35,mastY+5.8,1.3],.195,.134,11,wreckWood,15);
    if (wreckHull) {
      const split=[.41,.24,.53,.14,.29], exposedOak=[.246,.174,.113];
      for (let i=0;i<split.length;i++) {
        const a=i*TAU/split.length, dx=.095*Math.cos(a), dz=.095*Math.sin(a);
        b.cyl([-1.34+dx,mastY+5.73,1.29+dz],
          [-1.45+1.52*dx,mastY+5.77+split[i],1.48+1.52*dz],.062,.009,5,exposedOak,15,true);
      }
      b.cord([[-1.35,mastY+5.62,1.28],[-2.67,mastY+2.67,-.69],[-3.08,mastY+.94,-1.92],
        [-2.90,mastY+.70,-2.70]],.038,.43,7);
    } else {
      b.cyl([-1.35,mastY+5.8,1.3],[-1.64,mastY+6.45,1.94],.134,.023,8,tile,0);
      b.cord([[-1.35,mastY+5.62,1.28],[-3.2,mastY+2.98,-1.06],[-2.9,mastY+.83,-2.7]],.047,.68,7);
    }
    b.box(-.52,mastY+.20,-1.48,.19,mastY+.28,-.61,tar,0);
    b.cyl([-.16,mastY+.27,-1.07],[-.16,mastY+.46,-1.07],.32,.285,18,tile,pearlFinish.bronze,true);
    const blue=[.065,.216,.28];
    for(let j=0;j<24;j++){
      const a=j*TAU/24;
      b.cyl([-.16+.223*Math.cos(a),mastY+.46,-1.07+.223*Math.sin(a)],
        [-.16+.224*Math.cos(a+.24),mastY+.46,-1.07+.224*Math.sin(a+.24)],.024,.024,5,blue,0);
    }
  }
  return b.build();
}

export { buildArchaeologyProp, loadKilnWreck };
