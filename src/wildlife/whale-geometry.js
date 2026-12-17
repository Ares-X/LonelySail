import { BufferAttribute, BufferGeometry } from 'three';
import { addGeometry } from '../vessels/parts/to-mesh.js';
import { TAU, lerp, mix3, smooth } from '../core/math.js';

// Material 6 receives uBend and uFluke in the vessel vertex shader.
const whaleSkin=6, back=[.022,.024,.028];
const stations=40;
// Metres in the swimming pose (+z towards the head). The vertex shader
// bends the tail in this frame; the blowhole belongs to the moving whale.

// Each fin section gives half-span x, centre y, leading z, trailing z and half-thickness (cm).
const pectoral=[
  [110,-47,267,130,18],[173,-62,279,92,19],[242,-83,254,44,17],
  [315,-111,207,13,13],[396,-143,130,-12,9],[473,-176,61,-36,6],[528,-210,-19,-30,1.8]
];
const fluke=[
  [1,0,-695,-821,22],[36,1.2,-707,-870,22],[108,5,-720,-891,18],
  [184,14,-769,-915,13],[259,22,-826,-930,7.3],[310,32,-895,-913,2.2]
];
// The hooked dorsal is a fan around a heel buried in the hump, in metres.
const dorsalRim=[[0,1.45,-1.55],[0,1.90,-2.99],[0,2.13,-3.57],[0,1.47,-3.29],[0,1.13,-4.13]];
const dorsalFan=[1,2,0, 0,2,3, 0,3,4, 0,4,5];

// MeshGeometry.grid joins the two samples on each seam for lighting.
// Leave ring positions at full precision until the normal sums are complete.
function addRings(mesh,profiles,steps,flip) {
  const points=[], tints=[];
  profiles.forEach((sample,i)=>{
    points[i]=[]; tints[i]=[];
    for(let j=0;j<=steps;j++){
      const angle=j/steps*TAU;
      [points[i][j],tints[i][j]]=sample(Math.cos(angle),Math.sin(angle),angle);
    }
  });
  mesh.grid(points,tints,whaleSkin,flip);
}

function bodySection(_,i) {
  const t=i/stations, z=15*t-7.6;
  const radius=1.6*Math.sin(Math.PI*t**.72)**.85+.12;
  const arch=.30*Math.exp(-((z-.85)**2)/9.6)+.16*Math.exp(-((z+2.9)**2)/1.1);
  const rostrum=.34*smooth(2.5,5.8,z)*(1-smooth(6.6,7.4,z));
  return (across,up,angle)=>{
    const x=across*(radius*1.05+rostrum);
    const y=up*radius*(z>3 ? .78 : .9)*(up<0 ? .95 : 1)+arch*Math.max(up,0)**2+(z>4?(z-4)*-.06:0);
    let colour=mix3(back,[.5,.5,.52],smooth(-.1,-.6,up)*.85);
    // The lighter grooves stop before the tail stock.
    if(up<-.4 && z>-2 && z<5) colour=mix3(colour,[.35,.36,.38],.5*Math.abs(Math.sin(angle*14)));
    return [[x,y,z],colour];
  };
}

export function addWhale(mesh) {
  addRings(mesh,Array.from({length:stations+1},bodySection),18,true);
  for(const side of [1,-1]) for(const sections of [pectoral,fluke]){
    addRings(mesh,sections.map(([x,y,front,aft,height])=>(across,up)=>[
      [x*side/100,y/100+height/100*up,lerp(aft,front,.5+.5*across)/100],
      mix3(back,[.55,.55,.57],smooth(.14,-.85,up)*(sections===fluke ? .78 : .92))
    ]),12,side<0);
  }
  for(const side of [-1,1]){
    const rim=[[side*.26,1.1,-2.94],...dorsalRim];
    const positions=new BufferAttribute(new Float64Array(dorsalFan.flatMap(i=>rim[i])),3);
    // Split the faces at each ridge. Rounding the face normals to Float32
    // before normalisation changes the light at the tip, so match position precision.
    const fin=new BufferGeometry().setAttribute('position',positions).setAttribute('normal',positions.clone());
    fin.computeVertexNormals();
    addGeometry(mesh,fin,back,whaleSkin);
  }
}
