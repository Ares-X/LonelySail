import {direct} from './director.js';
import {sculpt} from './film/sculpt.js';
import {lightAt} from './film/light.js';
import {express} from './film/expression.js';

// Head-space study for preproduction. The caller owns the square canvas.
export function renderHead(canvas,degrees,opts={}){
 let s=direct(4);
 if(opts.mood)s=express(s,opts.mood);
 s.pitch=opts.pitch??0;s.tilt=opts.roll??0;s.clay=!!opts.clay;
 s.modelYaw=Math.PI/180*degrees;
 s.light=lightAt(4);s.blink=opts.blink??s.blink;
 const p=canvas.getContext('2d');
 p.save();p.resetTransform();p.clearRect(0,0,canvas.width,canvas.height);
 p.translate(canvas.width*.5,canvas.height*.49);p.scale(canvas.width/151,canvas.height/151);
 sculpt(p,0,0,s);p.restore();
}
