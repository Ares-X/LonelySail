import {Story} from 'inkjs';
import compiled from './compiled.json' with {type:'json'};
import {tagged} from './lines.js';

export function createInk(data=compiled) {
  const ink=new Story(data);
  return {next(index) {
    if (index!==undefined) ink.ChooseChoiceIndex(index);
    return tagged({text:ink.Continue().trim(),tags:ink.currentTags},ink.currentChoices);
  }};
}
