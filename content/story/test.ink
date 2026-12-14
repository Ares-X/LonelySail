// 流水线验收用的剧本，只编进诊断构建。覆盖每个事件、条件和命令；文字只为验收，不是剧情。
INCLUDE main.ink
INCLUDE prologue.ink

=== test_arrive ===
# on: arrive test_buoy
测试：抵达测试浮标，{ship()}，{weather()}，{hour()} 时。
~ learn("test_buoy_seen")
-> END

=== test_arrive_again ===
# on: arrive test_buoy
# when: test_seen_buoy
# priority: 1
测试：再次抵达测试浮标。
-> END

=== function test_seen_buoy ===
~ return knows("test_buoy_seen")

=== test_leave ===
# on: leave test_buoy
测试：离开测试浮标。
-> END

=== test_moor ===
# on: moor home
测试：靠港。 # reward: coins 7 test_moored
~ hear("test_port_rumour")
{heard("test_port_rumour"): 测试：听到了港口传闻。}
-> END

=== test_refit ===
# on: refit
测试：船坞改装。
~ learn("test_refitted")
-> END

=== test_mailbag ===
# on: mailbag
测试：邮袋换手。
~ learn("test_mail_swapped")
-> END

=== test_catch ===
# on: catch
测试：钓获。
~ learn("test_fish_caught")
-> END

=== test_salvage ===
# on: salvage
测试：打捞。
~ learn("test_salvaged")
-> END

=== test_camp ===
# on: camp
测试：登岸营地。
~ learn("test_camped")
-> END

=== test_fishmarket ===
# on: fishmarket
测试：查看鱼市。
~ learn("test_market_seen")
-> END

=== test_talk ===
# on: talk test_keeper
测试：守灯人在码头。 # speaker: test_keeper
测试：第二句。
* [测试选项一]
    测试：选了一。
    {knows("test_buoy_seen"): 测试：你到过浮标。}
    ~ learn("test_talked")
    -> END
* [测试选项二]
    测试：旁白。 # speaker: -
    -> END

// Only the story fixture speaks to the keeper before rehearsing this cutscene.
=== test_cutscene ===
# on: catch scad
# when: test_cutscene_rehearsal
# priority: 1
测试：过场开始。 # camera: vista
测试：入夜，下雨。 # clock: 21 # weather: 小雨 # sound: thunder
测试：船自己稳住。 # helm: take # picture: pictures/test_lighthouse.png
测试：到浮标了。 # wait: arrive test_buoy
测试：交还船舵。 # helm: return # picture: -
-> END

=== function test_cutscene_rehearsal ===
~ return knows("test_talked")

// Excerpts from story-design §7. Rehearse both answers without changing a save.
=== test_amos ===
# on: talk test_amos
Line! Catch. # speaker: test_amos calm
Just you?
The lantern stands on the table. By its light Amos looks at you a while, longer than a man looks at a stranger. # speaker: -
That boat of yours. Ribs done the old way. Nobody takes that trouble now. # speaker: test_amos
* [I saw a light. I followed it in.]
  Amos stirs the fire. # speaker: -
  ...Good that you saw it. # speaker: test_amos averted
* [Where is this?]
  Beacon Cape. The harbor's half a day east. # speaker: test_amos
- The girl who keeps the light went to the harbor two days back. Rain's kept her there. There's a bed in back. I'll keep watch. You sleep. # speaker: test_amos # sound: amosMatch
He opens a thick ledger, dips the pen, writes a few lines, and stops. The nib hangs over the page a long time. # speaker: -
Rain's stopped. I bailed your boat. # speaker: test_amos weary
Boat wants mending, see Shaw at the harbor. Hungry, Hattie's.
...Go on.
-> END

=== test_amos_hut ===
# on: talk test_amos
The hut leans on the foot of the tower. A tide table and a ring of keys hang on the wall. The stove is still lit. # speaker: - # action: amos_idle
Wet things by the stove. Towel's dry. # speaker: test_amos
He pours a bowl of ginger broth and pushes it across. He doesn't sit. # speaker: - # action: amos_broth
Where'd you come from? # speaker: test_amos
* [I don't remember.]
  Don't remember where, or don't remember who?
  ** [Either.]
     ...Then don't, for now. Drink.
* [The sea.]
  I can see that.
  He nudges the bowl closer. # speaker: - # action: amos_nudge
- The lantern stands on the table. By its light Amos looks at you a while, longer than a man looks at a stranger. # speaker: - # action: amos_look
That boat of yours. Ribs done the old way. Nobody takes that trouble now. # speaker: test_amos
* [I saw a light. I followed it in.]
  Amos stirs the fire. # speaker: - # action: amos_fire
  ...Good that you saw it. # speaker: test_amos averted
* [Where is this?]
  Beacon Cape. The harbor's half a day east.
- The girl who keeps the light went to the harbor two days back. Rain's kept her there. There's a bed in back. I'll keep watch. You sleep. # speaker: test_amos # sound: amosMatch
He opens a thick ledger, dips the pen, writes a few lines, and stops. The nib hangs over the page a long time. # speaker: - # action: amos_ledger
-> END
