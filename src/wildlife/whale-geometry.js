import { BufferAttribute, BufferGeometry } from 'three';
import { TAU, lerp, mix3, smooth } from '../core/math.js';
import { addGeometry } from '../vessels/parts/to-mesh.js';

// Material 6 receives uBend and uFluke in the vessel vertex shader.
const whaleSkin=6, back=[.022,.024,.028], underside=[.55,.55,.57];
// Metres in the swimming pose (+z towards the head). The vertex shader
// bends the tail in this frame; the blowhole belongs to the moving whale.
const tail=-7.6, nose=7.4, stations=40, sides=18;
// Each fin section gives half-span x, centre y, leading z, trailing z and half-thickness.
const pectoral=[
  [1.10,-.47,2.67,1.30,.18],[1.73,-.62,2.79,.92,.19],[2.42,-.83,2.54,.44,.17],
  [3.15,-1.11,2.07,.13,.13],[3.96,-1.43,1.30,-.12,.09],[4.73,-1.76,.61,-.36,.06],[5.28,-2.10,-.19,-.30,.018]
];
const fluke=[
  [.01,0,-6.95,-8.21,.22],[.36,.012,-7.07,-8.70,.22],[1.08,.05,-7.20,-8.91,.18],
  [1.84,.14,-7.69,-9.15,.13],[2.59,.22,-8.26,-9.30,.073],[3.10,.32,-8.95,-9.13,.022]
];
const dorsalRim=[[0,1.45,-1.55],[0,1.90,-2.99],[0,2.13,-3.57],[0,1.47,-3.29],[0,1.13,-4.13]];

// The closing sample shares its normal with the first one through MeshGeometry.grid.
// Keep the surface in double precision until that sum is complete.
function addBody(mesh) {
  const rings=[], tints=[];
  for(let i=0;i<=stations;i++){
    const z=tail+(nose-tail)*i/stations;
    const t=(z-tail)/(nose-tail);
    const radius=1.6*Math.pow(Math.sin(Math.PI*Math.pow(t,.72)),.85)+.12;
    const arch=.30*Math.exp(-((z-.85)**2)/9.6)+.16*Math.exp(-((z+2.9)**2)/1.1);
    const rostrum=.34*smooth(2.5,5.8,z)*(1-smooth(6.6,7.4,z));
    const ring=[], colours=[];
    for(let j=0;j<=sides;j++){
      const angle=j/sides*TAU, up=Math.sin(angle);
      const x=Math.cos(angle)*(radius*1.05+rostrum);
      const y=up*radius*(z>3 ? .78 : .9)*(up<0 ? .95 : 1)+arch*Math.max(up,0)**2+(z>4?(z-4)*-.06:0);
      ring.push([x,y,z]);
      let colour=mix3(back,[.5,.5,.52],smooth(-.1,-.6,up)*.85);
      // Only the pleats under the throat catch this alternating light.
      if(up<-.4 && z>-2 && z<5) colour=mix3(colour,[.35,.36,.38],.5*Math.abs(Math.sin(angle*14)));
      colours.push(colour);
    }
    rings.push(ring); tints.push(colours);
  }
  mesh.grid(rings,tints,whaleSkin,true);
}

function addFin(mesh,side,sections,pallor) {
  const rings=[], tints=[];
  for(const [x,y,front,aft,height] of sections){
    const ring=[], colours=[];
    for(let i=0;i<=12;i++){
      const angle=TAU*i/12, up=Math.sin(angle);
      ring.push([x*side,y+height*up,lerp(aft,front,.5+.5*Math.cos(angle))]);
      colours.push(mix3(back,underside,smooth(.14,-.85,up)*pallor));
    }
    rings.push(ring); tints.push(colours);
  }
  mesh.grid(rings,tints,whaleSkin,side<0);
}

function addDorsal(mesh,side) {
  const heel=[side*.26,1.1,-2.94];
  const fin=new BufferGeometry();
  fin.setAttribute('position',new BufferAttribute(new Float64Array([...heel,...dorsalRim.flat()]),3));
  // Keep the first edge at the root. Split the fan before computing normals
  // so light breaks at each ridge rather than smoothing over the hooked tip.
  const fan=[1,2,0];
  for(let i=2;i<dorsalRim.length;i++) fan.push(0,i,i+1);
  const faces=fin.setIndex(fan).toNonIndexed();
  // Don't round the area vectors to Float32 before they are normalised.
  faces.setAttribute('normal',faces.attributes.position.clone());
  faces.computeVertexNormals();
  addGeometry(mesh,faces,back,whaleSkin);
}

export function addWhale(mesh) {
  addBody(mesh);
  for(const side of [1,-1]){
    addFin(mesh,side,pectoral,.92);
    addFin(mesh,side,fluke,.78);
  }
  for(const side of [-1,1]) addDorsal(mesh,side);
}
