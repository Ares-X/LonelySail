import { Boat } from './boat-state.js';
import { isVoyagePreview } from '../voyage/catalog.js';
import { officeIcon } from '../ui/dom.js';
import { gl } from '../render/context.js';
import { clamp, lerp, mix3, scale3, smooth } from '../core/math.js';
import { makeVAO, setU } from '../render/webgl.js';
import { CLAW_OPENING, pearlHemp, pearlSheetTone } from '../shaders/vessels.js';
import { pearlCordMaterial } from './materials.js';
import { FLEET } from './junk-and-catamaran.js';
import { Weather } from '../world/weather.js';
import { RigStrain } from './rig-strain.js';
import { vessel } from '../render/scene-resources.js';
import { RT, renderProfiles } from '../render/targets.js';
import { HomeBay } from '../voyage/home-bay.js';
import { TempleView } from '../voyage/temple-view.js';
import { SailTrial } from '../navigation/pilotage.js';
import { Naturalist } from '../journal/naturalist.js';
import { UI } from '../ui/hud.js';
import { Fishing } from '../fishing/angling.js';
import { FishMarket } from '../harbour/fish-market.js';
import { VoyageSurvival } from '../voyage/survival.js';
import { Treasury } from '../harbour/treasury.js';
import { Ledger } from '../storage/ledger.js';
import { Freight } from '../harbour/freight.js';
import { PortOffice } from '../harbour/port-office.js';
import { readGraphicsVoyage } from '../voyage/position.js';
import { Anchorage } from '../voyage/anchorage.js';
import { CampShore } from '../camping/shore.js';

