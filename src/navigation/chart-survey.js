import { DEPARTURE, Globe, SeaRegions } from '../world/geography.js';
import { byId } from '../ui/dom.js';
import { clamp } from '../core/math.js';
import { Weather } from '../world/weather.js';
import { Islands } from '../world/coastlines.js';
import { underway } from '../voyage/routes.js';
import { Chart, islandSightRange } from './chart.js';
import { UI } from '../ui/hud.js';
import { readLocal, writeLocal } from '../storage/keys.js';
import { Ledger } from '../storage/ledger.js';

// Chart pixels and saved cell indices both run east and south from the map's upper-left corner.
const surveyCellSize=300;
const surveyColumns=Globe.width/surveyCellSize, surveyRows=2*Globe.pole/surveyCellSize;
const surveyBytes=surveyColumns*surveyRows/8;
const ChartSurvey={
  enabled:false, pendingCells:new Set(), pendingPlaces:new Set(), elapsed:0,
  fresh() { return {cells:'',places:{}}; },
  validate(survey) {
    const {cells,places}=survey;
    if (typeof cells!=='string' || (cells!=='' &&
        (cells.length!==4*Math.ceil(surveyBytes/3) || !/^[a-zA-Z0-9+/]+={0,2}$/.test(cells) || atob(cells).length!==surveyBytes)))
      throw Error('海图探索格无效。');
    const ids=Object.keys(places);
    if (ids.length>128 || ids.some(id=>!/^[a-z0-9-]{1,64}$/.test(id) || !this.validName(places[id])))
      throw Error('海图发现记录无效。');
  },
  validName(name) {
    return name===true || (typeof name==='string' && name.length<=24 && name.length>0 &&
      name.trim()===name && !/[\r\n\t]/.test(name));
  },
  decode(cells) {
    return cells ? Uint8Array.from(atob(cells),value=>value.charCodeAt(0)) : new Uint8Array(surveyBytes);
  },
  load() {
    const survey=Ledger.state.exploration;
    if (survey===this.saved) return;
    this.saved=survey;
    this.places={...survey.places};
    for (const id of this.pendingPlaces) this.places[id]??=true;
    if (survey.cells!==this.savedCells) {
      this.savedCells=survey.cells;
      this.cells=this.decode(survey.cells);
      this.count=0;
      for (const id of this.pendingCells) this.cells[id>>3]|=1<<(id&7);
      this.mask=null;
      for (let id=0;id<surveyColumns*surveyRows;id++) if (this.has(id)) this.count++;
    }
    if (this.enabled) {
      Chart.directoryFix=null;
      this.record();
      Chart.draw();
    }
  },
  init() {
    this.cells=new Uint8Array(surveyBytes);
    this.count=0;
    this.places={};
    this.button=byId('chart-survey-mode');
    this.locations=[...Chart.places,...Islands.worldLand.filter(place=>place.labelLand)];
    byId('chart-survey-alias-form').onsubmit=event=>{event.preventDefault();this.rename();};
    byId('chart-survey-coordinate').onfocus=event=>event.target.select();
    byId('chart-survey-card').onclick=()=>this.postcard();
    this.enabled=readLocal('lone-sail.chart-survey')==='1';
    this.button.setAttribute('aria-pressed',String(this.enabled));
    this.button.onclick=()=>{
      this.enabled=!this.enabled;
      writeLocal('lone-sail.chart-survey',this.enabled?'1':'0');
      this.button.setAttribute('aria-pressed',String(this.enabled));
      if (this.enabled) this.record();
      Chart.directoryFix=null;
      Chart.draw();
      this.documentPlace(Chart.target);
    };
    addEventListener('ledgerchange',()=>this.load());
    if (Ledger.loaded) this.load();
  },
  column(x) {
    return Math.floor((Globe.dx(DEPARTURE.x-x)+Globe.width/2)/surveyCellSize);
  },
  row(z) {
    return clamp(Math.floor((DEPARTURE.z+Globe.pole-z)/surveyCellSize),0,surveyRows-1);
  },
  has(id) { return !!(this.cells[id>>3] & (1<<(id&7))); },
  knows(place) { return !this.enabled || !!this.places[place.id] || place===Chart.target; },
  name(place) {
    const nickname=this.enabled && this.places[place.id];
    return typeof nickname==='string' ? nickname : place.name;
  },
  coordinate(place) {
    const lat=Globe.latitude(place.z)*90;
    const lon=Globe.dx(DEPARTURE.x-place.x)*360/Globe.width;
    return Math.abs(lat).toFixed(2)+'°'+(lat<0?'S':'N')+' '+Math.abs(lon).toFixed(2)+'°'+(lon<0?'W':'E');
  },
  documentPlace(place) {
    const visible=this.enabled && !!place && !!this.places[place.id];
    byId('chart-survey-place').hidden=!visible;
    if (!visible) return;
    const input=byId('chart-survey-alias');
    if (document.activeElement!==input || input.dataset.place!==place.id) {
      input.dataset.place=place.id;
      input.value=typeof this.places[place.id]==='string' ? this.places[place.id] : '';
    }
    byId('chart-survey-coordinate').value=this.coordinate(place);
  },
  async rename() {
    const place=Chart.target, status=byId('chart-survey-status');
    if (!this.enabled || !this.places[place?.id]) return;
    const nickname=byId('chart-survey-alias').value.trim() || true;
    if (!this.validName(nickname)) { status.textContent='请输入 24 字符以内的别名。'; return; }
    try {
      await this.flush();
      await Ledger.change(account=>{
        if (account.exploration.places[place.id]) account.exploration.places[place.id]=nickname;
      });
      status.textContent='海图别名已保存。';
    } catch (error) {status.textContent='别名未保存 · '+error.message;}
  },
  postcard() {
    const place=Chart.target;
    if (!this.enabled || !this.places[place?.id]) return;
    const source=Chart.plot, card=document.createElement('canvas');
    const width=960, margin=32, artWidth=width-2*margin;
    const artHeight=Math.round(artWidth*source.height/source.width);
    card.width=width; card.height=artHeight+142;
    const ctx=card.getContext('2d');
    ctx.fillStyle='#f1e6cd'; ctx.fillRect(0,0,card.width,card.height);
    ctx.fillStyle='#25434a'; ctx.font='bold 34px serif';
    ctx.fillText(this.name(place),margin,48,artWidth);
    ctx.font='16px sans-serif';ctx.fillText('孤帆 · 海图明信片　'+this.coordinate(place),margin,74,artWidth);
    ctx.drawImage(source,margin,94,artWidth,artHeight);
    ctx.strokeStyle='#b29a72'; ctx.strokeRect(15,15,card.width-30,card.height-30);
    card.toBlob(blob=>{
      if (!blob) {byId('chart-survey-status').textContent='明信片未能生成。';return;}
      const href=URL.createObjectURL(blob), link=document.createElement('a');
      link.href=href;link.download='lonelysail-'+place.id+'-postcard.png';
      document.body.append(link);link.click();link.remove();
      setTimeout(()=>URL.revokeObjectURL(href),1000);
    });
  },
  watch(dt) {
    if (!this.enabled || !underway || !Ledger.loaded) return;
    this.elapsed+=dt;
    if (this.elapsed<.5) return;
    this.elapsed=0;
    this.record();
  },
  record() {
    if (!Ledger.loaded) return;
    const x=Weather.absX(), z=Weather.absZ(), col=this.column(x), row=this.row(z);
    let changed=false;
    for (let j=Math.max(0,row-1);j<=Math.min(surveyRows-1,row+1);j++) {
      for (let i=col-1;i<=col+1;i++) {
        const column=(i+surveyColumns)%surveyColumns, id=j*surveyColumns+column;
        if (this.has(id)) continue;
        this.cells[id>>3]|=1<<(id&7);
        this.count++;
        this.pendingCells.add(id);
        this.mask?.getContext('2d').clearRect(column,j,1,1);
        changed=true;
      }
    }
    for (const place of this.locations) {
      if (this.places[place.id]) continue;
      const range=Math.hypot(Globe.dx(place.x-x),place.z-z);
      const inSight=place.kind==='sea' ? SeaRegions.metric(place,x,z)<place.R :
        range<Math.max(240,Math.min(1000,islandSightRange(place)));
      if (!inSight) continue;
      this.places[place.id]=true;
      this.pendingPlaces.add(place.id);
      changed=true;
    }
    if (changed) Chart.directoryFix=null;
    if (this.pendingCells.size || this.pendingPlaces.size)
      this.flush().catch(error=>UI.toast('海图未能保存 · '+error.message));
  },
  flush() {
    if (this.writing) return this.writing.then(()=>this.flush());
    if (!this.pendingCells.size && !this.pendingPlaces.size) return Promise.resolve();
    const cells=[...this.pendingCells], places=[...this.pendingPlaces];
    const write=Ledger.change(account=>{
      const survey=account.exploration, bytes=this.decode(survey.cells);
      for (const id of cells) bytes[id>>3]|=1<<(id&7);
      survey.cells=btoa(String.fromCharCode(...bytes));
      for (const id of places) survey.places[id]??=true;
    });
    this.writing=write.then(()=>{
      for (const id of cells) this.pendingCells.delete(id);
      for (const id of places) this.pendingPlaces.delete(id);
    }).finally(()=>{this.writing=null;});
    return this.writing;
  },
  veil(c,gx,top,period,height) {
    if (!this.mask) {
      const mask=this.mask=document.createElement('canvas');
      mask.width=surveyColumns;
      mask.height=surveyRows;
      const ctx=mask.getContext('2d');
      ctx.fillStyle='#4b5551a0';
      ctx.fillRect(0,0,mask.width,mask.height);
      for (let id=0;id<surveyColumns*surveyRows;id++)
        if (this.has(id)) ctx.clearRect(id%surveyColumns,Math.floor(id/surveyColumns),1,1);
    }
    c.save();
    c.imageSmoothingEnabled=true;
    for (const copy of [-1,0,1]) c.drawImage(this.mask,gx+(copy-.5)*period,top,period,height);
    c.restore();
  },
};

export { ChartSurvey };
