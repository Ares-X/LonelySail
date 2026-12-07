// Exercise private invitations and real WebRTC against an explicitly selected deployment.
'use strict';
const {instrumentEncounterSite}=require('./encounter-browser-fixture.cjs');
const assert = require('node:assert/strict');
const {chromium, devices} = require(process.env.PLAYWRIGHT_PATH || 'playwright-core');

const site = process.env.LONELYSAIL_ENCOUNTER_URL;
if (!site) throw new Error('Set LONELYSAIL_ENCOUNTER_URL to the staging site or a local test site.');

const uuid = /[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}/gi;
const directCandidates = ['host','srflx','prflx'];
const hostPose = {x:-313057,z:56000,heading:-Math.PI/2,sail:.8};
const guestPose = {x:-301057,z:56020,heading:1.4,sail:.35};
const outboundFields = {
  'invite-create':'type', join:'invite,type', signal:'description,pairId,type',
  leave:'pairId,type', 'invite-revoke':'invite,type'
};
const inboundFields = {
  'invite-ready':'code,expiresAt,type', 'invite-joined':'code,expiresAt,host,type',
  'invite-rejected':'reason,type', pair:'offerer,pairId,type', signal:'description,pairId,type', left:'pairId,type'
};

async function boot(page,url) {
  await page.goto(url.href,{waitUntil:'domcontentloaded',timeout:45000});
  await page.waitForFunction(()=>{
    if (!window.sailQA?.rendererReady || !sailQA.EncounterWatch.network) return false;
    if (document.documentElement.dataset.boot!=='ready') sailQA.render();
    return document.documentElement.dataset.boot==='ready';
  },undefined,{timeout:45000});
}

async function openEncounters(page) {
  const panel = page.locator('#chart-encounters');
  if (!await panel.isVisible()) await page.locator('#chart-open').click();
  if (!await panel.evaluate(element=>element.open)) await panel.locator('summary').click();
}

const status = (page,state)=>page.waitForFunction(state=>document.querySelector('#chart-encounters').dataset.state===state,state);
const noPeer = page=>page.waitForFunction(()=>sailQA.EncounterVessel.sample()===null);
const poseAt = (page,{x,z,heading,sail})=>page.waitForFunction(({x,z,heading,sail})=>{
  const pose = sailQA.EncounterVessel.sample();
  return pose && Math.abs(sailQA.Globe.dx(pose.x-x))<3 && Math.abs(pose.z-z)<3 &&
    Math.abs(sailQA.angWrap(pose.heading-heading))<.08 && Math.abs(pose.sail-sail)<.02;
},{x,z,heading,sail});

async function place(page,{x,z,heading,sail}) {
  await page.evaluate(({x,z,heading,sail})=>{
    sailQA.Waves.originX=x;
    sailQA.Waves.originZ=z;
    sailQA.Boat.x=sailQA.Boat.z=0;
    sailQA.Boat.model[12]=sailQA.Boat.model[14]=0;
    sailQA.Boat.heading=heading;
    sailQA.Boat.area=sail;
    sailQA.Cam.first=true;
    sailQA.Islands.update(0);
    sailQA.Waves.update(sailQA.S.simT);
  },{x,z,heading,sail});
}

function observe(page,currentCode) {
  const trace = {auth:0,sockets:0,frames:[],errors:[]};
  page.on('pageerror',error=>trace.errors.push(error.message));
  page.on('request',request=>{
    if (new URL(request.url()).pathname.startsWith('/v1/encounters/')) trace.auth++;
  });
  page.on('websocket',socket=>{
    if (new URL(socket.url()).pathname!=='/v1/encounters/socket') return;
    trace.sockets++;
    for (const [event,allowed] of [['framesent',outboundFields],['framereceived',inboundFields]]) {
      socket.on(event,({payload})=>{
        let message;
        try { message=JSON.parse(payload); } catch { /* Count invalid messages below. */ }
        const type = message?.type;
        const valid = allowed[type]===Object.keys(message ?? {}).sort().join(',') &&
          (type!=='signal' || Object.keys(message.description ?? {}).sort().join(',')==='sdp,type');
        // Keep the test output free of invite codes, ICE addresses, and raw frames.
        trace.frames.push({event,type,valid,description:message?.description?.type,reason:message?.reason,
          sameRoom:message?.invite===currentCode()});
      });
    }
  });
  return trace;
}

