// Pure data and schema validation for Gate-1 P0 ship provisions (#206).
// Runs headless in Node without DOM or renderer dependencies.
export const PROVISIONS_ITEMS = Object.freeze({
  repairKit: Object.freeze({
    id: 'repairKit',
    name: '堵漏修补包',
    price: 18,
    kg: 8,
    note: '抛锚或船速不超过 1.5 m/s 时，花 8 秒堵漏。船况恢复 22 个百分点，最多修到 75%。',
  }),
  firestarter: Object.freeze({
    id: 'firestarter',
    name: '干柴与火石',
    price: 8,
    kg: 5,
    note: '雨天在营地也能点起营火，每次雨中点火用去一份。',
  }),
});

export const PROVISIONS_MEAL_LIMIT = 3;
const PROVISIONS_SLOT_CAPS = Object.freeze([0, 4, 6, 8, 12]);
export const PROVISIONS_REPAIR_DURATION = 8;
export const PROVISIONS_REPAIR_GAIN = 22;
export const PROVISIONS_REPAIR_CAP = 75;
export const PROVISIONS_REPAIR_MAX_SPEED = 1.5;

export const provisionsRecord = {
  section:'provisions',
  fresh() {
    return {repairKit: 0, firestarter: 0, meals: []};
  },
  slotCap(ship) {
    return PROVISIONS_SLOT_CAPS[ship.grade];
  },
  slotsUsed({repairKit,firestarter}) {
    return repairKit+firestarter;
  },
  weightKg({repairKit,firestarter,meals}) {
    return repairKit*PROVISIONS_ITEMS.repairKit.kg + firestarter*PROVISIONS_ITEMS.firestarter.kg +
      meals.reduce((kg,meal)=>kg+meal.kg,0);
  },
  validate(provisions) {
    if (!Number.isSafeInteger(provisions.repairKit) || provisions.repairKit < 0) {
      throw Error('补给库存无效：repairKit');
    }
    if (!Number.isSafeInteger(provisions.firestarter) || provisions.firestarter < 0) {
      throw Error('补给库存无效：firestarter');
    }
    if (this.slotsUsed(provisions)>PROVISIONS_SLOT_CAPS.at(-1)) throw Error('补给库存超过最大格数。');
    if (!Array.isArray(provisions.meals) || provisions.meals.length > PROVISIONS_MEAL_LIMIT) {
      throw Error('随船热食记录无效。');
    }
    for (const meal of provisions.meals) {
      if (!meal || typeof meal !== 'object' || Object.getPrototypeOf(meal) !== Object.prototype ||
          typeof meal.fish !== 'string' || !meal.fish || meal.fish.length > 48 ||
          !Number.isFinite(meal.kg) || meal.kg <= 0 || meal.kg > 500 ||
          typeof meal.kind !== 'string' || !meal.kind || meal.kind.length > 32) {
        throw Error('随船热食条目无效。');
      }
    }
  },
};