const Shipyard = {
  grades:['','I · 近岸','II · 外海','III · 远洋','IV · 深海'],
  standard:{helm:0, rig:0, hull:0, condition:100, dye:'original', wardrobe:[]},
  fittings:{
    helm:{name:'转向 · 舵叶', detail:'加宽舵叶，每级增加 22% 舵力。', prices:[36,64,96]},
    rig:{name:'航速 · 帆装', detail:'每级增加 12% 帆面推进力，并减轻高速航行的阻力。', prices:[48,78,118]},
    hull:{name:'强度 · 船肋', detail:'加固船肋，降低触礁时船壳与货物承受的冲击。', prices:[40,68,98]}
  },
  dyes:{
    original:{name:'原装帆布', price:0},
    indigo:{name:'海靛蓝帆', price:28, cloth:[.068,.22,.32], jib:[.21,.37,.42]},
    madder:{name:'茜草红帆', price:32, cloth:[.44,.096,.065], jib:[.61,.30,.17]}
  },
  fresh() { return {}; },
  nameLimit:24,
  cleanName(value) {
    if (typeof value!=='string') return '';
    // Strip control and bidi formatting characters, retaining joiners for
    // scripts and emoji. Render names as text and isolate their direction.
    return value.normalize('NFC')
      .replace(/[\u0000-\u001f\u007f-\u009f\u061c\u200b\u200e\u200f\u202a-\u202e\u2060-\u206f\ufeff]/gu,'')
      .replace(/\s+/gu,' ').trim();
  },
  displayName(ship) { return Ledger.state?.shipyard[ship.id]?.name || ship.name; },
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
        if (!PortOffice.atPort() || Boat.ship!==ship) throw Error('靠港后才可更换帆布。');
        if (!Object.hasOwn(this.dyes,dye) || (dye!=='original' && !fit.wardrobe.includes(dye)))
          throw Error('可更换本船帆柜里已有的颜色。');
        fit.dye=dye;
      }
      draft.shipyard[ship.id]=fit;
    });
  },
  freshFleet() { return {active:'sloop',owned:{sloop:true}}; },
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
    if (!PortOffice.atPort()) return '靠港后才能换船';
    if (account.freight.cargo || account.offshoreMail.active || account.mailRelay?.active || account.fogVoyage?.active)
      return '先交接或撤销在途委托';
    if (FishMarket.holdKg(account.fishMarket)>ship.capacityKg) return '现有鱼获超过这艘船的装载上限';
    return '';
  },
  // Claim the recorded boat and the contract in one transaction. The epoch
  // notifies every tab of this exact position, including the tab that resumed.
  resumeContract(account,trip,saved,other) {
    this.requireVoyage(account);
    if (!trip || trip.id!==saved.id || trip.owner!==saved.owner || trip.seq!==saved.seq ||
        account.navigation.epoch!==VoyageSurvival.epoch)
      throw Error('船位刚在另一处更新，请重新打开航簿。');
    if ((other && !other.rest) || account.freight.cargo || account.mailRelay?.active ||
        Anchorage.point || HomeBay.held || CampShore.active ||
        Fishing.phase!=='off' || Naturalist.active || TempleView.active || SailTrial.phase==='sailing')
      throw Error('先收好当前的运单或海上活动，再回到记录的船位。');
    const b=trip.boat, ship=FLEET.find(hull=>hull.id===b?.ship);
    if (!ship || !account.fleet.owned[ship.id]) throw Error('这趟航程的原船不在船队里。');
    if (!this.canLoad(ship,0,account)) throw Error('现有鱼获超过原船载重，先回港卸货。');
    const {x,z,heading,u,v,area,sheet,autoTrim,hour,hourTgt}=b;
    const position={...VoyageSurvival.position(),x,z,heading,u,v,area,sheet,autoTrim,hour,hourTgt,
      ship:ship.id,swimmer:null,flood:ship===Boat.ship ? VoyageSurvival.flood : b.flood ?? 0};
    if (!Number.isSafeInteger(trip.seq) || trip.seq<0 || trip.seq>=Number.MAX_SAFE_INTEGER ||
        account.navigation.epoch>=Number.MAX_SAFE_INTEGER ||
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
    return FishMarket.holdKg(account.fishMarket)+amount<=ship.capacityKg;
  },
  board(ship,purchase) {
    const port=PortOffice.atPort();
    return Ledger.change(draft=>{
      PortOffice.requirePort(port?.id);
      this.requireVoyage(draft);
      const block=this.berthBlock(ship,draft);
      if (block) throw Error(block+'。');
      if (!draft.fleet.owned[ship.id]) {
        if (!purchase) throw Error('这艘船须先从船坞购买。');
        Treasury.post(draft,-ship.price,'购买'+ship.name);
        draft.fleet.owned[ship.id]=true;
      }
      draft.fleet.active=ship.id;
      draft.navigation.epoch++;
      draft.navigation.berth=port.id;
      draft.navigation.position=null;
    });
  },
  fit(shipId, yard=Ledger.state.shipyard) {
    const saved=yard[shipId];
    if (!saved) return this.standard;
    // A fit recorded before a standard field existed gets that field's default instead of a hole.
    for (const field in this.standard) if (!(field in saved)) return {...this.standard, ...saved};
    return saved;
  },
  impactFactor(shipId=Boat.ship.id, yard=Ledger.state.shipyard) { return 1/(1+.4*this.fit(shipId,yard).hull); },
  repairPrice(condition) { return Math.ceil((100-condition)*.45); },
  async strike(shipId, closing) {
    const epoch=Ledger.state.navigation.epoch;
    try {
      const applied=await Ledger.change(draft=>{
        if (draft.navigation.epoch!==epoch || draft.navigation.casualty ||
            (!isVoyagePreview() && draft.fleet.active!==shipId)) return false;
        const fit=this.fit(shipId,draft.shipyard);
        const loss=Math.ceil((closing-.8)*3*this.impactFactor(shipId,draft.shipyard));
        draft.shipyard[shipId]={...fit, condition:Math.max(0,fit.condition-loss)};
        return true;
      });
      const ship=FLEET.find(vessel=>vessel.id===shipId);
      if (applied) UI.toast('触礁 · '+this.displayName(ship)+' 船况 '+this.fit(shipId).condition+'%');
    } catch(error) { UI.toast('船况没记下来 · '+error.message); }
  },
  render(root) {
    const ship=Boat.ship, fit=this.fit(ship.id), balance=Ledger.state.coins, port=PortOffice.atPort();
    const heading=document.createElement('h3');
    heading.append(document.createElement('bdi'), ' · '+ship.type);
    heading.firstElementChild.textContent=this.displayName(ship);
    root.append(heading);
    const fleet=document.createElement('button');
    fleet.type='button'; fleet.dataset.shipyard='fleet'; fleet.textContent='选购或换乘船只';
    fleet.onclick=()=>UI.togglePanel('fleet');
    root.append(fleet);
    const group=(title,kind)=>{
      const section=document.createElement(title?'section':'div');
      section.className='yard-section yard-'+kind;
      if (title) {
        const h=document.createElement('h3'); h.textContent=title; section.append(h);
      }
      const list=document.createElement('div'); list.className='port-list'; section.append(list);
      root.append(section); return list;
    };
    const row=(list,id,mark,name,detail,buttonText,price,available,change)=>{
      const entry=document.createElement('div'), copy=document.createElement('div');
      entry.className='port-row yard-row'; copy.className='port-copy';
      const title=document.createElement('strong'), note=document.createElement('small'), button=document.createElement('button');
      title.textContent=name; title.className='yard-item-title'; title.id='yard-item-'+id; note.textContent=detail;
      button.type='button'; button.dataset.shipyard=id; button.setAttribute('aria-describedby',title.id);
      button.textContent=buttonText; button.disabled=!port || !available || balance<price;
      if (available && !port) button.title='靠港后才能办';
      else if (balance<price) button.title='银币不够';
      button.onclick=()=>PortOffice.run(()=>Ledger.change(draft=>{
        this.requireVoyage(draft);
        if (!port || PortOffice.atPort()?.id!==port.id || Boat.ship.id!==ship.id) throw Error('得开到这座港里才能办。');
        const current=this.fit(ship.id,draft.shipyard);
        draft.shipyard[ship.id]=change(current);
        Treasury.post(draft,-price,ship.name+' · '+name);
      }),ship.name+' · '+(id==='repair'?'船况修到 100%':name+'装好了')+(price?'，付了 '+price+' 银币。':'。'));
      copy.append(title); if (detail) copy.append(note);
      entry.append(mark,copy,button); list.append(entry);
      return title;
    };
    const repairs=group(null,'repairs');
    const repair=this.repairPrice(fit.condition);
    const conditionTitle=row(repairs,'repair',officeIcon('repair'),'船况 '+fit.condition+'%', '巨浪和触礁都会伤船。船况低于七成后航速会下降。',
      repair?'修理 · '+repair+' 银币':'船况完好',repair,repair>0,current=>{
        if (current.condition!==fit.condition || !repair) throw Error('船况刚变了，重看一次报价。');
        return {...current,condition:100};
      });
    const meter=document.createElement('meter');
    meter.className='yard-condition'; meter.min=0; meter.max=100; meter.low=70; meter.optimum=100; meter.value=fit.condition;
    meter.setAttribute('aria-label','船身成色'); conditionTitle.append(meter);
    const upgrades=group('船体改装','upgrades');
    const partIcons={helm:'helm',rig:'sail',hull:'hull'};
    for (const [id,part] of Object.entries(this.fittings)) {
      const level=fit[id], max=part.prices.length, price=part.prices[level];
      const title=row(upgrades,id,officeIcon(partIcons[id]),part.name,part.detail,level<max?'升级 · '+price+' 银币':'已到顶',
        price || 0,level<max,current=>{
          if (level>=max || current[id]!==level) throw Error('这项改装刚动过，刷新后再试。');
          return {...current,[id]:level+1};
        });
      const rank=document.createElement('span'); rank.className='yard-rank';
      for (let i=0;i<max;i++) {
        const pip=document.createElement('i'); if (i<level) pip.className='yard-filled';
        pip.setAttribute('aria-hidden','true'); rank.append(pip);
      }
      rank.append(level+'/'+max); title.append(rank);
    }
    const dyes=group('帆布装扮','dyes');
    const dyeNote=document.createElement('p'); dyeNote.textContent='主帆与前帆一并染制，购买后立即换装。已收入本船帆柜的颜色可在港免费更换。';
    dyes.before(dyeNote);
    const mainSail=vessel.sails.find(s=>s.rig!=='jib' && s.rig!=='lateen') || vessel.sails[0];
    for (const [id,dye] of Object.entries(this.dyes)) {
      const equipped=fit.dye===id, owned=id==='original' || fit.wardrobe.includes(id);
      const swatch=document.createElement('span');
      swatch.className='yard-swatch'; swatch.setAttribute('aria-hidden','true');
      const linearToSrgb=v=>Math.round(clamp(v<=.0031308?12.92*v:1.055*Math.pow(v,1/2.4)-.055,0,1)*255);
      swatch.style.backgroundColor='rgb('+(dye.cloth || mainSail.color).map(linearToSrgb).join(' ')+')';
      row(dyes,id,swatch,dye.name,'',
        equipped?'使用中':owned?'换上':'染帆 · '+dye.price+' 银币',owned?0:dye.price,!equipped,current=>{
          if (current.dye===id || (id!=='original' && current.wardrobe.includes(id)!==owned)) throw Error('帆色刚换过，刷新后再看。');
          return {...current, dye:id, wardrobe:owned?current.wardrobe:[...current.wardrobe,id]};
        });
    }
  }
};

