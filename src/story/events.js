// The events game modules report to story content, each with the one thing content can match
// on. Content subscribes; only the module that owns the behaviour emits. Add an event only
// when content that is being written needs it.
export const storyEvents={
  arrive:'place',     // the boat comes within a story place (content/story/world.json)
  leave:'place',      // and sails back out of it
  moor:'harbour',     // the boat enters a harbour's berth
  talk:'person',      // the captain speaks to someone
  refit:'part',       // a shipyard job is paid for on the active hull
  mailbag:'line',     // two mailbags change hands alongside the mail packet
  catch:'species',    // a fish is landed or secured alongside
  salvage:'item',     // a lost item is hooked aboard
  camp:'site',        // the captain goes ashore at a camp
  fishmarket:'harbour'// the harbour fish market is opened
};

// Story content listens only in a story or hardcore voyage; free sailing and practice keep no story.
const listeners=[];

export const StoryEvents={
  listen(listener) { listeners.push(listener); },
  emit(type,subject) {
    for (const listener of listeners) listener(type,subject);
  }
};
