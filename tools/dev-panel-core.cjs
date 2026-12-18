'use strict';

// Contract for a separately enabled internal build; importing this file alone
// does not authorize a player, mount UI or enable gameplay writes.
const DEV_ARTIFACT='LonelySail developer panel runtime v1';
const modes=new Set(['story','free','hardcore']);

function createDevPanelCore({developerBuild=false, mode, practice=false, manualFrames=false, readSnapshot}={}){
  const authorized=developerBuild===true;
  let open=false;
  const canOpen=()=>authorized && modes.has(mode) && !practice && !manualFrames && typeof readSnapshot==='function';
  const getState=()=>{
    if(!open || !canOpen())return null;
    const read=readSnapshot();
    if(!read || typeof read!=='object')return null;
    const finite=v=>Number.isFinite(v)?v:null;
    return Object.freeze({mode,hour:finite(read.hour),windMps:finite(read.windMps),
      windFrom:finite(read.windFrom),speedMps:finite(read.speedMps),clockPaused:read.clockPaused===true});
  };
  return Object.freeze({
    authorized,canOpen, getState,
    open(){return open=canOpen();},
    // There is intentionally no simulation, storage or networking dependency.
    apply(){return {ok:false,reason:'write-isolation-unverified'};},
    safeRestore(){open=false;return {ok:true,changedVoyage:false};}
  });
}

// Shipping fuse: after bundling, before any player-edition file is published.
// The ordinary builder exposes no command-line or env flag enabling Dev.
function assertPlayerRelease(files) {
  const restricted=/(?:LonelySail browser probes v1|\bsailQA\b|LonelySail developer panel runtime v1|data-lonelysail-dev-panel)/;
  for(const [name,value] of files){
    if(!(/\.js$/.test(name) || /^(?:index\.html|(?:download\/)?lonelysail\.html)$/.test(name)))continue;
    if(restricted.test(typeof value==='string'?value:Buffer.from(value).toString('utf8')))
      throw Error('Non-player diagnostics in release output: '+name);
  }
}
module.exports={DEV_ARTIFACT,createDevPanelCore,assertPlayerRelease};