async function inspectDirectPath(page) {
  const handle = await page.waitForFunction(async()=>{
    const selected = await sailQA.EncounterWatch.network.inspectPeerPath();
    return selected?.sent>0 && selected?.received>0 && selected;
  });
  const selected = await handle.jsonValue();
  await handle.dispose();
  assert.ok(directCandidates.includes(selected.local) && directCandidates.includes(selected.remote),
    `Expected a direct ICE pair, selected ${selected.local}/${selected.remote}.`);
  return selected;
}

async function waitForInvitePrompt(page) {
  await page.locator('#encounter-invite-join').waitFor({state:'visible'});
  assert.equal(await page.evaluate(()=>sailQA.underway),false,'The invitation preview must wait for consent to sail.');
}

let stage = 'browser startup';
(async()=>{
  const instrument = instrumentEncounterSite(site);
  const launch = {headless:true,channel:process.env.CHROME_CHANNEL || 'chrome',
    args:process.platform==='darwin' ? ['--use-angle=metal'] : []};
  const desktop = await chromium.launch(launch);
  let mobile, thirdBrowser, code;
  try {
    mobile = await chromium.launch(launch);
    const host = await desktop.newPage({viewport:{width:1280,height:800},reducedMotion:'reduce'});
    const guest = await mobile.newPage({...devices['Pixel 7'],reducedMotion:'reduce'});
    await Promise.all([host,guest].map(instrument));
    const hostTraffic = observe(host,()=>code), guestTraffic = observe(guest,()=>code);

    stage = 'create and copy';
    await boot(host,new URL('/?test&nostart',site));
    await place(host,hostPose);
    assert.ok(await host.evaluate(()=>sailQA.EncounterInvite.meetingAt(sailQA.Weather.absX(),sailQA.Weather.absZ())!==null),
      'The host fixture must be in open water with room for the guest.');
    await openEncounters(host);
    assert.equal(hostTraffic.auth,0,'Opening the chart must not opt the host in.');
    await host.locator('#encounter-invite-create').click();
    const link = host.locator('#encounter-invite-link');
    await link.waitFor({state:'visible'});
    const href = await link.inputValue();
    const invite = new URL(href);
    const [version,room,x,z] = invite.hash.slice('#sail-with='.length).split(',');
    assert.ok(invite.origin===new URL(site).origin && invite.searchParams.get('practice')==='companion' &&
      invite.hash.startsWith('#sail-with=') && version==='1' && room?.match(uuid)?.[0]===room &&
      !invite.search.includes(room),'The copied link must carry a same-site private invitation in its fragment.');
    code=room;
    assert.ok(Math.hypot(Number(x)-hostPose.x,Number(z)-hostPose.z)<12,'The invitation should mark the host’s position.');
    await host.context().grantPermissions(['clipboard-read','clipboard-write']);
    await host.locator('#encounter-invite-copy').click();
    await host.waitForFunction(async expected=>(await navigator.clipboard.readText())===expected,href);
    await host.locator('#chart .panel-close').click();

    stage = 'guest consent and spawn';
    invite.searchParams.set('test','');
    await boot(guest,invite);
    await waitForInvitePrompt(guest);
    assert.equal(guestTraffic.auth,0,'Opening an invitation must not request authentication.');
    assert.equal(guestTraffic.sockets,0,'Opening an invitation must not start signaling.');
    await guest.locator('#encounter-invite-join').click();
    await guest.waitForFunction(()=>sailQA.underway);
    const distance = await guest.evaluate(({x,z})=>Math.hypot(sailQA.Globe.dx(sailQA.Weather.absX()-x),sailQA.Weather.absZ()-z),hostPose);
    assert.ok(distance>=50 && distance<=120,`Expected the guest to sail near the host, distance ${distance} m.`);
    await Promise.all([status(host,'connected'),status(guest,'connected')]);

    stage = 'bidirectional direct boat poses';
    await place(guest,guestPose);
    await Promise.all([poseAt(host,guestPose),poseAt(guest,hostPose)]);
    const paths = await Promise.all([host,guest].map(inspectDirectPath));

    stage = 'third captain rejected';
    thirdBrowser = await chromium.launch(launch);
    const third = await thirdBrowser.newPage({viewport:{width:1024,height:768},reducedMotion:'reduce'});
    await instrument(third);
    const thirdTraffic = observe(third,()=>code);
    await boot(third,invite);
    await waitForInvitePrompt(third);
    await third.locator('#encounter-invite-join').click();
    await status(third,'full');
    await noPeer(third);
    assert.ok(thirdTraffic.frames.some(frame=>frame.type==='invite-rejected' && frame.reason==='full'),
      'The signaling service must reject a third captain.');
    const refusedSockets = thirdTraffic.sockets;

    stage = 'private reconnect';
    const guestSockets = guestTraffic.sockets;
    await guest.context().setOffline(true);
    await status(guest,'offline');
    await Promise.all([noPeer(host),noPeer(guest)]);
    await guest.context().setOffline(false);
    await Promise.all([status(host,'connected'),status(guest,'connected')]);
    await Promise.all([poseAt(host,guestPose),poseAt(guest,hostPose)]);
    assert.ok(guestTraffic.sockets>guestSockets && guestTraffic.frames.filter(frame=>frame.event==='framesent' &&
      frame.type==='join' && frame.sameRoom).length>=2,'The guest must rejoin the same room on a fresh signaling socket.');
    assert.equal(thirdTraffic.sockets,refusedSockets,'A rejected captain must wait for explicit action.');

    stage = 'revoke and revisit';
    await openEncounters(host);
    await host.locator('#encounter-invite-revoke').click();
    await Promise.all([status(host,'revoked'),status(guest,'revoked'),noPeer(host),noPeer(guest)]);
    await link.waitFor({state:'hidden'});
    await boot(third,invite);
    await waitForInvitePrompt(third);
    await third.locator('#encounter-invite-join').click();
    await status(third,'expired');
    await noPeer(third);

    stage = 'signaling isolation';
    const traces = [hostTraffic,guestTraffic,thirdTraffic];
    const frames = traces.flatMap(trace=>trace.frames);
    assert.ok(frames.every(frame=>frame.valid),'Private signaling contained unexpected fields or an unexpected frame.');
    assert.ok(frames.filter(frame=>frame.event==='framesent' && ['join','invite-revoke'].includes(frame.type))
      .every(frame=>frame.sameRoom),'Private joins and revocations must address the same invitation.');
    assert.ok(frames.some(frame=>frame.event==='framesent' && frame.description==='offer'));
    assert.ok(frames.some(frame=>frame.event==='framesent' && frame.description==='answer'));
    assert.deepEqual(traces.flatMap(trace=>trace.errors),[]);
    console.log(JSON.stringify({direct:paths,signalFrames:frames.length,
      flows:['create','copy','consent','spawn','position','heading','sail','full','reconnect','revoke','expired']}));
  } finally {
    await Promise.all([desktop.close(),mobile?.close(),thirdBrowser?.close()]);
  }
})().catch(error=>{
  console.error(`Invitation browser test failed during ${stage}.\n${String(error.stack || error).replace(uuid,'[redacted]')}`);
  process.exitCode=1;
});
