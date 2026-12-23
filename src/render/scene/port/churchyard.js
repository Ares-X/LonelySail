import sceneLabels from '../../../core/scene-identifiers.js';
import * as T from 'three';
import {pi, seeded, V} from './kit.js';
import {hemp, lantern} from './fittings.js';
import {bench} from './joinery.js';
import {thrift, grassTufts} from './patina.js';

// The tended turf belongs to the town draw, like the dressed courts below.
// Keep it in metre space so the island's broad heath warp stops at the walls.
// A worn strip follows the end of the stairs, leaving the grass high by the stones.
function pathX(z) {
  return 3.33 - 1.39 * Math.max(0, (z - 4.65) / 2.14);
}
function turf(K, g) {
  const {rand} = K;
  const lawn = new T.PlaneGeometry(16, 16, 34, 34).rotateX(-pi / 2);
  const {position: p} = lawn.attributes;
  const surface = K.mesh(g, lawn, 'plain', 0xffffff);
  surface.userData.grit = .89;
  const c = lawn.attributes.color;
  const grass = new T.Color(0x434830), ochre = new T.Color(0x675a49), tint = new T.Color();
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i) + .7;
    const path = Math.abs(x - pathX(z));
    const worn = Math.max(0, 1 - path + rand(-.19, .19));
    const edge = Math.min(8 - Math.abs(x), 8.68 - z, z + 7.26);
    p.setXYZ(i, x, Math.min(rand(.024, .077) - .019 * worn, edge * .15 - .052), z);
    tint.copy(grass).lerp(ochre, worn).multiplyScalar(rand(.45, 1.19));
    c.setXYZ(i, tint.r, tint.g, tint.b);
  }
  lawn.computeVertexNormals();
  grassTufts(K, g, 0, 26, 825, () => {
    const x = rand(-7.69, 7.69), z = rand(-6.69, 7.1);
    if (Math.abs(x - pathX(z)) < .66 || (z > 4.44 && x > -.15)) return;
    return [x,z];
  });
  for (let i = 0; i < 8; i++) {
    const z = 6.7 - i * .71, x = pathX(z);
    // The paved court at the head of the stairs runs this far.
    if (z > 4.5) continue;
    K.box(g, 'rock', 0xaea591, x, .037, z, rand(.79, 1.08), .118, rand(.45, .63),
      [0, rand(-.14, .14), .024 * Math.sin(i)], rand(.8, 1.12));
  }
}

// Cut a compass rose or a simple diamond and short grooves through
// the dressed face. The darker stone behind them sits back from the bevel.
function marker(K, parent, i, x, z) {
  const {rand} = K;
  const g = K.group(parent, sceneLabels["stone-marker"], x, 0, z, .12 * Math.sin(i * 9));
  const height = .84 + .21 * Math.sin(i * 21), half = rand(.26, .33);
  K.box(g, 'rock', 0xb2aa98, 0, .105, 0, .82, .21, .5);
  K.box(g, 'rock', 0xc6bca6, 0, .223, 0, .74, .09, .39);
  const tablet = K.group(g, sceneLabels["headstone"], 0, .24, 0);
  tablet.rotation.z = rand(-.063, .063) * 1.9;
  // The ground has let go of the older ones.
  tablet.rotation.x = i === 7 ? -1.43 : i % 4 === 2 ? -.13 : .05 * Math.sin(i * 5);
  if (i === 7) tablet.position.set(.05, .34, -.02);
  const rise = height - .19, shoulder = rise - (i % 3 === 0 ? .048 : .16);
  const slab = new T.Shape();
  slab.moveTo(-half, 0);
  slab.lineTo(half, 0);
  if (i % 5 === 3) { slab.lineTo(half, shoulder * .66); slab.lineTo(half * .87, shoulder * .74); slab.lineTo(half * .62, shoulder); }
  else slab.lineTo(half, shoulder);
  if (i % 3 === 1) slab.quadraticCurveTo(0, rise + .16, -half, shoulder);
  else {
    slab.lineTo(.43 * half, rise);
    slab.lineTo(-.43 * half, rise);
    slab.lineTo(-half, shoulder);
  }
  slab.closePath();
  // A compass star, a diamond or an anchor. Rain has taken the carving off the softer stones.
  const worn = i % 4 === 2, sign = new T.Path(), top = rise - .19;
  const outline = i % 7 === 3 || i % 7 === 5
    ? [[-.014, .1], [-.014, .066], [-.05, .066], [-.05, .044], [-.014, .044], [-.014, -.058], [-.06, -.02], [-.078, -.05],
      [0, -.11], [.078, -.05], [.06, -.02], [.014, -.058], [.014, .044], [.05, .044], [.05, .066], [.014, .066], [.014, .1]]
    : Array.from({ length: 8 }, (_, j) => {
      const r = j % 2 ? (i % 4 ? .034 : .061) : .092;
      return [r * Math.cos(j * pi / 4), r * Math.sin(j * pi / 4)];
    });
  for (const [j, [u, v]] of outline.entries()) sign[j ? 'lineTo' : 'moveTo'](u, top + v);
  sign.closePath();
  if (!worn) slab.holes.push(sign);
  // Lines of lettering, broken into words. Some letters have filled with lichen.
  for (let j = 0; j < (rise > .58 ? 3 : 1); j++) {
    const w = rand(.12, .19), y = rise - .35 - j * .066;
    for (let u = -w; u < w - .03;) {
      const end = Math.min(w, u + K.aged.rand(.03, .11));
      if (K.aged.rand() > (worn ? .6 : .12)) {
        const cut = new T.Path();
        cut.moveTo(u, y); cut.lineTo(end, y); cut.lineTo(end, y - .019); cut.lineTo(u, y - .019); cut.closePath();
        slab.holes.push(cut);
      }
      u = end + .017;
    }
  }
  const geo = new T.ExtrudeGeometry(slab, {depth: .19, bevelSize: .006, bevelThickness: .014, bevelSegments: 1, curveSegments: 6});
  const tint = [0x77705f, 0x8d816b, 0x6b6858, 0x857d6b][i % 4];
  K.mesh(tablet, geo, 'plain', tint, 0, 0, -.095).userData.grit = .85;
  const {position: points, color} = geo.attributes;
  for (let v = 0; v < color.count; v++) {
    const p = points.getY(v) / rise;
    const dry = .47 + .62 * Math.min(1, p * 2.37);
    color.setXYZ(v, dry * color.getX(v), dry * color.getY(v), dry * color.getZ(v));
  }
  K.box(tablet, 'plain', 0x232420, 0, rise - .33, .067, .42, .522, .025);
  thrift(K, g, rand(-.31, .31), .061, .273, rand(.115, .19), i + 702);
  // Somebody still comes: a ring of rope, or a lost float.
  if (i === 1 || i === 12 || i === 19) K.hoop(g, 'plain', hemp, -.1, .33, .27, .12, .024, [-.25, 0, 0]);
  if (i === 2 || i === 13) K.orb(g, 'plain', 0x4d3a2a, .22, .33, .16, .065, .065, .065);
}

