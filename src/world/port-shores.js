import sceneLabels, { authoredPort } from '../core/scene-identifiers.js';
import { stairFlight,lane } from './port-steps.js';
import { homeBank, homeHill } from './home-relief.js';
import { placePoint } from './layout.js';

// Metres from the navigable berth, +X west, +Z north. Use Y for elevations.
// Surveyed deck dimensions from harbourWorks (8a8a1646); the live module also
// starts the game renderer, so the tooling never imports it into a preview.
const cape = placePoint('cape'),
  tower = placePoint('charted-lighthouse');
export const lighthouseFoot = [12, -9];
const tx = tower.x - cape.x + lighthouseFoot[0],
  tz = tower.z - cape.z + lighthouseFoot[1];
const colour = [0x817667, 0x71908a, 0xb1a998, 0x985e49, 0x607789];
function lot(name, x, z, y, width, depth, eaves, paint, kind = 'home', yaw = 0) {
  return { name, at: [x, y, z], width, depth, eaves, paint, kind, yaw };
}
const waterfront = [
  lot(sceneLabels['shore-fish-market'], -36, -68, 2, 11, 6, 3.4, 0x827354, 'market'),
  lot(sceneLabels['harbor-office'], -8, -69, 2, 9, 7, 6.3, 0xd1cbb1),
  lot(sceneLabels['shore-inn'], 17.9, -66, 2, 7.5, 6.4, 5.83, 0x59a5a2, 'shop', -.06),
  lot(sceneLabels['shore-chandler'], 30.4, -66.8, 2, 7.2, 6.1, 4.1, 0x968f83, 'shed', .36),
  lot(sceneLabels['shipwrights-workshop'], 51, -68, 2, 8, 10, 4, 0x9a8266, 'shed'),
];
// Front sills follow the turns of the two stairs. The five trade buildings
// occupy the cross streets; the dwellings climb to the edge of the wood.
const trades = [
  [sceneLabels['shore-salt-house'], 6.1, -72, 2, 7.1, 5.8, 4.2, 0x90958d, .28, true],
  [sceneLabels['shore-sail-dyer'], 41.4, -72, 2, 6.4, 6.1, 5.5, 0x976952, -.25],
  [sceneLabels['shore-tavern'], 18.9, -90, 7.9, 6.1, 6.4, 6.7, 0xcaa681, .46, true],
  [sceneLabels['shore-net-shop'], -15.4, -91, 5.6, 7.5, 5.8, 5.5, 0x789294, -.48],
  [sceneLabels['shore-timber'], -42, -90, 5.6, 8.4, 6.3, 4.3, 0x876550, .38],
].map(([name,x,z,y,w,d,h,paint,yaw,stone])=>({...lot(name,x,z,y,w,d,h,paint,'work',yaw),stone}));
const homes = [
  // x, z, sill, yaw, width, eaves, masonry, timber hall
  [16.8,-78,4.6,.39,6.8,6.25],
  [31.2,-78,4.6,-.52,7.1,5.35,true],
  [33.1,-89.4,7.9,-.71,6.2,8.1],
  [28.6,-104,11.4,-.42,6.3,5.0],
  [13.7,-104,11.4,.38,7.1,5.5,true],
  [21.8,-126,14,.42,7.9,8.3],
  [41.2,-127,14,-.3,6.7,5.4,true],
  [-34.7,-104,5.6,.28,6.8,7.1],
  [-19.6,-106,5.6,-.44,6.4,6.2,true],
  [-34.2,-117,8.9,.52,6.3,5.15,true,true],
  [-19.1,-118,8.9,-.42,6.8,7.4],
  [-35.4,-131,12.5,.3,6.8,6.7,true],
  [-21.4,-131,12.5,-.41,7,5.2],
  [-4,-128,14,-.32,7.3,6.7],
  [-53,-132,14,.39,7.4,6.1,true],
  [4,-164,25,-.1,6.7,5.3],
  // Fishermen's cottages, smaller and farther up and along the hill.
  [-66,-90,4.2,.3,6.2,4.2],
  [-55,-103,6.8,.42,6.4,5,true],
  [-66,-114,6.2,.2,5.8,3.9],
  [48,-96,9.3,-.35,6.2,5.6],
  [60,-103,6.8,-.5,6,4.2],
  [57,-118,8.4,-.3,6.4,4.6,true],
  [-10,-143,15.4,.2,5.8,4.4],
  [33,-140,16,-.2,6.4,5.2],
  [50,-143,16.9,-.45,6,4.3],
  [-24,-148,16.4,-.2,6.4,5.4,true],
  [-90,-112,10.6,.4,6,4.3],
  [-64,-139,15,.4,6.2,4.6],
  [20,-157,17.6,.3,6.2,4.6],
  [37,-160,20.6,-.3,5.8,4.1,true],
  [-79,-128,18.6,.5,6,4.2],
  [-6,-178,27.2,.1,6,4.1],
  [25,-181,26.8,-.25,6.2,4.4],
  [-34,-181,27,.2,6,4.2,true],
].map(([x,z,y,yaw,w,h,stone,hall],i)=>({
  ...lot(sceneLabels['shore-home']+(i+1),x,z,y,w,5.1+.53*(i%3),h,colour[i%5],'home',yaw),stone,hall
}));
const east=stairFlight(-27,5.6,-107,14,-139,1.19);
const west=stairFlight(24,2,-67,11.4,-106,1.4);
const walk = (name, points, width = 2.6) => ({ name, points, width });
function site(name, eye, target, inspect, exits, doors, fov = 56) {
  // Each destination is an edge exit. Inspection pins follow their 3D targets.
  return { name, eye, target, fov, inspect, exits, doors };
}

