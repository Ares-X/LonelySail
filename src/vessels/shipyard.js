import { Boat } from './boat-state.js';
import { isVoyagePreview } from '../voyage/catalog.js';
import { officeIcon } from '../ui/dom.js';
import { gl } from '../render/context.js';
import { TAU, add3, clamp, cross3, lerp, mix3, norm3, scale3, smooth } from '../core/math.js';
import { makeVAO, setU } from '../render/webgl.js';
import { CLAW_OPENING, pearlHemp, pearlSheetTone } from '../shaders/vessels.js';
import { pearlCordMaterial, vesselMaterial } from './materials.js';
import { MeshBuilder, addPaneLantern } from './geometry.js';
import { addFleetHull, addPennant, addRudderBlade, deckStation, fleetDeck, fleetHalfBeam } from './hull-geometry.js';
import { FLEET } from './junk-and-catamaran.js';
import { Weather } from '../world/weather.js';
import { RigStrain } from './rig-strain.js';
import { measureCanvas } from './sail-plan.js';
import { vessel } from '../render/scene-resources.js';
import { RT, renderProfiles } from '../render/targets.js';
import { HomeBay } from '../voyage/home-bay.js';
import { TempleView } from '../navigation/chart.js';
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

// Two bones guide a continuous, creased sleeve. The shoulder lives in hull space;
// the wrist is bolted to the same moving tiller mesh as the hand.
function createTillerSleeve(shoulder, wrist, oilskin) {
  const rings = [[0,.066],[.08,.091],[.28,.096],[.48,.083],[.61,.079],[.68,.071],
    [.77,.080],[.92,.070],[1,.072],[1.14,.066],[1.20,.071],[1.32,.064],[1.58,.055],
    [1.69,.057],[1.77,.049],[1.82,.053],[1.87,.052],[1.88,.043],[2,.039]];
  const sides=14, size=sides*rings.length*3;
  const positions=new Float32Array(size), normals=new Float32Array(size), colors=new Float32Array(size);
  const materials=new Float32Array(size/3).fill(vesselMaterial.oilskin), uv=new Float32Array(2*size/3), indices=[];
  const ca=new Float32Array(sides), sa=new Float32Array(sides);
  for(let j=0;j<sides;j++){ca[j]=Math.cos(TAU*j/sides);sa[j]=Math.sin(TAU*j/sides);}
  for(let i=0;i<rings.length;i++) for(let j=0;j<sides;j++){
    const v=i*sides+j, next=i*sides+(j+1)%sides;
    if(i+1<rings.length) indices.push(v,next,next+sides,v,next+sides,v+sides);
    const tint=(rings[i][0]>1.85?.56:1)*(.94+.075*ca[j]+.04*Math.cos(i*1.65+j*.45));
    colors[v*3]=oilskin[0]*tint; colors[v*3+1]=oilskin[1]*tint; colors[v*3+2]=oilskin[2]*tint;
    uv[v*2]=.077*(sa[j]+.38*ca[j]); uv[v*2+1]=.012+.323*rings[i][0];
  }
  const mesh=makeVAO([{loc:0,size:3,data:positions,usage:gl.DYNAMIC_DRAW},
    {loc:1,size:3,data:normals,usage:gl.DYNAMIC_DRAW},{loc:2,size:3,data:colors},
    {loc:3,size:1,data:materials},{loc:4,size:2,data:uv}],new Uint16Array(indices));
  const upper=.337, lower=.310;
  const taper=rings.map((r,i)=>{
    const a=rings[Math.max(0,i-1)], b=rings[Math.min(i+1,rings.length-1)];
    return (b[1]-a[1])/((b[0]-a[0])*(r[0]<=1?upper:lower));
  });
  let posed=NaN;
  return {vao:mesh.vao,count:indices.length,pose(angle,helm){
    if(angle===posed) return;
    posed=angle;
    const wx=helm[12]+helm[0]*wrist[0]+helm[8]*wrist[2], wy=helm[13]+wrist[1];
    const wz=helm[14]+helm[2]*wrist[0]+helm[10]*wrist[2];
    const sx=shoulder[0], sy=shoulder[1], sz=shoulder[2];
    const dx=wx-sx, dy=wy-sy, dz=wz-sz, reach=Math.hypot(dx,dy,dz);
    const ax=dx/reach, ay=dy/reach, az=dz/reach;
    // The bent elbow points outboard and aft, clearing the fisher's back.
    const side=.36, down=-.27, aft=-1, dot=ax*side+ay*down+az*aft;
    let px=side-dot*ax, py=down-dot*ay, pz=aft-dot*az;
    const invPole=1/Math.hypot(px,py,pz);px*=invPole;py*=invPole;pz*=invPole;
    const along=(reach*reach+upper*upper-lower*lower)/(2*reach);
    const bend=Math.sqrt(Math.max(0,upper*upper-along*along));
    const ex=sx+ax*along+px*bend, ey=sy+ay*along+py*bend, ez=sz+az*along+pz*bend;
    const bx=ay*pz-az*py, by=az*px-ax*pz, bz=ax*py-ay*px;
    for(let i=0;i<rings.length;i++){
      const t=rings[i][0], radius=rings[i][1], f=Math.max(0,t-1), h=Math.min(t,1);
      const cx=sx+(ex-sx)*h+(wx-ex)*f, cy=sy+(ey-sy)*h+(wy-ey)*f, cz=sz+(ez-sz)*h+(wz-ez)*f;
      const mix=smooth(.78,1.22,t);
      let tx=(ex-sx)*(1-mix)/upper+(wx-ex)*mix/lower, ty=(ey-sy)*(1-mix)/upper+(wy-ey)*mix/lower;
      let tz=(ez-sz)*(1-mix)/upper+(wz-ez)*mix/lower;
      const inv=1/Math.hypot(tx,ty,tz); tx*=inv;ty*=inv;tz*=inv;
      const ux=ty*bz-tz*by, uy=tz*bx-tx*bz, uz=tx*by-ty*bx;
      const dr=taper[i], invN=1/Math.sqrt(1+dr*dr), wrinkle=.075*Math.sin(i*.69);
      for(let j=0;j<sides;j++){
        const k=3*(i*sides+j), nx=bx*ca[j]+ux*sa[j], ny=by*ca[j]+uy*sa[j], nz=bz*ca[j]+uz*sa[j];
        const drape=radius*(1-wrinkle*sa[j]);
        positions[k]=cx+nx*drape;positions[k+1]=cy+ny*drape;positions[k+2]=cz+nz*drape;
        normals[k]=(nx-dr*tx)*invN;normals[k+1]=(ny-dr*ty)*invN;normals[k+2]=(nz-dr*tz)*invN;
      }
    }
    gl.bindBuffer(gl.ARRAY_BUFFER,mesh.bufs[0]);gl.bufferSubData(gl.ARRAY_BUFFER,0,positions);
    gl.bindBuffer(gl.ARRAY_BUFFER,mesh.bufs[1]);gl.bufferSubData(gl.ARRAY_BUFFER,0,normals);
  }};
}

