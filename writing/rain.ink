INCLUDE ../content/story/vocabulary.ink
-> wake

=== wake ===
@black # ms: 2000
@hand # ms: 4000
-> signal

=== signal ===
@sail # wait: arrived
~ learn("cape_arrival")
-> pier

=== pier ===
Over here! # id: call # speaker: amos
@approach # wait: canTie
Here, take the line. # id: line # speaker: amos
@tie # wait: moored
~ learn("cape_moored")
Anyone else aboard? # id: aboard # speaker: amos
Come inside. Stove's still warm. # id: inside # speaker: amos
@lantern # ms: 2000
-> hearth

=== hearth ===
@soup # ms: 6000
Have something hot. There's a towel on the chair. # id: towel # speaker: amos
@lift # ms: 4000
@still # ms: 2000
@fire # ms: 4000
Where've you come from? # id: from # speaker: amos
* [I… can't remember. # id: memory] -> remembered
* [I followed a light in. # id: follow] -> followed

=== remembered ===
Nothing at all? # id: nothing # speaker: amos
-> warmth

=== followed ===
A light? # id: light # speaker: amos
-> warmth

=== warmth ===
@window # ms: 3000
This is Beacon Cape. Setsail Harbor's just across the bay. # id: cape # speaker: amos
I had a look at your boat. Old-fashioned ribs. She's got a few years on her. # id: ribs # speaker: amos
~ hear("amos_ribs_old_way")
There's a bed in the back room. Clean blankets, too. Stay the night. # id: bed # speaker: amos
@fade # ms: 3000
-> logbook

=== logbook ===
@log # ms: 9000
-> dream

=== dream ===
@fog # ms: 6000
Captain. # id: captain # speaker: voice
One… two… three… # id: three # speaker: voice
Four… five… six… # id: six # speaker: voice
Seven… eight. # id: eight # speaker: voice
@dark # ms: 2000
@page # ms: 4000
Wrong light. # id: wrong # ms: 2000
~ learn("log_wrong_light")
-> morning

=== morning ===
Morning. I've bailed out your boat. # id: bailed # speaker: amos
There's a boatwright across the bay. Name's Shaw. He can mend that sail for you. # id: shaw # speaker: amos
Hattie's should be open by now, if you fancy some breakfast. # id: hattie # speaker: amos
Oh, Ruth's over at the harbor, too. Went to fetch a lens. The rain's done for her little boat. # id: ruth # speaker: amos
~ hear("ruth_stranded")
If you see her, tell her I'm all right. # id: message # speaker: amos
@release # wait: released
-> departure

=== departure ===
@depart # wait: departed
~ learn("cape_departure")
LonelySail: The Ninth Light # id: title # ms: 10000
~ learn("prologue_complete")
-> END