export const shores = {
  cape: {
    origin: cape,
    title: authoredPort('cape'),
    tower: [tx, 19.38, tz],
    overview: [
      [39, 94, -60],
      [-72, 7, 50],
    ],
    lots: [
      lot(sceneLabels['shore-boathouse'], -48, 22, 1.76, 6, 5, 3.5, 0x978e7d, 'shed', Math.PI),
      lot(sceneLabels['lighthouse-keepers-cottage'], tx - 10, tz, 19.38, 7, 6, 3.5, 0xd4cbb5, 'home', Math.PI),
      lot(sceneLabels['shore-oil-store'], tx - 21, tz + 2, 19.38, 4, 4, 2.8, 0x8a8278, 'home', Math.PI),
    ],
    walks: [
      walk(
        sceneLabels['shore-fixed-pier'],
        [
          [-22, 1.76, 16],
          [-47, 1.76, 16],
        ],
        2.28,
      ),
      walk(sceneLabels['shore-lighthouse-steps'], [
        [-47, 1.76, 16],
        [-69, 6.2, 14],
        [-55, 11, 33],
        [-55, 11, 37],
        [-76, 16, 44],
        [-66, 18.7, 53],
        [-78, 19.38, 59],
      ]),
    ],
    sites: {
      pier: site(
        sceneLabels['shore-pier'],
        [-23, 3.36, 16],
        [-54, 6.3, 21],
        [
          [sceneLabels['shore-oil-lamp'], -28, 4.09, 15.07],
          [sceneLabels['shore-boathouse'], -48, 3.4, 22],
        ],
        ['cottage'],
        {cottage:[-47,2.28,16]},
      ),
      cottage: site(
        sceneLabels['shore-cottage'],
        [-83, 20.98, 58],
        [-86, 21.25, 65],
        [
          [sceneLabels['shore-window-light'], -87.43, 20.94, 64.8],
          [sceneLabels['shore-threshold'], -84.53, 19.58, 64.8],
        ],
        ['pier', 'tower'],
        {hut:[tx-8.53,20.55,tz],tower:[tx-5.65,19.55,tz-.25]},
      ),
      tower: site(
        sceneLabels['shore-lighthouse-base'],
        [-80, 20.98, 56],
        [-82, 23, 66],
        [
          [sceneLabels['shore-lighthouse-door'], tx, 20.88, tz - 2.35],
          [sceneLabels['shore-oil-store'], tx - 21, 20.58, tz + 2],
        ],
        ['lanternRoom','cottage'],
        {lanternRoom:[tx,20.6,tz-2.48]},
        77,
      ),
      lanternRoom: site(
        sceneLabels['shore-lantern-room'],
        [tx-.83,39.28,tz+.71],
        [tx+1.54,38.58,tz+.45],
        [],
        ['tower'],
        {},
        74,
      ),
    },
  },
  home: {
    origin: placePoint('home'),
    title: authoredPort('home'),
    dory: {x:28.67,z:-53.33,yaw:.40,ties:[[25.44,2.835,-53.1],[30.38,2.83,-55.75]]},
    overview: [
      [37, 177, 125],
      [3, 4, -77],
    ],
    lots: [...waterfront, ...trades, ...homes].map(lot=>({
      ...lot,
      streetX:lot.at[0]-(lot.at[0]<0?east:west).origin[0],
      canopy:[sceneLabels['harbor-office'],sceneLabels['shore-tavern'],sceneLabels['shore-net-shop'],sceneLabels['shore-sail-dyer']].includes(lot.name),
    })),
    walks: [
      {...walk(
        sceneLabels['shore-barge-bridge'],
        [
          [24, 1.1, 10.8],
          [24, 2, -6],
          [24, 2, -59],
        ],
        3,
      ),
      // The lighter rides the tide and the pier does not. Seaward of the hinge a gangway rolls on her after deck.
      hinge:[24,1.95,4.6],posts:[-43.52,-47.65,-50.34,-53.1,-55.67,-58.16,-60.5]},
      walk(
        sceneLabels['shore-seawall-street'],
        [
          [-57, 2, -59],
          [57, 2, -59],
        ],
        3,
      ),
      {flight:east, ...walk(sceneLabels['shore-east-lane'], [
        [-22, 2, -59],
        [-22, 2, -79],
        [-27, 5.6, -92],
        [-27, 5.6, -107],
        east.end,
        [-35, 14, -145],
        [-61, 26, -171],
        [-69, 26, -175],
      ])},
      {flight:west, ...walk(sceneLabels['shore-west-lane'], [
        [24, 2, -59],
        [24, 2, -67],
        west.end,
        [16, 14, -124],
        [12, 14, -145],
        [-20, 26, -171],
        [-69, 26, -175],
      ])},
    ],
    sites: {
      pier: site(
        sceneLabels['shore-pier'],
        [24.45, 3.21, -42.7],
        [24.36, 3.46, -66],
        [
          [sceneLabels['shore-third-post'], 20, 3, -56],
          [sceneLabels['shore-galley'], 17.9, 6, -66],
        ],
        ['office', 'inn', 'yard'],
        {inn:[19.98,3.25,-65.78]},
        40,
      ),
      office: site(
        sceneLabels['harbor-office'],
        [-9, 3.6, -59],
        [-8, 4.8, -69],
        [
          [sceneLabels['shore-notices'], -11.3, 3.5, -68.5],
          [sceneLabels['shore-lookout'], -8, 11.3, -72],
        ],
        ['pier', 'inn', 'lane'],
        {counter:[-9.89,3.15,-68.85]},
        67,
      ),
      inn: site(
        sceneLabels['shore-inn'],
        [16.7, 3.64, -57.9],
        [17.9, 4.58, -66],
        [
          [sceneLabels['shore-fish-sign'], 21.95, 5.6, -65],
          [sceneLabels['shore-bench'], 18.3, 2.5, -64],
        ],
        ['office', 'pier', 'yard'],
        {counter:[19.98,3.25,-65.78]},
      ),
      yard: site(
        sceneLabels['shipwrights-workshop'],
        [48.6, 3.6, -59],
        [51, 3.8, -68],
        [
          [sceneLabels['shore-rope-coil'], 47.3, 3.7, -66.5],
          [sceneLabels['shore-boat-cradle'], 53.9, 2.7, -64],
        ],
        ['inn', 'pier', 'lane'],
        {counter:[51,3.14,-68]},
      ),
      lane: site(
        sceneLabels['shore-lane-entrance'],
        [-27, 7.2, -101],
        [-33, 12, -130],
        [
          [sceneLabels['shore-stone-steps'], -31, 10, -120],
          [sceneLabels['shore-streetlamp'], -28.35, 8.76, -108.49],
        ],
        ['office', 'yard', 'cemetery'],
        {cemetery:[-27.45,6.75,-110]},
      ),
      cemetery: site(
        sceneLabels['shore-cemetery'],
        [-69, 27.6, -172],
        [-70, 27, -181],
        [
          [sceneLabels['shore-gravestone'], -72, 26.7, -181],
          [sceneLabels['shore-wind-bent-tree'], -65, 29, -184],
        ],
        ['lane'],
        {lane:[-69,26,-166]},
      ),
    },
  },
};

