import { Activity } from '../voyage/activity.js';
import { Boat } from '../vessels/boat-state.js';
import { bootRoot } from '../startup/cover-state.js';
import { byId, toast } from '../ui/dom.js';
import { runtimeHalted } from '../startup/runtime-status.js';
import { QS, fromRlyeh, voyage } from '../voyage/catalog.js';
import { FLEET } from '../vessels/junk-and-catamaran.js';
import { Weather } from '../world/weather.js';
import { communityV1 } from './world-v1.js';
import { manualPace } from '../voyage/routes.js';

import { PassagePilot } from '../navigation/pilotage.js';
import { EncounterVessel } from './encounter-vessel.js';
import { CampShore } from '../camping/shore.js';
import { EncounterNetwork } from './encounter-network.js';
import { setSail, UI } from '../voyage/aboard.js';
import { EncounterInvite } from './encounter-invite.js';
import { underway } from '../voyage/state.js';
import { applyCommunityText, communityText } from './player-text.js';

const EncounterWatch = {
  network:null,

  init(incomingInvite) {
    const endpoint=bootRoot.dataset.communityApi;
    if (!endpoint || !globalThis.RTCPeerConnection || !globalThis.crypto?.subtle || !globalThis.indexedDB) return;
    const panel=byId('chart-encounters'), start=byId('encounter-toggle');
    const options=byId('encounter-options'), create=byId('encounter-invite-create');
    const preview=byId('encounter-invite-preview'), join=byId('encounter-invite-join');
    const share=byId('encounter-invite-share'), link=byId('encounter-invite-link');
    const note=byId('encounter-invite-note'), revoke=byId('encounter-invite-revoke');
    const watch=byId('encounter-watch'), leave=byId('encounter-leave');
    const chartStatus=byId('encounter-chart-status'), deckStatus=byId('encounter-deck-status');
    let requested=false, suspended=false, timer=null, invitation=null, room=null, meeting=null;
    let incoming=incomingInvite, noteKey=null;
    const noteText=key=>{
      noteKey=key;
      note.textContent=key ? communityText(key) : '';
    };
    const updateToggle=()=>{
      start.textContent=communityText(requested && !invitation ? 'encounterOff' : 'encounterOn');
    };
    const messageFor=key=>key==='idle' ? '' : communityText('encounter-'+key) ?? communityText('encounter-unavailable');
    const show=(state,refresh=false)=>{
      if (!refresh && panel.dataset.state===state) return;
      const privateMessages={
        connecting:invitation?.create?'creating':'joining',
        searching:room ? room.host?'waiting':'rejoining' : invitation?.create?'creating':'joining',
        negotiating:'introducing',connected:'together'
      };
      const key=(invitation && privateMessages[state]) || state;
      const message=messageFor(key);
      panel.dataset.state=state;
      watch.dataset.state=state;
      chartStatus.textContent=message;
      deckStatus.textContent=message;
    };
    const eligible=()=>underway && !runtimeHalted && !fromRlyeh && voyage?.site!=='temple' &&
      !Activity.temple && !CampShore.active && !PassagePilot.target && !manualPace.fast;
    const inArea=()=>communityV1.contains(Weather.absZ());
    const network=new EncounterNetwork({
      endpoint,
      getPose:()=>eligible() && inArea() && !document.hidden && !suspended ?
        {x:Weather.absX(),z:Weather.absZ(),heading:Boat.heading,ship:Boat.ship.id,sail:Boat.area} : null,
      isShip:id=>FLEET.some(ship=>ship.id===id),
      onStatus:state=>{ if (requested && state!=='idle') show(state); },
      onPose:pose=>EncounterVessel.receive(pose),
      onPeerLost:()=>EncounterVessel.clear(),
      onInvite:accepted=>{
        room=accepted;
        invitation={code:room.code};
        if (room.host) {
          link.value=EncounterInvite.link(room.code,meeting);
          share.hidden=false;
        }
        show(room.host?'waiting':'rejoining');
      },
      onInviteRejected:reason=>{
        const state=['revoked','expired','full'].includes(reason) ? reason : 'unavailable';
        disable(state);
        if (!byId('chart').open) toast(messageFor(state));
      }
    });
    this.network=network;

    function sync() {
      if (!requested) return;
      if (document.hidden || suspended || navigator.onLine===false || !eligible() || !inArea()) {
        network.stop();
        revoke.disabled=false;
        if (navigator.onLine===false) show('offline');
        else if (!inArea()) show('outside');
        else if (!eligible()) show('paused');
        return;
      }
      network.start(invitation);
    }
    function disable(state='idle') {
      requested=false;
      clearInterval(timer);
      timer=null;
      network.stop();
      invitation=room=meeting=null;
      share.hidden=true;
      link.value='';
      noteText(null);
      revoke.disabled=false;
      options.hidden=!!incoming;
      watch.hidden=true;
      updateToggle();
      start.setAttribute('aria-pressed','false');
      show(state);
    }
    function enable(mode=null,point=null) {
      disable();
      requested=true;
      invitation=mode;
      meeting=point;
      options.hidden=!!mode;
      watch.hidden=false;
      if (!mode) {
        updateToggle();
        start.setAttribute('aria-pressed','true');
      }
      sync();
      timer=setInterval(sync,500);
    }
    function closePreview() {
      incoming=null;
      preview.hidden=true;
      options.hidden=false;
      if (location.hash.startsWith('#sail-with=')) {
        history.replaceState(history.state,'',location.pathname+location.search);
      }
    }
    function revokeRoom() {
      if (!network.revokeInvite()) {
        noteText('encounterRevokeOffline');
        return false;
      }
      revoke.disabled=true;
      noteText(null);
      show('revoking');
      return true;
    }
    start.addEventListener('click',()=>{
      if (requested) { disable(); return; }
      enable();
    });
    create.addEventListener('click',()=>{
      if (!inArea()) { show('outside'); return; }
      if (!eligible()) { show('depart'); return; }
      const point=EncounterInvite.meetingAt(Weather.absX(),Weather.absZ());
      if (!point) { show('shallows'); return; }
      enable({create:true},point);
    });
    join.addEventListener('click',()=>{
      if (!incoming) return;
      const {code,x,z}=incoming;
      closePreview();
      byId('chart').close();
      setSail(true);
      // An invitation can be opened by its creator in the same browser.
      // Preserve the meeting point so a host rejoin can rebuild the share link.
      enable({code},{x,z});
    });
    byId('encounter-invite-decline').addEventListener('click',closePreview);
    byId('encounter-invite-copy').addEventListener('click',async()=>{
      const value=link.value;
      if (!value) return;
      try {
        await navigator.clipboard.writeText(value);
        if (link.value===value) noteText('encounterCopied');
      } catch {
        if (link.value!==value) return;
        link.focus();
        link.select();
        noteText('encounterCopySelected');
      }
    });
    revoke.addEventListener('click',revokeRoom);
    leave.addEventListener('click',()=>{
      if (revoke.disabled || room?.host && revokeRoom()) return;
      const state=room?.host ? 'left' : 'idle';
      disable(state);
      if (state==='left') toast(messageFor('left'));
    });
    document.addEventListener('visibilitychange',sync);
    addEventListener('online',sync);
    addEventListener('offline',sync);
    document.addEventListener('freeze',()=>{ suspended=true; sync(); });
    document.addEventListener('resume',()=>{ suspended=false; sync(); });
    addEventListener('pagehide',()=>disable());
    // Reopening a link in the same companion tab can change only the fragment.
    // Boot the new preview at its own meeting point, as on a fresh navigation.
    if (QS.get('practice')==='companion') addEventListener('hashchange',()=>{
      if (location.hash.startsWith('#sail-with=')) location.reload();
    });
    function refreshLanguage() {
      applyCommunityText(panel);
      updateToggle();
      noteText(noteKey);
      show(panel.dataset.state || 'idle',true);
    }
    refreshLanguage();
    byId('game-language').addEventListener('change',()=>queueMicrotask(refreshLanguage));
    panel.hidden=false;
    if (location.hash.startsWith('#sail-with=')) {
      panel.open=true;
      if (incoming) {
        preview.hidden=false;
        options.hidden=true;
      } else show('invalid');
      UI.togglePanel('chart');
      panel.scrollIntoView({block:'nearest'});
      if (incoming) join.focus();
    }
  }
};

export { EncounterWatch };
