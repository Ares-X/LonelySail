// Shared CPU fixture. Geometry, colour and wave inputs are identical on all backends.
export const WIDTH = 960, HEIGHT = 540;
export const CAMERA = [0, 4.6, 11], TARGET = [-.8, 3.4, -22];
export const FOV = 48, NEAR = .1, FAR = 2400;
const TAU = Math.PI * 2;
function unit(vector) {
  const length = Math.hypot(...vector);
  return vector.map(component => component / length);
}
const cross = (a,b) => [a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0]];
const difference = (a,b) => a.map((n,i) => n-b[i]);
export const sunDirection = unit([.39, .126, -1]);

export const TILE_METRES = 8;
export const DRIFT = [.035, -.019];
// Wave-vector components are integer cycles per tile. Amplitudes are slopes,
// not wave heights: every term contributes a normal independent of its wavelength.
export const waves = [
  [1,2,.086], [2,-1,.070], [-1,3,.064], [3,1,.054], [2,5,.047], [-4,3,.043],
  [5,-2,.039], [3,8,.037], [-7,4,.035], [8,3,.032], [5,-9,.029], [-7,13,.029],
  [13,6,.027], [11,-15,.026], [-9,19,.024], [19,11,.023], [-15,26,.022],
  [25,-13,.021], [19,31,.019], [-28,21,.017], [41,12,.016], [-23,49,.015],
  [37,-43,.014], [31,61,.013]
];

export function makeSlopeMips() {
  const size = 256;
  // At texel centres every phase is an integer multiple of pi / size,
  // including for negative directions. This small table is the exact sampling
  // grid of the analytic shader and avoids a cosine per wave per texel.
  const cos = Float64Array.from({length:2*size}, (_,i) => Math.cos(Math.PI*i/size));
  let slopes = new Float64Array(size*size*2);
  for (const [kx,kz,amplitude] of waves) {
    const scale = amplitude / Math.hypot(kx,kz);
    for (let z=0; z<size; z++) {
      let phase = kx + (2*z+1)*kz;
      for (let x=0; x<size; x++, phase+=2*kx) {
        const index = 2*(z*size+x), sample = scale*cos[phase & (2*size-1)];
        slopes[index] += kx*sample;
        slopes[index+1] += kz*sample;
      }
    }
  }

  const levels = [];
  for (let width=size; ; width/=2) {
    const data = new Uint8Array(width*width*4);
    for (let i=0; i<width*width; i++) {
      data[4*i] = Math.round(255*(.5+.5*slopes[2*i]));
      data[4*i+1] = Math.round(255*(.5+.5*slopes[2*i+1]));
      data[4*i+3] = 255;
    }
    levels.push({width, height:width, data});
    if (width === 1) return levels;

    // Average the signed vectors in linear space. Quantize each mip once,
    // keeping rounding noise in a coarse slope from spreading to its children.
    const half = width/2, next = new Float64Array(half*half*2);
    for (let z=0; z<half; z++) for (let x=0; x<half; x++) {
      for (let channel=0; channel<2; channel++) {
        const i=2*(2*z*width+2*x)+channel;
        next[2*(z*half+x)+channel] = .25*(slopes[i]+slopes[i+2]+slopes[i+2*width]+slopes[i+2*width+2]);
      }
    }
    slopes = next;
  }
}

