// #715 English source. The startup flow reports the completed rain approach.
=== prologue_pier ===
# on: prologue_berthed
# when: prologue_awaiting_finish
{prologue_can_resume(): -> prologue_hut}
A lantern hangs at the end of the pier, turning in the wind. Under it stands an old man in oilskins. # camera: vista
Line! Catch. # speaker: amos
* [Make fast.]
  Two turns round the post. ...That'll do.
- Just you?
* [Nod]
  Mm.
* [Look back at the sea]
  Nothing out there but rain. # speaker: -
  Don't look. # speaker: amos
- Mind your feet. Follow the light.
-> prologue_hut

=== prologue_hut ===
~ learn("prologue_met_amos")
The hut leans on the foot of the tower. A tide table and a ring of keys hang on the wall. The stove is still lit. # speaker: -
Wet things by the stove. Towel's dry. # speaker: amos
He pours a bowl of ginger broth and pushes it across. He doesn't sit. # speaker: -
Where'd you come from? # speaker: amos
* [I don't remember.]
  Don't remember where, or don't remember who?
  ** [Either.]
     ...Then don't, for now. Drink.
* [The sea.]
  I can see that.
  He nudges the bowl closer. # speaker: -
- The lantern stands on the table. By its light Amos looks at you a while, longer than a man looks at a stranger. # speaker: -
That boat of yours. Ribs done the old way. Nobody takes that trouble now. # speaker: amos
* [I saw a light. I followed it in.]
  Amos stirs the fire. # speaker: -
  ...Good that you saw it. # speaker: amos
* [Where is this?]
  Beacon Cape. The harbor's half a day east.
- The girl who keeps the light went to the harbor two days back. Rain's kept her there. There's a bed in back. I'll keep watch. You sleep. # speaker: amos
He opens a thick ledger, dips the pen, writes a few lines, and stops. The nib hangs over the page a long time. # speaker: -
-> prologue_night

=== prologue_night ===
// The deck image and voice count need the approved scene assets.
灯不对。 # speaker: - # camera: deck # clock: 3
-> prologue_morning

=== prologue_morning ===
Rain's stopped. I bailed your boat. # speaker: amos # clock: 6.1 # weather: 晴朗 # camera: vista
Boat wants mending, see Shaw at the harbor. Hungry, Hattie's.
...Go on. # finish: prologue_saw_watch_log # finish: prologue_wrong_light # finish: prologue_finished
-> END

=== prologue_resume_with_amos ===
# on: talk amos
# when: prologue_can_resume
-> prologue_hut

=== function prologue_awaiting_finish ===
~ return knows("prologue_started") && not knows("prologue_finished")

=== function prologue_can_resume ===
~ return prologue_awaiting_finish() && knows("prologue_met_amos")
