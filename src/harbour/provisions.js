import { harbourAt, requireHarbour } from './port.js';
import { Boat } from '../vessels/boat-state.js';
import { FLEET } from '../vessels/junk-and-catamaran.js';
import { Shipyard } from '../vessels/shipyard.js';
import { byId, closeDeckTools, officeIcon, setReadout, toast } from '../ui/dom.js';
import { Activity } from '../voyage/activity.js';
import { isVoyagePreview } from '../voyage/catalog.js';
import { underway } from '../voyage/state.js';
import {
  PROVISIONS_ITEMS, PROVISIONS_MEAL_LIMIT, PROVISIONS_REPAIR_CAP, PROVISIONS_REPAIR_DURATION,
  PROVISIONS_REPAIR_GAIN, PROVISIONS_REPAIR_MAX_SPEED, provisionsRecord
} from '../storage/provisions-record.js';
import { Anchorage, CampShore, FishMarket, Fishing, Freight, Ledger, PortOffice, Treasury, VoyageSurvival } from '../voyage/aboard.js';

const Provisions = {
  repair: null,
  eating: false,
  weightKg(provisions) { return provisionsRecord.weightKg(provisions); },
  slotsUsed(provisions) { return provisionsRecord.slotsUsed(provisions); },
  slotCap(ship) { return provisionsRecord.slotCap(ship); },
  init() {
    this.repairButton = byId('provision-repair');
    this.repairLabel = this.repairButton?.querySelector('.tool-label');
    this.mealButton = byId('provision-meal');
    this.mealLabel = this.mealButton?.querySelector('.tool-label');
    this.repairCard = byId('provision-repair-card');
    this.repairText = byId('provision-repair-text');
    this.repairCancel = byId('provision-repair-cancel');
    if (this.repairButton) this.repairButton.onclick = () => { if (this.startRepair()) closeDeckTools(); };
    if (this.mealButton) this.mealButton.onclick = () => { closeDeckTools(); this.eatMeal(); };
    if (this.repairCancel) this.repairCancel.onclick = () => this.cancelRepair('已收起修补包。');
    addEventListener('ledgerchange', () => this.syncHud());
    this.syncHud();
  },
  speedMs() {
    return Math.hypot(Boat.u, Boat.v);
  },
  canRepairNow() {
    if (isVoyagePreview() || !Ledger.loaded || !VoyageSurvival.canAct || CampShore.active) return false;
    if ((Ledger.state?.provisions?.repairKit || 0) <= 0) return false;
    const fit = Shipyard.fit(Boat.ship.id);
    if (fit.condition >= PROVISIONS_REPAIR_CAP && VoyageSurvival.flood <= 0) return false;
    return !!Anchorage.point || this.speedMs() <= PROVISIONS_REPAIR_MAX_SPEED;
  },
  buy(itemId, portId) {
    const item = PROVISIONS_ITEMS[itemId];
    if (!item) return Promise.reject(Error('没有这件补给。'));
    return Ledger.change(draft => {
      requireHarbour(portId);
      Shipyard.requireVoyage(draft);
      const ship = FLEET.find(s => s.id === draft.fleet.active);
      const cap = provisionsRecord.slotCap(ship);
      if (provisionsRecord.slotsUsed(draft.provisions) + 1 > cap) {
        throw Error('随船补给格已满（' + ship.name + '上限 ' + cap + ' 格）。');
      }
      const cargoKg = draft.freight.cargo ? Freight.manifestKg(draft.freight.cargo) : 0;
      if (!Shipyard.canLoad(ship, cargoKg + item.kg, draft)) {
        throw Error('超出本船的装载上限（' + ship.capacityKg + ' kg）。');
      }
      Treasury.post(draft, -item.price, '购买补给 · ' + item.name);
      draft.provisions[itemId]++;
      return '已买入 1 份' + item.name + '，随船现有 ' + draft.provisions[itemId] + ' 份。';
    });
  },
  startRepair() {
    if (this.repair) return false;
    if (isVoyagePreview() || !Ledger.loaded || !VoyageSurvival.canAct || CampShore.active) return false;
    const count = Ledger.state?.provisions?.repairKit || 0;
    if (count <= 0) {
      toast('船上没有堵漏修补包，靠港后可在补给铺购买。');
      return false;
    }
    const fit = Shipyard.fit(Boat.ship.id);
    if (fit.condition >= PROVISIONS_REPAIR_CAP && VoyageSurvival.flood <= 0) {
      toast('野外修补最高至 ' + PROVISIONS_REPAIR_CAP + '%，满修需回港进船匠工坊。');
      return false;
    }
    if (!Anchorage.point && this.speedMs() > PROVISIONS_REPAIR_MAX_SPEED) {
      toast('船速过快，请收帆减速至 1.5 m/s 以下或抛锚后再用修补包。');
      return false;
    }
    this.repair = {
      elapsed: 0,
      duration: PROVISIONS_REPAIR_DURATION,
      ship: Boat.ship.id,
      epoch: VoyageSurvival.epoch,
      archiveId: Ledger.state.archiveId,
      committing: false,
    };
    toast('开始堵漏修补，保持慢速或锚泊 8 秒…');
    this.syncHud();
    return true;
  },
  cancelRepair(reason) {
    if (!this.repair || this.repair.committing) return;
    this.repair = null;
    if (reason) toast(reason);
    this.syncHud();
  },
  finishRepair(job) {
    job.committing = true;
    Ledger.change(draft => {
      if (this.repair !== job || draft.navigation.epoch !== job.epoch || draft.navigation.casualty ||
          draft.fleet.active !== job.ship || draft.archiveId !== job.archiveId) {
        throw Error('修补状态已变更，未消耗修补包。');
      }
      if ((draft.provisions?.repairKit || 0) < 1) throw Error('船上已无修补包。');
      const fit = Shipyard.fit(job.ship, draft.shipyard);
      const nextCondition = fit.condition >= PROVISIONS_REPAIR_CAP
        ? fit.condition
        : Math.min(PROVISIONS_REPAIR_CAP, fit.condition + PROVISIONS_REPAIR_GAIN);
      draft.provisions.repairKit--;
      draft.shipyard[job.ship] = {...fit, condition: nextCondition};
      return nextCondition;
    }).then(nextCondition => {
      VoyageSurvival.flood = 0;
      VoyageSurvival.leakSealed = true;
      toast('堵漏修补完成 · 船况 ' + nextCondition + '%，持续进水已止住。');
    }).catch(error => {
      toast(error.message);
    }).finally(() => {
      if (this.repair === job) this.repair = null;
      this.syncHud();
    });
  },
  eatMeal() {
    if (this.eating || isVoyagePreview() || !Ledger.loaded || !VoyageSurvival.canAct) return Promise.resolve(false);
    const meals = Ledger.state?.provisions?.meals;
    if (!meals?.length) {
      toast('船上没有打包好的油纸烤鱼。');
      return Promise.resolve(false);
    }
    this.eating = true;
    return Ledger.change(draft => {
      if (!draft.provisions?.meals?.length) throw Error('船上已没有油纸烤鱼。');
      return draft.provisions.meals.shift();
    }).then(meal => {
      const fish = Fishing.species.find(s => s.id === meal.fish);
      if (VoyageSurvival.flood > 0) VoyageSurvival.flood = Math.max(0, VoyageSurvival.flood - .08);
      toast('吃下一份油纸烤' + (fish?.name || '海鱼') + '，身上暖和了许多。');
      return true;
    }).catch(error => {
      toast(error.message);
      return false;
    }).finally(() => {
      this.eating = false;
      this.syncHud();
    });
  },
  update(dt) {
    const job = this.repair;
    if (job && !job.committing) {
      if (Activity.survival !== 'aboard' || CampShore.active || Boat.ship.id !== job.ship || VoyageSurvival.epoch !== job.epoch) {
        this.cancelRepair('修补中断，未消耗修补包。');
      } else if (!Anchorage.point && this.speedMs() > PROVISIONS_REPAIR_MAX_SPEED) {
        this.cancelRepair('船速超过 1.5 m/s，堵漏修补已中断。');
      } else {
        job.elapsed = Math.min(job.duration, job.elapsed + dt);
        if (job.elapsed >= job.duration) this.finishRepair(job);
      }
    }
    this.syncHud();
  },
  syncHud() {
    const p = Ledger.state?.provisions;
    const kits = p?.repairKit || 0;
    const meals = p?.meals?.length || 0;
    const show = !isVoyagePreview() && Ledger.loaded && underway && Activity.survival === 'aboard' && !CampShore.active;
    if (this.repairButton) {
      this.repairButton.hidden = !show || kits <= 0;
      if (this.repairLabel) setReadout(this.repairLabel, this.repair ? '正在修补…' : '堵漏修补 ×' + kits);
      this.repairButton.disabled = !!this.repair;
    }
    if (this.mealButton) {
      this.mealButton.hidden = !show || meals <= 0;
      if (this.mealLabel) setReadout(this.mealLabel, '吃烤鱼 ×' + meals);
      this.mealButton.disabled = this.eating;
    }
    if (this.repairCard) {
      const active = !!this.repair;
      if (this.repairCard.hidden === active) this.repairCard.hidden = !active;
      if (active && this.repairText) {
        const left = Math.max(0, Math.ceil(this.repair.duration - this.repair.elapsed));
        setReadout(this.repairText, this.repair.committing ? '正在封堵木塞…' : '正在堵漏修补 · 剩余 ' + left + ' 秒（保持 ≤1.5 m/s）');
      }
    }
  },
  render(root) {
    const state = Ledger.state;
    const port = harbourAt(), portId = port?.id;
    const ship = FLEET.find(s => s.id === state.fleet.active) || Boat.ship;
    const prov = state.provisions;
    const slotsUsed = provisionsRecord.slotsUsed(prov);
    const slotCap = provisionsRecord.slotCap(ship);
    const provKg = provisionsRecord.weightKg(prov);
    const holdKg = FishMarket.holdKg(state.fishMarket);
    const freightKg = state.freight.cargo ? Freight.manifestKg(state.freight.cargo) : 0;
    const totalKg = +(holdKg + provKg + freightKg).toFixed(1);

    const el = (tag, text = '', cls = '') => {
      const node = document.createElement(tag);
      node.textContent = text;
      if (cls) node.className = cls;
      return node;
    };

    const section = el('section', '', 'market-group provisions-shop');
    const heading = el('h3');
    heading.append(officeIcon('crate'), '随船补给铺');
    section.append(heading);

    const summary = el('dl', '', 'provisions-summary');
    const addMetric = (label, value) => {
      const wrap = el('div');
      wrap.append(el('dt', label), el('dd', value));
      summary.append(wrap);
    };
    addMetric('补给格', slotsUsed + ' / ' + slotCap + ' 格');
    addMetric('总载重', totalKg + ' / ' + ship.capacityKg + ' kg');
    addMetric('油纸烤鱼', prov.meals.length + ' / ' + PROVISIONS_MEAL_LIMIT + ' 份');
    section.append(summary);

    const list = el('div', '', 'port-list provisions-list');
    for (const item of Object.values(PROVISIONS_ITEMS)) {
      const owned = prov[item.id] || 0;
      const line = el('article', '', 'port-row provisions-row');
      const copy = el('div', '', 'port-copy');
      copy.append(
        el('strong', item.name + ' · 随船 ' + owned + ' 份'),
        el('small', item.note + '（单份 ' + item.kg + ' kg）')
      );
      const fullSlots = slotsUsed >= slotCap;
      const overweight = totalKg + item.kg > ship.capacityKg + 1e-6;
      const disabled = !port || state.coins < item.price || fullSlots || overweight;
      const label = !port ? '靠港购买'
        : fullSlots ? '补给格已满'
        : overweight ? '超出载重'
        : '买入 · ' + item.price + ' 银币';
      const btn = el('button', label, 'provisions-buy');
      btn.type = 'button';
      btn.id = 'provision-buy-' + item.id;
      btn.dataset.officeKey = 'provision-buy-' + item.id;
      btn.disabled = disabled;
      btn.onclick = () => PortOffice.run(() => this.buy(item.id, portId));
      line.append(copy, btn);
      list.append(line);
    }

    const mealLine = el('article', '', 'port-row provisions-row provisions-meals');
    const mealCopy = el('div', '', 'port-copy');
    const mealNames = prov.meals.map(m => (Fishing.species.find(s => s.id === m.fish)?.name || '烤鱼') + ' ' + m.kg.toFixed(2) + 'kg');
    mealCopy.append(
      el('strong', '油纸烤鱼便当 · ' + prov.meals.length + ' / ' + PROVISIONS_MEAL_LIMIT + ' 份'),
      el('small', prov.meals.length ? '已打包：' + mealNames.join('、') + '。可在航具菜单随时取用。' : '在风剪松岛营火烤熟鲜鱼后，可「油纸打包带船」（最多 3 份，随船计重）。')
    );
    mealLine.append(mealCopy);
    if (prov.meals.length && underway) {
      const eatBtn = el('button', '吃一份', 'office-secondary provisions-buy');
      eatBtn.type = 'button';
      eatBtn.id = 'provision-office-eat';
      eatBtn.dataset.officeKey = 'provision-office-eat';
      eatBtn.onclick = () => PortOffice.run(() => this.eatMeal());
      mealLine.append(eatBtn);
    }
    list.append(mealLine);

    section.append(list);
    root.append(section);
  },
};

export { Provisions };