export function makeGeometry() {
  const positions = [], normals = [], colors = [];
  function triangle(a, b, c, color, na, nb, nc) {
    const normal = na || unit(cross(difference(b,a), difference(c,a)));
    positions.push(...a, ...b, ...c);
    normals.push(...normal, ...(nb || normal), ...(nc || normal));
    colors.push(...color, ...color, ...color);
  }
  function quad(a, b, c, d, color) {
    triangle(a,b,c,color); triangle(a,c,d,color);
  }
  function box(x0,y0,z0,x1,y1,z1,color) {
    const a=[x0,y0,z0], b=[x1,y0,z0], c=[x1,y0,z1], d=[x0,y0,z1];
    const A=[x0,y1,z0], B=[x1,y1,z0], C=[x1,y1,z1], D=[x0,y1,z1];
    quad(a,A,B,b,color); quad(b,B,C,c,color); quad(c,C,D,d,color); quad(d,D,A,a,color);
    quad(A,D,C,B,color); quad(a,b,c,d,color);
  }
  function frustum(a, b, bottom, top, sides, color) {
    const axis=unit(difference(b,a)), length=Math.hypot(...difference(b,a));
    const right=unit(cross(axis, Math.abs(axis[2])<.85 ? [0,0,1] : [0,1,0]));
    const around=cross(right,axis);
    const rings=[[],[]], wallNormals=[];
    for (let i=0; i<sides; i++) {
      const angle=TAU*i/sides, radial=right.map((r,k)=>r*Math.cos(angle)+around[k]*Math.sin(angle));
      rings[0].push(a.map((n,k)=>n+bottom*radial[k]));
      rings[1].push(b.map((n,k)=>n+top*radial[k]));
      wallNormals.push(unit(radial.map((n,k)=>n+axis[k]*(bottom-top)/length)));
    }
    for (let i=0; i<sides; i++) {
      const j=(i+1)%sides, lo=rings[0], hi=rings[1], n=wallNormals;
      triangle(lo[i],hi[i],hi[j],color,n[i],n[i],n[j]);
      triangle(lo[i],hi[j],lo[j],color,n[i],n[j],n[j]);
      triangle(b,hi[j],hi[i],color); triangle(a,lo[i],lo[j],color);
    }
  }

  // Shelves share an irregular outline so slabs meet down to the waterline.
  // The cap carries the whole lighthouse foundation, including the keeper's house.
  function outcrop(cx,cz,rx,rz,height,angleOffset) {
    const count=54;
    const bands=[
      [-.52,1.14], [.045,1.02], [.12,.98], [.28,.94], [.31,.84],
      [.59,.80], [.62,.72], [.89,.65], [1,.51]
    ];
    const profile=bands.map(([y,r],band)=>Array.from({length:count},(_,i)=>{
      const a=TAU*i/count, f=a+angleOffset;
      const split=1+.13*Math.sin(3*f+.6)+.065*Math.sin(7*f)+.057*Math.cos(11*f-1.4)
        +.027*Math.cos(19*f+band*.15);
      const tilt=.12*Math.sin(2*f-1)+.06*Math.cos(7*f);
      return [cx+rx*r*split*Math.cos(a), y*height+tilt*Math.min(1,1-y)*height, cz+rz*r*split*Math.sin(a)];
    }));
    for (let k=0; k<profile.length-1; k++) for (let i=0; i<count; i++) {
      const j=(i+1)%count, lo=profile[k], hi=profile[k+1];
      const stone=k<2 ? [.071,.088,.092] : k%2 ? [.30,.226,.152] : [.202,.159,.119];
      const grain=.88+.068*Math.cos(i*1.71+k*.22)+.051*Math.sin(i*.67)*Math.sin(k*.98);
      quad(lo[i],hi[i],hi[j],lo[j],stone.map(c=>c*grain));
    }
    const cap=profile.at(-1);
    for (let i=0; i<count; i++) triangle([cx,height,cz],cap[(i+1)%count],cap[i],[.158,.171,.091]);
  }
  outcrop(-12,-45,16.8,10.1,3.1,.31);
  outcrop(4,-46,3.8,3.3,.71,3.71);
  outcrop(-28,-48,5.1,3.3,1.13,2.32);

  // Dimensions, alternating 3 m masonry courses, Fresnel lens, gallery,
  // spiral landing windows and keeper's house follow buildLighthouse() in
  // src/world/landmarks.js. This fixture stores albedo in linear RGB.
  const x=-12, y=3.1, z=-45, point=(dx,dy,dz)=>[x+dx,y+dy,z+dz];
  const column=(y0,y1,r0,r1,n,color)=>frustum(point(0,y0,0),point(0,y1,0),r0,r1,n,color);
  const ivory=[.82,.79,.67], ochre=[.49,.076,.048], iron=[.047,.061,.061], roof=[.27,.09,.067];
  box(x-3,y-.82,z-3,x+3,y+.2,z+3,[.5,.48,.45]);
  for (let band=0; band<6; band++) column(band*3,(band+1)*3,2.3-band*.14,2.3-(band+1)*.14,20,band%2 ? ochre : ivory);
  column(18,18.4,2.2,2.2,14,iron);
  column(18.4,18.71,1.28,1.19,16,iron);
  column(18.7,18.94,.30,.34,10,iron);
  for (let i=0; i<5; i++) {
    const level=18.94+i*.18, radius=.43+.13*Math.sin(Math.PI*(i+.5)/5);
    column(level,level+.13,radius*.89,radius,16,[.96,.78,.41]);
    column(level+.13,level+.18,radius,radius*.88,16,[.71,.58,.35]);
  }
  for (let i=0; i<4; i++) {
    const level=3.1+3.6*i, a=.47+i*1.79, radius=2.3-.14*level/3+.012;
    const wall=(s,h)=>point((radius-.0467*h)*Math.cos(a)+s*Math.sin(a),level+h,
      (radius-.0467*h)*Math.sin(a)-s*Math.cos(a));
    quad(wall(-.24,0),wall(.24,0),wall(.24,.71),wall(-.24,.71),iron);
  }
  for (let i=0; i<8; i++) {
    const a=TAU*i/8, b=TAU*(i+1)/8;
    const post=(radius,level,angle)=>point(radius*Math.cos(angle),level,radius*Math.sin(angle));
    frustum(post(1.28,18.3,a),post(1.28,20.5,a),.095,.095,4,iron);
    frustum(post(2.04,18.33,a),post(2.04,19.03,a),.046,.046,5,iron);
    frustum(post(2.04,19.03,a),post(2.04,19.03,b),.053,.053,5,iron);
  }
  column(20.4,21.8,1.45,.15,12,iron); column(21.7,22.7,.09,.035,6,iron);
  box(x+1.5,y-.36,z-1.4,x+5.5,y+3.2,z+1.4,[.82,.8,.76]);
  quad(point(1.2,3.15,-1.7),point(1.2,4.35,0),point(5.8,4.35,0),point(5.8,3.15,-1.7),roof);
  quad(point(5.8,3.15,1.7),point(5.8,4.35,0),point(1.2,4.35,0),point(1.2,3.15,1.7),roof);
  triangle(point(5.55,3.2,-1.4),point(5.55,4.22,0),point(5.55,3.2,1.4),ivory);
  return {positions:new Float32Array(positions), normals:new Float32Array(normals), colors:new Float32Array(colors)};
}
