import { harbourAt, requireHarbour } from '../harbour/port.js';
import { Activity } from '../voyage/activity.js';
import { Boat, stayAngle, yardAngle } from './boat-state.js';
import { voyageSlot } from '../storage/keys.js';
import { isVoyagePreview } from '../voyage/catalog.js';
import { confirmAction, officeIcon } from '../ui/dom.js';
import { clamp, lerp, mix3, scale3, smooth } from '../core/math.js';
import { updateBuffer as updateMeshBuffer } from '../render/gpu.js';
import { vesselMesh } from './vessel-mesh.js';
import { CLAW_OPENING, pearlHemp, pearlSheetTone } from '../shaders/vessels.js';
import { pearlCordMaterial } from './materials.js';
import { FLEET } from './junk-and-catamaran.js';
import { Weather } from '../world/weather.js';
import { RigStrain } from './rig-strain.js';
import { vessel } from '../render/scene-resources.js';
import { RT, renderProfiles } from '../render/targets.js';
import { RIG_SIDES, RIG_SPANS, rigSpans, runningRigLayout, sheetColor } from './geometry.js';
import { insuranceTerm, nameLimit, cleanName } from './fleet-catalog.js';
import { Anchorage, CampShore, ChartSurvey, Fishing, FishMarket, Freight, HomeBay, Ledger, PortOffice, Provisions, readGraphicsVoyage, StoryEvents, Treasury, UI, VoyageSurvival } from '../voyage/aboard.js';


const standardFit={helm:0, rig:0, hull:0, condition:100, dye:'original', wardrobe:[], policy:null};
const sailDyes={
    original:{name:'原装帆布', price:0},
    indigo:{name:'海靛蓝帆', price:28, cloth:[.068,.22,.32], jib:[.21,.37,.42]},
    madder:{name:'茜草红帆', price:32, cloth:[.44,.096,.065], jib:[.61,.30,.17]}
  };
function shipFit(shipId, yard=Ledger.state?.shipyard) {
    const saved=yard?.[shipId];
    if (!saved) return standardFit;
    // A fit recorded before a standard field existed gets that field's default instead of a hole.
    for (const field in standardFit) if (!(field in saved)) return {...standardFit, ...saved};
    return saved;
}