// One instanced screen footprint per physical span. Keep the original tubes
// for depth maps, planar reflections and the independent dock camera.
function rigSpanBuffer(data, usage) {
  const vao = gl.createVertexArray(), buffer = gl.createBuffer();
  gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(gl.ARRAY_BUFFER, data, usage);
  for (const [loc, size, offset] of [[0,4,0],[1,4,16],[2,4,32]]) {
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc,size,gl.FLOAT,false,48,offset);
    gl.vertexAttribDivisor(loc,1);
  }
  gl.bindVertexArray(null);
  return {vao,buffer,count:data.length/12};
}
// Four-sided ropes in boat space. The same moving geometry serves the sea,
// shadow, reflection and boatyard passes.
const RIG_SPANS = 7, RIG_SIDES = 4;
function createRunningRig(parts, ship) {
  const leads = [];
  let count = 0;
  for (const [sailIndex,sail] of parts.sails.entries()) for (const lead of sail.sheetLeads || []) {
    leads.push({sail,sailIndex,...lead});
    count += lead.spars.length + (lead.spars.length > 1 ? 1 : 0);
  }
  const ringVertices = (RIG_SPANS + 1) * RIG_SIDES;
  const positions = new Float32Array(count * ringVertices * 3), normals = new Float32Array(positions.length);
  const indices = [];
  for (let rope = 0; rope < count; rope++) for (let row = 0; row < RIG_SPANS; row++) {
    const first = rope * ringVertices + row * RIG_SIDES;
    for (let side = 0; side < RIG_SIDES; side++) {
      const a = first + side, b = first + (side + 1) % RIG_SIDES;
      indices.push(a, b, b + RIG_SIDES, a, b + RIG_SIDES, a + RIG_SIDES);
    }
  }
  const mesh = makeVAO([{loc: 0, size: 3, data: positions, usage: gl.DYNAMIC_DRAW},
    {loc: 1, size: 3, data: normals, usage: gl.DYNAMIC_DRAW}], new Uint16Array(indices));
  const spans = new Float32Array(count * RIG_SPANS * 12);
  const fiber=ship.id==='black-pearl' ? scale3(pearlHemp,pearlSheetTone) : [.24,.17,.102];
  for (let i=0;i<spans.length;i+=12) spans.set(fiber,i+8);
  return {leads, positions, normals, mesh, count: indices.length, spans, strokes:rigSpanBuffer(spans,gl.DYNAMIC_DRAW)};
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
    const yaw = sail.rig === 'square' ? state.yard : state.boom;
    const c = Math.cos(yaw), s = Math.sin(yaw), gathered = spars.length > 1;
    const hoist = squareClew ? .035+.965*sailArea(sail,state) : gathered || battenRakes ? .035+.965*state.area : 1;
    const sparPoint = ([x, y, z],i=0) => {
      if (stayClew) {
        const area=sailArea(sail,state), angle=state.jib*sail.sheetTravel, reach=z*area;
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
  gl.bindBuffer(gl.ARRAY_BUFFER,rig.strokes.buffer); gl.bufferSubData(gl.ARRAY_BUFFER,0,rig.spans);
  for (const [loc, data] of [[0, rig.positions], [1, rig.normals]]) {
    gl.bindBuffer(gl.ARRAY_BUFFER, rig.mesh.bufs[loc]); gl.bufferSubData(gl.ARRAY_BUFFER, 0, data);
  }
}
function drawRunningRig(P, parts, state, filtered) {
  const rig = parts.runningRig || (parts.runningRig = createRunningRig(parts,state.ship));
  // Cache the gravity and air deflection seen by the ropes in the hull's moving frame.
  const windFactor=.004*Math.min(18,state.aws);
  const sagX=-state.model[1]+clamp(state.apparent[0]*windFactor,-1.1,1.1);
  const sagY=-state.model[5], sagZ=-state.model[9]+clamp(state.apparent[1]*windFactor,-1.1,1.1);
  const motion=RigStrain.enabled && state.airRig?.strain && !RigStrain.reducedMotion.matches ? (RT.profile===renderProfiles.low?.25:1) : 0;
  if (motion !== rig.motion || state.sailLoadRevision !== rig.sailLoadRevision || state.boom !== rig.boom || state.jib !== rig.jib ||
      state.yard !== rig.yard || state.area !== rig.area || state.billow !== rig.billow ||
      state.spill !== rig.spill || sagX !== rig.sagX || sagY !== rig.sagY || sagZ !== rig.sagZ) {
    updateRunningRig(rig, state, sagX, sagY, sagZ,motion);
    rig.motion=motion;
    rig.sagX=sagX; rig.sagY=sagY; rig.sagZ=sagZ; rig.spill=state.spill;
    rig.sailLoadRevision=state.sailLoadRevision;
    rig.boom = state.boom; rig.jib = state.jib; rig.yard = state.yard; rig.area = state.area; rig.billow = state.billow;
  }
  if (filtered) return;
  setU(P, 'uModel', state.model);
  gl.bindVertexArray(rig.mesh.vao);
  if(state.ship.id==='black-pearl'){
    gl.vertexAttrib3f(2,-1,0,pearlSheetTone); gl.vertexAttrib1f(3,pearlCordMaterial);
  } else {
    gl.vertexAttrib3f(2,.24,.17,.102); gl.vertexAttrib1f(3,2);
  }
  gl.drawElements(gl.TRIANGLES, rig.count, gl.UNSIGNED_SHORT, 0);
}

export { Shipyard, drawRunningRig, gaffHeadShift, rigSpanBuffer, sailArea };
