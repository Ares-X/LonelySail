import { authoredShip } from '../core/scene-identifiers.js';
import { TAU, lerp, mix3, scale3, smooth } from '../core/math.js';
import { MeshGeometry } from './mesh-geometry.js';
import { addFleetHull, addPennant, addRudderBlade, deckStation, fishingHand } from './hull-geometry.js';
import { hullData } from './hull-data.js';
import { vesselMaterial } from './materials.js';
import { measureCanvas } from './sail-plan.js';

export const junkSpecification = { id: 'junk', name: authoredShip('junk'),
    grade: 2, price: 240, directPrice: 340, capacityKg: 520, hoistKg: 120, seaworthiness: 1.5,
    motion: {heave: 3.00, pitch: 3.35, roll: 3.75, rollDamping: 1},
    length: 9.4, beam: 3, loadDraft: 0, sternTaper: .3, depth: 1.2, hullOffset: 0, inertia: 1.28, drive: 1.06, hullSpeed: 2.9, helm: .86, heel: .67 };

export const junkShelter = {stern:-4.40,bow:-1.64,wick:[-.76,1.47,-2.73],doorway:[0,1.94,-4.44],eye:[.08,1.57,-3.70],
  tableLamp:[-.81,1.242,-2.62],tableGlass:[-.50,1.242,-2.72]};

