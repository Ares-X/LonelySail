import { Ledger } from '../voyage/aboard.js';
import { HARBOURS } from './geography.js';

// A tower foot is on surveyed rock. Its chart mark is the safe approach in water, berth the place to anchor
// where that differs. relight is the fact that it was mended, steps the work, supplies what the last step spends.
// fittings is what a burning tower can still be given: a lot of stores by its weight and price in port, and the work it
// takes in order. piles are the two old mooring piles off its landing, by their middle, the bearing of the line through
// them (from +z towards +x) and the water between them.
const northernTowers=[
  {sea:'rose-swell',owner:'charted-red-coast-0',x:-268598,z:47565,water:[-268414,47785],signal:'S',period:6,state:'unlit',
    relight:'rose_swell_light',steps:['glass','oil','flame'],supplies:['lampGlass','lampOil'],
    piles:{x:-268430,z:47735,bearing:146,gap:36},
    fittings:[{id:'mooring',work:['heads','steps'],kg:160,cost:110},{id:'hearth',work:['roof','stove'],kg:170,cost:150},
      {id:'watch',work:['window','barometer'],kg:110,cost:140}]},
  {sea:'star-tide',owner:'charted-basalt-chain-0',x:-266832,z:59430,water:[-266938,59203],signal:'SL',period:8,state:'unlit',
    berth:[-266924,59290],relight:'star_tide_light',steps:['nests','oil','flame'],supplies:['lampOil']},
  {sea:'squall-passage',owner:'charted-basalt-chain-3',x:-263025,z:61822,water:[-262919,61594],signal:'LSS',period:11,state:'ruin',
    berth:[-263025,61640],relight:'squall_passage_light',steps:['roof','glass','oil','flame'],supplies:['repairKit','lampGlass','lampOil']},
  {sea:'lantern-gyre',owner:'charted-wind-chain-0',x:-289103,z:48295,water:[-289214,48020],signal:'LS',period:8,state:'unlit',
    relight:'lantern_gyre_light',steps:['gear','oil','flame'],supplies:['repairKit','lampOil']},
  {sea:'flying-fish',owner:'charted-wind-chain-1',x:-287826,z:49789,water:[-288107,49838],signal:'SSL',period:10,state:'unlit',
    berth:[-287934,49129],relight:'flying_fish_light',steps:['salt','glass','oil','flame'],supplies:['lampGlass','lampOil']},
  {sea:'verdant-atoll',owner:'charted-verdant-grove-1',x:-294453,z:54281,water:[-294497,54035],signal:'SSSS',period:11,state:'unlit',
    relight:'verdant_atoll_light',steps:['vines','deck','oil','flame'],supplies:['repairKit','lampOil']},
  {sea:'polar-drift',owner:'charted-twin-ridge-glacier',x:-279182,z:70207,water:[-279275,70007],signal:'SS',period:9,state:'unlit',
    berth:[-279397,70447],relight:'polar_drift_light',steps:['thaw','oil','flame'],supplies:['firestarter','lampOil']},
];

// The captain relit it: a story fact, learned in the transaction that spends the oil and the glass.
const towerState=tower=>Ledger.state?.story?.facts[tower.relight] ? 'relit' : tower.state;

// A fitting is a story fact too, learned in the transaction that takes its lot out of the hold.
const fittingFact=(tower,id)=>tower.relight.replace(/light$/,id);
const fitted=(tower,id,story=Ledger.state?.story)=>!!story?.facts[fittingFact(tower,id)];

// Mended all through, a tower is a place to start from again.
const refuge=(tower,story=Ledger.state?.story)=>!!tower.fittings && tower.fittings.every(({id})=>fitted(tower,id,story));

// Where a voyage can begin again after a wreck: the last port she lay in, or a tower with a place for a boat that has been mended all
// through (refuge). Saved by the port's id or the tower's sea.
const isTowerBerth=id=>northernTowers.some(({sea,fittings,piles})=>sea===id && fittings && piles);
const isBerth=id=>HARBOURS.some(port=>port.id===id) || isTowerBerth(id);

// How many dark towers still need one of these. The harbour shops sell no more than that.
const towersWanting=(supply,story=Ledger.state?.story)=>
  northernTowers.filter(tower=>!story?.facts[tower.relight] && tower.supplies.includes(supply)).length;

export { fitted, fittingFact, isBerth, isTowerBerth, northernTowers, refuge, towerState, towersWanting };
