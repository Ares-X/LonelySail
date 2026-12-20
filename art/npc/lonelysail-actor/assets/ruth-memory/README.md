# Ruth Wakefield, age five · production-stage audition

One editable #805 candidate, not a live story entry. This studies Ruth already holding the lamp her father left her: she checks the flame, then looks out toward the sails. The 3.6-second sample adds no dialogue, handover, new costume function, or advancing story. It is separate from the adult Ruth. No published first-person NPC is replaced.

| Edit | Source |
| --- | --- |
| Five-year proportions, identity and facial anchors | `likeness.mjs` |
| Full rotating head rings, features and paint | `scalp.mjs`, `hair-edges.js` |
| Two hand anchors on stock lamp, eye turn, throat/shoulder anchors, blink and forward-only contact marker | `pose.mjs` |
| Working actor paint, garment and staging | `performance.js` |
| Authoring-only resolver and stock actor renderer | `compile-ruth.mjs` |

## Source and limits

Known production base: `dots/npc-art@402f6cc921ef5113d585964c406c47587084997f`.
The character and navy scarf interpret the repository's adult Ruth design in `art/npc/references/322/01-character-standard.png` and the childhood memory in `docs/story-design.md`. They use no source picture pixels, image overlay, imported adult face, private reference or baked image. The new editable data are original to this candidate. The original in-repository Actor `amos/film` modules supply the head raster, paint, pose interpolation, table lantern, lamp light and hand grip. They are unmodified; the author build substitutes only this actor's mesh and hair data for the renderer instance. No renderer, general-purpose player, game asset index, Ink, plot trigger, or #696 dependency is added here.

The build exposes `drawRuthMemory(canvas, seconds, {yaw, showProp})`, `drawRuthHead(canvas, yaw, {seconds, clay})`, `samplePose` and `contactCues`. Arguments use seconds and degrees; stage layout has a 288×320 nominal paint space; eye-space vertices use Y down and +Z toward the camera. The head can rotate; the full body is a staged painted view, not a rotating skeletal model. Keep the one stock lantern transform shared by both hand anchors (bail and side guard). A host may consume the `shipLanternLoop` marker on a forward playing crossing. The cue name is not registered; no playback, dialog or new recording is attached. Private Actor Desk was not recovered and is not claimed as an integration.

## Reproduce from this branch

```sh
npm ci
node --test art/npc/lonelysail-actor/assets/ruth-memory/ruth-memory.test.mjs
CHROME_BIN=/path/to/chromium node art/npc/lonelysail-actor/assets/ruth-memory/verify-ruth-memory.cpu.mjs /path/to/a/new-output-folder
```

The CPU author harness uses the installed Chromium in an isolated offline context with GPU, accelerated Canvas and WebGL disabled. It writes 11 head views, 7 fixed actor-pose frames, transparent 96px avatar/192×256 bust and an image/hash receipt. It checks deterministic endpoint reseeking, 181 fixed pose samples, contact marker/foot marks, the center of the neck from skin to scarf on all seven pose stills, network requests and JS errors. The harness is a test, not a production loading path. Art approval, finger closure on the prop, leg/hand interaction with other actors, sounds, runtime hookup, target devices, performance and native game acceptance are not covered.

Refs #805.

### Opening glance

The default clip begins with a small down-glance toward the stock lamp’s painted
flame core under its existing hand transform. The eyes leave first (0.47 s),
then the head follows (0.66 s); at 1.34 s the clip is back on the previous
pose curve. This is a projected pose cue with an authored nod, not a 3D
gaze solver. Set `yaw` for the unchanged explicit author inspection view.
The lamp itself, both hands, feet, blinks, contact marker and clock are unchanged.
