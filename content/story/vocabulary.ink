// 游戏提供给剧本的函数。进游戏后由代码绑定；在 Inky 里预览时用下面的替身。
// 事实和说法的标识在 world.json 登记。learn 与 hear 记下的内容在本段对白显示前写入账本。
EXTERNAL knows(fact)
EXTERNAL heard(claim)
EXTERNAL learn(fact)
EXTERNAL hear(claim)
EXTERNAL hour()
EXTERNAL weather()
EXTERNAL ship()

=== function knows(fact) ===
~ return false
=== function heard(claim) ===
~ return false
=== function learn(fact) ===
~ return
=== function hear(claim) ===
~ return
// 航行时钟的整点，0–23。
=== function hour() ===
~ return 12
// clear、rain、fog 或 storm。
=== function weather() ===
~ return "clear"
// 当前船型，例如 sloop、junk。
=== function ship() ===
~ return "sloop"