// Fluted bark follows the lean, including where the trunk forks.
function limb(K, g, points, r0, r1) {
  const path = new T.CatmullRomCurve3(points.map(p => V(...p)));
  const sides = r0 > .12 ? 18 : 7;
  const steps = points.length * 2;
  const geo = new T.TubeGeometry(path, steps, 1, sides, false);
  const p = geo.attributes.position;
  K.mesh(g, geo, 'plain', 0xffffff).userData.grit = .47;
  const colour = geo.attributes.color;
  const v = new T.Vector3();
  for (let i = 0; i <= steps; i++) {
    const t = i / steps, origin = path.getPointAt(t);
    for (let j = 0; j <= sides; j++) {
      const k = i * (sides + 1) + j;
      const groove = (j % sides) % 2;
      const r = (r0 + (r1 - r0) * t) * (1 - .13 * groove);
      v.fromBufferAttribute(p, k).sub(origin).multiplyScalar(r).add(origin);
      p.setXYZ(k, v.x, v.y, v.z);
      const shade = K.rand(.65, 1.24) * (groove ? .42 : 1);
      colour.setXYZ(k, .16 * shade, .091 * shade, .052 * shade);
    }
  }
  geo.computeVertexNormals();
}

// Low rosettes gather beside the plinths. Use their own seed so adding
// leaves cannot move a stone, a lamp or the tree's branches.
function groundCover(K,g) {
  const rand=seeded(34565), blades=[], shades=[];
  const leaf=new T.Color();
  for(let i=0;i<172;i++){
    const stone=i%20;
    const a=rand(0,pi*2), x=-6+stone%5*2+.52*Math.cos(a), z=-5+Math.floor(stone/5)*3+.33*Math.sin(a);
    for(let j=0;j<11;j++){
      const turn=j*2.4+a, dx=Math.cos(turn), dz=Math.sin(turn);
      const len=rand(.07,.27), width=rand(.01,.033);
      const base=[x,.034,z], tip=[x+len*dx,rand(.095,.24),z+len*dz];
      const mid=sign=>[x+len*dx*.63+sign*width*dz,tip[1]*.84,z+len*dz*.63-sign*width*dx];
      const l=mid(-1),r=mid(1);
      blades.push(...base,...r,...l,...l,...r,...tip);
      leaf.setHex(rand()<.14?0x9e7945:0x6f824a).multiplyScalar(rand(.48,1.06));
      for(const s of [.23,.78,.69,.69,.78,1])shades.push(leaf.r*s,leaf.g*s,leaf.b*s);
    }
  }
  const patch=new T.BufferGeometry();
  patch.setAttribute('position',new T.Float32BufferAttribute(blades,3));
  patch.computeVertexNormals();
  K.mesh(g,patch,'plain',0xffffff).userData.plant=[26.034,0];
  patch.setAttribute('color',new T.Float32BufferAttribute(shades,3));
}

