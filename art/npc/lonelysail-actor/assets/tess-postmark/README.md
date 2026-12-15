# Tess Wren · one postmark

A 3.6-second editable #805 production audition on `dots/npc-art@402f6cc921ef5113d585964c406c47587084997f`. Tess checks the address side, steadies the tag, presses a wooden handle and lifts it. The ink is hidden by the sole during contact and stays on the paper afterwards. This is a generic postal action: no new conversation, cutscene, delivery, route or revelation. The `47` on the waiting satchel acknowledges the existing story prop; it does not identify the letter or change its contents.

- Public project basis: [CAST, postal scene](../../../CAST.md), [story design](../../../../../docs/story-design.md) (character name/alias and the existing postbag), and the already shipped offshore mail dialogue under `src/harbour/offshore-mail.js`. Costume, workshop and face are original provisional art, not an approved likeness. No source-image pixels, private references or audio files are loaded or packaged.
- Edit `head.mjs` and `hair.js` for the rotating adult head, `pose.mjs` for the held contact, and `actor.js` for the visible silhouette, prop and room. `pose.mjs` holds the continuous shoulder/elbow/wrist cut, and the `matteCoat` table in `actor.js` sets cloth grain, seams, folds, edge light and hand colors. The pressing hand keeps the repo's stock grip geometry and grades its pigment toward the steadier hand. Only a single stationary half-body gesture is provided. The original Amos CPU sculpt/mesh, paint, hand and timeline are reused unchanged; this author bundle only substitutes Tess's mesh/hair slots. No new player or game renderer.
- A host can call `drawTess(canvas, seconds, {yaw, scene})` and sample `guardSample`, `drawTessHead` or `stampContact`. Seconds for timing, degrees for requested head yaw; nominal paint space 440×332, Y down. The stamp sole and wrist share one transform. The forward playing marker `postmarkWoodContact` is a candidate callback name: it is not registered or tied to any audio. This is 2D staging, not finger collision, force simulation, or movement across decks.

## Acceptance boundary