function addSeatedHelmsman(B, x, seatY, z, tiller, grip, tip) {
  const oilskin=[.066,.064,.052], shoulder=[.086,.079,.064], trousers=[.062,.058,.048];
  const leather=[.049,.039,.031], wool=[.029,.034,.031], skin=[.31,.205,.14];
  const seatPoint=(dx,dy,dz)=>[x+dx,seatY+dy,z+dz];
  let at=seatPoint;
  // Closed cross-sections keep an unbroken silhouette around elbows, coat and hood.
  function surface(rows, point, color, flip=false, mat=vesselMaterial.oilskin, sides=16) {
    const positions=[], colors=[];
    for(let i=0;i<=sides;i++){
      const a=TAU*(i%sides)/sides;
      positions.push(rows.map((row,j)=>point(row,a,j)));
      colors.push(rows.map((row,j)=>typeof color==='function'?color(j,a):color));
    }
    B.grid(positions,colors,mat,flip);
  }
  function body(rows,color) {
    surface(rows,([y,rx,rz,dz,dx=0],a)=>at(dx+rx*Math.sin(a),y,dz+rz*Math.cos(a)),color,false,color===skin?vesselMaterial.skin:7);
  }
  function limb(rows,color) {
    const frames=rows.map((p,i)=>{
      const a=rows[Math.max(0,i-1)], b=rows[Math.min(rows.length-1,i+1)];
      const axis=norm3([b[0]-a[0],b[1]-a[1],b[2]-a[2]]);
      const up=norm3(cross3(axis,[1,0,0])), across=cross3(up,axis);
      return [across,up];
    });
    surface(rows,([px,py,pz,r],a,i)=>{
      const [u,v]=frames[i], c=r*Math.cos(a), s=r*Math.sin(a);
      return at(px+c*u[0]+s*v[0],py+c*u[1]+s*v[1],pz+c*u[2]+s*v[2]);
    },color);
  }
  // The knees are separated and the outside foot is braced a little further forward.
  for(const side of [-1,1]){
    const hip=side*.106, knee=side*.154, instep=side*.175, reach=side<0?.035:0;
    limb([[hip,.052,-.045,.076],[hip,.085,.023,.108],[knee,.090,.28+reach,.094],
      [knee,.065,.36+reach,.088],[instep,-.030,.345+reach,.081],
      [instep,-.206,.302+reach,.061]],trousers);
    body([[-.371,.066,.129,.349+reach,instep],[-.353,.079,.149,.365+reach,instep],
      [-.315,.073,.129,.350+reach,instep],[-.27,.061,.083,.308+reach,instep],
      [-.119,.072,.072,.30+reach,instep],[-.108,.076,.074,.30+reach,instep],
      [-.106,.059,.061,.30+reach,instep]],leather);
  }
  // The oilcloth spreads where the fisher sits on it; the skirt hangs past the
  // edge of the seat and the back rises under the forward-leaning shoulders.
  const coat=[[.006,.191,.179,-.014],[.024,.246,.215,-.023],[.048,.248,.211,-.021],
    [.098,.224,.183,-.016],[.127,.207,.162,-.012],[.159,.211,.165,-.011],
    [.196,.194,.151,-.007],[.261,.192,.150,-.003],[.310,.196,.154,.006],
    [.415,.208,.154,.022],[.485,.225,.167,.034],[.566,.243,.149,.049],
    [.637,.206,.136,.067],[.683,.114,.096,.075]];
  const lap=coat.flatMap((row,i)=>i+1<coat.length?[row,row.map((n,j)=>(n+coat[i+1][j])*.5)]:[row]);
  surface(lap,([y,rx,rz,dz],a)=>{
    const back=.5-.5*Math.cos(a), slack=Math.sin(Math.PI*clamp(y/.685,0,1));
    const pinch=(y-.18-.072*Math.sin(a+.6))/.027;
    const drag=(y-.303-.085*Math.sin(a-1.1))/.031;
    const fold=slack*(.012*Math.cos(4*a-8*y)+.007*Math.sin(7*a+13*y))
      +.030*Math.exp(-pinch*pinch)-.015*Math.exp(-((pinch-1.1)**2))
      +.021*Math.exp(-drag*drag)-.012*Math.exp(-((drag+.95)**2));
    const settling=.020*back*Math.sin(2*a+.4)*Math.max(0,1-y*3);
    return at((rx+fold)*Math.sin(a)+.035*y,y+settling,dz+(rz+fold)*Math.cos(a));
  },(i,a)=>scale3(oilskin,.93+.10*Math.cos(4*a-8*lap[i][0])+.05*Math.sin(7*a+i*.36)),false,vesselMaterial.oilskin,28);
  // A doubled storm cape has a dark underside, raised back yoke and a scalloped hem.
  const cape=[[.432,.223,.164,.023],[.433,.230,.170,.022],[.444,.237,.174,.021],
    [.465,.232,.173,.022],[.514,.236,.166,.032],[.564,.251,.157,.046],
    [.601,.234,.151,.057],[.640,.196,.128,.067],[.685,.120,.105,.073]];
  const capePoint=([y,rx,rz,dz],a)=>{
    const back=.5-.5*Math.cos(a), low=Math.max(0,(.66-y)/.23);
    const fold=(.010*Math.sin(5*a+3*y)+.007*Math.sin(9*a-7*y))*(.4+.6*back)*low;
    return at(.035*y+(rx+fold)*Math.sin(a),y+.042*(1-back)
      +low*(.018*Math.cos(3*a+.8)-.015*back*Math.cos(5*a)),dz+(rz+fold)*Math.cos(a));
  };
  surface(cape,capePoint,(i,a)=>scale3(i<2?wool:shoulder,.92+.11*Math.sin(5*a+3*cape[i][0])+.06*Math.cos(9*a)),false,vesselMaterial.oilskin,32);
  for(const sign of [-1,1]){
    let prev=capePoint(cape[7],Math.PI+sign*.19);
    for(let i=6;i>=3;i--){
      const p=capePoint(cape[i],Math.PI+sign*(.23+(7-i)*.17));
      B.cyl(prev,p,.0054,.005,5,oilskin,vesselMaterial.oilskin);prev=p;
    }
  }
  // His port hand rests on the forward knee. The steering sleeve is posed with the tiller below.
  limb([[-.165,.567,.051,.092],[-.216,.533,.057,.096],[-.235,.370,.060,.079],
    [-.242,.319,.084,.072],[-.194,.218,.261,.052]],oilskin);
  limb([[-.194,.218,.261,.053],[-.179,.203,.282,.042]],wool);
  body([[.148,.024,.029,.299,-.168],[.170,.041,.045,.303,-.168],
    [.197,.044,.049,.300,-.170],[.225,.024,.033,.299,-.173]],skin);
  // Close the shoulders under the neck cloth. The wearer can see this yoke
  // when looking down past the collar, including between the two upper arms.
  const neck=cape[cape.length-1];
  for(let i=0;i<32;i++) B.tri(at(.035*neck[0],neck[0]+.012,neck[3]),
    capePoint(neck,TAU*i/32),capePoint(neck,TAU*(i+1)/32),shoulder,vesselMaterial.oilskin,[0,1,0]);
  const headStart=B.m.length;
  // The neck cloth settles inside the cape while his head turns a little toward the helm.
  const cowl=[[.606,.163,.123,.056],[.628,.180,.145,.056],[.650,.147,.125,.057],
    [.672,.156,.140,.053],[.692,.129,.108,.062],[.715,.140,.123,.064],
    [.740,.125,.109,.062],[.765,.124,.110,.064]];
  surface(cowl,([y,rx,rz,dz],a,i)=>{
    const drape=(1-Math.cos(a))*.5;
    return at((rx+.008*Math.sin(3*a+i*.55))*Math.sin(a),y+(.022*Math.cos(2*a+.55)-.016)*drape,
      dz+rz*Math.cos(a));
  },(i,a)=>scale3(i%2?oilskin:wool,.89+.12*Math.sin(a*2+i*.45)));
  at=(dx,dy,dz)=>{
    const twist=.61*smooth(.635,.84,dy), c=Math.cos(twist), sn=Math.sin(twist);
    const lean=dy-.66, q=dz-.055+.11*lean;
    return seatPoint(.016+(dx-.016)*c+q*sn,dy-.077*q,.055-(dx-.016)*sn+q*c);
  };
  body([[.644,.078,.071,.065],[.711,.074,.071,.069],[.753,.081,.065,.071],
    [.836,.093,.070,.069],[.920,.090,.071,.068],[.962,.058,.059,.065]],wool);
  // Face spans stay recessed in the hood. Cheekbone, eyelids and split beard
  // have volume, so they read under low grazing light across the foredeck.
  const beard=[.117,.101,.079], stubble=[.183,.142,.108], lip=[.264,.154,.113];
  const profile=[[.740,.040,.131,.002,beard],[.755,.060,.145,.005,beard],[.768,.076,.148,.007,beard],
    [.780,.080,.154,.006,stubble],[.790,.082,.154,.009,lip],[.796,.084,.153,.007,stubble],
    [.803,.086,.157,.005,stubble],[.811,.088,.155,.011,skin],[.822,.091,.161,.038,skin],
    [.831,.092,.159,.042,skin],[.851,.093,.158,.029,skin],[.866,.095,.148,.021,skin],
    [.882,.094,.166,.015,skin],[.913,.091,.163,.005,skin],[.940,.080,.154,.002,skin],
    [.965,.061,.134,0,skin],[.979,.033,.106,0,skin]];
  const falloff=(v,center,radius)=>Math.exp(-(((v-center)/radius)**2));
  function facePoint(u,y,proud=0){
    let j=0;
    while(j<profile.length-2 && profile[j+1][0]<y)j++;
    const a=profile[j],b=profile[j+1];
    const prev=profile[Math.max(j-1,0)],next=profile[Math.min(j+2,profile.length-1)];
    const span=b[0]-a[0],t=clamp((y-a[0])/span,0,1),t2=t*t,t3=t2*t;
    const sample=k=>(2*t3-3*t2+1)*a[k]+(t3-2*t2+t)*span*(b[k]-prev[k])/(b[0]-prev[0])
      +(-2*t3+3*t2)*b[k]+(t3-t2)*span*(next[k]-a[k])/(next[0]-a[0]);
    const side=Math.abs(u), nose=sample(3)*falloff(u,0,.22+.08*falloff(y,.824,.012));
    const cheek=.016*falloff(side,.65,.27)*falloff(y,.842,.023);
    const socket=-.014*falloff(side,.46,.28)*falloff(y,.860,.013);
    const nostril=.007*falloff(side,.22,.095)*falloff(y,.821,.006);
    return at(.014+u*sample(1),y,sample(2)-.068*u*u+nose+nostril+cheek+socket+proud);
  }
  const face=[],complexion=[];
  const heights=profile.flatMap((row,j)=>j+1===profile.length?[row[0]]:[row[0],.5*(row[0]+profile[j+1][0])]);
  for(let k=0;k<=32;k++){
    const u=k/16-1,side=Math.abs(u);
    face.push(heights.map(y=>facePoint(u,y)));
    complexion.push(heights.map(y=>{
      const beardLine=.773+.017*side+.020*smooth(.66,.94,side);
      const jaw=1-smooth(beardLine-.012,beardLine+.012,y);
      const moustache=.54*falloff(y,.802,.005)*falloff(u,0,.37);
      let color=mix3(skin,stubble,Math.max(jaw,moustache));
      color=mix3(color,beard,.73*jaw);
      color=mix3(color,lip,.68*falloff(y,.79,.005)*falloff(u,0,.32));
      const hoodShade=1-.28*smooth(.66,.97,side)-.24*smooth(.897,.952,y);
      return scale3(color,hoodShade);
    }));
  }
  B.grid(face,complexion,vesselMaterial.skin,false);
  for(const side of [-1,1]){
    const eyelid=[],eyeShade=[];
    for(let k=0;k<=14;k++){
      const t=k/14,u=side*(.19+.53*t),arch=Math.sin(Math.PI*t),y=.862+.0018*t;
      const iris=falloff(t,.47,.115),eye=mix3([.186,.166,.125],[.041,.041,.032],iris);
      eyelid.push([facePoint(u,y-.004*arch,.0017),facePoint(u,y-.0024*arch,.0034),
        facePoint(u,y+.0027*arch,.0038),facePoint(u,y+.0043*arch,.0051),facePoint(u,y+.008*arch,.0011)]);
      eyeShade.push([skin,eye,eye,stubble,skin]);
    }
    B.grid(eyelid,eyeShade,vesselMaterial.skin,side<0);
    let last=facePoint(side*.19,.881,.003);
    for(let j=1;j<=4;j++){
      const t=j/4, p=facePoint(side*(.19+.55*t),.881+.004*Math.sin(Math.PI*t)-.004*t,.0025);
      B.cyl(last,p,.0055-.001*t,.0046-.002*t,5,beard,vesselMaterial.skin);last=p;
    }
  }
  let mouth=facePoint(-.33,.790,.0025);
  for(let j=1;j<=6;j++){
    const u=-.33+.11*j, p=facePoint(u,.791-.004*Math.abs(u)*3,.0025);
    B.cyl(mouth,p,.0031,.0028,5,[.118,.073,.058],vesselMaterial.skin);mouth=p;
  }
  // A two-piece hood is cut fuller at the nape than the face. The center seam
  // carries over the crown, so the back reads as folded cloth even at deck level.
  const hood=[[-.121,.846,.005,.016],[-.118,.849,.052,.080],[-.100,.851,.094,.126],
    [-.067,.854,.126,.160],[-.028,.857,.143,.175],[.016,.862,.149,.182],
    [.056,.864,.147,.178],[.093,.866,.144,.166],[.137,.867,.127,.149],
    [.159,.866,.119,.142],[.170,.867,.116,.137],[.164,.867,.108,.131],
    [.144,.865,.105,.123],[.100,.861,.095,.113]];
  // Oilcloth pulls taut over the brow, then gathers at the neck. The turned
  // lip stays defined around the opening while the outside drapes continuously.
  const cuts=hood.flatMap((row,i)=>{
    if(i>=10)return [row];
    const next=hood[i+1],before=hood[Math.max(0,i-1)],after=hood[i+2];
    return [row,...[1/3,2/3].map(t=>row.map((y,k)=>{
      const t2=t*t,t3=t2*t;
      return (2*t3-3*t2+1)*y+(t3-2*t2+t)*.5*(next[k]-before[k])
        +(-2*t3+3*t2)*next[k]+(t3-t2)*.5*(after[k]-y);
    }))];
  });
  const hoodPoint=([depth,cy,rx,ry],a,lift=0)=>{
    const crown=Math.cos(a),flank=Math.sin(a),arc=Math.acos(clamp(crown,-1,1));
    const span=clamp((depth+.12)/.29,0,1),loose=1-smooth(.72,1,span);
    const gather=smooth(.025,.25,span)*loose;
    const side=flank<0?-1:1;
    const crease=(mid,width)=>{
      const d=(arc-mid)/width;
      return Math.exp(-d*d)-.76*Math.exp(-((d+1.08)**2));
    };
    const folds=gather*(.019*crease(1.24+.58*span+.09*side,.20)
      +.024*crease(1.70+.90*span-.12*side,.17)+.015*crease(2.63-.55*span,.21));
    const ripple=loose*(.008*Math.sin(a*5-depth*19)+.005*Math.cos(a*3+depth*28));
    const sag=Math.max(-crown,0)*loose*(.030+.009*Math.sin(depth*32+a));
    return at(.011+depth*.06+(rx+ripple+folds+sag*.62+lift)*flank,
      cy+(ry+.4*ripple+folds+lift)*crown-sag,depth+.059*crown-.012*flank*flank*loose);
  };
  const hoodLip=cuts.indexOf(hood[10]), sides=52;
  surface(cuts,(r,a)=>hoodPoint(r,a),(i,a)=>scale3(i>hoodLip+1?wool:i===hoodLip?shoulder:oilskin,
    .96+.09*Math.sin(a*5-cuts[i][0]*19)+.06*Math.cos(a*3+cuts[i][0]*28)),true,vesselMaterial.oilskin,sides);
  const back=at(.004,.846,-.121);
  for(let i=0;i<sides;i++) B.tri(back,hoodPoint(cuts[0],TAU*i/sides),hoodPoint(cuts[0],TAU*(i+1)/sides),oilskin,vesselMaterial.oilskin);
  // A doubled seam lies on the cloth, following the crown around its folds.
  for(const a of [Math.PI,0]){
    const band=[],tones=[];
    for(let i=1;i<=hoodLip;i++){
      const r=cuts[i], turn=a+.022*Math.sin(r[0]*18), half=.0035/Math.max(r[2],.035);
      band.push([hoodPoint(r,turn-half,.0008),hoodPoint(r,turn,.0028),hoodPoint(r,turn+half,.0004)]);
      tones.push([oilskin,shoulder,oilskin]);
    }
    B.grid(band,tones,vesselMaterial.oilskin,false);
  }

  // Bind the hand to the timber itself. Fingers wrap across the grain, and
  // the opposing thumb passes under the grip; the cuff terminates at the wrist.
  const shaft=norm3([tip[0]-grip[0],tip[1]-grip[1],tip[2]-grip[2]]);
  const across=norm3(cross3([0,1,0],shaft)), up=cross3(shaft,across);
  const hand=(u,v,w)=>[0,1,2].map(i=>grip[i]+across[i]*u+up[i]*v+shaft[i]*w);
  // His wrist approaches from abaft the grip. The tiller can sweep across his lap
  // in either direction without doubling the palm back into his sleeve.
  const wrist=hand(-.022,.051,-.090);
  const palmRows=[[-.100,-.022,.050,.032,.023],[-.074,-.019,.051,.038,.026],
    [-.046,-.015,.055,.045,.024],[-.013,-.016,.057,.047,.023],
    [.025,-.018,.055,.044,.021],[.049,-.021,.051,.034,.017]];
  const palm=[],tones=[];
  for(let j=0;j<=12;j++){
    const a=j*TAU/12;
    palm.push(palmRows.map(([w,u,v,width,thick])=>hand(u+width*Math.sin(a),v+thick*Math.cos(a),w)));
    tones.push(palmRows.map(()=>skin));
  }
  tiller.grid(palm,tones,vesselMaterial.skin,true);
  const finger=(u,v,w)=>hand(Math.sin(u)*v,Math.cos(u)*v,w);
  for(let i=0;i<4;i++){
    const w=-.032+i*.020, r=.0093-(i===3?.0009:0), span=2.23-i*.095;
    let last=finger(.02,.046,w);
    for(let j=1;j<=5;j++){
      const p=finger(.02+span*j/5,.046,w+.003*Math.sin(j*.6));
      tiller.cyl(last,p,r,j===5?r*.76:r,7,skin,vesselMaterial.skin,j===5);last=p;
    }
  }
  let last=hand(-.060,.040,.021);
  for(const [a,v,w] of [[-.98,.047,.046],[-1.60,.047,.056],[-2.11,.047,.048],[-2.40,.046,.037]]){
    const p=finger(a,v,w);tiller.cyl(last,p,.013,.011,7,skin,vesselMaterial.skin,true);last=p;
  }
  return {headSpan:[headStart,B.m.length],neck:seatPoint(.016,.655,.055),eye:mix3(facePoint(-.45,.862),facePoint(.45,.862),.5),
    sleeve:createTillerSleeve(seatPoint(.217,.545,.054),wrist,oilskin)};
}