function windTree(K, parent) {
  const g = K.group(parent, sceneLabels["wind-bent-tree"], 5, 0, -3);
  const fronds = [], needles = seeded(795);
  const {rand} = K;
  limb(K, g, [[-.55, -.09, 0], [-.25, .71, .12], [.29, 1.61, -.05], [.59, 2.41, .03], [1.48, 3.25, 0]], .342, .063);
  for (let i = 0; i < 5; i++) {
    const a = i * 1.23;
    limb(K, g, [[-.36, .49, .03], [-.51 + .38 * Math.cos(a), .17, .42 * Math.sin(a)],
      [-.51 + 1.16 * Math.cos(a), .014, 1.08 * Math.sin(a)]], .133, .025);
  }
  for (let i = 0; i < 10; i++) {
    const a = i * 2.4, x = .86 + 1.75 * Math.cos(a), z = Math.sin(a) * 1.47;
    const h = 2.79 + .119 * i + .17 * Math.cos(a);
    limb(K, g, [[.41, 1.96, 0], [.33 + x * .32, h - .55, z * .41], [x, h, z]], .099, .029);
    for (let j = 0; j < 18; j++) {
      const r = j < 6 ? rand(.32, .46) : rand(.107, .26);
      const tuft = new T.IcosahedronGeometry(1).scale(1.2 * r, .61 * r, .91 * r);
      const u = x + rand(-.64, .82), v = h + rand(-.1, .39), w = z + rand(-.49, .49);
      K.mesh(g, tuft, 'moss', j % 4 ? 0x90a66d : 0xabb875, u, v, w,
        [rand(-.22, .23), rand(0, pi), rand(-.12, .28)], rand(1.27, 2.06)).userData.grit = .4;
      const {position, normal} = tuft.attributes;
      for (let k = 0; k < position.count; k++) {
        normal.setXYZ(k, position.getX(k), .19 + position.getY(k), position.getZ(k));
      }
      // Low sprays break up the silhouette. The longer tips bend downwind.
      for (let k = 0; k < 9; k++) {
        const angle = k * 2.4 + needles(-.44, .44), dx = Math.cos(angle), dy = Math.sin(angle) * .59;
        const a = u + r * dx * .72, b = v + r * dy * .68, c = w + r * needles(-.46, .46);
        const span = needles(.035, .081);
        for (let leaf = 0; leaf < 3; leaf++) {
          const l = r * needles(.94, 1.21), s = span * (leaf - 1);
          const tipX = u + dx*l + needles(0, .067) - s*dy, tipY = v + dy*l + s*dx + needles(-.037, .045);
          fronds.push(a - span*dy,b + span*dx,c, a + span*dy,b - span*dx,c, tipX,tipY,c + needles(-.13,.17));
        }
      }
    }
  }
  const sprays = new T.BufferGeometry();
  sprays.setAttribute('position', new T.Float32BufferAttribute(fronds, 3));
  sprays.setAttribute('normal', new T.BufferAttribute(new Float32Array(fronds.length), 3));
  K.mesh(g, sprays, 'moss', 0x768957).userData.grit = .47;
  const {normal, color} = sprays.attributes, c = new T.Color();
  for (let i = 0; i < color.count; i += 3) {
    c.setHex(needles() < .18 ? 0xc7ce91 : 0xacc078).multiplyScalar(needles(.73, 1.61));
    color.setXYZ(i + 2, c.r, c.g, c.b);
    for (let v = i; v < i + 3; v++) normal.setXYZ(v, .22, needles(.23,.79), .56);
  }
  return g;
}

export function churchyard(K, parent) {
  const g = K.group(parent, sceneLabels["churchyard"], -70, 26, -181);
  for (const side of [-1, 0, 1]) {
    const wall = K.group(g, sceneLabels["enclosure-wall"], side * 8, 0, side ? 0 : -7, side * pi/2);
    const width = side ? 15 : 16;
    K.box(wall, 'rock', 0xaba397, 0, .364, 0, width, .91, .52);
    for (let j = 0; j < width; j++)
      K.box(wall, 'rock', 0xc7baa3, j - width/2 + .5, .854, 0, .985, .146, .622,
        [0, K.rand(-.019, .019), 0], K.rand(.77, 1.09));
  }
  turf(K, g);
  for (let i = 0; i < 20; i++) marker(K, g, i, -6 + i%5 * 2, -5 + Math.floor(i/5) * 3);
  groundCover(K,g);
  const tree=windTree(K, g);
  // Use the same root plane for limbs and foliage, including detached sprays.
  tree.traverse(node=>{
    if(node.isMesh)node.userData.plant=[26,1];
  });
  bench(K, g, 5, .058, 1);
  for (const [x,z,power] of [[-.54, 5.27, 2.53], [4.01, 2.28, 3.8], [-5.24, .19, 3.35], [1.4, -6.95, 2.4]]) {
    const h = z < -6 ? .93 : .54;
    if (z > -6) K.box(g, 'rock', 0xa9a293, x, .266, z, .43, h, .43);
    lantern(K, g, x, h + .159, z, .69, power);
  }
}
