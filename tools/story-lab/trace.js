import assert from 'node:assert/strict';

// Exhaust the one fork in this prologue. Reject a dead end, a loop or an orphan translation.
export function trace(create,zh) {
  const cues={},paths=[],edges=new Map();
  function register(id,cue) {
    assert.ok(id && Number.isInteger(cue.act),'Missing ID or act at '+id);
    if(cue.en || cue.speaker) {
      assert.ok(cue.en && zh[id]?.trim(),'Missing translation or text at '+id);
      cue={...cue,zh:zh[id]};
    }
    if (cues[id]) assert.deepEqual(cue,cues[id],id);
    cues[id]=cue;
  }
  let count=1,options;
  for(let branch=0;branch<count;branch++) {
    const vm=create(),path=[];
    let previous;
    while (previous?.id!=='end') {
      const node=vm.next(previous?.choices?branch:undefined);
      assert.ok(node,'Dead end after '+previous?.id);
      const {id,cue,choices,labels}=node;
      assert.ok(!path.includes(id),'Repeated cue '+id);
      path.push(id);
      register(id,cue);
      if (choices) {
        assert.equal(new Set(choices).size,choices.length);
        count=choices.length;
        options=choices;
        choices.forEach((key,i)=>register(key,{act:cue.act,speaker:'player',en:labels[i]}));
      }
      if (previous) {
        const via=previous.choices?.[branch];
        edges.get(previous.id).add(via?via+' → '+id:id);
      }
      if (!edges.has(id)) edges.set(id,new Set());
      previous=node;
    }
    paths.push(path);
  }
  for (const id in zh) assert.ok(cues[id]?.en,'Unused translation '+id);
  return {cues,paths,edges,options};
}
