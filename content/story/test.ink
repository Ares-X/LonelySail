// 流水线验收用的剧本，只编进诊断构建。覆盖每个事件、条件和命令；文字只为验收，不是剧情。
// 诊断构建也是其他冒烟用的构建，它们会钓鱼、靠港、打捞、经过测试浮标。所以这里回应事件的段落
// 只对记下 test_fixture 的船长播放，由 tools/story-pipeline-smoke.cjs 在开场写入。
INCLUDE main.ink
INCLUDE prologue.ink

=== test_arrive ===
# when: test_fixture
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
~ return knows("test_fixture") && knows("test_buoy_seen")

=== function test_fixture ===
~ return knows("test_fixture")

=== test_leave ===
# when: test_fixture
# on: leave test_buoy
测试：离开测试浮标。
-> END

=== test_moor ===
# when: test_fixture
# on: moor home
测试：靠港。 # reward: coins 7 test_moored
~ hear("test_port_rumour")
{heard("test_port_rumour"): 测试：听到了港口传闻。}
-> END

=== test_refit ===
# when: test_fixture
# on: refit
测试：船坞改装。
~ learn("test_refitted")
-> END

=== test_mailbag ===
# when: test_fixture
# on: mailbag
测试：邮袋换手。
~ learn("test_mail_swapped")
-> END

=== test_catch ===
# when: test_fixture
# on: catch
测试：钓获。
~ learn("test_fish_caught")
-> END

=== test_salvage ===
# when: test_fixture
# on: salvage
测试：打捞。
~ learn("test_salvaged")
-> END

=== test_camp ===
# when: test_fixture
# on: camp
测试：登岸营地。
~ learn("test_camped")
-> END

=== test_fishmarket ===
# when: test_fixture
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
