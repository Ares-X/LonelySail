// The events game modules report to story content. Content subscribes; only the module that
// owns the behaviour emits. Each names what content may narrow it to (a place, harbour, person or
// fish species, checked at build time against the registered ids); null means content takes every
// one. Add an event, or a subject, only when content that is being written needs it.
export const storyEvents={
  arrive:'place',     // the boat comes within a story place (content/story/world.json)
  leave:'place',      // and sails back out of it
  prologue_berthed:null, // confirmed arrival in the formal rain prologue
  moor:'harbour',     // the boat enters a harbour's berth
  talk:'person',      // the captain talks to someone who is there (world.json `people`)
  refit:null,       // a shipyard job is paid for on the active hull
  mailbag:null,     // two mailbags change hands alongside the mail packet
  catch:'species',    // a fish is landed or secured alongside
  salvage:null,     // a lost item is hooked aboard
  camp:null,        // the captain goes ashore at a camp
  fishmarket:'harbour'// the harbour fish market is opened
};

// Story content listens only in a story or hardcore voyage; free sailing and practice keep no story.
const listeners=[];

export const StoryEvents={
  prologueBerthed() { StoryEvents.emit('prologue_berthed'); },
  listen(listener) { listeners.push(listener); },
  emit(type,subject) {
    for (const listener of listeners) listener(type,subject);
  }
};
