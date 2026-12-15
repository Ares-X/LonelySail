import { clamp } from '../core/math.js';

const iceGrace=22*60, iceMelt=32*60;
const meltFraction=elapsed=>clamp((elapsed-iceGrace)/iceMelt,0,1);

// Stocks brought to the two existing harbours. Their provenances do not add
// ports or change the chart. Payment is the receiving harbour's commission.
const specialtyCargo={
  'lighthouse-glass':{name:'灯塔玻璃',origin:'home',kg:105,pay:48,minimum:16,
    trait:'怕大幅横倾',note:'灯岬收一箱换灯的玻璃。横浪里先收帆，再挑角度过去。',cause:'长时间横倾，玻璃碰碎',
    next:(c,dt,boat)=>c.condition-dt*Math.max(0,Math.abs(boat.roll)-.35)*.012},
  'sea-salt':{name:'海盐',origin:'cape',kg:132,pay:45,minimum:16,
    trait:'怕舱底进水',note:'这袋海盐在灯岬转船。箱底进水时，先把漏口堵住。',cause:'舱底进水，海盐受潮',
    next:(c,dt,_boat,flood)=>c.condition-dt*Math.max(0,flood-.03)*.0038},
  obsidian:{name:'重箱黑曜石',origin:'cape',kg:218,pay:48,minimum:16,
    trait:'重载，怕触底',note:'石箱很沉，绕开浅滩。触底后散出的碎石不计货款。',cause:'重载触底，石料破损或散失',
    next:(c,dt,boat)=>c.condition-dt*.007*(boat.ground>0)},
  'glacier-ice':{name:'冰块',origin:'home',kg:145,pay:47,minimum:16,
    trait:'22 分钟后开始融化',note:'隔热箱里是转运的冰。过了 22 分钟，便按剩下的冰结算。',cause:'航程过久，冰块融化',
    next:c=>Math.min(c.condition,1-meltFraction(c.elapsed))}
};

function specialtyMass(cargo) {
  const kg=specialtyCargo[cargo.kind].kg;
  // Meltwater leaves the drained ice chest; the chest and its lining remain.
  return cargo.kind==='glacier-ice' ? kg*(1-.88*meltFraction(cargo.elapsed)) : kg;
}

function specialtyPay(cargo) {
  const {minimum,pay}=specialtyCargo[cargo.kind];
  return Math.round(minimum+(pay-minimum)*cargo.condition);
}

function wearSpecialty(cargo,dt,boat,flood) {
  const spec=specialtyCargo[cargo.kind], next=clamp(spec.next(cargo,dt,boat,flood),0,1);
  if(next<cargo.condition) {
    cargo.condition=next;
    cargo.damageCause=spec.cause;
  }
}

export { specialtyCargo, specialtyMass, specialtyPay, wearSpecialty };
