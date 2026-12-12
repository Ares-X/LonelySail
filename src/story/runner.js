/* global STORY_CONTENT */
import { Story } from 'inkjs';
import { Ledger } from '../storage/ledger.js';
import { voyageSlot } from '../storage/keys.js';
import { Weather } from '../world/weather.js';
import { Boat } from '../vessels/boat-state.js';
import { storyRecord } from './facts.js';
import { StoryEvents } from './events.js';
import { StoryDialogue } from './dialogue.js';
import { StoryCutscene } from './cutscene.js';
import { readTag } from './commands.js';
import { toast } from '../ui/dom.js';
import { Treasury } from '../harbour/treasury.js';

// Runs story content (content/story/*.ink, compiled at build time). An event picks at most
// one passage from the trigger table: those subscribed to it whose condition holds, the
// highest priority first. A passage runs from its knot with the captain's facts read live
// from the ledger and is thrown away when it ends; no Ink state is saved, so rewriting a
// script never needs a save migration.
//
// Each stretch up to the next choice is gathered first. Its facts, claims and rewards are
// committed in one ledger transaction before anything is shown, so skipping or reloading
// never loses a fact, and a reward pays only the first time its fact is learned.
const {triggers, facts}=STORY_CONTENT;

function weatherWord(w=Weather.cur) {
  if (w.storm>.5) return 'storm';
  if (w.rain>.4) return 'rain';
  if (w.fogA>.5) return 'fog';
  return 'clear';
}

export const StoryRunner={
  ink:null, run:null, queue:[], waking:false, awaited:null,
  // Diagnostic builds can open one passage from the address (src/story/preview.js): it reads
  // only the facts given there and saves nothing.
  preview:null,
  previewPassage(knot,facts) { this.preview={knot,facts:new Set(facts)}; },
  init() {
    if (voyageSlot!=='story' && voyageSlot!=='hardcore') return;
    const ink=this.ink=new Story(STORY_CONTENT.ink);
    const known=id=>(this.preview ? this.preview.facts.has(id) : !!Ledger.state.story.facts[id]) || !!this.run?.learned.has(id);
    ink.BindExternalFunction('knows',known,true);
    ink.BindExternalFunction('heard',id=>(!this.preview && !!Ledger.state.story.claims[id]) || !!this.run?.heard.has(id),true);
    ink.BindExternalFunction('learn',id=>{this.run.learned.add(id);},false);
    ink.BindExternalFunction('hear',id=>{this.run.heard.add(id);},false);
    ink.BindExternalFunction('hour',()=>Math.floor(Weather.hour),true);
    ink.BindExternalFunction('weather',()=>weatherWord(),true);
    ink.BindExternalFunction('ship',()=>Boat.ship.id,true);
    StoryEvents.listen((type,subject)=>this.hear(type,subject));
    StoryDialogue.init(id=>Ledger.loaded && Boolean(this.pick('talk',id)));
    if (this.preview) this.start(this.preview.knot);
  },
  // Events that arrive while a passage runs wait their turn, in order.
  hear(type,subject) {
    const awaited=this.awaited;
    if (awaited && awaited.type===type && (awaited.subject==='-' || awaited.subject===subject)) {
      this.awaited=null; awaited.resume(); return;
    }
    if (!this.idle) { this.queue.push([type,subject]); return; }
    return this.wake(type,subject);
  },
  async wake(type,subject) {
    this.waking=true;
    await Ledger.ready;
    this.waking=false;
    const knot=this.pick(type,subject);
    if (knot) await this.start(knot);
    else this.end();
  },
  get idle() { return !this.run && !this.waking && !this.queue.length; },
  pick(type,subject) {
    let best=null;
    for (const t of triggers) {
      if (t.on!==type || (t.subject!==undefined && t.subject!==subject)) continue;
      if (best && t.priority<=best.priority) continue;
      if (t.when && !this.ink.EvaluateFunction(t.when)) continue;
      best=t;
    }
    return best?.knot;
  },
  start(knot) {
    this.ink.ResetState();
    this.ink.ChoosePathString(knot);
    this.run={knot,learned:new Set(),heard:new Set()};
    return this.advance();
  },
  async advance() {
    const run=this.run, lines=[], rewards=[];
    run.learned.clear(); run.heard.clear();
    const finished=[];
    while (this.ink.canContinue) {
      const text=this.ink.Continue().trim(), commands=[];
      for (const tag of this.ink.currentTags) {
        const command=readTag(tag);
        if (!command) continue;
        if (command.name==='reward') rewards.push(command);
        else if (command.name==='finish') finished.push(command.args[0]);
        else commands.push(command);
      }
      lines.push({text,commands});
    }
    await this.commit(run,rewards);
    this.present(lines,this.ink.currentChoices.map(choice=>choice.text),finished);
  },
  // A stretch with nothing to read (a hidden event that only records facts) shows nothing.
  present(lines,choices,finished) {
    if (!choices.length && !lines.some(line=>line.text)) { this.end(); return; }
    StoryDialogue.show(lines,choices,{answer:index=>this.choose(index),finish:()=>this.finish(finished),
      wait:(type,subject,resume)=>{ this.awaited={type,subject,resume}; }});
  },
  commit(run,rewards) {
    if (this.preview || !run.learned.size && !run.heard.size && !rewards.length) return;
    const source='ink:'+run.knot;
    return Ledger.change(draft=>{
      for (const {args:[,amount,fact]} of rewards) {
        if (storyRecord.learn(draft.story,fact,source)) Treasury.post(draft,Number(amount),'剧情 · '+facts[fact]);
      }
      for (const id of run.learned) storyRecord.learn(draft.story,id,source);
      for (const id of run.heard) storyRecord.hear(draft.story,id,source);
    });
  },
  choose(index) {
    this.ink.ChooseChoiceIndex(index);
    return this.advance();
  },
  async finish(finished) {
    const {knot}=this.run;
    if (finished.length && !this.preview) {
      StoryCutscene.restore();
      try {
        await Ledger.change(draft=>{
          for (const fact of finished) storyRecord.learn(draft.story,fact,'ink:'+knot);
        });
      } catch (error) { toast('剧情未存档 · '+error.message); }
    }
    this.end();
  },
  end() {
    this.run=null; this.awaited=null; this.preview=null;
    StoryCutscene.restore();
    const next=this.queue.shift();
    if (next) this.wake(...next);
  }
};
