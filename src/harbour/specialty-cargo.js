import { clamp } from '../core/math.js';
import original from '../i18n/harbour-contracts.zh.js';

const iceGrace=22*60, iceMelt=32*60;
const meltFraction=elapsed=>clamp((elapsed-iceGrace)/iceMelt,0,1);

// Stocks brought to the two existing harbours. Their provenances do not add
// ports or change the chart. Payment is the receiving harbour's commission.
const specialtyCargo={
  'lighthouse-glass':{name:original['cargo.lampGlass'],origin:'home',kg:105,pay:48,minimum:16,
    trait:original['cargo.glassTrait'],note:original['cargo.glassBrief'],cause:original['reason.glass'],
    next:(c,dt,boat)=>c.condition-dt*Math.max(0,Math.abs(boat.roll)-.35)*.012},
  'sea-salt':{name:original['cargo.salt'],origin:'cape',kg:132,pay:45,minimum:16,
    trait:original['cargo.saltTrait'],note:original['cargo.saltBrief'],cause:original['reason.salt'],
    next:(c,dt,_boat,flood)=>c.condition-dt*Math.max(0,flood-.03)*.0038},
  obsidian:{name:original['cargo.obsidian'],origin:'cape',kg:218,pay:48,minimum:16,
    trait:original['cargo.obsidianTrait'],note:original['cargo.obsidianBrief'],cause:original['reason.obsidian'],
    next:(c,dt,boat)=>c.condition-dt*.007*(boat.ground>0)},
  'glacier-ice':{name:original['cargo.ice'],origin:'home',kg:145,pay:47,minimum:16,
    trait:original['cargo.iceTrait'],note:original['cargo.iceBrief'],cause:original['reason.ice'],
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

function damageSpecialty(cargo,next,cause) {
  if(next<cargo.condition) {
    cargo.condition=next;
    cargo.damageCause=cargo.damageCause && cargo.damageCause!==cause ? original['reason.multiple'] : cause;
  }
}

function wearSpecialty(cargo,dt,boat,flood) {
  const spec=specialtyCargo[cargo.kind];
  damageSpecialty(cargo,clamp(spec.next(cargo,dt,boat,flood),0,1),spec.cause);
}

export { damageSpecialty, specialtyCargo, specialtyMass, specialtyPay, wearSpecialty };