function addCoirFender(hull,ship,station) {
  // A two-eyed rope fender is seized to adjacent frames, keeping it clear of the water.
  const middle=t=>{
    const z=station+(t-.5)*.59, sag=Math.sin(Math.PI*t);
    return [-fleetHalfBeam(ship,z)-.042-.063*sag,fleetDeck(ship,z)+.08-.071*sag,z];
  };
  const radius=t=>.025+.078*Math.pow(Math.max(0,Math.sin(Math.PI*t)),.62);
  const rings=10;
  for(let i=0;i<rings;i++) {
    const t=i/rings,u=(i+1)/rings;
    hull.cyl(middle(t),middle(u),radius(t)*.95,radius(u)*.95,12,[.125,.089,.052],0,true);
  }
  // Two counterwound sets pass alternately over and under at every crossing.
  for(const hand of [-1,1]) for(let strand=0;strand<6;strand++) {
    const path=t=>{
      const c=middle(t), a=TAU*(strand/6+hand*1.5*t);
      const r=radius(t)+.007*hand*Math.cos(18*Math.PI*t);
      return [c[0]+r*Math.cos(a),c[1]+r*Math.sin(a),c[2]];
    };
    hull.cord(Array.from({length:37},(_,j)=>path(j/36)),.014,hand<0?.131:.157,5);
  }
  for(const t of [0,1]) {
    const [cx,cy,z]=middle(t), end=t?1:-1;
    const railX=-fleetHalfBeam(ship,z), cap=fleetDeck(ship,z)+.218;
    const line=[[cx,cy,z],[cx+.006,cy+.045,z+end*.038],[railX-.029,cap,z+end*.064],
      [railX+.064,cap+.014,z+end*.074],[railX+.095,cap-.04,z+end*.069],[railX+.085,cap-.138,z+end*.024]];
    hull.cord(line,.012,.153);
    for(let i=0;i<3;i++){
      const p=add3(line[1],[0,(i-1)*.014,0]);
      hull.cyl(p,add3(p,[0,.012,0]),.022,.021,8,[.161,0,0],pearlCordMaterial,true);
    }
  }
}

