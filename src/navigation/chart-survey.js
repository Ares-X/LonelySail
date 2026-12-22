import { surveyBytes, surveyColumns, surveyRecord, surveyRows } from '../storage/account-records.js';
import { DEPARTURE, Globe, SeaRegions } from '../world/geography.js';
import { byId, toast } from '../ui/dom.js';
import { Weather } from '../world/weather.js';
import { fogChartless, northernFog } from '../world/layout.js';
import { Islands, islandSightRange } from '../world/coastlines.js';
import { navigationText } from './text.js';
import { chartedPlaceName, chartedPlaceNote } from '../i18n/world-places.js';
import { Chart } from './chart.js';
import { shadeUnvisitedChart, unvisitedChartRuns } from './chart-paper.js';

import { readLocal, writeLocal } from '../storage/keys.js';
import { Ledger } from '../storage/ledger.js';
import { underway } from '../voyage/state.js';

// Chart pixels and saved cell indices both run east and south from the map's upper-left corner.
const ChartSurvey={
  enabled:false, pendingCells:new Set(), pendingPlaces:new Set(), elapsed:0, panelNotice:null,
  ...surveyRecord,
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
      this.uncharted=null;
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
    // A skipper starts with the home waters. The button still unfolds the whole sheet.
    this.enabled=readLocal('lone-sail.chart-survey')!=='0';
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
    byId('game-language').addEventListener('change',()=>queueMicrotask(()=>this.renderPanelNotice()));
    if (Ledger.loaded) this.load();
  },
  has(id) { return !!(this.cells[id>>3] & (1<<(id&7))); },
  knows(place) { return !fogChartless(place.z) && (!this.enabled || place.kind==='harbour' ||
    !!this.places[place.id] || place===Chart.target); },
  // Quay talk after a passage: the nearest place the skipper has not charted yet.
  hear(draft,port) {
    const known=draft.exploration.places;
    const place=this.locations.filter(place=>place.kind!=='harbour' && !known[place.id] && !this.pendingPlaces.has(place.id) &&
      !fogChartless(place.z) && chartedPlaceNote(place))
      .sort((a,b)=>this.range(a,port)-this.range(b,port))[0];
    if (place) known[place.id]=true;
    return place;
  },
  range(place,port) { return Math.hypot(Globe.dx(place.x-port.x),place.z-port.z); },
  name(place) {
    const nickname=this.enabled && this.places[place.id];
    return typeof nickname==='string' ? nickname : chartedPlaceName(place);
  },
  coordinate(place) {
    const lat=Globe.latitude(place.z)*90;
    const lon=Globe.dx(DEPARTURE.x-place.x)*360/Globe.width;
    return Math.abs(lat).toFixed(2)+'°'+(lat<0?'S':'N')+' '+Math.abs(lon).toFixed(2)+'°'+(lon<0?'W':'E');
  },
  documentPlace(place) {
    const visible=this.enabled && !!place && this.knows(place) && !!this.places[place.id];
    byId('chart-survey-place').hidden=!visible;
    if (!visible) return;
    const input=byId('chart-survey-alias');
    if (document.activeElement!==input || input.dataset.place!==place.id) {
      input.dataset.place=place.id;
      input.value=typeof this.places[place.id]==='string' ? this.places[place.id] : '';
    }
    byId('chart-survey-coordinate').value=this.coordinate(place);
  },
  setPanelNotice(key,values) {
    this.panelNotice={key,values};
    this.renderPanelNotice();
  },
  renderPanelNotice() {
    const notice=this.panelNotice;
    byId('chart-survey-status').textContent=notice ? navigationText(notice.key,notice.values) : '';
  },
  async rename() {
    const place=Chart.target;
    if (!this.enabled || !this.places[place?.id]) return;
    const nickname=byId('chart-survey-alias').value.trim() || true;
    if (!this.validName(nickname)) { this.setPanelNotice('aliasInvalid'); return; }
    try {
      await this.flush();
      await Ledger.change(account=>{
        if (account.exploration.places[place.id]) account.exploration.places[place.id]=nickname;
      });
      this.setPanelNotice('aliasSaved');
    } catch (error) {this.setPanelNotice('aliasFailed',{reason:error.message});}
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
    ctx.font='16px sans-serif';ctx.fillText(navigationText('chartPostcard',{coordinate:this.coordinate(place)}),margin,74,artWidth);
    ctx.drawImage(source,margin,94,artWidth,artHeight);
    ctx.strokeStyle='#b29a72'; ctx.strokeRect(15,15,card.width-30,card.height-30);
    card.toBlob(blob=>{
      if (!blob) {this.setPanelNotice('postcardFailed');return;}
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
    if (fogChartless(z)) return;
    const cellHeight=Globe.zSpan/surveyRows;
    let changed=false;
    for (let j=Math.max(0,row-1);j<=Math.min(surveyRows-1,row+1);j++) {
      const top=Globe.zMax-j*cellHeight;
      if (top>=northernFog.south && top-cellHeight<=northernFog.north) continue;
      for (let i=col-1;i<=col+1;i++) {
        const column=(i+surveyColumns)%surveyColumns, id=j*surveyColumns+column;
        if (this.has(id)) continue;
        this.cells[id>>3]|=1<<(id&7);
        this.count++;
        this.pendingCells.add(id);
        this.uncharted=null;
        changed=true;
      }
    }
    for (const place of this.locations) {
      if (this.places[place.id] || fogChartless(place.z)) continue;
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
      this.flush().catch(error=>toast(navigationText('surveySaveFailed',{reason:error.message})));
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
  paperGrid(left,top,period,height,pxX,pxY) {
    return {left,top,period,height,pxX,pxY,count:this.count,places:this.places,columns:surveyColumns,rows:surveyRows,has:id=>this.has(id)};
  },
  veil(c,grid,bounds) {
    this.uncharted??=unvisitedChartRuns(grid);
    this.neutral??=document.createElement('canvas');
    shadeUnvisitedChart(c,this.neutral,grid,this.uncharted,bounds);
  },
};

export { ChartSurvey };
