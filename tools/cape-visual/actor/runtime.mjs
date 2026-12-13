import {createHutBrothSession} from './Hut-Broth.mjs';
import {createAmosHalfroomStage} from './Hut-Cape-Stage-R2.mjs';
import {originalClip,sampleRate} from './bowl-sound.mjs';

// Only create the actor after the approved atlas has decoded, and only mount
// the session on the screen's actual Canvas after an accepted door transfer.
export function createCapeAmos(qa,makeCanvas,atlas,layout){
  const stage=createAmosHalfroomStage(makeCanvas,atlas,(snapshot,frame)=>{
    if(!snapshot.active||snapshot.zone!=='room')return null;
    return {feet:{x:snapshot.room.u,y:snapshot.player.y-layout.y,z:snapshot.room.v},
      openness:snapshot.door.openness,rain:qa.Weather.cur.rain,timeS:frame.roomTime,reducedMotion:frame.reduced};
  },{texture:false});
  let session=null,owned=null,clip=null,device=null,buffer=null,roomTime=null,entries=0;
  const cues=[];
  const audio={playFoley(cue){
    if(cue.id!=='bowlSet')return;
    const snd=qa.Snd,ctx=snd.ctx;
    const ready=snd.ready&&ctx?.state==='running';
    if(cues.length===8)cues.shift();
    cues.push({id:cue.id,at:cue.at,actor:cue.actor,scheduled:!!ready});
    if(!ready)return;
    if(device!==ctx||!buffer){
      clip??=originalClip('bowlSet');
      device=ctx;buffer=ctx.createBuffer(1,clip.length,sampleRate);
      buffer.copyToChannel(clip,0);
    }
    const voice=ctx.createBufferSource(), gain=ctx.createGain();
    let active=true;
    voice.buffer=buffer;gain.gain.value=.38;
    voice.connect(gain);gain.connect(snd.amb);
    voice.onended=()=>{active=false;voice.disconnect();gain.disconnect();};
    voice.start();
    return ()=>{if(active)voice.stop();};
  }};
  function leave(){session?.leave();session=owned=null;roomTime=null;}
  return {
    leave,
    presented(input){
      if(input.scene!=='room'){leave();return false;}
      if(!session||owned!==input.overlayCanvas){
        leave();owned=input.overlayCanvas;
        session=createHutBrothSession({overlayCanvas:owned,stage,audio});
      }
      const wanted=input.transfer?.portal==='door'&&roomTime===null;
      const pose=session.presented(input);
      if(!pose)return false;
      if(wanted)entries++;
      roomTime=pose.roomTime;
      return !!pose;
    },
    read:()=>({actor:'amos-pell',roomTime,entries,point:stage.point,cues:cues.slice()}),
  };
}