function buildBoat(ship) {
  const hull = new MeshBuilder(), sail = new MeshBuilder(), rudder = new MeshBuilder();
  const oak = [.120,.078,.047], wornOak = [.223,.154,.094], tar = [.036,.030,.023];
  const hemp = [.172,.139,.092], iron = [.088,.086,.073], flax = [.397,.393,.368];
  const mastZ = 1.04, mastH = 6.63, stern = -ship.length/2;
  addFleetHull(hull, ship, 0, {
    bottom: [.032,.037,.031], side: [.092,.061,.038],
    sideAlt: [.052,.039,.030], deck: [.226,.176,.115], deckAlt: [.154,.114,.075]
  });
  // A cap rail, inner lining and sawn knees close the ends of the strakes.
  const rail=(side,z,height,inset=0)=>[side*Math.max(0,fleetHalfBeam(ship,z)-inset),fleetDeck(ship,z)+height,z];
  for (const side of [-1,1]) {
    for (let i=0;i<32;i++) {
      const z0=stern+ship.length*i/32,z1=stern+ship.length*(i+1)/32;
      const edge=(z,h,inset)=>rail(side,z,h,inset);
      const timber=scale3(oak,i<11 || i>=24?.75:.62);
      hull.quad(edge(z0,-.012,0),edge(z1,-.012,0),edge(z1,.170,-.008),edge(z0,.170,-.008),timber,vesselMaterial.planking);
      hull.quad(edge(z0,.165,.058),edge(z1,.165,.058),edge(z1,-.018,.059),edge(z0,-.018,.059),scale3(oak,.69),15);
      hull.quad(edge(z0,.165,-.023),edge(z1,.165,-.023),edge(z1,ship.coaming,-.021),edge(z0,ship.coaming,-.021),tar,vesselMaterial.planking);
      hull.quad(edge(z0,ship.coaming,-.021),edge(z1,ship.coaming,-.021),edge(z1,.198,.078),edge(z0,.198,.078),wornOak,15);
      hull.quad(edge(z0,.198,.078),edge(z1,.198,.078),edge(z1,.164,.079),edge(z0,.164,.079),oak,15);
    }
    for(const z of [-3.15,-2.62,-2.05,-1.47,-.87,-.30,.28,.86,1.44,2.02,2.60,3.08]){
      // Wooden top timber and one rove in the sheer strake at each frame.
      const foot=rail(side,z,-.018,.087),top=rail(side,z,.15,.064);
      hull.cyl(foot,top,.033,.030,6,oak,15,true);
      for(const dy of [-.07,.068]){
        const at=rail(side,z,dy,-.005), tip=at.slice(); tip[0]+=side*.008;
        hull.cyl(at,tip,.014,.012,7,scale3(tar,1.3),2,true);
      }
    }
  }
  addCoirFender(hull,ship,-1.96);
  const transomY=fleetDeck(ship,stern), sternBeam=fleetHalfBeam(ship,stern);
  const back=(x,y)=>[x*sternBeam,y,stern-.014];
  hull.quad(back(-1,transomY-.015),back(1,transomY-.015),back(1,transomY+.178),back(-1,transomY+.178),oak,vesselMaterial.transom);
  hull.box(-sternBeam-.011,transomY+.164,stern-.041,sternBeam+.011,transomY+.200,stern+.054,wornOak,vesselMaterial.transom);
  for(const side of [-1,1]){
    const beam=side*sternBeam;
    hull.tri([beam,transomY+.162,stern+.05],[beam-side*.28,transomY+.162,stern+.05],
      rail(side,stern+.37,.13,.068),wornOak,15);
  }
  // A small cuddy has open lights cut between its posts and a sliding companion.
  // The aft opening looks into the shaded interior under the crown of the roof.
  const cabinA=-.36,cabinB=1.66, halfCabin=z=>lerp(.555,.489,(z-cabinA)/(cabinB-cabinA));
  const roof=(x,z=0)=>1.245+.050*z-.103*(x/halfCabin(z))**2;
  const panel=(side,z,h,inner=0)=>[side*(halfCabin(z)-inner),h,z];
  const sill=.831, lintel=1.054;
  const bays=[cabinA,-.10,.19,.32,.61,.77,1.06,cabinB];
  for(const side of [-1,1]){
    for(let i=0;i<bays.length-1;i++){
      const z0=bays[i],z1=bays[i+1], a=halfCabin(z0), b=halfCabin(z1);
      const board=(y0,y1,c)=>{
        hull.quad(panel(side,z0,y0),panel(side,z1,y0),panel(side,z1,y1),panel(side,z0,y1),c,15);
      };
      board(.637,sill,oak);
      hull.quad(panel(side,z0,lintel),panel(side,z1,lintel),panel(side,z1,roof(b,z1)),panel(side,z0,roof(a,z0)),wornOak,15);
      if(i%2===0){board(sill,lintel,wornOak);continue;}
      // The dark bevels return 4 cm into the cabin, catching different noon and dusk light.
      const outer=[panel(side,z0,sill),panel(side,z1,sill),panel(side,z1,lintel),panel(side,z0,lintel)];
      const inner=[panel(side,z0+.027,sill+.020,.052),panel(side,z1-.027,sill+.020,.052),
        panel(side,z1-.027,lintel-.019,.052),panel(side,z0+.027,lintel-.019,.052)];
      for(let edge=0;edge<4;edge++){
        const next=(edge+1)%4; hull.quad(outer[edge],outer[next],inner[next],inner[edge],edge===0?wornOak:oak,15);
      }
    }
  }
  hull.box(-.47,.64,cabinB-.040,.47,roof(.47,cabinB),cabinB,oak,vesselMaterial.transom);
  hull.box(-.48,.625,cabinA+.04,.48,.665,cabinB-.03,tar,15);
  for(const side of [-1,1]){
    // Two open stern lights flank the companionway. Their inner sills catch
    // grazing light; the dark berth is visible beyond them from the tiller.
    const point=(w,y,depth=0)=>[side*w,y,cabinA+depth];
    const frame=[.205,.252,.480,halfCabin(cabinA)];
    for(let i=0;i<3;i++){
      const a=frame[i],b=frame[i+1];
      const base=i===1?1.094:.633;
      hull.quad(point(a,base),point(b,base),point(b,roof(b,cabinA)),point(a,roof(a,cabinA)),oak,vesselMaterial.transom);
    }
    const a=frame[1],b=frame[2],lo=.858,hi=1.094;
    hull.quad(point(a,.633),point(b,.633),point(b,lo),point(a,lo),oak,vesselMaterial.transom);
    const outer=[point(a,lo),point(b,lo),point(b,hi),point(a,hi)];
    const inner=[point(a+.014,lo+.013,.057),point(b-.014,lo+.013,.057),
      point(b-.014,hi-.013,.057),point(a+.014,hi-.013,.057)];
    for(let k=0;k<4;k++){
      const next=(k+1)%4;
      hull.quad(outer[k],outer[next],inner[next],inner[k],k===0?wornOak:scale3(oak,.66),15);
    }
  }
  for(let j=0;j<3;j++){
    const y=.648+j*.102;
    hull.box(-.192,y,cabinA+.012,.192,y+.095,cabinA+.054,j===1?wornOak:oak,vesselMaterial.transom);
  }
  for(let j=0;j<7;j++){
    const a=2*j/7-1,b=2*(j+1)/7-1;
    const point=(z,f)=>{const x=(halfCabin(z)+.045)*f;return [x,roof(x,z)+.032,z];};
    const a0=point(cabinA-.09,a),a1=point(cabinB+.06,a),b1=point(cabinB+.06,b),b0=point(cabinA-.09,b);
    hull.quad(a0,a1,b1,b0,j%3?wornOak:scale3(wornOak,.80),15);
    hull.quad(a0,b0,[b0[0],b0[1]-.054,b0[2]],[a0[0],a0[1]-.054,a0[2]],oak,vesselMaterial.transom);
    if(j>0)hull.cyl(a0,a1,.005,.005,4,tar,2);
  }
  for(const x of [-.215,.215]){
    const y=roof(x,-.30)+.044;
    hull.box(x-.024,y,-.40,x+.024,y+.039,.41,oak,15);
  }
  // A cambered sliding cover rides on the companionway rails.
  const hatch=(x,z,h)=>[x,1.325+.047*z-.029*(x/.237)**2+h,z];
  for(let i=0;i<5;i++) {
    const za=-.17+i*.11, zb=za+.109;
    const tint=scale3(wornOak,.85+.10*Math.sin(i*2.8));
    for(let j=0;j<6;j++) {
      const a=.237*(j/3-1),b=.237*((j+1)/3-1);
      hull.quad(hatch(a,za,0),hatch(b,za,0),hatch(b,zb,0),hatch(a,zb,0),tint,vesselMaterial.transom);
      for(const z of [za,zb]) hull.quad(hatch(a,z,-.034),hatch(b,z,-.034),hatch(b,z,0),hatch(a,z,0),oak,vesselMaterial.transom);
    }
    for(const x of [-.237,.237])
      hull.quad(hatch(x,za,0),hatch(x,zb,0),hatch(x,zb,-.034),hatch(x,za,-.034),oak,15);
  }
  for(const x of [-.085,.085]) hull.cyl(hatch(x,-.092,0),hatch(x,-.092,.041),.014,.012,7,iron,2);
  hull.cyl(hatch(-.09,-.092,.041),hatch(.09,-.092,.041),.016,.016,8,wornOak,vesselMaterial.transom,true);
  // The grab rail is sawn from a single piece. Two clear handholes span its three feet.
  const gripRows=[],gripTones=[];
  for(let i=0;i<=32;i++){
    const t=i/32,z=-.255+1.43*t,x=-.361+.016*t,base=roof(x,z)+.03;
    const foot=Math.min(t,1-t,Math.abs(t-.52));
    const lo=.074*smooth(.045,.115,foot), hi=.026+.094*smooth(0,.095,Math.min(t,1-t));
    const section=[[-.027,lo+.008],[-.019,lo],[.018,lo],[.027,lo+.01],[.026,hi-.011],
      [.015,hi],[-.014,hi],[-.026,hi-.009],[-.027,lo+.008]];
    gripRows.push(section.map(([dx,h])=>[x+dx,base+h,z]));
    gripTones.push(section.map((_,j)=>j===5 || j===6 ? wornOak : oak));
  }
  hull.grid(gripRows,gripTones,15,false);
  for(const i of [0,32]){
    const row=gripRows[i];
    for(let j=1;j<7;j++) hull.tri(row[0],row[j],row[j+1],oak,vesselMaterial.transom);
  }
  for(const side of [-1,1]){
    const x=side*.474;
    hull.cyl([x,.765,cabinA-.013],[x,.765,cabinA-.028],.023,.019,7,iron,2,true);
  }
  // The seine dries over the starboard roof edge. Only alternate diagonals
  // meet at each knot and the corked headline carries the loose mesh.
  const net=(u,v)=>{
    const z=.26+1.10*v+.045*Math.sin(9*u+3*v),edge=halfCabin(z)+.043;
    const x=.28+.42*u+.026*Math.sin(v*9.1), spill=Math.max(0,x-edge);
    return [x-.75*spill,roof(Math.min(x,edge),z)+.046+.040*Math.sin(Math.PI*u)*Math.sin(3.5*Math.PI*v)-2.35*spill,z];
  };
  for(let row=0;row<10;row++)for(let k=0;k<7;k++){
    const u=k/7,v=row/10,endV=(row+1)/10;
    hull.cyl(net(u,v),net((k+1)/7,endV),.007,.007,4,hemp,2);
    if(k<6)hull.cyl(net((k+2)/7,v),net((k+1)/7,endV),.006,.006,4,tar,2);
  }
  for(let i=0;i<10;i++)hull.cyl(net(1,i/10),net(1,(i+1)/10),.015,.015,6,hemp,2);
  for(let i=0;i<5;i++){
    const [x,y,z]=net(.97,.08+i*.204);
    hull.cyl([x,y+.019,z-.06],[x,y+.018,z+.06],.034,.038,7,wornOak,15,true);
  }
  const coil=t=>[.36+(.107+.004*t)*Math.cos(t),.528+.004*t/Math.PI,-1.24+.185*Math.sin(t)];
  for(let i=0;i<50;i++) hull.cyl(coil(i*.43),coil((i+1)*.43),.014,.014,5,hemp,2);
  // The oak thwart spans the cockpit and its feet land on the lowered sole.
  const seatZ=-2.73, seatY=.88;
  for(const x of [-.65,.65]) hull.box(x-.04,.47,seatZ-.09,x+.04,seatY,seatZ+.09,oak,15);
  for(const z of [seatZ-.13,seatZ+.015]) hull.box(-.77,seatY-.078,z,.77,seatY,z+.132,wornOak,15);
  const stockZ=stern-.062, stockY=transomY+.14;
  addRudderBlade(rudder,[[.13,.043],[.12,-.16],[-.60,-.275],[-.91,-.37],[-1.04,-.24],[-.93,.039]],.096,oak);
  for(const y of [-.35,-.06]) {
    hull.cyl([0,stockY+y,stockZ],[0,stockY+y,stern+.04],.074,.052,8,iron,2);
    rudder.cyl([0,y-.055,0],[0,y+.051,0],.066,.066,8,iron,2);
  }
  const heel=[0,.18,.40], tip=[.017,.28,1.17], grip=mix3(heel,tip,.625);
  rudder.cyl([0,.04,0],heel,.064,.045,9,oak,15,true);
  rudder.cyl(heel,tip,.046,.031,9,wornOak,15,true);
  const crewStart=hull.m.length;
  const {eye,neck,sleeve,headSpan}=addSeatedHelmsman(hull,-.30,seatY,seatZ,rudder,grip,tip);
  const crewSpan=[crewStart,hull.m.length];

  const lantern=[.63,1.13,stern+.27];
  hull.cyl([.72,1.306,lantern[2]],[.63,1.306,lantern[2]],.018,.014,6,iron,2);
  hull.cyl([.72,transomY,lantern[2]],[.72,1.38,lantern[2]],.030,.023,7,oak,15);
  addPaneLantern(hull,lantern,.68,[.158,.119,.062],iron,[.47,.326,.166]);

  // The outer stem ties the plank ends together. The iron shoe follows its
  // leading edge; the forestay is seized through the head of the timber.
  const stemShape=[[.018,3.37,.034],[.23,3.48,.047],[.66,3.55,.055],[1.15,3.54,.065],[1.30,3.48,.049]];
  for(let i=1;i<stemShape.length;i++){
    const [y0,z0,r0]=stemShape[i-1],[y1,z1,r1]=stemShape[i];
    hull.cyl([0,y0,z0],[0,y1,z1],r0,r1,8,oak,15,true);
    hull.cyl([0,y0,z0+.80*r0],[0,y1,z1+.80*r1],r0*.40,r1*.40,6,iron,2);
  }
  const mastFoot=roof(0,mastZ)+.04;
  for(const x of [-.12,.12])hull.box(x-.035,mastFoot-.045,mastZ-.19,x+.035,mastFoot+.1,mastZ+.16,oak,15);
  hull.box(-.17,mastFoot+.047,mastZ-.145,.17,mastFoot+.085,mastZ-.109,wornOak,vesselMaterial.transom);
  hull.cyl([0,.70,mastZ],[0,mastH,mastZ],.103,.042,12,wornOak,15,true);
  for(const y of [1.12,1.17,1.22,5.91,5.96])
    hull.cyl([0,y,mastZ],[0,y+.032,mastZ],y<2?.107:.058,y<2?.107:.058,10,hemp,2);
  addPennant(hull,mastZ,mastH+.035,1.04,.13,[.19,.152,.105],.18);
  const forestay=[0,1.237,3.50];
  hull.stay([0,mastH-.13,mastZ],forestay,.012,.017,5,tar,2);
  // The forward shroud lands abreast of the mast, clear of the eased sail.
  // The after pair still carries the pull of the forestay.
  for(const side of [-1,1]) for(const z of [-.84,mastZ+.12]){
    const x=side*(fleetHalfBeam(ship,z)+.021), y=fleetDeck(ship,z);
    // A tarred stay turns around the upper deadeye. Three short lanyard
    // passes run down to the strapped lower one and actually meet both discs.
    const eye=(dy,fore)=>[x-side*.061*dy,y+dy,z+fore];
    hull.cyl(eye(-.11,0),eye(.223,0),.029,.023,6,iron,2);
    for(const h of [.23,.425]){
      const c=eye(h,0);
      hull.cyl([c[0]-side*.022,c[1],c[2]],[c[0]+side*.022,c[1],c[2]],.058,.055,10,oak,15,true);
      for(const dz of [-.026,0,.026]){
        const socket=eye(h,dz);
        hull.cyl([socket[0]+side*.019,socket[1]-.005,socket[2]],
          [socket[0]+side*.024,socket[1]-.005,socket[2]],.010,.010,6,tar,2,true);
      }
    }
    for(const dz of [-.026,0,.026])
      hull.cyl(eye(.239,dz),eye(.419,dz+.006),.008,.008,5,hemp,2);
    hull.stay(eye(.449,0),[side*.045,mastH-.62,mastZ],.017,.011,6,tar,2);
    hull.cyl(eye(.436,-.038),eye(.548,0),.011,.010,5,hemp,2);
  }
  // A single gaff sail. The peak stands abaft and above the throat, giving the
  // working boat a broad four-cornered silhouette even when the sheet is eased.
  const footY=2.02;
  const tack=[0,footY,-.12], clew=[0,footY+.18,-3.69];
  const throat=[0,4.88,-.11], peak=[0,6.42,-2.63];
  const point = (u, v) => {
    const p = mix3(mix3(tack,clew,u), mix3(throat,peak,u), v);
    // A slightly hollow leech puts the edge in tension. The small scallops
    // between lacing points are cut into the cloth, including its boltrope.
    p[2] += (.095 + .026*Math.sin(v*24. + .6)) * u**7 * Math.sin(Math.PI*v);
    p[1] += .025 * Math.sin(u*Math.PI*8)**2 * (1-v)**12;
    return p;
  };
  const grid=[], colors=[];
  const chordSteps=36, hoistSteps=40;
  for(let i=0;i<=chordSteps;i++) {
    grid[i]=[]; colors[i]=[];
    for(let j=0;j<=hoistSteps;j++) {
      const u=i/chordSteps, v=j/hoistSteps;
      grid[i].push(point(u,v)); colors[i].push([u,v,0]);
    }
  }
  sail.grid(grid,colors,1,false);
  for (const u of [0,1]) for (let j=0; j<hoistSteps; j++) {
    const r=u===0 ? .020 : .016;
    sail.cyl(point(u,j/hoistSteps),point(u,(j+1)/hoistSteps),r,r,5,hemp,vesselMaterial.boltRope);
  }
  // Short reef nettles are seized through the thickened cloth, one leg on
  // either face. They move with their own row as the bundle settles on the boom.
  for (const v of [.24,.46]) for (let i=1; i<6; i++) {
    const u=i/6, [x,y,z]=point(u,v-.035*u);
    for (const side of [-1,1]) {
      const root=[x+side*.015,y,z], knee=[x+side*.033,y-.082,z+.018];
      sail.cyl(root,knee,.013,.011,5,hemp,vesselMaterial.boltRope);
      sail.cyl(knee,[x+side*.025,y-.17-.045*u,z-.005],.011,.007,5,hemp,vesselMaterial.boltRope);
    }
  }
  for(const [a,b,r] of [[throat,peak,.052],[tack,clew,.058]]) {
    const first=mix3(a,b,-.047), last=mix3(a,b,1.055);
    first[1]+=.035; last[1]+=.035;
    sail.cyl(first,last,r,r*.67,9,wornOak,15,true);
    for(let k=0;k<8;k++) {
      const t=.035+k*.132, eye=mix3(a,b,t);
      const lo=[-.027,eye[1]-.04,eye[2]], hi=[.022,eye[1]+r+.042,eye[2]+.008];
      sail.cyl(lo,hi,.012,.012,5,hemp,2);
    }
  }
  // Sliding parrels hold the luff against the mast as the gaff is lowered.
  for(let j=0;j<6;j++) {
    const y=lerp(tack[1]+.15,throat[1]-.07,j/5);
    for(let k=0;k<8;k++) {
      const a=k*TAU/8,b=(k+1)*TAU/8;
      sail.cyl([.094*Math.sin(a),y,.094*Math.cos(a)],[.094*Math.sin(b),y,.094*Math.cos(b)],.012,.012,5,hemp,2);
    }
  }
  // Lead the mainsheet forward of the stern thwart, clear of
  // the seated helmsman's shoulders on both tacks.
  const bail=mix3(tack,clew,.79), leadZ=-1.72;
  const leads=[-1,1].map(side=>{
    const pin=rail(side,leadZ,.06,.072);
    const eye=[pin[0]-side*.034,pin[1]+.083,leadZ];
    hull.cyl(pin,eye,.032,.028,6,tar,2);
    hull.cyl([eye[0]-.024,eye[1],leadZ],[eye[0]+.024,eye[1],leadZ],.047,.047,8,oak,15,true);
    return {spars:[bail],deck:eye};
  });
  leads.push({spars:[throat],gaffHeadU:0,deck:[0,mastH-.17,mastZ]},
    {spars:[mix3(throat,peak,.74)],gaffHeadU:.74,deck:[0,mastH-.08,mastZ]});
  return {hull:hull.build(), lantern, cargoBed:[-.36,.513,-1.19],eye, neck, headSpan, crewSpan, sprayPlatform:[.56,1.265,-.45,1.72],
    flexMasts:[{z:mastZ,base:mastFoot,top:mastH}],
    deckStations:{
      bow:deckStation(.29,fleetDeck(ship,2.20),2.20,.24),
      mast:deckStation(-.83,fleetDeck(ship,.66),.66,-1.10),
      stern:deckStation(.52,fleetDeck(ship,-2.83),-2.83,Math.PI-.2)
    },
    helmParts:[{mesh:rudder.build(),pivot:[0,stockY,stockZ],axis:'rudder',gain:-1,sleeve}],
    sails:[{mesh:sail.build(),plan:measureCanvas(false,sail),z:mastZ,footY,rig:'gaff',color:flax,sheetLeads:leads,
      foot:[tack[1],tack[2],clew[1],clew[2]],head:[throat[1],throat[2],peak[1],peak[2]]}]};
}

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

export { Shipyard, addSeatedHelmsman, buildBoat, drawRunningRig, gaffHeadShift, rigSpanBuffer, sailArea };
