/* global STORY_CONTENT */
import { Story } from 'inkjs';
import { fishingSpecies } from '../fishing/species.js';
import { UI, ShoreSalvage } from '../voyage/aboard.js';
import { distanceText } from '../navigation/chart.js';
import { Naturalist } from './naturalist.js';
import { VoyageLog } from './voyage-log.js';
import { Ledger } from '../storage/ledger.js';
import { PortOffice } from '../harbour/port-office.js';

const VoyageJournal = {
  search:'', selected:null, photo:null, drafts:new Map(), postcardDraft:null,
  daily:false, day:null,
  note(key,label,saved,find) {
    const note=document.createElement('textarea');
    note.id='voyage-note-'+key; note.rows=3; note.maxLength=VoyageLog.noteLimit;
    note.value=this.drafts.get(key) ?? saved; note.placeholder='留一句话';
    note.oninput=()=>this.drafts.set(key,note.value);
    note.setAttribute('aria-label','为'+label+'写笔记');
    const save=document.createElement('button');
    save.type='button'; save.className='nature-action'; save.textContent='保存笔记';
    save.onclick=async()=>{
      save.disabled=true;
      const text=note.value;
      try {
        await Ledger.change(draft=>{
          const row=find(draft.logbook);
          if (!row) throw Error('这次航程已滚出日志。');
          row.note=text.trim();
        });
        if (this.drafts.get(key)===text) this.drafts.delete(key);
        PortOffice.status.textContent='笔记已保存。';
      } catch (err) { PortOffice.status.textContent=err.message; }
      finally {save.disabled=false;}
    };
    return [note,save];
  },
  renderDays(root) {
    const pages=Ledger.state.logbook.days || [];
    if (!pages.length) {
      const empty=document.createElement('p');
      empty.textContent='船钟过了午夜，这一日的见闻便记在这里。';
      root.append(empty);
      return;
    }
    const history=document.createElement('div');
    history.className='voyage-log-history';
    root.append(history);
    const ink=new Story(STORY_CONTENT.daily);
    const read=(name,...args)=>ink.EvaluateFunction(name,args,true).output.trim();
    const names=(ids,name)=>ids.map(name).filter(Boolean).join('、');
    const selected=this.day ?? pages.length-1;
    for (let end=pages.length-1;end>=0;) {
      let start=end;
      while (start>0 && !pages[start].sailed && !pages[start-1].sailed) start--;
      const details=document.createElement('details'), summary=document.createElement('summary');
      details.name='daily-log';
      const page=pages[end], place=page.route.at(-1);
      const stayedHere=!page.sailed && pages.slice(start,end+1).every(day=>day.route.every(stop=>stop===place));
      summary.textContent=(start===end?'第'+(end+1)+'日':'第'+(start+1)+'至'+(end+1)+'日')+' · '+
        (page.sailed ? (page.route.length===1 ? place : page.route[0]+' — '+place) : read('stayed',stayedHere ? place : ''));
      details.append(summary);
      const first=start, last=end;
      const show=index=>{
        const day=pages[index], route=day.route;
        details.replaceChildren(summary);
        if (first!==last) {
          const pick=document.createElement('select');
          pick.id='journal-day';
          pick.setAttribute('aria-label','选择写笔记的日子');
          for (let i=first;i<=last;i++) pick.add(new Option('第'+(i+1)+'日'+(pages[i].note?' · 有笔记':''),i,false,i===index));
          pick.onchange=()=>{this.day=Number(pick.value); show(this.day);};
          details.append(pick);
        }
        const text=document.createElement('p');
        const travel=day.sailed ? read('sailed',route[0],route.slice(1,-1).join('、'),route.at(-1),
          day.courses.join('、'),distanceText(day.distance,2),day.weather.join('、')) : '';
        text.textContent=travel+read('encounters',
          names(day.fish,id=>fishingSpecies.find(f=>f.id===id)?.name),
          names(day.salvage,id=>ShoreSalvage.finds.find(f=>f.kind===id)?.name),
          names(day.people,id=>STORY_CONTENT.people[id]?.name),
          names(day.facts,id=>STORY_CONTENT.facts[id]));
        if (text.textContent) details.append(text);
        details.append(...this.note('day-'+(index+1),'第'+(index+1)+'日',day.note,book=>book.days[index]));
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
    title.textContent=this.daily?'旧日志 · 后半本':'航海日志';
    const switchBook=document.createElement('button');
    switchBook.type='button'; switchBook.className='nature-action';
    switchBook.textContent=this.daily?'航程记录':'旧日志 · 后半本';
    switchBook.onclick=()=>{this.daily=!this.daily; this.day=null; this.render(root);};
    const album=document.createElement('button');
    album.type='button'; album.className='nature-action';
    album.textContent='航海图册'; album.onclick=()=>PortOffice.visit('journal');
    const head=document.createElement('div');
    head.className='nature-head'; head.append(title,switchBook,album);
    if (this.daily) {
      root.replaceChildren(head);
      this.renderDays(root);
      return;
    }
    const search=document.createElement('input');
    search.id='voyage-log-search'; search.type='search'; search.placeholder='查找船名、海域或笔记';
    search.setAttribute('aria-label','查找航海日志'); search.value=this.search;
    const history=document.createElement('div');
    history.className='voyage-log-history';
    const eventTitle=e=>e.id.startsWith('photo:') ? e.label.replace(/^拍下/,'记下') : e.label;
    const draw=()=>{
      const needle=search.value.trim().toLocaleLowerCase();
      const match=Ledger.state.logbook.voyages.filter(v=>!needle ||
        [v.ship,v.note,...v.events.map(e=>e.water+' '+eventTitle(e))].some(text=>text.toLocaleLowerCase().includes(needle)));
      history.replaceChildren();
      for (const v of match) {
        const details=document.createElement('details');
        const summary=document.createElement('summary');
        const time=new Date(v.started).toLocaleDateString('zh-CN');
        summary.textContent=time+' · '+v.ship+' · '+distanceText(v.distance,2);
        details.open=this.selected ? v.id===this.selected : v===match[0];
        summary.onclick=()=>{this.selected=details.open ? null : v.id;};
        const timeline=document.createElement('ol');
        for (const e of v.events) {
          const item=document.createElement('li');
          const stamp=document.createElement('time');
          stamp.textContent=e.clock;
          const label=document.createElement('span');
          const title=eventTitle(e);
          label.textContent=title+' · '+e.water;
          const map=document.createElement('button');
          map.type='button'; map.className='nature-action';
          map.textContent='在海图标记';
          map.onclick=()=>UI.locateOnChart({id:'log-'+e.id,kind:'sounding',name:title,x:e.x,z:e.z,R:8,radius:25,
            description:e.water+' · '+VoyageLog.coordinates(e.x,e.z)});
          item.append(stamp,label,map); timeline.append(item);
        }
        details.append(summary,timeline,...this.note(v.id,time+'的航程',v.note,book=>book.voyages.find(x=>x.id===v.id)));
        history.append(details);
      }
      if (!match.length) {
        const empty=document.createElement('p');
        empty.textContent=needle ? '没有匹配的航程。' : '启航后，沿途的航迹与见闻会记在这里。';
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
    const title=document.createElement('h3'); title.textContent='海上明信片';
    const back=document.createElement('button');
    back.type='button'; back.className='nature-action'; back.textContent='返回图册';
    back.onclick=()=>PortOffice.visit('journal');
    head.append(title,back);
    const preview=document.createElement('canvas');
    preview.id='postcard-preview'; preview.width=800; preview.height=610;
    preview.setAttribute('aria-label','明信片预览');
    const message=document.createElement('textarea');
    message.id='postcard-message'; message.maxLength=96; message.rows=2;
    message.value=draft.text;
    message.addEventListener('input',()=>{draft.text=message.value;});
    message.placeholder='写一句想留在明信片上的话';
    message.setAttribute('aria-label','明信片留言');
    const download=document.createElement('button');
    download.type='button'; download.id='postcard-download'; download.className='nature-action';
    download.textContent='下载 PNG'; download.disabled=true;
    root.replaceChildren(head,preview,message,download);
    try {
      const source=await Naturalist.readImage(photo);
      if (!source) throw Error('图册原图未能读取。');
      const image=new Image(); image.src=source;
      await image.decode();
      if (!preview.isConnected) return;
      const draw=()=>this.drawCard(preview,image,photo,message.value);
      message.oninput=draw; draw();
      download.disabled=false;
      download.onclick=()=>preview.toBlob(blob=>{
        if (!blob) {PortOffice.status.textContent='明信片未能生成。'; return;}
        const href=URL.createObjectURL(blob);
        const link=document.createElement('a');
        link.href=href; link.download='孤帆-海上明信片.png'; link.click();
        setTimeout(()=>URL.revokeObjectURL(href),5000);
      },'image/png');
    } catch {
      if (preview.isConnected) PortOffice.status.textContent='图册原图未能读取。';
    }
  },
  drawCard(preview,image,photo,message) {
    const c=preview.getContext('2d'), w=preview.width;
    c.fillStyle='#f4ead3'; c.fillRect(0,0,w,preview.height);
    c.strokeStyle='#9a8155'; c.strokeRect(19.5,19.5,w-39,preview.height-39);
    c.fillStyle='#263b35'; c.font='600 23px Georgia, serif';
    c.fillText('孤帆 · '+photo.title,38,51,724);
    const scale=Math.min(724/image.naturalWidth,388/image.naturalHeight);
    const width=image.naturalWidth*scale, height=image.naturalHeight*scale;
    c.fillStyle='#d9c9a9'; c.fillRect(38,65,724,388);
    c.drawImage(image,(w-width)/2,65+(388-height)/2,width,height);
    c.fillStyle='#514a37'; c.font='16px system-ui, sans-serif';
    const coordinates=Number.isFinite(photo.x) && Number.isFinite(photo.z) ? VoyageLog.coordinates(photo.x,photo.z) : '';
    c.fillText([photo.water,coordinates,photo.ship,photo.clock].filter(Boolean).join('  ·  '),38,478,724);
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
