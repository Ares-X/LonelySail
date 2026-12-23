import { Ledger } from '../voyage/aboard.js';

// A tower foot is on surveyed rock. Its chart mark is the safe approach in water.
const northernTowers=[
  {sea:'rose-swell',owner:'charted-red-coast-0',x:-268598,z:47565,water:[-268414,47785],signal:'S',period:6,state:'unlit',relight:'rose_swell_light'},
  {sea:'star-tide',owner:'charted-basalt-chain-0',x:-266832,z:59430,water:[-266938,59203],signal:'SL',period:8,state:'lit'},
  {sea:'squall-passage',owner:'charted-basalt-chain-3',x:-263025,z:61822,water:[-262919,61594],signal:'LSS',period:11,state:'ruin'},
  {sea:'lantern-gyre',owner:'charted-wind-chain-0',x:-289103,z:48295,water:[-289214,48020],signal:'LS',period:8,state:'lit'},
  {sea:'flying-fish',owner:'charted-wind-chain-1',x:-287826,z:49789,water:[-288107,49838],signal:'SSL',period:10,state:'lit'},
  {sea:'verdant-atoll',owner:'charted-verdant-grove-1',x:-294453,z:54281,water:[-294497,54035],signal:'SSSS',period:11,state:'lit'},
  {sea:'polar-drift',owner:'charted-twin-ridge-glacier',x:-279182,z:70207,water:[-279275,70007],signal:'SS',period:9,state:'unlit'},
];

// The captain relit it: a story fact, learned in the transaction that spends the oil and the glass.
const towerState=tower=>tower.relight && Ledger.state?.story?.facts[tower.relight] ? 'relit' : tower.state;

export { northernTowers, towerState };
