import { M4, clamp } from '../core/math.js';
import { Boat } from '../vessels/boat-state.js';
import { PassagePilot } from '../voyage/aboard.js';
import { Activity } from '../voyage/activity.js';
import { Cam } from '../voyage/camera.js';

const leaving=6;
/** Who is seen at the player's own helm. */
export const HelmWatch={
  ship:null, shown:1,
  /** The player is looking out of the skipper's eyes, from the deck or from below, or he is in the sea. */
  get away() { return Activity.survival!=='aboard' || Cam.aboard; },
  update(dt) {
    // Intentional, and told to nobody: the Evernight needs no hand on her wheel. While she follows a mark by herself (PassagePilot)
    // the old skipper is not there, and he is back when the player takes the helm. No other ship does this.
    const manned=+!(Boat.ship.id==='black-pearl' && PassagePilot.target);
    if(this.ship!==Boat.ship){ this.ship=Boat.ship; this.shown=manned; return; }
    if(this.shown===manned) return;
    // Nobody sees him go: he changes while the helm is out of the picture, or else thins away over some seconds.
    this.shown=this.watched ? clamp(this.shown+Math.sign(manned-this.shown)*dt/leaving,0,1) : manned;
  },
  get watched() {
    const feet=this.helm, vp=Cam.vp;
    if(this.away || !feet || !vp) return false;
    const [x,y,z]=M4.xform(Boat.model,[feet[0],feet[1]+1,feet[2]]), w=vp[3]*x+vp[7]*y+vp[11]*z+vp[15];
    return w>0 && Math.abs(vp[0]*x+vp[4]*y+vp[8]*z+vp[12])<1.15*w+2 && Math.abs(vp[1]*x+vp[5]*y+vp[9]*z+vp[13])<1.15*w+2;
  }
};
