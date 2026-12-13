import {beat} from './lines.js';
import {Engine} from '@storylet-studio/runtime';
import compiledBundle from './storylets-bundle.json' with {type: 'json'};

export function createStorylets(data=compiledBundle) {
  const hand='scene';
  const flow=new Engine(data).openFlow('prologue');
  let card;
  let choices=[];

  return {
    next(index) {
      if (card && (!choices.length || index!==undefined)) {
        const outcome=choices.length ? choices[index] : '';
        if (outcome===undefined) throw new RangeError('Unknown Storylet outcome index');
        flow.play(card.gameId,outcome,hand);
        card=undefined;
      }

      card ??=flow.deal(hand)[0];
      if (!card) return null;

      const available=flow.outcomes(card.gameId,hand).filter(o=>o.available);
      choices=available.map(o=>o.gameId);
      return beat(card.gameId,card.title,card.fields,available.map(o=>({id:o.gameId,en:o.title})));
    }
  };
}