const Shipyard = {
  grades:['','I · 近岸','II · 外海','III · 远洋','IV · 深海'],
  gradeScale:[0,.5,.9,1.35,2],
  insuranceTerm, nameLimit, cleanName,
  insuranceRates:[0,0,.06,.07,.08],
  salvageRate:.30,
  scrapRate:.10,
  standard:standardFit,
  fittings:{
    helm:{name:'转向 · 舵叶', benefit:22, prices:[36,64,96]},
    rig:{name:'航速 · 帆装', benefit:12, prices:[48,78,118]},
    hull:{name:'强度 · 船肋', benefit:4, prices:[40,68,98]}
  },
  dyes:sailDyes,
  displayName(ship, account=Ledger.state) { return account?.shipyard?.[ship.id]?.name || ship.name; },
  fittingPrice(ship, partId, level) {
    const base=this.fittings[partId]?.prices?.[level];
    if (!Number.isFinite(base)) return 0;
    const scale=this.gradeScale[ship?.grade] ?? 1;
    return Math.round(base*scale);
  },
  floodThreshold(shipId=Boat.ship.id, yard=Ledger.state?.shipyard) {
    return Math.max(20, 36-4*this.fit(shipId,yard).hull);
  },
  valuation(ship, yard=Ledger.state?.shipyard) {
    const fit=this.fit(ship.id,yard);
    const hull=ship.price || 0;
    let fittings=0;
    for (const partId of Object.keys(this.fittings)) {
      const level=Math.min(fit[partId] || 0, this.fittings[partId].prices.length);
      for (let i=0;i<level;i++) fittings+=this.fittingPrice(ship,partId,i);
    }
    const wardrobe=Array.isArray(fit.wardrobe)?fit.wardrobe:[];
    let dyes=0;
    for (const id of new Set(wardrobe)) dyes+=this.dyes[id]?.price || 0;
    const total=hull+fittings+dyes;
    return {
      hull, fittings, dyes, total,
      salvageFee:hull>0 ? Math.ceil(total*this.salvageRate) : 0,
      scrap:hull>0 ? Math.ceil(total*this.scrapRate) : 0
    };
  },
  insuranceQuote(ship, account=Ledger.state) {
    if (!ship || ship.price<=0) return null;
    const value=this.valuation(ship,account?.shipyard);
    const baseRate=this.insuranceRates[ship.grade] || .06;
    const streak=account?.finance?.noClaimStreak || 0;
    const penalty=account?.finance?.claimPenalty || 0;
    const discount=Math.min(.35, streak*.05);
    const penaltyFactor=penalty>0 ? 1.2 : 1;
    // Apply the published percentages as integers before the single upward rounding.
    const percentProduct=Math.round(baseRate*100)*(100-Math.round(discount*100))*Math.round(penaltyFactor*100);
    const premium=Math.max(8, Math.ceil(value.total*percentProduct/1_000_000));
    return {
      ...value, baseRate, premium, term:this.insuranceTerm,
      streak, discount, ncdPercent:Math.round(discount*100), penalty, penaltyFactor
    };
  },
  policyOf(shipId, yard=Ledger.state?.shipyard) {
    const p=this.fit(shipId,yard).policy;
    return p && p.remaining>0 ? p : null;
  },
  seamanship(account=Ledger.state) {
    const finance=account?.finance || {}, freight=account?.freight || {};
    const mailLog=account?.offshoreMail?.log || {}, market=account?.fishMarket || {};
    const journal=account?.journal || {};
    const discoveries=Array.isArray(journal.discoveries)?journal.discoveries:[];
    const photos=Array.isArray(journal.photos)?journal.photos:[];
    const returned=Object.values(account?.salvage?.returned || {})
      .reduce((count,list)=>count+(Array.isArray(list)?list.length:0),0);
    const species=typeof Fishing!=='undefined' && Fishing?.records ? Object.keys(Fishing.records).length : 0;
    const orders=Number.isSafeInteger(market.ordersCompleted)
      ? market.ordersCompleted : Object.keys(market.lastDish || {}).length;
    const seasons=Number.isSafeInteger(market.seasonSales)
      ? market.seasonSales : (Number.isSafeInteger(market.lastSeasonSale) && market.lastSeasonSale>=0 ? 1 : 0);
    const surveyed=typeof ChartSurvey!=='undefined' && Number.isFinite(ChartSurvey.count) ? ChartSurvey.count : 0;
    return {
      helm:{
        turn:finance.turn || 0,
        completed:freight.completed || 0,
        lens:!!freight.lensInstalled,
        fog:!!account?.fogVoyage?.last,
        offshore:!!freight.voyages?.offshore,
        mirror:!!mailLog.mirror,
        squall:!!mailLog.squall,
        survey:!!freight.voyages?.survey
      },
      hearth:{species, orders, seasons},
      lore:{
        photos:photos.length,
        discoveries:discoveries.length,
        whale:discoveries.some(d=>typeof d?.id==='string' && d.id.includes('whale')),
        weather:!!account?.weatherSurvey?.receipt,
        salvageReturned:returned,
        surveyed
      }
    };
  },
  unlockStatus(ship, account=Ledger.state) {
    const directPrice=ship.directPrice ?? ship.price;
    if (!ship.price) return {unlocked:true, mode:'free', price:0, directPrice:0, activePrice:0, paths:[]};
    const s=this.seamanship(account), {helm,hearth,lore}=s;
    const cap=(v,n)=>Math.min(v,n)+'/'+n;
    let paths=[];
    if (ship.id==='junk') {
      paths=[
        {id:'helm', label:'领航', done:helm.lens && (helm.turn>=2 || helm.fog),
          summary:(helm.lens?'已点亮灯岬灯塔':'待点亮灯岬灯塔')+' · 交割 '+cap(helm.turn,2)+' 笔（或雾里的赭帆）'},
        {id:'hearth', label:'渔火', done:hearth.species>=10 || hearth.orders>=2,
          summary:'鱼谱 '+cap(hearth.species,10)+' 种，或饭馆交菜 '+cap(hearth.orders,2)+' 次'},
        {id:'lore', label:'博物', done:lore.photos>=2 || lore.salvageReturned>=2,
          summary:'图册记录 '+cap(lore.photos,2)+' 幅，或归还失物 '+cap(lore.salvageReturned,2)+' 件'}
      ];
    } else if (ship.id==='catamaran') {
      paths=[
        {id:'helm', label:'领航', done:helm.mirror && helm.turn>=6,
          summary:(helm.mirror?'已完成「迟迟未归的邮艇」':'待完成「迟迟未归的邮艇」')+' · 交割 '+cap(helm.turn,6)+' 笔'},
        {id:'hearth', label:'渔火', done:hearth.species>=28,
          summary:'鱼谱 '+cap(hearth.species,28)+' 种'},
        {id:'lore', label:'博物', done:lore.weather || lore.whale,
          summary:(lore.weather?'已完成外海测候':'待完成外海测候')+'，或记录远洋过鲸'}
      ];
    } else if (ship.id==='corsair') {
      paths=[
        {id:'helm', label:'领航', done:helm.offshore && helm.turn>=8,
          summary:(helm.offshore?'已完成云镜海外运单':'待完成云镜海外运单')+' · 交割 '+cap(helm.turn,8)+' 笔'},
        {id:'hearth', label:'渔火', done:hearth.species>=35 || hearth.seasons>=3,
          summary:'鱼谱 '+cap(hearth.species,35)+' 种，或航季卖鱼 '+cap(hearth.seasons,3)+' 次'},
        {id:'lore', label:'博物', done:lore.surveyed>=20 || lore.discoveries>=4,
          summary:'海图测绘 '+cap(lore.surveyed,20)+' 格，或博物发现 '+cap(lore.discoveries,4)+' 条'}
      ];
    } else if (ship.id==='black-pearl') {
      paths=[
        {id:'helm', label:'领航', done:helm.squall && helm.turn>=14,
          summary:(helm.squall?'已完成「风口上的守望者」':'待完成「风口上的守望者」')+' · 交割 '+cap(helm.turn,14)+' 笔'},
        {id:'hearth', label:'渔火', done:hearth.species>=60,
          summary:'鱼谱 '+cap(hearth.species,60)+' 种'},
        {id:'lore', label:'博物', done:lore.discoveries>=6 && lore.weather,
          summary:'博物发现 '+cap(lore.discoveries,6)+' 条 · '+(lore.weather?'已完成外海测候':'待完成外海测候')}
      ];
    }
    const unlocked=!paths.length || paths.some(p=>p.done);
    return {
      unlocked,
      mode:unlocked?'voucher':'direct',
      price:ship.price,
      directPrice,
      activePrice:unlocked?ship.price:directPrice,
      paths
    };
  },
  personalize(ship, {name,dye}) {
    const custom=this.cleanName(name);
    if ([...custom].length>this.nameLimit) throw Error('船名最多 '+this.nameLimit+' 个字符。');
    return Ledger.change(draft=>{
      this.requireVoyage(draft);
      if (draft.fleet.active!==ship.id) throw Error('请重新打开当前船只的档案。');
      const fit={...this.fit(ship.id,draft.shipyard)};
      if (name!==undefined) {
        if (custom) fit.name=custom;
        else delete fit.name;
      }
      if (dye!==undefined && dye!==fit.dye) {
        if (!harbourAt() || Boat.ship!==ship) throw Error('靠港后才可更换帆布。');
        if (!Object.hasOwn(this.dyes,dye) || (dye!=='original' && !fit.wardrobe.includes(dye)))
          throw Error('可更换本船帆柜里已有的颜色。');
        fit.dye=dye;
      }
      draft.shipyard[ship.id]=fit;
    });
  },
  active(account=Ledger.state) {
    return FLEET.find(ship=>ship.id===account.fleet.active);
  },
  requireVoyage(account) {
    if (isVoyagePreview()) throw Error('试航场景中不办理正式港务。');
    if (account.navigation?.casualty || account.navigation?.position?.swimmer || !VoyageSurvival.canAct)
      throw Error('请先回到船上或完成海难结算。');
    if (account.fleet.active!==Boat.ship.id) throw Error('当前船只已在另一标签页变更。请刷新航程。');
  },
  berthBlock(ship,account=Ledger.state) {
    if (account.navigation?.casualty || !VoyageSurvival.canAct) return '请先回到船上或完成海难结算';
    if (Anchorage.point) return '先起锚，再换船';
    if (!harbourAt()) return '靠港后才能换船';
    if (account.freight.cargo || account.offshoreMail.active || account.mailRelay.active || account.fogVoyage.active)
      return '先交接或撤销在途委托';
    if (account.fleet.salvage?.[ship.id]) return '该船待打捞';
    if (!this.canLoad(ship,0,account)) return '现有鱼获与补给超过这艘船的装载上限';
    if (Provisions.slotsUsed(account.provisions)>Provisions.slotCap(ship)) return '随船补给超过这艘船的补给格上限';
    return '';
  },
  // Claim the recorded boat and the contract in one transaction. The epoch
  // notifies every tab of this exact position, including the tab that resumed.
  resumeContract(account,trip,saved,other) {
    this.requireVoyage(account);
    if (!trip || trip.id!==saved.id || trip.owner!==saved.owner || trip.seq!==saved.seq ||
        account.navigation.epoch!==VoyageSurvival.epoch)
      throw Error('船位刚在另一处更新，请重新打开航簿。');
    if ((other && !other.rest) || account.freight.cargo || account.mailRelay.active ||
        Anchorage.point || HomeBay.held || CampShore.active ||
        Activity.fishing!=='off' || Activity.naturalist || Activity.temple || Activity.trial==='sailing')
      throw Error('先收好当前的运单或海上活动，再回到记录的船位。');
    const b=trip.boat, ship=FLEET.find(hull=>hull.id===b?.ship);
    if (!ship || !account.fleet.owned[ship.id]) throw Error('这趟航程的原船不在船队里。');
    if (!this.canLoad(ship,0,account)) throw Error('现有鱼获与补给超过原船载重，先回港卸货。');
    if (Provisions.slotsUsed(account.provisions)>Provisions.slotCap(ship)) throw Error('随船补给超过原船补给格上限，先回港整理。');
    const {x,z,heading,u,v,area,sheet,autoTrim,hour,hourTgt}=b;
    const position={...VoyageSurvival.position(),x,z,heading,u,v,area,sheet,autoTrim,hour,hourTgt,
      ship:ship.id,swimmer:null,flood:ship===Boat.ship ? VoyageSurvival.flood : b.flood ?? 0};
    if (!Number.isSafeInteger(trip.seq) || trip.seq<0 ||
        !readGraphicsVoyage({...position,airTime:position.weatherTime,weather:Weather.ovr}))
      throw Error('航簿缺少完整的船位，无法续航。');
    account.fleet.active=ship.id;
    account.navigation.epoch++;
    account.navigation.position=position;
    account.navigation.weatherTime=position.weatherTime;
    trip.owner=Freight.owner;
    trip.rest=false;
    trip.seq++;
    return structuredClone(trip);
  },
  canLoad(ship,amount,account=Ledger.state) {
    return FishMarket.holdKg(account.fishMarket)+Provisions.weightKg(account.provisions)+amount<=ship.capacityKg+1e-6;
  },
  board(ship,purchase) {
    const port=harbourAt();
    return Ledger.change(draft=>{
      requireHarbour(port?.id);
      this.requireVoyage(draft);
      if (draft.fleet.salvage?.[ship.id]) throw Error('这艘船正在沉船待打捞，请先打捞或放弃残值。');
      const block=this.berthBlock(ship,draft);
      if (block) throw Error(block+'。');
      if (!draft.fleet.owned[ship.id]) {
        if (!purchase) throw Error('这艘船须先从船坞购买。');
        const status=this.unlockStatus(ship,draft);
        const label=(status.unlocked?'优待购入':'商行直购')+ship.name;
        Treasury.post(draft,-status.activePrice,label);
        draft.fleet.owned[ship.id]=true;
      }
      draft.fleet.active=ship.id;
      draft.navigation.epoch++;
      draft.navigation.berth=port.id;
      draft.navigation.position=null;
    });
  },
  insure(portId, shipId, expectedPremium) {
    return Ledger.change(draft=>{
      requireHarbour(portId);
      this.requireVoyage(draft);
      const ship=FLEET.find(item=>item.id===shipId);
      if (!ship || ship.price<=0 || !draft.fleet.owned[shipId]) throw Error('只能为已购自用船办理船险。');
      const current=this.fit(shipId,draft.shipyard);
      if (current.policy && current.policy.remaining>1) throw Error('这份保单还有 '+current.policy.remaining+' 期保障，余 1 期时可续保。');
      const quote=this.insuranceQuote(ship,draft);
      if (expectedPremium!==undefined && quote.premium!==expectedPremium) throw Error('船险保费刚变动，重看一次报价。');
      const renew=!!current.policy;
      Treasury.post(draft,-quote.premium,(renew?'续保船险 · ':'投保船险 · ')+this.displayName(ship,draft));
      if (draft.finance.claimPenalty>0) draft.finance.claimPenalty--;
      draft.shipyard[shipId]={
        ...current,
        policy:{remaining:this.insuranceTerm, total:this.insuranceTerm, premium:quote.premium, insuredValue:quote.total}
      };
      return this.displayName(ship,draft)+' 已'+(renew?'续保':'投保')+' '+this.insuranceTerm+' 期船险，付了 '+quote.premium+' 银币。';
    });
  },
  raiseSalvage(portId, shipId, useLoan=false, expectedFee, expectedId) {
    return Ledger.change(draft=>{
      requireHarbour(portId);
      this.requireVoyage(draft);
      const record=draft.fleet.salvage?.[shipId];
      if (!record || (expectedId && record.id!==expectedId)) throw Error('这艘船的打捞记录刚变过。');
      if (expectedFee!==undefined && record.fee!==expectedFee) throw Error('打捞报价刚变过，重看一次。');
      const ship=FLEET.find(item=>item.id===shipId);
      const name=record.name || ship.name;
      let loanNote='';
      if (useLoan) {
        if (draft.coins>=record.fee) throw Error('随身银币已够打捞，无需借款。');
        const shortfall=record.fee-draft.coins;
        const note=Treasury.issueSalvageLoan(draft,shortfall,shipId,name);
        loanNote='（含打捞急救贷 '+note.principal+' 银币，票费 '+note.fee+'）';
      }
      Treasury.post(draft,-record.fee,'打捞沉船 · '+name);
      const restored={...this.standard, ...record.fit, leakSealed:false, condition:25, policy:null};
      draft.fleet.owned[shipId]=true;
      draft.shipyard[shipId]=restored;
      delete draft.fleet.salvage[shipId];
      return name+' 已拖回港口，船况 25%，改装与帆柜均完好。付打捞费 '+record.fee+' 银币'+loanNote+'。';
    });
  },
  forfeitSalvage(portId, shipId, expectedId) {
    return Ledger.change(draft=>{
      requireHarbour(portId);
      this.requireVoyage(draft);
      const record=draft.fleet.salvage?.[shipId];
      if (!record || (expectedId && record.id!==expectedId)) throw Error('这艘船的打捞记录刚变过。');
      const name=record.name || FLEET.find(item=>item.id===shipId)?.name || shipId;
      if (record.scrap>0) Treasury.post(draft,record.scrap,'沉船残值折现 · '+name);
      draft.navigation.wrecks.push({
        id:record.id, ship:shipId, name, reason:record.reason || '放弃打捞',
        x:record.x, z:record.z, turn:record.turn ?? draft.finance.turn, totalValue:record.valuation?.total || 0
      });
      if (draft.navigation.wrecks.length>24) draft.navigation.wrecks.shift();
      delete draft.fleet.salvage[shipId];
      return '已放弃打捞 '+name+'，收回残值 '+record.scrap+' 银币，海图已留沉船标。';
    });
  },
  renderSalvageEntries(container, account, port, keyPrefix='yard', onDone) {
    const records=Object.values(account.fleet?.salvage || {});
    if (!records.length) return 0;
    const debt=account.finance.debt, coins=account.coins;
    for (const rec of records) {
      const ship=FLEET.find(item=>item.id===rec.ship);
      const card=document.createElement('article');
      card.className='salvage-card'; card.dataset.salvageShip=rec.ship;
      const head=document.createElement('header');
      const title=document.createElement('strong');
      title.textContent=(rec.name || ship?.name || rec.ship)+' · 待打捞';
      const feePill=document.createElement('span');
      feePill.className='salvage-fee'; feePill.textContent='30% 打捞费 · '+rec.fee+' 银币';
      head.append(title,feePill);
      const val=rec.valuation;
      const detail=document.createElement('p');
      detail.textContent=(val?'总费用 '+val.total+'（船体 '+val.hull+' + 改装 '+val.fittings+(val.dyes?' + 帆布 '+val.dyes:'')+'）· ':'')+
        '起浮后船况 25%，保留全部改装与帆柜。';
      const cause=document.createElement('small');
      cause.textContent='失事原因：'+(rec.reason || '海难')+' · 放弃可领 10% 残值（'+rec.scrap+' 银币）';
      const actions=document.createElement('footer');
      const short=Math.max(0,rec.fee-coins);
      const run=fn=>onDone ? onDone(fn) : PortOffice.run(fn);
      const raise=document.createElement('button');
      raise.type='button'; raise.dataset.officeKey=keyPrefix+'-salvage-raise-'+rec.ship;
      raise.dataset.salvageAction='raise'; raise.dataset.salvageTarget=rec.ship;
      raise.textContent=short?'银币差 '+short:'付 '+rec.fee+' 打捞回港';
      raise.setAttribute('aria-label',raise.textContent+' · '+(rec.name || ship?.name));
      raise.disabled=!port || short>0;
      raise.onclick=()=>run(()=>this.raiseSalvage(port.id,rec.ship,false,rec.fee,rec.id));
      actions.append(raise);
      if (short>0) {
        const quote=Treasury.quote(account,short);
        const loan=document.createElement('button');
        loan.type='button'; loan.className='office-secondary';
        loan.dataset.officeKey=keyPrefix+'-salvage-loan-'+rec.ship;
        loan.dataset.salvageAction='loan'; loan.dataset.salvageTarget=rec.ship;
        loan.textContent=debt?'先清旧贷再借':'打捞急救贷 · 借 '+short+'（票费 '+quote.fee+'）';
        loan.setAttribute('aria-label',loan.textContent+' · '+(rec.name || ship?.name));
        loan.disabled=!port || debt>0;
        loan.onclick=async()=>{
          if (!await confirmAction('打捞急救贷',
            '以 '+(rec.name || ship?.name)+' 船籍抵押借入 '+short+' 银币（票费 '+quote.fee+'，共还 '+quote.total+'），并立刻支付 '+rec.fee+' 银币打捞回港。后续交单扣还 25%。','确认打捞')) return;
          run(()=>this.raiseSalvage(port.id,rec.ship,true,rec.fee,rec.id));
        };
        actions.append(loan);
      }
      const drop=document.createElement('button');
      drop.type='button'; drop.className='office-cancel';
      drop.dataset.officeKey=keyPrefix+'-salvage-forfeit-'+rec.ship;
      drop.dataset.salvageAction='forfeit'; drop.dataset.salvageTarget=rec.ship;
      drop.textContent='放弃（领 '+rec.scrap+'）';
      drop.setAttribute('aria-label','放弃打捞 '+(rec.name || ship?.name)+'，领残值 '+rec.scrap+' 银币');
      drop.disabled=!port;
      drop.onclick=async()=>{
        if (!await confirmAction('放弃打捞',
          '永久放弃 '+(rec.name || ship?.name)+' 及其改装？保险行退还 10% 残值 '+rec.scrap+' 银币，并在海图永久记下沉船标。','放弃打捞')) return;
        run(()=>this.forfeitSalvage(port.id,rec.ship,rec.id));
      };
      actions.append(drop);
      card.append(head,detail,cause,actions);
      container.append(card);
    }
    return records.length;
  },
  ncdText(account,word) {
    const streak=account.finance?.noClaimStreak || 0, penalty=account.finance?.claimPenalty || 0;
    const ncd=Math.min(35,streak*5);
    if (penalty>0) return word('insuranceSurcharge',{penalty});
    if (ncd>0) return word('insuranceDiscount',{discount:ncd,streak});
    return word('insuranceStandard');
  },
  policyPips(policy,word) {
    const wrap=document.createElement('span');
    wrap.className='yard-rank policy-pips';
    const total=policy?.total || this.insuranceTerm, left=policy?.remaining || 0;
    for (let i=0;i<total;i++) {
      const pip=document.createElement('i');
      if (i<left) pip.className='yard-filled';
      pip.setAttribute('aria-hidden','true');
      wrap.append(pip);
    }
    wrap.append(left?word('insuranceLeft',{left,total}):word('insuranceNone'));
    return wrap;
  },
  // No ledger (the website observer) means every hull is as built.
  fit:shipFit,
  impactFactor(shipId=Boat.ship.id, yard=Ledger.state?.shipyard) { return 1/(1+.4*this.fit(shipId,yard).hull); },
  repairPrice(condition, ship=Boat.ship) { return Math.ceil((100-condition)*.45*this.gradeScale[ship.grade]); },
  async strike(shipId, closing) {
    const epoch=Ledger.state.navigation.epoch;
    try {
      const applied=await Ledger.change(draft=>{
        if (draft.navigation.epoch!==epoch || draft.navigation.casualty ||
            (!isVoyagePreview() && draft.fleet.active!==shipId)) return false;
        const fit=this.fit(shipId,draft.shipyard);
        const loss=Math.ceil((closing-.8)*3*this.impactFactor(shipId,draft.shipyard));
        draft.shipyard[shipId]={...fit, leakSealed:false, condition:Math.max(0,fit.condition-loss)};
        return true;
      });
      const ship=FLEET.find(vessel=>vessel.id===shipId);
      if (applied) UI.toast('触礁 · '+this.displayName(ship)+' 船况 '+this.fit(shipId).condition+'%');
    } catch(error) { UI.toast('船况没记下来 · '+error.message); }
  },
  render(root,fittingWord,insurance) {
    const account=Ledger.state, ship=Boat.ship, fit=this.fit(ship.id), balance=account.coins, port=harbourAt();
    const lang=document.documentElement.dataset.gameLanguage==='zh' ? 'zh-Hans' : 'en';
    const insuranceWord=insurance.word;
    const heading=document.createElement('h3'), name=document.createElement('bdi');
    const presentedName=fit.name || fittingWord('repairShip-'+ship.id) || ship.name;
    name.textContent=presentedName;
    heading.append(name);
    for (const key of ['grade-'+ship.grade,'type-'+ship.id]) {
      const label=document.createElement('span');
      label.dataset.fleetStat=key; label.lang=lang;
      label.textContent=insuranceWord(key);
      heading.append(' · ',label);
    }
    root.append(heading);
    const fleet=document.createElement('button');
    fleet.type='button'; fleet.dataset.shipyard='fleet'; fleet.lang=lang;
    fleet.textContent=fittingWord(voyageSlot==='free'?'fleetOpenFree':'fleetOpen');
    fleet.onclick=()=>UI.togglePanel('fleet');
    root.append(fleet);
    const salvageRecords=Object.values(account.fleet?.salvage || {});
    if (salvageRecords.length) {
      const box=document.createElement('section'); box.className='yard-section yard-salvage';
      const h=document.createElement('h3'); h.lang=lang; h.textContent=fittingWord('salvageGroup',{count:salvageRecords.length}); box.append(h);
      this.renderSalvageEntries(box,account,port,'yard');
      root.append(box);
    }
    const group=(title,kind,lang)=>{
      const section=document.createElement(title?'section':'div');
      section.className='yard-section yard-'+kind;
      if (lang) section.lang=lang;
      if (title) {
        const h=document.createElement('h3'); h.textContent=title; section.append(h);
      }
      const list=document.createElement('div'); list.className='port-list'; section.append(list);
      root.append(section); return list;
    };
    const row=(list,id,mark,name,detail,buttonText,price,available,change,display)=>{
      const entry=document.createElement('div'), copy=document.createElement('div');
      entry.className='port-row yard-row'; copy.className='port-copy';
      const title=document.createElement('strong'), note=document.createElement('small'), button=document.createElement('button');
      title.textContent=display?.title ?? name; title.className='yard-item-title'; title.id='yard-item-'+id; note.textContent=detail;
      button.type='button'; button.dataset.shipyard=id; button.setAttribute('aria-describedby',title.id);
      button.textContent=display?.buttonText ?? buttonText; button.disabled=!port || !available || balance<price;
      if (available && !port) button.title=display?.dockOnly ?? '靠港后才能办';
      else if (balance<price) button.title=display?.insufficient ?? '银币不够';
      button.onclick=()=>PortOffice.run(()=>Ledger.change(draft=>{
        this.requireVoyage(draft);
        if (!port || harbourAt()?.id!==port.id || Boat.ship.id!==ship.id) throw Error(display?.wrongPort ?? fittingWord('wrongHarbor'));
        const current=this.fit(ship.id,draft.shipyard);
        draft.shipyard[ship.id]=change(current);
        Treasury.post(draft,-price,ship.name+' · '+name);
      }).then(()=>{
        if (id!=='stern-lantern-cover') StoryEvents.emit('refit',id);
        return display?.success ?? (ship.name+' · '+(id==='stern-lantern-cover'?name+buttonText:name+'装好了')+(price?'，付了 '+price+' 银币。':'。'));
      }));
      copy.append(title); if (detail) copy.append(note);
      entry.append(mark,copy,button); list.append(entry);
      return title;
    };
    const repairs=group(null,'repairs',lang);
    const repair=this.repairPrice(fit.condition,ship);
    const floodLine=this.floodThreshold(ship.id);
    const defaultRepairName=ship.id==='sloop' || ship.id==='black-pearl' ? fittingWord('repairShip-'+ship.id) : ship.name;
    const repairShip=lang==='en' ? fit.name || defaultRepairName : ship.name;
    const conditionTitle=row(repairs,'repair',officeIcon('repair'),'船况 '+fit.condition+'%',
      fittingWord('repairNote',{floodLine}),
      fittingWord(repair?'repairPrice':'repairNone',{price:repair}),repair,repair>0,current=>{
        if (current.condition!==fit.condition || !repair) throw Error(fittingWord('repairRequote'));
        return {...current,condition:100,leakSealed:false};
      },{title:fittingWord('repairCondition',{condition:fit.condition}),dockOnly:fittingWord('repairDockOnly'),insufficient:fittingWord('insufficient'),
        wrongPort:fittingWord('repairWrongPort'),success:fittingWord('repairPaid',{ship:repairShip,price:repair})});
    const meter=document.createElement('meter');
    meter.className='yard-condition'; meter.min=0; meter.max=100; meter.low=70; meter.optimum=100; meter.value=fit.condition;
    meter.setAttribute('aria-label',fittingWord('repairMeter')); conditionTitle.append(meter);

    const val=this.valuation(ship);
    const insBox=document.createElement('section'); insBox.className='yard-policy-card'; insBox.lang=lang;
    const insHead=document.createElement('header');
    const insTitle=document.createElement('strong'); insTitle.textContent=insuranceWord('insuranceTitle');
    const quote=this.insuranceQuote(ship,account);
    const policy=this.policyOf(ship.id);
    insHead.append(insTitle, quote ? this.policyPips(policy,insuranceWord) : Object.assign(document.createElement('span'),{className:'policy-free',textContent:insuranceWord('insuranceFree')}));
    const breakdown=document.createElement('p'); breakdown.className='yard-valuation';
    breakdown.textContent=quote
      ? insuranceWord('insuranceBreakdown',{...val,fee:val.salvageFee})
      : insuranceWord('insuranceFreeNote',val);
    insBox.append(insHead,breakdown);
    if (quote) {
      const rule=document.createElement('small');
      rule.textContent=insuranceWord(policy?'insuranceInForce':'insuranceNoCover')+' '+this.ncdText(account,insuranceWord);
      const foot=document.createElement('footer');
      const rate=document.createElement('small');
      rate.textContent=insuranceWord('insuranceRate',{rate:Math.round(quote.baseRate*100),term:quote.term});
      const canBuy=!policy || policy.remaining<=1;
      const btn=document.createElement('button');
      btn.type='button'; btn.dataset.shipyard='insure';
      btn.textContent=!canBuy ? insuranceWord('insuranceActive',{left:policy.remaining}) : insuranceWord(policy?'insuranceRenewTerm':'insuranceBuyTerm',quote);
      btn.disabled=!port || !canBuy || balance<quote.premium;
      btn.onclick=()=>PortOffice.run(()=>insurance.buy(()=>this.insure(port.id,ship.id,quote.premium),quote));
      foot.append(rate,btn);
      insBox.append(rule,foot);
    }
    root.append(insBox);

    const upgrades=group(fittingWord('title',{grade:ship.grade}),'upgrades',lang);
    const partIcons={helm:'helm',rig:'sail',hull:'hull'};
    const dockOnly=fittingWord('dockOnly'), insufficient=fittingWord('insufficient');
    for (const [id,part] of Object.entries(this.fittings)) {
      const level=fit[id], max=part.prices.length, available=level<max;
      const price=available?this.fittingPrice(ship,id,level):0;
      const extra=id==='hull' ? ' '+fittingWord(available?'nextFlood':'flood',{floodLine,next:Math.max(20,floodLine-part.benefit)}) : '';
      const detail=fittingWord(id+'-detail',{percent:part.benefit})+extra;
      const title=row(upgrades,id,officeIcon(partIcons[id]),part.name,detail,fittingWord(available?'upgrade':'maximum',{price}),
        price,available,current=>{
          if (level>=max || current[id]!==level) throw Error(fittingWord('upgradeChanged'));
          return {...current,[id]:level+1};
        },{title:fittingWord(id+'-title'),dockOnly,insufficient,success:fittingWord('upgradeReceipt',{ship:presentedName,part:fittingWord(id+'-title'),price})});
      const rank=document.createElement('span'); rank.className='yard-rank';
      for (let i=0;i<max;i++) {
        const pip=document.createElement('i'); if (i<level) pip.className='yard-filled';
        pip.setAttribute('aria-hidden','true'); rank.append(pip);
      }
      rank.append(level+'/'+max); title.append(rank);
    }
    if (vessel.lanternCover) {
      const covers=group(fittingWord('lanternGroup'),'lantern',lang);
      const removed=fit.sternLanternCover===false;
      row(covers,'stern-lantern-cover',officeIcon('repair'),'艉灯外罩',
        fittingWord('lanternDetail'),removed?'装回':'拆下',0,true,current=>{
          if ((current.sternLanternCover===false)!==removed) throw Error(fittingWord('lanternChanged'));
          const next={...current};
          if (removed) delete next.sternLanternCover;
          else next.sternLanternCover=false;
          return next;
        },{title:fittingWord('lanternTitle'),buttonText:fittingWord(removed?'lanternRefit':'lanternRemove'),success:fittingWord(removed?'coverFitted':'coverRemoved',{ship:presentedName})});
    }
    const dyes=group(fittingWord('dyeGroup'),'dyes',lang);
    const dyeNote=document.createElement('p'); dyeNote.textContent=fittingWord('dyeDetail');
    dyes.before(dyeNote);
    const mainSail=vessel.sails.find(s=>s.rig!=='jib' && s.rig!=='lateen') || vessel.sails[0];
    for (const [id,dye] of Object.entries(this.dyes)) {
      const equipped=fit.dye===id, owned=id==='original' || fit.wardrobe.includes(id);
      const swatch=document.createElement('span');
      swatch.className='yard-swatch'; swatch.setAttribute('aria-hidden','true');
      const linearToSrgb=v=>Math.round(clamp(v<=.0031308?12.92*v:1.055*Math.pow(v,1/2.4)-.055,0,1)*255);
      swatch.style.backgroundColor='rgb('+(dye.cloth || mainSail.color).map(linearToSrgb).join(' ')+')';
      const title=fittingWord('dye-'+id);
      row(dyes,id,swatch,dye.name,'',
        fittingWord(equipped?'dyeEquipped':owned?'dyeChoose':'dyeBuy',{price:dye.price}),owned?0:dye.price,!equipped,current=>{
          if (current.dye===id || (id!=='original' && current.wardrobe.includes(id)!==owned)) throw Error(fittingWord('dyeChanged'));
          return {...current, dye:id, wardrobe:owned?current.wardrobe:[...current.wardrobe,id]};
        },{title,dockOnly:fittingWord('dyeDockOnly'),insufficient,
          success:fittingWord(owned?'dyeFitted':'dyeBought',{ship:presentedName,dye:title,price:dye.price})});
    }
  }
};

