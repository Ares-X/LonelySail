export {openHut,portraitActor,drawPortrait} from './film/film.js';
export {express} from './film/expression.js';
export {direct} from './director.js';
import {makeRenderer} from './film/film.js';
import {direct} from './director.js';
// The host supplies a 16:9 canvas and its audio or story clock, in seconds.
export function lamplight(canvas){
 const paint=makeRenderer(canvas,null,true);
 return seconds=>{
   const t=Math.max(0,Math.min(10,seconds));
   paint(direct(t),t);
 };
}

export {renderHead} from './turn.js';
