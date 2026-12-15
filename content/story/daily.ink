// 旧日志后半本。地名、航向、海况和见闻来自当日记录，空栏留白。
=== function sailed(origin, calls, destination, courses, miles, sky) ===
{origin == destination && calls == "":在{origin}航行。|自{origin}，{calls != "":经{calls}，}至{destination}。}航向{courses}，共行{miles}。{sky}。

=== function stayed(place) ===
未出海。{place != "公海" && place != "":仍在{place}。}

=== function encounters(fish, finds, people, learned) ===
{fish != "":钓得{fish}。}{finds != "":捞起{finds}。}{people != "":见了{people}。}{learned != "":记下{learned}。}
