import { t } from '../i18n/language.js';
import original from '../i18n/provisions.zh.js';
// Pure data and schema validation for Gate-1 P0 ship provisions (#206).
// Runs headless in Node without DOM or renderer dependencies.
// The harbor still uses item.name as part of its saved ledger text. Localize it there, not here.
export const PROVISIONS_ITEMS = Object.freeze({
  repairKit: Object.freeze({
    id: 'repairKit',
    name: original['supply-repairKit'],
    price: 18,
    kg: 8,
    get note() { return t('storage','repairKitNote'); },
  }),
  firestarter: Object.freeze({
    id: 'firestarter',
    name: original['supply-firestarter'],
    price: 8,
    kg: 5,
    get note() { return t('storage','firestarterNote'); },
  }),
  // What the dark tower in the Turnsail Basin needs. A captain carries one of each, and only until it is lit.
  lampOil: Object.freeze({
    id: 'lampOil',
    name: original['supply-lampOil'],
    price: 14,
    kg: 9,
    forTower: true,
    get note() { return t('storage','lampOilNote'); },
  }),
  lampGlass: Object.freeze({
    id: 'lampGlass',
    name: original['supply-lampGlass'],
    price: 24,
    kg: 7,
    forTower: true,
    get note() { return t('storage','lampGlassNote'); },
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
  // An account without the tower's materials aboard does not carry their fields.
  slotsUsed({repairKit,firestarter,lampOil=0,lampGlass=0}) {
    return repairKit+firestarter+lampOil+lampGlass;
  },
  weightKg({repairKit,firestarter,lampOil=0,lampGlass=0,meals}) {
    return repairKit*PROVISIONS_ITEMS.repairKit.kg + firestarter*PROVISIONS_ITEMS.firestarter.kg +
      lampOil*PROVISIONS_ITEMS.lampOil.kg + lampGlass*PROVISIONS_ITEMS.lampGlass.kg +
      meals.reduce((kg,meal)=>kg+meal.kg,0);
  },
  validate(provisions) {
    if (!Number.isSafeInteger(provisions.repairKit) || provisions.repairKit < 0) {
      throw Error(t('storage','repairKitRecordInvalid'));
    }
    if (!Number.isSafeInteger(provisions.firestarter) || provisions.firestarter < 0) {
      throw Error(t('storage','firestarterRecordInvalid'));
    }
    for (const id of ['lampOil','lampGlass']) {
      if (provisions[id]!==undefined && provisions[id]!==0 && provisions[id]!==1) throw Error(t('storage','towerSupplyInvalid'));
    }
    if (this.slotsUsed(provisions)>PROVISIONS_SLOT_CAPS.at(-1)) throw Error(t('storage','provisionSlotsLimit'));
    if (!Array.isArray(provisions.meals) || provisions.meals.length > PROVISIONS_MEAL_LIMIT) {
      throw Error(t('storage','mealsRecordInvalid'));
    }
    for (const meal of provisions.meals) {
      if (!meal || typeof meal !== 'object' || Object.getPrototypeOf(meal) !== Object.prototype ||
          typeof meal.fish !== 'string' || !meal.fish || meal.fish.length > 48 ||
          !Number.isFinite(meal.kg) || meal.kg <= 0 || meal.kg > 500 ||
          typeof meal.kind !== 'string' || !meal.kind || meal.kind.length > 32) {
        throw Error(t('storage','mealItemInvalid'));
      }
    }
  },
};
