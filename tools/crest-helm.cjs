'use strict';
// A skipper's answer to a called crest under the passage pilot, as ocean-atlas-check keeps
// the watch: the warning hands back the helm, two seconds pass before the hand reacts, the
// bow turns into the crest, and the pilot is started again for the same mark once it passes.
// Install on a page, then call window.crestHelm() once per simulation step: it returns true
// while the skipper has the helm.
function install() {
  const watch={since:null,held:new Set(),resume:false};
  function key(name,down) {
    if (watch.held.has(name)===down) return;
    dispatchEvent(new KeyboardEvent(down?'keydown':'keyup',{key:name,code:'Key'+name.toUpperCase(),bubbles:true}));
    if (down) watch.held.add(name); else watch.held.delete(name);
  }
  window.crestHelm=()=>{
    const {Boat,S,VoyageSurvival,PassagePilot,angWrap}=sailQA, look=VoyageSurvival.lookout;
    if (!VoyageSurvival.forcedPace) {
      for (const name of [...watch.held]) key(name,false);
      watch.since=null;
      if (!watch.resume) return false;
      watch.resume=false; sailQA.byId('passage-start').click();
      return true;
    }
    if (PassagePilot.target) return false;
    watch.resume=true; watch.since??=S.simT;
    if (S.simT-watch.since<2) return true;
    const aim=look && !look.impact ? look.bearing : Boat.heading;
    // Going astern, the rudder turns the bow the other way.
    const turn=(angWrap(aim-Boat.heading)-.9*Boat.yawRate)*(Boat.u-Boat.waterFlow[5]<0?-1:1);
    key('a',turn>.055); key('d',turn<-.055);
    return true;
  };
}
module.exports={installCrestHelm:page=>page.evaluate(install)};
