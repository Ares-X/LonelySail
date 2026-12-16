import { Activity } from '../voyage/activity.js';
import { Boat } from '../vessels/boat-state.js';
import { bootRoot } from '../startup/cover-state.js';
import { byId, toast } from '../ui/dom.js';
import { runtimeHalted } from '../startup/runtime-status.js';
import { QS, fromRlyeh, voyage } from '../voyage/catalog.js';
import { FLEET } from '../vessels/junk-and-catamaran.js';
import { Weather } from '../world/weather.js';
import { Globe } from '../world/geography.js';
import { manualPace } from '../voyage/routes.js';

import { PassagePilot } from '../navigation/pilotage.js';
import { EncounterVessel } from './encounter-vessel.js';
import { CampShore } from '../camping/shore.js';
import { EncounterNetwork } from './encounter-network.js';
import { setSail, UI } from '../voyage/aboard.js';
import { EncounterInvite } from './encounter-invite.js';
import { underway } from '../voyage/state.js';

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
    const messages={
      idle:'', connecting:'正在连接信令…', searching:'正在搜寻附近玩家…',
      negotiating:'发现船只，正在尝试直连…', connected:'已与附近玩家直连',
      retrying:'连接中断，正在重试…', superseded:'已在另一个标签页开启偶遇。',
      unavailable:'暂时无法联机，可以继续单机航行。',
      paused:'回到正常速度自由航行后继续搜寻。',
      offline:'网络已断开，可以继续单机航行。',
      outside:'此海域暂未开放联机。驶回原有海域后可以继续偶遇或结伴。',
      creating:'正在准备私人邀请…', waiting:'等待朋友加入…',
      joining:'正在加入结伴…', rejoining:'等待同行的朋友重新连接…',
      introducing:'朋友已加入，正在尝试直连…', together:'已与朋友直连',
      'relay-negotiating':'直连未建立，正在尝试备用连接…',
      'connected-path-pending':'已与朋友联机', 'relay-connected':'已通过免费中继与朋友联机',
      revoking:'正在撤销邀请…', revoked:'邀请已撤销。',
      expired:'邀请已过期，或房主已结束邀请。', full:'这份邀请已有两位船长。',
      shallows:'请驶到附近有足够水深的海域，再创建邀请。',
      depart:'请先启航并恢复正常速度，再邀请朋友。',
      invalid:'邀请链接无效。', left:'已离开结伴，链接会按原有效期失效。'
    };
    let requested=false, suspended=false, timer=null, invitation=null, room=null, meeting=null;
    let incoming=incomingInvite;
    const show=state=>{
      if (panel.dataset.state===state) return;
      const privateMessages={
        connecting:invitation?.create?'creating':'joining',
        searching:room ? room.host?'waiting':'rejoining' : invitation?.create?'creating':'joining',
        negotiating:'introducing',connected:'together'
      };
      const key=(invitation && privateMessages[state]) || state;
      const message=messages[key] ?? messages.unavailable;
      panel.dataset.state=state;
      watch.dataset.state=state;
      chartStatus.textContent=message;
      deckStatus.textContent=message;
    };
    const eligible=()=>underway && !runtimeHalted && !fromRlyeh && voyage?.site!=='temple' &&
      !Activity.temple && !CampShore.active && !PassagePilot.target && !manualPace.fast;
    const inArea=()=>Globe.inCommunityV1(Weather.absZ());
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
        if (!byId('chart').open) toast(messages[state]);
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
      link.value=note.textContent='';
      revoke.disabled=false;
      options.hidden=!!incoming;
      watch.hidden=true;
      start.textContent='开启偶遇';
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
        start.textContent='关闭偶遇';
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
        note.textContent='请恢复连接后再撤销邀请。';
        return false;
      }
      revoke.disabled=true;
      note.textContent='';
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
        if (link.value===value) note.textContent='已复制邀请链接。';
      } catch {
        if (link.value!==value) return;
        link.focus();
        link.select();
        note.textContent='请复制已选中的链接。';
      }
    });
    revoke.addEventListener('click',revokeRoom);
    leave.addEventListener('click',()=>{
      if (revoke.disabled || room?.host && revokeRoom()) return;
      const state=room?.host ? 'left' : 'idle';
      disable(state);
      if (state==='left') toast(messages.left);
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