function createRunningRig(parts, ship) {
  const {leads,count,positions,normals,indices}=parts.rigLayout || runningRigLayout(parts);
  // Every rope of a ship has one fibre colour and material.
  const pearl = ship.id === 'black-pearl';
  const mesh = parts.rigLayout ? parts.hull : vesselMesh([{loc: 0, size: 3, data: positions}, {loc: 1, size: 3, data: normals},
    {loc: 2, size: 3, constant: pearl ? [-1, 0, pearlSheetTone] : sheetColor},
    {loc: 3, size: 1, constant: [pearl ? pearlCordMaterial : 2]}], indices);
  const spans = new Float32Array(count * RIG_SPANS * 12);
  const fiber=ship.id==='black-pearl' ? scale3(pearlHemp,pearlSheetTone) : sheetColor;
  for (let i=0;i<spans.length;i+=12) spans.set(fiber,i+8);
  const expanded=parts.rigLayout ? new Float32Array(indices.length*3) : null;
  return {leads, positions, normals, mesh, indices, expanded, spans, strokes:rigSpans(spans)};
}
// Lower the throat and ease the peak halyard while keeping the wooden gaff
// its original length. These offsets also position the halyard attachment eyes.
function gaffHeadShift(sail, area) {
  const [throatY, throatZ, peakY, peakZ] = sail.head;
  const span = Math.hypot(peakY-throatY, peakZ-throatZ);
  const rise = lerp(.053, (peakY-throatY)/span, smooth(0, .81, area));
  const throat = lerp(sail.footY+.14, throatY, area);
  return [throat-throatY, 0, throat+span*rise-peakY,
    throatZ+Math.sign(peakZ-throatZ)*span*Math.sqrt(1-rise*rise)-peakZ];
}
function sailArea(sail, state){
  const band=sail.reefBand, area=band ? clamp((state.area-band[0])/(band[1]-band[0]),0,1) : state.area;
  // The crew brails up the courses. Topsails and staysails keep drawing.
  return sail.rig==='square' && band?.[0]===0 ? area*(1-.76*state.spill) : area;
}
function updateRunningRig(rig, state, sagX, sagY, sagZ, motion=0) {
  let cursor = 0, span = 0;
  function rope(a, b, radius, slack, ripple, phase) {
    const dx=b[0]-a[0], dy=b[1]-a[1], dz=b[2]-a[2], length2=dx*dx+dy*dy+dz*dz;
    const drop=Math.min(Math.sqrt(length2)*slack,.23*Math.abs(dy)+.09);
    const along=(sagX*dx+sagY*dy+sagZ*dz)/Math.max(.000001,length2);
    const cx=drop*(sagX-along*dx), cy=drop*(sagY-along*dy), cz=drop*(sagZ-along*dz);
    const axis=ripple?(Math.hypot(dx,dz)||1):1, wiggleX=ripple*dz/axis, wiggleZ=-ripple*dx/axis;
    const wave=7.7, origin=phase+.017*span;
    let lastX=a[0], lastY=a[1], lastZ=a[2], runLength=0;
    for (let j = 0; j <= RIG_SPANS; j++) {
      const t=j/RIG_SPANS, bend=4*t*(1-t);
      const angle=origin-wave*t, oscillation=ripple?Math.sin(angle):0;
      const x=a[0]+dx*t+(cx+wiggleX*oscillation)*bend, y=a[1]+dy*t+cy*bend;
      const z=a[2]+dz*t+(cz+wiggleZ*oscillation)*bend;
      if (j) {
        const data=rig.spans;
        data[span]=lastX; data[span+1]=lastY; data[span+2]=lastZ; data[span+3]=radius;
        data[span+4]=x; data[span+5]=y; data[span+6]=z; data[span+7]=radius;
        data[span+11]=runLength;
        runLength+=Math.hypot(x-lastX,y-lastY,z-lastZ);
        span+=12;
      }
      lastX=x; lastY=y; lastZ=z;
      const gradient=4*(1-2*t);
      const waveSlope=ripple?gradient*oscillation-bend*wave*Math.cos(angle):0;
      const tx=dx+cx*gradient+wiggleX*waveSlope, ty=dy+cy*gradient, tz=dz+cz*gradient+wiggleZ*waveSlope;
      const run=Math.hypot(tx,tz), length=Math.hypot(run,ty)||1;
      const ux=run>.0001 ? tz/run : 1, uz=run>.0001 ? -tx/run : 0;
      // Unit binormal formed with the local tangent of this hanging span.
      const vx=ty*uz/length, vy=(tz*ux-tx*uz)/length, vz=-ty*ux/length;
      for (let side = 0; side < RIG_SIDES; side++) {
        const sign = side < 2 ? 1 : -1, odd = side % 2;
        const nx = sign * (odd ? vx : ux), ny = odd ? sign * vy : 0, nz = sign * (odd ? vz : uz);
        rig.normals[cursor] = nx; rig.positions[cursor++] = x + radius * nx;
        rig.normals[cursor] = ny; rig.positions[cursor++] = y + radius * ny;
        rig.normals[cursor] = nz; rig.positions[cursor++] = z + radius * nz;
      }
    }
  }
  for (const {sail,sailIndex,spars,deck,clawSpar=1,gaffHeadU,battenRakes,squareClew,stayClew,toYard} of rig.leads) {
    const yaw = sail.rig === 'square' ? yardAngle(state, sail) : state.boom;
    const c = Math.cos(yaw), s = Math.sin(yaw), gathered = spars.length > 1;
    const hoist = squareClew ? .035+.965*sailArea(sail,state) : gathered || battenRakes ? .035+.965*state.area : 1;
    const sparPoint = ([x, y, z],i=0) => {
      if (stayClew) {
        const area=sailArea(sail,state), angle=stayAngle(state, sail), reach=z*area;
        return [Math.sin(angle)*reach,lerp(sail.footY,y,area),sail.z+Math.cos(angle)*reach];
      }
      if (battenRakes) z*=Math.sqrt(1+battenRakes[i]**2*(1-hoist*hoist));
      if (gaffHeadU !== undefined) {
        const shift=gaffHeadShift(sail,state.area);
        y+=lerp(shift[0],shift[2],gaffHeadU); z+=lerp(shift[1],shift[3],gaffHeadU);
      } else if (sail.rig === 'claw') {
        const turn=CLAW_OPENING*(1-state.area)*clawSpar, cy=y-sail.footY, cz=z-sail.tackZ;
        y=sail.footY+cy*Math.cos(turn)-cz*Math.sin(turn);
        z=sail.tackZ+cy*Math.sin(turn)+cz*Math.cos(turn);
      }
      return [x*c+z*s,sail.footY+(y-sail.footY)*hoist,sail.z-x*s+z*c];
    };
    const airLoad=state.sailLoads?.[sailIndex];
    const pressure=airLoad?.billow ?? state.billow;
    const load=clamp(Math.abs(pressure)*sailArea(sail,state)/1.4,0,1);
    const ripple=motion*Math.min(.009,Math.abs(airLoad?.mast?.rate || 0)*.004)*(.55+.45*load);
    const phase=airLoad?.phase || 0;
    if (gathered) {
      const ends = spars.map(sparPoint), euphroe = mix3(ends[1], deck, .62);
      for (const end of ends) rope(end, euphroe, .014, .014 + .065 * (1 - load),ripple,phase);
      rope(euphroe, deck, .022, .012 + .05 * (1 - load),ripple,phase);
    } else {
      // As the spar swings over, the opposing brace or sheet pays out slack.
      const cross=airLoad ? (sail.rig==='square' ? airLoad.crossFlow : Math.tanh(2.5*pressure)) : s;
      const slackSide=Math.max(0,-Math.sign(deck[0])*cross);
      const end=toYard ? [deck[0]*c+deck[2]*s,deck[1],sail.z-deck[0]*s+deck[2]*c] : deck;
      rope(sparPoint(spars[0]),end,squareClew ? .017 : sail.rig==='square' ? .022 : .018,
        .010+.093*slackSide+.067*(1-load),ripple,phase);
    }
  }
  // The batched hull uses triangle lists. Expand just the moving rope tips
  // into their reserved tail, leaving the static hull and stays untouched.
  if (rig.expanded) {
    const {indices,expanded,mesh}=rig;
    for (let attr=0;attr<2;attr++) {
      const source=attr ? rig.normals : rig.positions;
      for(let i=0;i<indices.length;i++){
        const at=indices[i]*3;
        expanded[i*3]=source[at]; expanded[i*3+1]=source[at+1]; expanded[i*3+2]=source[at+2];
      }
      updateMeshBuffer(mesh.buffers[attr],expanded,expanded.length,0,mesh.rigStart*3);
    }
  } else {
    updateMeshBuffer(rig.mesh.buffers[0],rig.positions); updateMeshBuffer(rig.mesh.buffers[1],rig.normals);
  }
}
function prepareRunningRig(parts, state) {
  const rig = parts.runningRig || (parts.runningRig = createRunningRig(parts,state.ship));
  // Cache the gravity and air deflection seen by the ropes in the hull's moving frame.
  const windFactor=.004*Math.min(18,state.aws);
  const sagX=-state.model[1]+clamp(state.apparent[0]*windFactor,-1.1,1.1);
  const sagY=-state.model[5], sagZ=-state.model[9]+clamp(state.apparent[1]*windFactor,-1.1,1.1);
  const motion=RigStrain.enabled && state.airRig?.strain && !RigStrain.reducedMotion.matches ? (RT.profile===renderProfiles.low?.25:1) : 0;
  if (motion !== rig.motion || state.sailLoadRevision !== rig.sailLoadRevision || state.boom !== rig.boom || state.jib !== rig.jib ||
      state.yard !== rig.yard || state.headYard !== rig.headYard || state.area !== rig.area || state.billow !== rig.billow ||
      state.spill !== rig.spill || sagX !== rig.sagX || sagY !== rig.sagY || sagZ !== rig.sagZ) {
    updateRunningRig(rig, state, sagX, sagY, sagZ,motion);
    rig.motion=motion;
    rig.sagX=sagX; rig.sagY=sagY; rig.sagZ=sagZ; rig.spill=state.spill;
    rig.sailLoadRevision=state.sailLoadRevision;
    rig.boom = state.boom; rig.jib = state.jib; rig.yard = state.yard; rig.headYard = state.headYard; rig.area = state.area; rig.billow = state.billow;
  }
  return rig;
}

export { Shipyard, shipFit, sailDyes, prepareRunningRig, gaffHeadShift, sailArea };
