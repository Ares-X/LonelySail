import {Story} from 'inkjs';
import compiled from './compiled.json' with {type:'json'};

export function createInk(data=compiled) {
  const ink=new Story(data);
  return {next(index) {
    if (index!==undefined) ink.ChooseChoiceIndex(index);
    const id=ink.Continue().trim();
    const choices=ink.currentChoices.map(c=>c.text);
    return choices.length ? {id,choices} : {id};
  }};
}
