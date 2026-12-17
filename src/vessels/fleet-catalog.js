import { junkSpecification } from './junk-geometry.js';
import { sloopSpecification } from './sloop-geometry.js';

// Hull figures without meshes, shared with the account schema.
// Natural heave, pitch and roll periods in seconds and damping ratio.
// rollDamping scales the hull's own roll damping; below 1 it rolls up in a steep beam sea.
export const FLEET_SPECS = [
  sloopSpecification,
  { id: 'corsair', name: '夜鸦', handling: '顺风走货', type: '双桅横帆船', note: '烟褐横帆低悬，艏斜桅牵着一面盐白色前帆。顺风拉满横帆最省力，只是船重，转弯得早些打舵。',
    grade: 3, price: 600, directPrice: 840, capacityKg: 900, seaworthiness: 1.9,
    motion: {heave: 4.10, pitch: 4.65, roll: 5.80, rollDamping: 1},
    length: 11.6, beam: 3.35, loadDraft: 0, sternTaper: .3, depth: 1.45, hullOffset: 0, inertia: 1.65, drive: 1.48, hullSpeed: 3.25, helm: .68, heel: .77, squareRig: true },
  junkSpecification,
  { id: 'catamaran', name: '渡星', handling: '横风快航', type: '远洋木制双舟', note: '藤绳束住两条独木舟，蟹爪帆斜张在竹台之上。横风里走得轻快，靠艉侧长桨掌舵。',
    grade: 3, price: 480, directPrice: 680, capacityKg: 360, seaworthiness: 1.35,
    motion: {heave: 1.85, pitch: 2.48, roll: 2.68, rollDamping: 1},
    length: 8.1, beam: .78, loadDraft: 0, sternTaper: .3, depth: .78, hullOffset: 1.36, inertia: .86, drive: 1.43, hullSpeed: 4.1, helm: 1.05, heel: .40 },
  { id: 'black-pearl', name: '永夜', handling: '顺风远航', type: '三桅黑帆船', note: '黑帆自桅顶逐层收起，艏像托着一只飞鸟，艉廊点着三盏灯。顺风极快，大船惯性沉，变向须留足水程。',
    grade: 4, price: 1200, directPrice: 1680, capacityKg: 1600, seaworthiness: 2.7,
    motion: {heave: 4.95, pitch: 5.65, roll: 7.05, rollDamping: 1},
    length: 26, beam: 6.5, depth: 2.7, loadDraft: .21, sternTaper: .40, waistRise: .51, hullOffset: 0, rigHeight: 24.15, followQuarter: .62,
    inertia: 2.65, drive: 3.2, hullSpeed: 4.95, helm: 1.02, heel: .54, squareRig: true }
];

export const insuranceTerm=4, nameLimit=24;
export function cleanName(value) {
    if (typeof value!=='string') return '';
    // Strip control and bidi formatting characters, retaining joiners for
    // scripts and emoji. Render names as text and isolate their direction.
    return value.normalize('NFC')
      .replace(/[\u0000-\u001f\u007f-\u009f\u061c\u200b\u200e\u200f\u202a-\u202e\u2060-\u206f\ufeff]/gu,'')
      .replace(/\s+/gu,' ').trim();
}

export const shipRecord={insuranceTerm,nameLimit,cleanName};
