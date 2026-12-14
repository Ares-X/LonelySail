/* global STORY_CONTENT */
import { byId, settle } from '../ui/dom.js';
import { StoryEvents } from './events.js';
import { StoryPlaces } from './places.js';
import { StoryCutscene } from './cutscene.js';
import { openHut, portraitActor } from './film/film.js';
import { storyWords } from './commands.js';

// The story dialogue: who speaks (a pixel portrait and a name), one line at a time, then the
// answers. It does not pause the voyage. Mouse, touch and keys all work: the buttons take
// clicks and taps, Enter or Space presses the focused one, 1–9 pick an answer, Esc skips to the
// answers or the end. Skipping is safe: the facts of what was skipped are already in the ledger.
//
// People are written in content (world.json `people`): where they can be found and their
// portrait. A talk button for each one appears while the boat is there.
const {people,pictures,subtitles}=STORY_CONTENT;

export const StoryDialogue={
  lines:[], index:0, choices:[], speaker:null, picture:null, answer:null, finish:null, wait:null,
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
  // `wait(event,subject,resume)` holds the passage until that event happens.
  show(lines,choices,handlers) {
    // A passage told from inside a panel (the harbour office's fish market) waits until the
    // panel is closed: the panel holds the keys and leaves everything else inert.
    const panel=document.querySelector('dialog:modal');
    if (panel) { panel.addEventListener('close',()=>this.show(lines,choices,handlers),{once:true}); return; }
    const {answer,finish,wait}=handlers;
    this.lines=lines.filter(line=>line.text || line.commands.length);
    this.choices=choices; this.answer=answer; this.finish=finish; this.wait=wait; this.index=-1;
    if (!this.open) { this.speaker=this.picture=null; this.panel.showPopover(); }
    this.next();
  },
  setSpeaker([id,expression='calm']) {
    this.speaker=id==='-' ? null : id;
    this.frame=storyWords.expression.indexOf(expression);
  },
  reduced() {
    return document.documentElement.dataset.motion==='calm' || matchMedia('(prefers-reduced-motion:reduce)').matches;
  },
  act(name) {
    const canvas=byId('story-action');
    if (!this.scene) {
      this.inHut=true;
      this.panel.classList.add('story-film');
      canvas.hidden=false;
      const reduced=this.reduced();
      this.scene=openHut(canvas,{reduced,sound:cue=>StoryCutscene.stage('sound',[cue])});
      StoryCutscene.hutAudio();
    }
    canvas.dataset.action=name;
    this.scene.act(name);
  },
  leaveScene() {
    if (!this.scene) return;
    this.scene.close();
    this.scene=null;
    StoryCutscene.leaveHut();
    const canvas=byId('story-action');
    canvas.hidden=true;
    delete canvas.dataset.action;
    this.panel.classList.remove('story-film');
  },
  next() {
    if (this.scene) StoryCutscene.hutAudio();
    while (++this.index<this.lines.length) {
      const {text,commands}=this.lines[this.index];
      let waiting=null;
      for (const {name,args} of commands) {
        if (name==='speaker') this.setSpeaker(args);
        else if (name==='action') this.act(args[0]);
        else if (name==='picture') this.picture=args[0]==='-' ? null : args[0];
        else if (name==='wait') waiting=args;
        else StoryCutscene.stage(name,args);
      }
      if (waiting) {
        // The sea is the scene until it happens: the dialogue steps aside and comes back with the line.
        this.panel.hidePopover();
        this.wait(waiting[0],waiting[1],()=>{
          this.panel.showPopover();
          if (text) this.say(text); else this.next();
        });
        return;
      }
      if (text) { this.say(text); return; }
    }
    if (this.choices.length) this.offer();
    else this.close();
  },
  // Esc: straight to the passage's last line and its answers; pressed on the last line, it closes.
  skip() {
    this.leaveScene();
    StoryCutscene.stopFoley();
    // The speaker of the last line skipped over is still the one being answered.
    const last=this.lines.findLastIndex(line=>line.text), from=this.index;
    for (const {commands} of this.lines.slice(from+1,last+1))
      for (const {name,args} of commands) if (name==='speaker') this.setSpeaker(args);
    if (last>from) this.say(this.lines[last].text);
    this.index=this.lines.length-1;
    if (this.choices.length) this.offer();
    else if (last<=from) this.close();
  },
  say(text) {
    const person=people[this.speaker], portrait=byId('story-portrait'), picture=byId('story-picture');
    picture.hidden=!this.picture;
    if (this.picture) picture.src=pictures[this.picture];
    byId('story-speaker').textContent=person?.name || '';
    const frame=portrait.parentElement;
    this.stopPortrait?.();
    const actor=byId('story-actor');
    frame.hidden=this.inHut || !(person?.portrait || person?.actor);
    frame.classList.toggle('story-actor',!!person?.actor);
    portrait.hidden=!person?.portrait;
    actor.hidden=!person?.actor;
    if (!frame.hidden && person.actor) {
      actor.setAttribute('aria-label',person.name);
      this.stopPortrait=portraitActor(actor,this.frame,this.reduced());
    } else if (!frame.hidden) {
      if (portrait.src!==person.portrait) portrait.src=person.portrait;
      portrait.alt=person.name;
    }
    byId('story-line').textContent=text;
    byId('story-zh').textContent=this.inHut ? (subtitles[text] || '') : '';
    settle(byId('story-line'));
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
      if (this.inHut) {
        const zh=document.createElement('span');
        zh.lang='zh-Hans'; zh.textContent=subtitles[choice];
        button.append(zh);
      }
      button.onclick=()=>this.choose(i);
      return button;
    });
    byId('story-choices').replaceChildren(...buttons);
    settle(byId('story-choices'));
    buttons[0].focus({preventScroll:true});
  },
  choose(i) {
    byId('story-choices').replaceChildren(); byId('story-line').textContent='';
    byId('story-zh').textContent='';
    this.answer(i);
  },
  get open() { return this.panel.matches(':popover-open'); },
  get waiting() { return !this.open && !!this.wait && this.index<this.lines.length; },
  close() {
    this.stopPortrait?.();
    this.leaveScene();
    this.inHut=false;
    byId('story-zh').textContent='';
    if (this.open) this.panel.hidePopover();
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