// Same continuous grading surface for the planning mesh and foundation checks.
// At the cape the existing survey supplies the cliff outside the graded pads.
function ramp(v, a, b) {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
}
export function nearestLane(id,x,z,bed=0) {
  const {walks}=shores[id];
  // Grade the nearest section only so a switchback doesn't pull down its neighbour.
  let channel=0;
  let nearest=6;
  for (let k = id === 'home' ? 2 : 1; k < walks.length; k++) {
    const { points,flight } = walks[k];
    for (let i = 1; i < points.length; i++) {
      const [a, b, c] = points[i - 1],
        [end, y, last] = points[i];
      if(flight && points[i]===flight.end && z<=c && z>=last) {
        const {origin,scale}=flight;
        const curb=lane((origin[2]-z)/scale[2]);
        const distance=Math.abs(x-a-curb.x*scale[0]);
        if(distance<nearest) {
          nearest=distance;
          // Leave room under the stone for the coarse island triangles.
          channel=ramp(distance,curb.width*scale[0]+3,curb.width*scale[0]+1.3);
          bed=b+curb.y*scale[1]-.38*ramp(c-z,0,.48)*ramp(z-last,0,1.1);
        }
        continue;
      }
      const u = end - a,
        v = last - c;
      const t = Math.max(0, Math.min(1, ((x - a) * u + (z - c) * v) / (u * u + v * v)));
      const dist = Math.hypot(x - a - t * u, z - c - t * v);
      if (dist < nearest && channel===0) {
        channel=0;
        nearest = dist;
        bed = b + (y - b) * t;
      }
    }
  }
  return {channel,nearest,bed};
}
// Metres outside the walls of the building whose floor sets the ground here, and the level of that floor: the closest
// one, except that beyond its footings a plot yields to the lower one beside it. The drop then falls behind the
// upper wall.
export function nearestPlot(id,x,z) {
  let margin=Infinity, sill=0;
  const footing=1.9, verge=3.4;
  for(const {at:[a,b,c],width,depth,yaw} of shores[id].lots) {
    if(Math.abs(x-a)>width/2+depth+5 || Math.abs(z-c)>width/2+depth+5)continue;
    const u=(x-a)*Math.cos(yaw)-(z-c)*Math.sin(yaw), v=(x-a)*Math.sin(yaw)+(z-c)*Math.cos(yaw);
    const edge=Math.max(Math.abs(u)-width/2,Math.abs(v+depth/2)-depth/2);
    const between=Math.min(edge,margin)>footing && Math.max(edge,margin)<verge;
    if(between ? b<sill : edge<margin) {
      margin=edge;
      sill=b;
    }
  }
  return {margin,sill};
}
export function inChurchyard(x,z) {
  return x >= -79 && x <= -62 && z <= -171 && z >= -190;
}

