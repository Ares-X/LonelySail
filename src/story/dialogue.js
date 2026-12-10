/* global STORY_CONTENT */
import { byId } from '../ui/dom.js';
import { StoryEvents } from './events.js';
import { StoryPlaces } from './places.js';

// The story dialogue: who speaks (a pixel portrait and a name), one line at a time, then the
// answers. It does not pause the voyage. Mouse, touch and keys all work: the buttons take
// clicks and taps, Enter or Space presses the focused one, 1–9 pick an answer, Esc skips to the
// answers or the end. Skipping is safe: the facts of what was skipped are already in the ledger.
//
// People are written in content (world.json `people`): where they can be found and their
// portrait. A talk button for each one appears while the boat is there.
const people=STORY_CONTENT.people;

export const StoryDialogue={
  lines:[], index:0, choices:[], speaker:null, answer:null, finish:null,
  init() {
    this.panel=byId('story-dialogue');
    byId('story-next').onclick=()=>this.next();
    byId('story-skip').onclick=()=>this.skip();
    addEventListener('keydown',event=>this.key(event),true);
    StoryPlaces.watch(()=>this.showPeople());
  },
  showPeople() {
    const here=StoryPlaces.here(), box=byId('story-people');
    box.replaceChildren(...Object.entries(people).filter(([,person])=>person.at.some(id=>here.has(id))).map(([id,person])=>{
      const button=document.createElement('button');
      const label=document.createElement('span');
      button.type='button'; button.className='hud-button'; button.dataset.person=id;
      label.className='tool-label'; label.textContent='交谈 · '+person.name; button.append(label);
      button.onclick=()=>StoryEvents.emit('talk',id);
      return button;
    }));
  },
  // A stretch of the passage: its lines, then its answers. `answer(i)` continues the passage;
  // `finish()` ends it.
  show(lines,choices,{answer,finish}) {
    this.lines=lines.filter(line=>line.text || line.commands.length);
    this.choices=choices; this.answer=answer; this.finish=finish; this.index=-1;
    if (!this.open) { this.speaker=null; this.panel.showPopover(); }
    this.next();
  },
  next() {
    while (++this.index<this.lines.length) {
      const {text,commands}=this.lines[this.index];
      for (const {name,args} of commands) if (name==='speaker') this.speaker=args[0]==='-' ? null : args[0];
      if (text) { this.say(text); return; }
    }
    if (this.choices.length) this.offer();
    else this.close();
  },
  skip() {
    // The speaker of the last line skipped over is still the one being answered.
    for (const {commands} of this.lines.slice(this.index+1))
      for (const {name,args} of commands) if (name==='speaker') this.speaker=args[0]==='-' ? null : args[0];
    const last=this.lines.findLast(line=>line.text);
    if (last && this.index<this.lines.length-1) this.say(last.text);
    this.index=this.lines.length;
    if (this.choices.length) this.offer();
    else this.close();
  },
  say(text) {
    const person=people[this.speaker], portrait=byId('story-portrait');
    byId('story-speaker').textContent=person?.name || '';
    portrait.hidden=!person?.portrait;
    if (person?.portrait) { portrait.src=person.portrait; portrait.alt=person.name; }
    byId('story-line').textContent=text;
    byId('story-choices').replaceChildren();
    byId('story-next').hidden=false; byId('story-skip').hidden=false;
    byId('story-next').focus({preventScroll:true});
  },
  offer() {
    byId('story-next').hidden=true; byId('story-skip').hidden=true;
    const buttons=this.choices.map((choice,i)=>{
      const button=document.createElement('button'), key=document.createElement('kbd');
      button.type='button'; button.dataset.choice=i; key.textContent=i+1;
      button.append(key,choice);
      button.onclick=()=>this.choose(i);
      return button;
    });
    byId('story-choices').replaceChildren(...buttons);
    buttons[0].focus({preventScroll:true});
  },
  choose(i) {
    byId('story-choices').replaceChildren(); byId('story-line').textContent='';
    this.answer(i);
  },
  get open() { return this.panel.matches(':popover-open'); },
  close() {
    this.panel.hidePopover();
    this.finish();
  },
  key(event) {
    if (!this.open || event.ctrlKey || event.metaKey || event.altKey) return;
    const answering=!byId('story-choices').childElementCount ? -1 : Number(event.key)-1;
    // The voyage takes Enter and Space for itself; inside the dialogue they press the focused button.
    if ((event.key==='Enter' || event.key===' ') && this.panel.contains(document.activeElement)) document.activeElement.click();
    else if (event.key==='Escape' && answering<0) this.skip();
    else if (answering>=0 && answering<this.choices.length) this.choose(answering);
    else return;
    event.preventDefault(); event.stopImmediatePropagation();
  }
};
