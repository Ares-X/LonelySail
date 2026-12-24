// Grow the broadleaf skeletons with ez-tree (MIT, Daniel Greenheck) and store them as src/world/tree-skeletons.js.
// Only branch centre lines and radii are kept: the game builds its own bark, leaves and levels from them.
// The package (24 MB, mostly textures) is not a dependency. To grow them again:
//   npm install --no-save --ignore-scripts @dgreenheck/ez-tree@1.1.0 && node tools/bake-trees.mjs
import {readFileSync, writeFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';

// Its module loads bark and leaf images on import. Nothing here looks at them.
globalThis.document = {createElementNS:() => ({addEventListener() {}, removeEventListener() {}})};
const {Tree, TreePreset} = await import('@dgreenheck/ez-tree');
const {version} = JSON.parse(readFileSync(new URL('../node_modules/@dgreenheck/ez-tree/package.json', import.meta.url), 'utf8'));
if (version !== '1.1.0') throw Error('The skeletons were grown with ez-tree 1.1.0, not ' + version);

// Growth bends towards +x where a tree stands in the wind; the game turns that side to leeward.
const leeward = [.93, .36, 0], upright = [0, 1, 0];
const species = {
  // Sheltered: a low fork and a round, layered head.
  hollowOak:{from:'Oak Medium', seed:35729, pull:upright, strength:.012, length:[27, 13, 11, 6.4], children:[6, 4, 3], start:[.38, .10, .12], angle:[56, 52, 36], gnarl:[.05, .13, .17, .12]},
  laurel:{from:'Ash Medium', seed:4117, pull:upright, strength:.02, length:[25, 15, 9, 5.5], children:[7, 4, 2], start:[.30, .16, .1], angle:[44, 46, 40], gnarl:[.07, .12, .14, .12]},
  twinStem:{from:'Oak Medium', seed:90133, pull:upright, strength:.016, length:[17, 19, 11, 6], children:[4, 5, 3], start:[.16, .24, .1], angle:[33, 50, 40], gnarl:[.08, .12, .16, .12]},
  // Exposed: short stems, and boughs carried downwind.
  windOak:{from:'Oak Medium', seed:7741, pull:leeward, strength:.05, length:[17, 14, 12, 6.5], children:[6, 4, 3], start:[.34, .12, .1], angle:[50, 48, 34], gnarl:[.09, .14, .17, .12]},
  windLaurel:{from:'Ash Medium', seed:2203, pull:leeward, strength:.066, length:[14, 15, 10, 5.6], children:[6, 4, 2], start:[.22, .14, .1], angle:[42, 44, 38], gnarl:[.10, .15, .16, .12]},
  // Shrubs: many stems from the ground.
  thicket:{from:'Bush 1', seed:45590, pull:upright, strength:.0, length:[.1, 15, 7, 4.4], children:[8, 4, 3], start:[.1, .28, .1], angle:[47, 48, 42], gnarl:[.1, .12, .12, .1]},
  windThicket:{from:'Bush 1', seed:118, pull:leeward, strength:.05, length:[.1, 15, 7, 4.4], children:[8, 4, 3], start:[.1, .28, .1], angle:[44, 46, 42], gnarl:[.1, .13, .14, .1]},
  // Mangroves: a crooked bole, low wide boughs and a shallow dome. Their stilts are grown in place (mangroves.js).
  mangrove:{from:'Oak Medium', seed:30871, pull:upright, strength:.014, length:[20, 17, 11, 5.4], children:[7, 4, 3], start:[.40, .22, .16], angle:[62, 48, 38], gnarl:[.13, .15, .16, .12]},
  mangroveFork:{from:'Oak Medium', seed:5519, pull:upright, strength:.018, length:[12, 20, 11, 5.4], children:[5, 5, 3], start:[.30, .34, .16], angle:[40, 50, 38], gnarl:[.12, .15, .16, .12]},
  mangroveLean:{from:'Oak Medium', seed:77003, pull:leeward, strength:.022, length:[21, 15, 11, 5.4], children:[6, 5, 3], start:[.46, .2, .16], angle:[58, 50, 38], gnarl:[.17, .16, .16, .12]},
};

// The points kept along a branch of each level.
const joints = [7, 5, 3, 2];
function grow({from, seed, pull, strength, length, children, start, angle, gnarl}) {
  const tree = new Tree(), branches = [], {options} = tree, generate = tree.generateBranch;
  options.copy(TreePreset[from]);
  options.seed = seed;
  const size = Math.hypot(...pull);
  Object.assign(options.branch.force, {direction:{x:pull[0]/size, y:pull[1]/size, z:pull[2]/size}, strength});
  Object.assign(options.branch.length, length); Object.assign(options.branch.children, children);
  Object.assign(options.branch.gnarliness, gnarl);
  for (const level of [1, 2, 3]) { options.branch.start[level] = start[level - 1]; options.branch.angle[level] = angle[level - 1]; }
  Object.assign(options.branch.radius, {1:.58, 2:.52, 3:.42});
  options.branch.levels = 3;
  options.bark.textured = false;
  // A branch is a run of rings; the centre of each is where it ran.
  tree.generateBranch = function(branch) {
    const first = this.branches.verts.length/3, root = branch.origin.toArray();
    generate.call(this, branch);
    const sides = branch.segmentCount + 1, rings = branch.sectionCount + 1, points = [];
    for (let i = 0; i < joints[branch.level]; i++) {
      const ring = Math.round(i*(rings - 1)/(joints[branch.level] - 1)), at = first + ring*sides, centre = [0, 0, 0];
      for (let j = 0; j < branch.segmentCount; j++) for (let k = 0; k < 3; k++) centre[k] += this.branches.verts[3*(at + j) + k]/branch.segmentCount;
      const radius = Math.hypot(...centre.map((c, k) => c - this.branches.verts[3*at + k]));
      points.push([...(i ? centre : root), radius]);
    }
    branches.push({level:branch.level, points});
  };
  tree.generate();
  return settle(branches);
}

// So few joints turn a gnarled branch into bent wire. Ease every bend, run the shoot at a branch's end on from it,
// and move what grows from a branch along with it.
const plus = (a, b, k = 1) => a.map((v, i) => v + k*b[i]), minus = (a, b) => plus(a, b, -1);
const unit = v => v.map(c => c/(Math.hypot(...v) || 1));
function settle(branches) {
  const old = branches.map(b => b.points.map(p => p.slice(0, 3))), done = [];
  branches.forEach((branch, n) => {
    const line = old[n], root = line[0], reach = Math.hypot(...minus(line.at(-1), root)), points = line.map(p => [...p]);
    let parent = null, near = Infinity;
    branches.forEach((other, m) => {
      if (other.level !== branch.level - 1 || !done[m]) return;
      for (let i = 1; i < old[m].length; i++) {
        const a = old[m][i - 1], ab = minus(old[m][i], a), ar = minus(root, a), dot = (u, v) => u.reduce((sum, c, k) => sum + c*v[k], 0);
        const t = Math.min(1, Math.max(0, dot(ab, ar)/(dot(ab, ab) || 1))), d = Math.hypot(...minus(root, plus(a, ab, t)));
        if (d < near) { near = d; parent = {m, i, t}; }
      }
    });
    if (branch.level) for (let i = 1; i < line.length - 1; i++) points[i] = plus(line[i].map(c => .4*c), plus(line[i - 1], line[i + 1]), .3);
    if (parent) {
      const {m, i, t} = parent, a = done[m][i - 1], b = done[m][i], tip = i === done[m].length - 1 && t > .97;
      const shift = minus(plus(a, minus(b, a), t), root), on = unit(minus(b, a)), own = unit(minus(line.at(-1), root));
      points.forEach((p, k) => { points[k] = plus(p, shift);
        if (tip) points[k] = plus(points[k], minus(on, own), .6*reach*k/(points.length - 1)); });
    }
    done[n] = points;
    branch.points = points.map((p, i) => [...p, branch.points[i][3]]);
  });
  return branches;
}

const bytes = [], names = [];
for (const [name, recipe] of Object.entries(species)) {
  const branches = grow(recipe), top = Math.max(...branches.flatMap(b => b.points.map(p => p[1])));
  names.push(name);
  const counts = [0, 1, 2, 3].map(level => branches.filter(b => b.level === level).length);
  bytes.push(...counts);
  // Twelve bits would do; sixteen keep the reader simple. Heights are one, radii are squared off to a finer step.
  for (let level = 0; level < 4; level++) for (const branch of branches) {
    if (branch.level !== level) continue;
    for (const [x, y, z, r] of branch.points) bytes.push(...[x/top, y/top, z/top].map(v => Math.round(v*8192)), Math.round(r/top*65536));
  }
  const spread = axis => [Math.min, Math.max].map(pick => +(pick(...branches.flatMap(b => b.points.map(p => p[axis])))/top).toFixed(2));
  console.log(name, 'branches', counts.join('/'), 'x', spread(0).join('..'), 'z', spread(2).join('..'));
}
const data = Buffer.from(Int16Array.from(bytes).buffer).toString('base64');
writeFileSync(fileURLToPath(new URL('../src/world/tree-skeletons.js', import.meta.url)),
  `// Written by tools/bake-trees.mjs: branch centre lines grown with ez-tree ${version} (MIT, © 2024 Daniel Greenheck).
// Per tree: how many branches of each level, then x, y, z (1/8192 of its height) and radius (1/65536) of every joint.
export const joints = ${JSON.stringify(joints)};
export const treeNames = ${JSON.stringify(names)};
export const treeData = '${data}';
`);
console.log('data', data.length, 'characters');