/** Whether the port has built, paved or planted here itself, with `room` metres to spare around it. */
export function townGround(x,z,room=0) {
  const quay=Math.abs(x)<58.5+room && z>-69.1-room;
  const forecourt=Math.abs(x+27)<5.4+room && Math.abs(z+103)<4.2+room;
  return quay || forecourt || inChurchyard(x,z) || nearestPlot('home',x,z).margin<.9+room || nearestLane('home',x,z).nearest<3+room;
}

// Every sill, lane and churchyard corner was laid on the hill as it lay. Between them its surface passes through
// those levels, so that a plot is never dug far into the slope or built far out of it.
let levels;
function townHill(x,d) {
  if(!levels) {
    const {lots,walks}=shores.home, at=[];
    for(const {at:[a,b,c],depth,yaw} of lots)
      for(const v of [0,depth])at.push([a-v*Math.sin(yaw),b,v*Math.cos(yaw)-c]);
    for(const {points} of walks.slice(1))for(let i=1;i<points.length;i++) {
      const [a,b,c]=points[i-1],[u,y,v]=points[i], n=Math.ceil(Math.hypot(u-a,v-c)/9);
      for(let j=0;j<=n;j++)at.push([a+(u-a)*j/n,b+(y-b)*j/n,-c-(v-c)*j/n]);
    }
    // The kitchen gardens, two terraces between the lanes.
    for(const x of [-12,-6])at.push([x,4.7,88],[x,5.9,97],[x,7.6,104],[x,8,110],[x,10.4,118]);
    for(const a of [-79,-70.5,-62])for(const d of [171,180.5,190])at.push([a,26,d]);
    levels=at.map(([a,b,c])=>[a,c,b-homeHill(a,c)]);
  }
  let sum=0, weight=.12;
  for(const [a,c,rise] of levels) {
    const r=(x-a)*(x-a)+(d-c)*(d-c);
    if(r>900)continue;
    const w=Math.exp(-r/98);
    sum+=w*rise;
    weight+=w;
  }
  return homeHill(x,d)+sum/weight;
}

