// Stable author IDs survive translation and line insertion. Ignore auto-numbered Yarn tags.
function fields(tags) {
  const result={};
  for (const tag of tags) {
    const split=tag.indexOf('_');
    if (split>0) result[tag.slice(0,split)]=tag.slice(split+1);
  }
  return result;
}

export function tagged(line,options) {
  const {id,...cue}=fields(line.tags);
  if (line.speaker && line.speaker!=='text') cue.speaker=line.speaker;
  return beat(id||line.text,line.text,cue,options.map(o=>({id:fields(o.tags).id,en:o.text})));
}

export function beat(id,text,metadata,options) {
  const cue={...metadata,act:Number(metadata.act)};
  if (cue.ms) cue.ms=Number(cue.ms);
  if (text!==id) cue.en=text;
  if (!options.length) return {id,cue};
  return {id,cue,choices:options.map(o=>o.id),labels:options.map(o=>o.en)};
}