This is one postal gesture, not a delivered character. [#805](https://github.com/Ares-X/LonelySail/issues/805) and the [in-repository #549 close-up](../../../references/549/04-amos-hut-closeup.png) set the quality bar. That close-up demonstrates designed paint clusters, material fray and broken highlights, anatomical depth, and one light field across hands, cloth and face. It is a style reference for Amos, not a likeness, shot, lighting setup, or drawable asset for Tess.

| Check | Shown here | Not yet shown |
| --- | --- | --- |
| Identity and art | Independent editable face, postal strap, old bag, and original provisional garments. | Tess-specific approved half-body and standing proportion sheet, identity review in every angle rather than mere projection, and 96px avatar / 192×256 portrait in the three language layouts. Face planes and garment aging remain substantially simpler than the #549 reference. |
| Angle and expression | The head has real left/right depth projection. Observe, hesitate and decide share Tess’s own mesh, and their adjustable envelopes can overlap. | Stable whole-character turnaround with clothing/neck, canonical likeness/expression design approval, and performance under production scene light; a technical head-angle pass is not a body turnaround. |
| Hand and prop | Both authored anchors, continuous sleeve profiles, one known planar stamp/contact, no pre-lift visible impression. | True finger articulation and side-view hand geometry, grip load changes, a postbag exchange or any full-body gait/weight transfer. Draw order under a 2D close-up is not a collision or multi-camera test. |
| Playback | Deterministic sampling and one forward-only callback marker, no downloaded source images. | Actor Desk/Ink/StoryCutscene integration, pause/skip/release at the actual narrative entry, registered contact sound, approved scene, desktop/mobile performance and game acceptance. |

## Face-only rehearsal

The author can add editable facial cue envelopes without changing the stamp or story clock. Three weights independently blend Tess’s gaze, lid, cheek, brow and mouth channels via the existing sculpt; these are not story events.

```js
const cues = [
  {name: 'observe', at: 0.10, attack: 0.40, hold: 0.65, release: 0.40},
  {name: 'hesitate', at: 1.04, attack: 0.40, hold: 0.36, release: 0.44},
  {name: 'decide', at: 1.93, attack: 0.39, hold: 0.64, release: 0.50},
];
TessPostmark.drawTess(canvas, stampSeconds, {
  face: TessPostmark.tessFaceWeights(faceSeconds, cues)
});
```

With no face option the original drawing remains unchanged. The separate CPU expression check uses 320px head-only views (0°, ±43°, ±73°), checks the visible near lid for opacity and disappearance of bright low-chroma sclera, verifies the head silhouette and preserves all non-head pixels while independently seeking the face clock. This does not certify depth collisions, a new line of dialogue, or the formal Actor Desk.

## Optional lower-face study

The author bundle still uses the exact stock head by default. `compileTess({headDetail: 'lower-face-volume'})` selects the optional variant for isolated author review. In `head.mjs` it changes only the front lower-face palette and authored Z positions: the nose wing and groove, mouth corners/upper/lower lips, and under-lip/chin transition. Same ring topology, fixed eyes and hair, same actor pose and light. This does not replace the approved character design, change expression cues, or add scene material or reference-image pixels.

`verify-volume.cpu.mjs` compares the stock and optional work in one CPU session, at 0° and ±43°/±73° in both color and neutral depth shading, then compares seven scene poses. Its allowed screen region is projected from actual changed author vertices and touching triangle neighbors, with a five-pixel allowance for raster edge, clay normal sampling and the existing lip/cheek deformations. The separate `TESS_HEAD_DETAIL=lower-face-volume` expression check runs the same eyelid and cue guards on the optional mesh. The resulting depth/shadow improvements are narrow and are not close-up art approval.

## Separate mailbag offer and return

`drawTessHandoff(canvas, seconds, {fromPostmark: false})` runs an independent 4.58-second clip: settle at the table, grasp the attached handle, lift and offer, then put it back when nobody takes it. `handoff.mjs` holds the editable absolute times, actual prop-local handle, perspective-depth amount and supporting surface. The visible support is the low point of the original painted satchel's curved bottom on the authored tabletop plane. While raised, the grip and loop share one transform. No lifted bag is allowed before the grasp, and it must touch down before the hand lets go.

For an author preview only, `fromPostmark: true` starts at exactly the final image of `drawTess(canvas, 3.6)`, keeps that tag and sets the stamp down before reaching. The standalone action shows an unnumbered oilcloth bag. Its premise comes from the existing `src/harbour/offshore-mail.js` oilcloth dispatch handoff, not from a new narrative event. It depicts an offer, not a second player, a transferred inventory item, a boat-to-boat crossing, a plot choice, or physical 3D collision.

## Local review

From the repository root with locked Node dependencies (`npm ci`):

```sh
node --test art/npc/lonelysail-actor/assets/tess-postmark/tess.test.mjs
CHROME_BIN=/path/to/chromium node art/npc/lonelysail-actor/assets/tess-postmark/verify-cpu.mjs /path/to/new-output-directory
CHROME_BIN=/path/to/chromium node art/npc/lonelysail-actor/assets/tess-postmark/verify-affect.cpu.mjs /path/to/new-face-output-directory
CHROME_BIN=/path/to/chromium node art/npc/lonelysail-actor/assets/tess-postmark/verify-volume.cpu.mjs /path/to/new-volume-output-directory
CHROME_BIN=/path/to/chromium node art/npc/lonelysail-actor/assets/tess-postmark/verify-handoff.cpu.mjs /path/to/new-handoff-output-directory
```

The author harness writes seven actual CPU Canvas2D scene poses, fifteen head-angle samples (including both sides), and an image-hash and contact receipt. It runs without external requests, with GPU/accelerated Canvas/WebGL disabled, and checks opaque output, exact reseek, and actual projected ink visibility before/contact/after. These images are local proof, not source deliverables. Actor Desk, true finger contact, performance, audio, full-body staging and formal game integration are not yet verified.