/* ---------- Danxia's stern shelter ---------- */
function fitJunkShelter(hull) {
  const wood=[.23,.12,.063], end=[.125,.067,.040];
  const cloth=[.24,.29,.235], paper=[.69,.57,.35], ceramic=[.29,.42,.38];
  const box=(a,b,color,material=0)=>hull.box(...a,...b,color,material);
  // Folded blanket and headrest on the existing stern bench leave a clear aisle.
  box([.22,1.09,-3.90],[.88,1.16,-3.59],cloth);
  box([.69,1.16,-3.87],[.87,1.235,-3.62],scale3(cloth,1.2));
  for(let x=.29;x<.68;x+=.048)
    box([x,1.157,-3.895],[x+.009,1.164,-3.594],scale3(cloth,.77));

  // Small low table to port, with a tea set and a bound notebook.
  const board=vesselMaterial.cabinTable;
  const rim=(y,inset)=>[[-.99+inset,y,-2.47-inset],[-.36-inset,y,-2.47-inset],
    [-.36-inset,y,-3.16+inset],[-.99+inset,y,-3.16+inset]];
  const edges=[rim(1.18,.005),rim(1.188,0),rim(1.232,0),rim(1.24,.007)];
  hull.quad(...edges[3],wood,board);
  hull.quad(...edges[0].slice().reverse(),end,board);
  for(let i=1;i<edges.length;i++) for(let j=0;j<4;j++){
    const next=(j+1)%4;
    hull.quad(edges[i-1][j],edges[i-1][next],edges[i][next],edges[i][j],wood,board);
  }
  for(const x of [-.91,-.47]) for(const z of [-3.08,-2.54])
    box([x-.023,.80,z-.023],[x+.023,1.18,z+.023],end,vesselMaterial.cabinTable);
  box([-.64,1.244,-3.13],[-.405,1.264,-2.93],end);
  box([-.624,1.265,-3.12],[-.425,1.280,-2.942],paper);
  box([-.625,1.280,-3.124],[-.609,1.286,-2.94],wood);
  for(let z=-3.096;z< -2.952;z+=.022)
    box([-.59,1.280,z],[-.447,1.281,z+.0025],scale3(paper,.58));
  const turn=(x,z,y0,y1,r0,r1,col,material=0)=>
    hull.cyl([x,y0,z],[x,y1,z],r0,r1,14,col,material,true);
  turn(-.80,-2.90,1.243,1.276,.041,.069,ceramic);
  turn(-.80,-2.90,1.276,1.324,.069,.075,ceramic);
  turn(-.80,-2.90,1.321,1.325,.062,.061,scale3(ceramic,.34));
}
export function junkBulwarkHeight(z) {
  return .25+.87*Math.max(0,z/4.7)**3+.68*Math.max(0,-z/4.7)**3;
}
export function buildJunkGeometry(ship = junkSpecification) {
  const hull = new MeshGeometry();
  const lacquer = [.188, .085, .047], trim = [.092, .068, .045], bamboo = [.169, .105, .049];
  const timber = [.210, .132, .075], worn = [.295, .214, .138], cord = [.126, .096, .058];
  addFleetHull(hull, ship, 0, {
    bottom: [.096, .078, .062],
    side: [.22, .152, .099], sideAlt: [.268, .195, .135],
    deck: [.374, .298, .217], deckAlt: [.314, .248, .184],
  });

  // Curved bulwarks sweep up into the stem and the high transom.
  const plank = (side, z, v, relief = 0) => [
    side * (hullData(ship).halfBeam(z) * (.99 + .025 * v) + relief),
    hullData(ship).deck(z) - .04 + v * junkBulwarkHeight(z), z,
  ];
  for (const side of [-1, 1]) {
    for (let i = 0; i < 28; i++) {
      const z0 = ship.length * (i / 28 - .5), z1 = ship.length * ((i + 1) / 28 - .5);
      const band = (lo, hi, color) => hull.quad(plank(side, z0, lo), plank(side, z1, lo),
        plank(side, z1, hi), plank(side, z0, hi), color, 15);
      // Three strakes, caulked at the edges and scarfed at staggered stations.
      band(0, .38, timber); band(.38, .415, trim); band(.415, .69, lacquer);
      band(.69, .72, trim); band(.72, 1, i % 11 < 5 ? timber : scale3(timber, 1.09));
      const outer0 = plank(side, z0, 1), outer1 = plank(side, z1, 1);
      const inner = p => [p[0] - .076 * side * Math.min(1, hullData(ship).halfBeam(p[2]) / .18), p[1] - .012, p[2]];
      hull.quad(outer0, outer1, inner(outer1), inner(outer0), worn, 15);
      hull.cyl(outer0, outer1, .032, .032, 6, trim, 0);
      if (i % 7 === 2 || i % 7 === 5) {
        const lo = i % 7 === 2 ? .42 : .74, hi = i % 7 === 2 ? .68 : .98;
        hull.quad(plank(side,z0,lo,.004),plank(side,z0+.018,lo,.004),
          plank(side,z0+.089,hi,.004),plank(side,z0+.071,hi,.004),trim,0);
      }
    }
    // Painted oculus follows the hull's curvature near the stem.
    const eyePatch = (dz, dv, relief, color) => {
      const eyePoint = a => plank(side, 3.93 + dz * Math.cos(a), .42 + dv * Math.sin(a), relief);
      for (let k = 0; k < 20; k++) hull.tri(plank(side, 3.93, .42, relief),
        eyePoint(TAU * k / 20), eyePoint(TAU * (k + 1) / 20), color, 0);
    };
    eyePatch(.27, .225, .021, trim); eyePatch(.221, .174, .032, [.53, .456, .341]); eyePatch(.088, .145, .041, [.059, .052, .041]);
  }
  const stern = -ship.length / 2, transomTop = hullData(ship).deck(stern) + junkBulwarkHeight(stern);
  const sternBeam = hullData(ship).halfBeam(stern);
  const sill = hullData(ship).deck(stern) - .02;
  hull.box(-sternBeam, sill, stern + .012, sternBeam, transomTop, stern + .09, trim, 0);
  for (let j = 0; j < 4; j++) {
    const y = lerp(sill,transomTop,j/4), h = (transomTop-sill)/4;
    hull.box(-sternBeam, y + .008, stern - .015, sternBeam, y + h, stern + .03, j % 2 ? timber : lacquer, 15);
  }
  hull.box(-sternBeam - .055, transomTop - .075, stern - .06, sternBeam + .055, transomTop, stern + .13, worn, 0);
  // A broad scarfed stem rises above the bow, square-cut and worn at the head.
  const stem = [[4.54, .86, .13], [4.73, 1.36, .14], [4.85, 1.98, .103], [5.0, 2.48, .077]];
  const face = ([z, y, w], side, back) => [side * w, y, z - (back ? .16 : 0)];
  for (let i = 1; i < stem.length; i++) {
    const a = stem[i - 1], b = stem[i];
    for (const side of [-1, 1]) hull.quad(face(a,side,0),face(b,side,0),face(b,side,1),face(a,side,1),timber,15);
    for (const back of [0, 1]) hull.quad(face(a,-1,back),face(b,-1,back),face(b,1,back),face(a,1,back),back ? trim : worn,15);
  }
  const head = stem[3];
  hull.quad(face(head,-1,0),face(head,1,0),face(head,1,1),face(head,-1,1),worn,0);

  // A lifting frame suspends the broad stern rudder from a central swivel.
  const stockZ = stern - .27, gantryY = transomTop + .96, stockY = transomTop + .28;
  for (const side of [-1, 1]) {
    const foot=[side*.63,transomTop-.03,stern+.07], head=[side*.46,gantryY,stockZ];
    hull.cyl(foot,head,.082,.070,8,timber,15,true);
    hull.cyl([side*1.02,transomTop-.015,stern+.052],mix3(foot,head,.69),.056,.048,7,timber,15,true);
    // Square lashings bind the lifting gantry to both uprights. A frapping
    // turn nips the crossing cords just below the beam.
    for (let i=-1;i<=1;i++) {
      const x=head[0]+i*.034;
      const turns=[[x-.045,gantryY+.104,stockZ+.056],[x+.067,gantryY+.071,stockZ-.095],
        [x+.077,gantryY-.131,stockZ-.047],[x-.065,gantryY-.140,stockZ+.083]];
      for (let j=0;j<4;j++) hull.cyl(turns[j],turns[(j+1)%4],.014,.014,5,cord,0);
    }
    hull.cyl(mix3(foot,head,.825),mix3(foot,head,.864),.084,.084,8,cord,0,true);
  }
  hull.box(-.60,gantryY-.075,stockZ-.076,.60,gantryY+.075,stockZ+.076,timber,15);
  // A wooden sheave sits between two cheeks, on a transverse hardwood pin.
  const pulleyY=gantryY-.205;
  for (const side of [-1,1]) {
    const x=side*.082;
    hull.box(x-.023,pulleyY-.089,stockZ-.087,x+.023,gantryY+.005,stockZ+.087,trim,15);
  }
  hull.cyl([-.054,pulleyY,stockZ],[.054,pulleyY,stockZ],.101,.101,12,timber,15,true);
  hull.cyl([-.127,pulleyY,stockZ],[.127,pulleyY,stockZ],.032,.032,8,worn,15,true);
  hull.cyl([0,pulleyY,stockZ-.102],[0,stockY+.035,stockZ],.023,.023,6,cord,0);
  const belay=[.60,transomTop+.125,stern+.12];
  hull.cyl([0,pulleyY,stockZ+.102],belay,.023,.023,6,cord,0);
  hull.cyl([belay[0]-.09,belay[1]-.19,belay[2]],[belay[0]+.06,belay[1]+.10,belay[2]],.031,.039,7,timber,15,true);
  hull.cyl([0, transomTop - .53, stern + .04], [0, transomTop - .53, stockZ], .11, .098, 8, trim, 2);
  const sweep = new MeshGeometry();
  // The high plank rudder remains visible above the transom. Its after edge
  // sweeps outwards toward the foot, where the blade meets undisturbed water.
  addRudderBlade(sweep, [[.15,.065],[.12,-.43],[-.44,-.66],[-2.50,-1.22],
    [-2.92,-1.03],[-2.97,-.47],[-2.60,.065]], .16, timber);
  sweep.cyl([0,-2.63,0],[0,.17,0],.098,.077,10,timber,15,true);
  for (const side of [-1,1]) {
    const x=side*.081;
    for (const z of [-.19,-.38])
      sweep.cyl([x,.090,z],[x,-2.70,z-.095],.010,.014,5,trim,15);
  }
  for (const [y,tail] of [[-.36,-.54],[-1.27,-.73],[-2.17,-.95]])
    sweep.box(-.088,y-.032,tail,.088,y+.032,.013,trim,15);
  sweep.cyl([0, -.10, 0], [0, .30, .6], .074, .057, 8, trim, 0);
  sweep.cyl([0, .30, .6], [0, .32, 1.40], .058, .044, 8, worn, 0);
  // Iron fastenings pass through the pintle straps and the timber blade.
  for (const y of [-.36,-1.27,-2.17]) for (const z of [-.43,-.13])
    sweep.cyl([-.094,y,z],[.094,y,z],.021,.021,6,[.095,.085,.069],2,true);

  // A woven barrel-roof shelter above the stern hold.
  const {stern:roofStart,bow:roofEnd}=junkShelter, eave=1.49;
  const roof = (angle,z) => {
    const bowing=1+.038*Math.sin(Math.PI*(z-roofStart)/(roofEnd-roofStart));
    return [1.14*bowing*Math.sin(angle),1.17+1.10*bowing*Math.cos(angle),z];
  };
  // Three removable mats overlap the hoops. Each weather edge lifts off the
  // next mat, then settles into the dip between its supporting bows.
  const hoops=[roofStart,-3.54,-2.57,roofEnd];
  for(let bay=0;bay<3;bay++){
    const from=hoops[bay]-(bay?.074:0), to=hoops[bay+1], rows=[], coords=[];
    for(let i=0;i<=24;i++){
      const angle=lerp(-eave,eave,i/24), points=[], uv=[];
      for(const t of [0,.045,.12,.35,.65,.87,1]){
        const overhang=.024*smooth(1.10,eave,Math.abs(angle))*Math.sin(6.2*t+1.7*bay);
        const a=angle+Math.sign(angle)*overhang;
        const z=lerp(from,to,t), spring=.010+(bay?.038*(1-smooth(0,.13,t)):0)-.024*Math.sin(t*Math.PI);
        const v=roof(a,z);
        points.push([v[0]+spring*Math.sin(a),v[1]+spring*Math.cos(a),z]);
        uv.push([z-from+bay*.337,1.12*(a+eave)+bay*.079,0]);
      }
      rows.push(points);coords.push(uv);
    }
    if(bay!==2) hull.grid(rows,coords,vesselMaterial.reedMat,true);
    else {
      const panel=(a,b,c,d)=>hull.grid(rows.slice(a,b+1).map(row=>row.slice(c,d+1)),
        coords.slice(a,b+1).map(row=>row.slice(c,d+1)),vesselMaterial.reedMat,true);
      for(const [lo,hi] of [[0,1],[5,19],[23,24]]) panel(lo,hi,0,6);
      for(const [lo,hi] of [[1,5],[19,23]]){
        panel(lo,hi,0,2); panel(lo,hi,5,6);
        // The rolled side mat leaves a direct view of the sea.
        for(const i of [lo,hi]) for(let j=2;j<5;j++)
          hull.cyl(rows[i][j],rows[i][j+1],.027,.027,7,bamboo,15);
        for(const j of [2,5]) for(let i=lo;i<hi;i++)
          hull.cyl(rows[i][j],rows[i+1][j],.025,.025,7,bamboo,15);
      }
    }
    for(let i=1;i<rows.length;i++){
      const a=rows[i-1][0],b=rows[i][0];
      hull.quad(a,b,[b[0]*.991,b[1]-.008,b[2]+.016],[a[0]*.991,a[1]-.008,a[2]+.016],worn,0);
    }
  }
  for(const z of hoops){
    const radius=z===roofStart || z===roofEnd ? .046 : .033;
    for(let i=0;i<24;i++) hull.cyl(roof(lerp(-eave,eave,i/24),z),roof(lerp(-eave,eave,(i+1)/24),z),radius,radius,8,bamboo,15);
    // Split cane binds the mat to each hoop, with an outside turn crossed
    // over the two inner turns at the eaves.
    for(const angle of [-1.32,1.32]){
      const winding=(t,edge)=>{
        const a=angle+.061*t+.009*edge, phase=t*TAU*2.5;
        const v=roof(a,z), r=radius+.009;
        return [v[0]+r*Math.sin(phase)*Math.sin(a),v[1]+r*Math.sin(phase)*Math.cos(a),z+r*Math.cos(phase)];
      };
      for(let j=0;j<20;j++) hull.quad(winding(j/20,-1),winding((j+1)/20,-1),winding((j+1)/20,1),winding(j/20,1),cord,0);
    }
  }
  // The woven hood is open at the stern. A slatted partition and a bench
  // inside the arch give it depth when looking forward along the deck.
  for (let i=-7; i<=7; i++) {
    const x=i*.137, top=1.17+1.10*Math.sqrt(1-(x/1.14)**2)-.052;
    if(i>-3 && i<3) continue;
    hull.box(x-.063,.80,roofEnd-.13,x+.063,top,roofEnd-.085,scale3(timber,i%2 ? .65 : .81),15);
  }
  hull.box(-.95,.96,-3.94,.96,1.09,-3.54,worn,15);
  fitJunkShelter(hull);
  for (const side of [-1, 1]) {
    const x=1.12*side;
    for (const z of [roofStart+.06,-3.54,-2.57,roofEnd-.06])
      hull.cyl([x,hullData(ship).deck(z),z],roof(side*eave,z),.043,.045,7,timber,15,true);
    hull.cyl(roof(side*eave,roofStart),roof(side*eave,roofEnd),.039,.039,7,bamboo,15,true);
  }
  // Slatted hatch and a hanging, faceted paper lantern.
  hull.box(-.58,.73,.50,.58,.855,1.58,trim,0);
  for (const x of [-.55,.55]) hull.box(x-.035,.84,.50,x+.035,.955,1.58,timber,0);
  for (const z of [.53,1.55]) hull.box(-.53,.84,z-.035,.53,.955,z+.035,timber,0);
  for (let i = 0; i < 6; i++) {
    const x = -.50 + i * .17;
    hull.box(x,.86,.58,x+.152,.918,1.50,i % 3 === 0 ? worn : timber,15);
  }
  const lantern = [.96, 1.28, roofEnd+.03];
  const lampPoint = dy => [lantern[0], lantern[1] + dy, lantern[2]];
  hull.cyl(lampPoint(.15), roof(1.17, roofEnd), .014, .014, 5, cord, 2);
  hull.cyl(lampPoint(-.16), lampPoint(-.1), .065, .132, 10, trim, 0);
  hull.cyl(lampPoint(-.1), lampPoint(.1), .132, .132, 10, [.62, .42, .19], 3);
  const coverStart=hull.p.length/3;
  hull.cyl(lampPoint(.1), lampPoint(.16), .132, .065, 10, trim, 0);
  const lanternCover=[[coverStart,hull.p.length/3]];

  const sails = [];
  // Battens fan out toward the peaked yard; only the cloth between them bellies in the wind.
  function rig(z, base, scale, color, rigType) {
    const cloth = new MeshGeometry(), repairs = new MeshGeometry(), rows = 6, across = 24;
    const mastTop = base + 5.53 * scale;
    const deck = hullData(ship).deck(z);
    hull.box(-.19,deck-.024,z-.21,.19,deck+.14,z+.21,trim,0);
    hull.cyl([0, deck, z], [0, mastTop, z], .106 * scale, .051 * scale, 10, timber, 0);
    hull.cyl([0, deck+.16, z], [0, deck+.25, z], .105*scale,.104*scale,10,cord,7);
    const width = t => 3.16 + .58 * Math.sin(t*Math.PI) - 1.01*t*t;
    const luff = t => .30 - .27*t;
    const rise = t => .11 + 1.68*Math.pow(t,1.47);
    const point = (u, t) => {
      const camber = Math.sin(u*Math.PI), between = Math.abs(Math.sin(t*rows*Math.PI));
      return [scale * (.115 + .052*camber + .095*camber*between),
        base + scale * (3.65*t + rise(t)*u - .048*camber),
        scale * (luff(t) - width(t)*u + .068*between*u*u*u)];
    };
    const points = [], uv = [];
    for (let i = 0; i <= across; i++) {
      const u = i / across;
      points[i] = []; uv[i] = [];
      for (let j = 0; j <= rows * 4; j++) {
        const t = j / (rows * 4);
        points[i].push(point(u, t)); uv[i].push([u, t, 1 - .2 * Math.abs(Math.sin(t * rows * Math.PI))]);
      }
    }
    // The russet main was repaired with lighter ochre fabric between battens.
    // The triangular head repair follows a diagonal cut, with shared vertices
    // and the same billow as the surrounding cloth on both faces.
    const panel = (a,b,c) => {
      const u=(a[0]+b[0]+c[0]) / (3*across), t=(a[1]+b[1]+c[1]) / (12*rows);
      const mended = z<0 && ((u>.50 && u<.75 && t>1/6 && t<.50) ||
        (t>2/3 && u-t>-5/24 && u-t<2/24));
      const corners=[a,b,c];
      (mended ? repairs : cloth).tri(...corners.map(([i,j])=>points[i][j]),
        corners.map(([i,j])=>uv[i][j]),1);
    };
    for (let i=0; i<across; i++) for (let j=0; j<4*rows; j++) {
      panel([i,j],[i+1,j],[i+1,j+1]); panel([i,j],[i+1,j+1],[i,j+1]);
    }
    for (let j = 0; j <= rows; j++) {
      const t = j / rows, radius = j === 0 || j === rows ? .059 : .042;
      for (let k = 0; k < 4; k++) {
        const u0 = k === 0 ? -.026 : k / 4, u1 = k === 3 ? 1.023 : (k + 1) / 4;
        cloth.cyl(point(u0,t),point(u1,t),scale*radius*(1-.24*u0),scale*radius*(1-.24*u1),8,bamboo,15,true);
        if(k>0) cloth.cyl(point(u0-.007,t),point(u0+.007,t),scale*radius*1.09*(1-.24*u0),
          scale*radius*1.09*(1-.24*u0),8,cord,7);
      }
      if (j < rows) for (const u of [0, 1]) {
        const middle = point(u, (j + .5) / rows), end = point(u, (j + 1) / rows);
        cloth.cyl(point(u, t), middle, .016*scale, .015*scale, 5, cord, 7);
        cloth.cyl(middle, end, .015*scale, .016*scale, 5, cord, 7);
      }
      // A rope parrel holds each spar against the mast.
      const attachment = luff(t) / width(t);
      const lash = point(attachment, t);
      cloth.cyl([-.07, lash[1], -.075], lash, .017, .017, 5, cord, 2);
      cloth.cyl(lash, [-.07, lash[1], .075], .017, .017, 5, cord, 2);
    }
    // Halyard belayed at the mast partners, with the spare line coiled beside it.
    const pin = [.21,deck+.45,z+.28];
    hull.stay([.03,mastTop-.11,z],pin,.018,.018,6,cord,7);
    hull.cyl([.21,deck+.12,z+.23],pin,.029,.029,7,trim,0);
    for (let turn = 0; turn < 3; turn++) {
      const coil = angle => [.31 + (.085 + turn*.027)*Math.cos(angle), deck+.017+turn*.009,
        z + .42 + (.145 + turn*.029)*Math.sin(angle)];
      for (let k = 0; k < 12; k++)
        hull.cyl(coil(k*TAU/12), coil((k+1)*TAU/12), .012, .012, 5, cord, 7);
    }
    addPennant(hull, z, mastTop, .37*scale, .105*scale, trim, .28);
    // The middle and end battens share a sheet through a common euphroe.
    const sheetRows=[0,.5,1];
    const sheetLeads = [{spars: sheetRows.map(t=>point(1.012,t)), battenRakes:sheetRows.map(t=>rise(t)/width(t)),
      deck: z < 0 ? [-.33,gantryY,stockZ] : plank(-1,-.55,1)},
      {spars:[point(.43,1)],battenRakes:[rise(1)/width(1)],deck:[0,mastTop-.065,z]}];
    // A batten keeps its diameter and length as it lowers. Bind its centre
    // height and rake once to avoid deriving sail coordinates every frame.
    function buildHardSail(builder) {
      const data=new Float32Array(builder.count*2);
      for (let i=0; i<builder.count; i++) {
        const y=builder.p[i*3+1], localZ=builder.p[i*3+2]/scale;
        let t=builder.c[i*3+1], centre=y;
        if(builder.m[i]!==1) {
          let nearest=Infinity;
          for(let j=0; j<=rows; j++) {
            const row=j/rows, u=(luff(row)-localZ)/width(row);
            const at=base+scale*(3.65*row+rise(row)*u-.048*Math.sin(u*Math.PI));
            if(Math.abs(at-y)<nearest) {
              nearest=Math.abs(at-y); t=row;
              if(builder.m[i]===15) centre=at;
            }
          }
        }
        data[2*i]=centre; data[2*i+1]=rise(t)/width(t);
      }
      builder.battens = data;
      return builder;
    }
    const plan=measureCanvas(false,cloth,repairs);
    sails.push({mesh:buildHardSail(cloth),z,footY:base,rig:rigType,color,sheetLeads,plan});
    if(repairs.p.length) sails.push({mesh:buildHardSail(repairs),z,footY:base,rig:rigType,color:[.48,.189,.081],plan});
  }
  rig(-.46,2.32,1.22,[.56,.146,.058],'main');
  rig(2.72,1.78,.81,[.48,.461,.396],'main');
  return { hull, sails, lanternCover,
    attach:{
      eye:{at:[1.23,2.25,-2.25]}, 'lamp.stern':{at:lantern}, 'cargo.bed':{at:[.94,hullData(ship).deck(-.71)-.017,-.71]},
      'crew.bow.feet':deckStation(.59,hullData(ship).walkable(.59,3.65),3.65,.2),
      'crew.mast.feet':deckStation(-.77,hullData(ship).walkable(-.77,-.75),-.75,-1.1),
      'crew.stern.feet':deckStation(1.30,hullData(ship).walkable(1.30,-2.95),-2.95,Math.PI-.35),
      // Aft of the broad battens, casting further round towards the beam.
      // Swing a catch onto the open deck ahead of the woven roof.
      'fishing.hand':fishingHand(ship,-.09,1.06,1.42),
      'fishing.troll':fishingHand(ship,-.44,1.06,2.02)
    }, helmParts: [
    {mesh: sweep, pivot: [0, stockY, stockZ], axis: 'rudder', gain: -1}
  ] };
}