export function ground(id, x, z, natural) {
  const d = -z;
  let h;
  if (id === 'home') {
    const bank = homeBank(x);
    if (d < bank) return Math.min(-4, (d - bank) * 0.45);
    h = townHill(x, d);
    // Beyond the last house, descend to a low western spit. Extending the
    // high town terrace to the island rim sheltered Pine's windward berth.
    h += (-4 - h) * ramp(x + 5 * Math.sin(d * .067), 64, 116);
  } else if (natural !== undefined) {
    h = natural;
  } else {
    const r = Math.hypot(x - tx + lighthouseFoot[0], z - tz + lighthouseFoot[1]);
    h = -4 + 23.38 * ramp(71 - r + 2 * Math.sin(x * 0.37 + z * 0.21), 0, 54);
    h +=
      ramp(r, 17, 33) *
      ramp(r, 69, 50) *
      (1.7 * Math.sin(z * 0.38 + x * 0.19) +
        1.55 * Math.cos(x * 0.31 - z * 0.24) +
        1.1 * Math.sin(x * 0.17 + z * 0.11));

  }
  const {channel,nearest,bed}=nearestLane(id,x,z,h);
  h += (bed - h) * Math.max(channel,ramp(nearest, 6, 2.2));
  if (id === 'home' && inChurchyard(x,z)) h = 26;
  // Only the closest plot can flatten this point. Applying every blend in
  // lot order used to lift the back corners of adjacent downhill houses.
  const {margin,sill}=nearestPlot(id,x,z);
  if(margin<3.4)h+=(sill-h)*ramp(margin,3.4,1.9)*(1-channel*ramp(margin,1.35,2.35));
  if (id === 'cape') {
    const edge = Math.max(Math.abs(x + 82) - 8, Math.abs(z - 61) - 5);
    h += (19.38 - h) * ramp(edge, 4, 1.4);
  }
  return h;
}
