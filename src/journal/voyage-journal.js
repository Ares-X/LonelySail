import { fishName } from '../i18n/fishing-journal.js';
import { serviceWord } from '../i18n/harbour-services.js';
/* global STORY_CONTENT */
import { Story } from 'inkjs';
import { fishingSpecies } from '../fishing/species.js';
import { UI, ShoreSalvage } from '../voyage/aboard.js';
import { distanceText } from '../navigation/chart.js';
import { Naturalist } from './naturalist.js';
import { dailyEncounterText, dailyPlaceText, dailySailingText, dailySightText, dailyStayedText, journalText, recordedShipName, sightingTitle, voyageEventText, voyageWaterText } from './text.js';
import { VoyageLog } from './voyage-log.js';
import { Ledger } from '../storage/ledger.js';
import { PortOffice } from '../harbour/port-office.js';

const VoyageJournal = {
  search:'', selected:null, photo:null, drafts:new Map(), postcardDraft:null,
  daily:false, day:null,
  note(key,label,saved,find) {
    const note=document.createElement('textarea');
    note.id='voyage-note-'+key; note.rows=3; note.maxLength=VoyageLog.noteLimit;
    note.value=this.drafts.get(key) ?? saved; note.placeholder=journalText('notePlaceholder');
    note.oninput=()=>this.drafts.set(key,note.value);
    note.setAttribute('aria-label',journalText('noteLabel',{label}));
    const save=document.createElement('button');
    save.type='button'; save.className='nature-action'; save.textContent=journalText('saveNote');
    save.onclick=async()=>{
      save.disabled=true;
      const text=note.value;
      try {
        await Ledger.change(draft=>{
          const row=find(draft.logbook);
          if (!row) throw Error(journalText('noteMissing'));
          row.note=text.trim();
        });
        if (this.drafts.get(key)===text) this.drafts.delete(key);
        PortOffice.status.textContent=journalText('noteSaved');
      } catch (err) { PortOffice.status.textContent=err.message; }
      finally {save.disabled=false;}
    };
    return [note,save];
  },
  renderDays(root) {
    const pages=Ledger.state.logbook.days || [];
    if (!pages.length) {
      const empty=document.createElement('p');
      empty.textContent=journalText('noDays');
      root.append(empty);
      return;
    }
    const history=document.createElement('div');
    history.className='voyage-log-history';
    root.append(history);
    const english=journalText('locale')!=='zh-CN';
    const ink=english ? null : new Story(STORY_CONTENT.daily);
    const readers={
      fish:id=>{const fish=fishingSpecies.find(f=>f.id===id); return fish && fishName(fish,'en');},
      salvage:id=>ShoreSalvage.finds.some(f=>f.kind===id) ? serviceWord('salvage.'+id+'Name',undefined,'en') : undefined,
      people:id=>STORY_CONTENT.people[id]?.name,
      facts:id=>journalText('dailyFact.'+id) ?? STORY_CONTENT.facts[id]
    };
    const read=(name,...args)=>ink.EvaluateFunction(name,args,true).output.trim();
    const names=(ids,name)=>ids.map(name).filter(Boolean).join('、');
    const dayLabel=i=>journalText('day',{number:i+1});
    const selected=this.day ?? pages.length-1;
    for (let end=pages.length-1;end>=0;) {
      let start=end;
      while (start>0 && !pages[start].sailed && !pages[start-1].sailed) start--;
      const details=document.createElement('details'), summary=document.createElement('summary');
      details.name='daily-log';
      const page=pages[end], place=page.route.at(-1);
      const stayedHere=!page.sailed && pages.slice(start,end+1).every(day=>day.route.every(stop=>stop===place));
      const shown=english ? dailyPlaceText : original=>original;
      summary.textContent=(start===end ? dayLabel(end) : journalText('dayRange',{start:start+1,end:end+1}))+' · '+
        (page.sailed ? (page.route.length===1 ? shown(place) : shown(page.route[0])+' — '+shown(place)) :
          (english ? dailyStayedText(stayedHere?place:'') : read('stayed',stayedHere ? place : '')));
      details.append(summary);
      const first=start, last=end;
      const show=index=>{
        const day=pages[index], route=day.route;
        details.replaceChildren(summary);
        if (first!==last) {
          const pick=document.createElement('select');
          pick.id='journal-day';
          pick.setAttribute('aria-label',journalText('chooseDay'));
          for (let i=first;i<=last;i++) {
            const day=dayLabel(i);
            pick.add(new Option(pages[i].note ? journalText('dayWithNote',{day}) : day,i,false,i===index));
          }
          pick.onchange=()=>{this.day=Number(pick.value); show(this.day);};
          details.append(pick);
        }
        const text=document.createElement('p');
        if (english) {
          text.textContent=[day.sailed && dailySailingText(day,distanceText(day.distance,2)),dailyEncounterText(day,readers)].filter(Boolean).join(' ');
        } else {
          const travel=day.sailed ? read('sailed',route[0],route.slice(1,-1).join('、'),route.at(-1),
            day.courses.join('、'),distanceText(day.distance,2),day.weather.join('、')) : '';
          text.textContent=travel+read('encounters',
            names(day.fish,id=>fishingSpecies.find(f=>f.id===id)?.name),
            names(day.salvage,id=>ShoreSalvage.finds.find(f=>f.kind===id)?.name),
            names(day.people,id=>STORY_CONTENT.people[id]?.name),
            names(day.facts,id=>STORY_CONTENT.facts[id]));
        }
        if (text.textContent) details.append(text);
        const sight=dailySightText(pages,index);
        if (sight) {
          const line=document.createElement('p');
          line.textContent=sight;
          details.append(line);
        }
        details.append(...this.note('day-'+(index+1),dayLabel(index),day.note,book=>book.days[index]));
      };
      summary.onclick=()=>{
        if (!details.open) {this.day=last; show(last);}
      };
      details.ontoggle=()=>{if (!details.open) details.replaceChildren(summary);};
      history.append(details);
      if (selected>=first && selected<=last) { details.open=true; show(selected); }
      end=start-1;
    }
  },
  render(root) {
    const title=document.createElement('h3');
    title.textContent=journalText(this.daily ? 'pastLog' : 'voyageLog');
    const switchBook=document.createElement('button');
    switchBook.type='button'; switchBook.className='nature-action';
    switchBook.textContent=journalText(this.daily ? 'voyageRecords' : 'pastLog');
    switchBook.onclick=()=>{this.daily=!this.daily; this.day=null; this.render(root);};
    const album=document.createElement('button');
    album.type='button'; album.className='nature-action';
    album.textContent=journalText('album'); album.onclick=()=>PortOffice.visit('journal');
    const head=document.createElement('div');
    head.className='nature-head'; head.append(title,switchBook,album);
    if (this.daily) {
      root.replaceChildren(head);
      this.renderDays(root);
      return;
    }
    const search=document.createElement('input');
    search.id='voyage-log-search'; search.type='search'; search.placeholder=journalText('searchPlaceholder');
    search.setAttribute('aria-label',journalText('searchLabel')); search.value=this.search;
    const history=document.createElement('div');
    history.className='voyage-log-history';
    const draw=()=>{
      const needle=search.value.trim().toLocaleLowerCase();
      const match=Ledger.state.logbook.voyages.filter(v=>!needle ||
        [v.ship,recordedShipName(v),v.note,...v.events.flatMap(e=>[e.water+' '+e.label,voyageWaterText(e.water)+' '+voyageEventText(e)])]
          .some(text=>text.toLocaleLowerCase().includes(needle)));
      history.replaceChildren();
      for (const v of match) {
        const details=document.createElement('details');
        const summary=document.createElement('summary');
        const time=new Date(v.started).toLocaleDateString(journalText('locale'));
        const distance=v.distance<1000 ? journalText('meters',{number:Math.round(v.distance)}) :
          journalText('nauticalMiles',{number:(v.distance/1852).toFixed(2)});
        summary.textContent=time+' · '+recordedShipName(v)+' · '+distance;
        details.open=this.selected ? v.id===this.selected : v===match[0];
        summary.onclick=()=>{this.selected=details.open ? null : v.id;};
        const timeline=document.createElement('ol');
        for (const e of v.events) {
          const item=document.createElement('li');
          const stamp=document.createElement('time');
          stamp.textContent=e.clock;
          const label=document.createElement('span');
          const title=voyageEventText(e), water=voyageWaterText(e.water);
          label.textContent=title+' · '+water;
          const map=document.createElement('button');
          map.type='button'; map.className='nature-action';
          map.textContent=journalText('markOnChart');
          map.onclick=()=>UI.locateOnChart({id:'log-'+e.id,kind:'sounding',name:title,x:e.x,z:e.z,R:8,radius:25,
            description:water+' · '+VoyageLog.coordinates(e.x,e.z)});
          item.append(stamp,label,map); timeline.append(item);
        }
        details.append(summary,timeline,...this.note(v.id,journalText('voyageOnDate',{date:time}),v.note,book=>book.voyages.find(x=>x.id===v.id)));
        history.append(details);
      }
      if (!match.length) {
        const empty=document.createElement('p');
        empty.textContent=needle ? journalText('noMatches') : journalText('noVoyages');
        history.append(empty);
      }
    };
    search.oninput=()=>{this.search=search.value; draw();};
    root.replaceChildren(head,search,history);
    draw();
  },
  async postcard(root) {
    const photo=this.photo;
    if (!photo) {PortOffice.visit('journal'); return;}
    if (this.postcardDraft?.id!==photo.id) this.postcardDraft={id:photo.id,text:''};
    const draft=this.postcardDraft;
    const head=document.createElement('div');
    head.className='nature-head';
    const title=document.createElement('h3'); title.textContent=journalText('postcardTitle');
    const back=document.createElement('button');
    back.type='button'; back.className='nature-action'; back.textContent=journalText('backToAlbum');
    back.onclick=()=>PortOffice.visit('journal');
    head.append(title,back);
    const preview=document.createElement('canvas');
    preview.id='postcard-preview'; preview.width=800; preview.height=610;
    preview.setAttribute('aria-label',journalText('preview'));
    const message=document.createElement('textarea');
    message.id='postcard-message'; message.maxLength=96; message.rows=2;
    message.value=draft.text;
    message.addEventListener('input',()=>{draft.text=message.value;});
    message.placeholder=journalText('messagePlaceholder');
    message.setAttribute('aria-label',journalText('postcardMessage'));
    const download=document.createElement('button');
    download.type='button'; download.id='postcard-download'; download.className='nature-action';
    download.textContent=journalText('downloadPng'); download.disabled=true;
    root.replaceChildren(head,preview,message,download);
    try {
      const source=await Naturalist.readImage(photo);
      if (!source) throw Error(journalText('originalUnavailable'));
      const image=new Image(); image.src=source;
      await image.decode();
      if (!preview.isConnected) return;
      const draw=()=>this.drawCard(preview,image,photo,message.value);
      message.oninput=draw; draw();
      download.disabled=false;
      download.onclick=()=>preview.toBlob(blob=>{
        if (!blob) {PortOffice.status.textContent=journalText('postcardFailed'); return;}
        const href=URL.createObjectURL(blob);
        const link=document.createElement('a');
        link.href=href; link.download=journalText('postcardFilename'); link.click();
        setTimeout(()=>URL.revokeObjectURL(href),5000);
      },'image/png');
    } catch {
      if (preview.isConnected) PortOffice.status.textContent=journalText('originalUnavailable');
    }
  },
  drawCard(preview,image,photo,message) {
    const c=preview.getContext('2d'), w=preview.width;
    c.fillStyle='#f4ead3'; c.fillRect(0,0,w,preview.height);
    c.strokeStyle='#9a8155'; c.strokeRect(19.5,19.5,w-39,preview.height-39);
    c.fillStyle='#263b35'; c.font='600 23px Georgia, serif';
    c.fillText(journalText('cardTitle',{title:sightingTitle(photo.title)}),38,51,724);
    const scale=Math.min(724/image.naturalWidth,388/image.naturalHeight);
    const width=image.naturalWidth*scale, height=image.naturalHeight*scale;
    c.fillStyle='#d9c9a9'; c.fillRect(38,65,724,388);
    c.drawImage(image,(w-width)/2,65+(388-height)/2,width,height);
    c.fillStyle='#514a37'; c.font='16px system-ui, sans-serif';
    const coordinates=Number.isFinite(photo.x) && Number.isFinite(photo.z) ? VoyageLog.coordinates(photo.x,photo.z) : '';
    c.fillText([voyageWaterText(photo.water),coordinates,recordedShipName(photo),photo.clock].filter(Boolean).join('  ·  '),38,478,724);
    c.strokeStyle='#bda77e'; c.beginPath(); c.moveTo(38,491.5); c.lineTo(762,491.5); c.stroke();
    c.font='italic 19px Georgia, serif'; c.fillStyle='#383d31';
    const lines=[];
    for (const paragraph of message.split('\n')) {
      let line='';
      for (const ch of paragraph) {
        if (c.measureText(line+ch).width>724) {lines.push(line); line='';}
        line+=ch;
      }
      lines.push(line);
    }
    const visible=lines.slice(0,4);
    if (lines.length>4) visible[3]=visible[3].slice(0,-1)+'…';
    for (const [i,line] of visible.entries()) c.fillText(line,38,516+20*i,724);
  }
};

export { VoyageJournal };
