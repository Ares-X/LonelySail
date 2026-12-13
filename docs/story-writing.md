# 写剧本

序章创作与分支排演从[叙事工作台](../writing/README.md)开始。未接入的稿件放在 `writing/`，下文介绍接入游戏时的约定。

剧情、支线、人物对话和隐藏事件写在 `content/story/` 里，不改 `src/`。设计依据见[剧情设计](story-design.md)第二节，进度见 Epic #563。

## 文件

| 文件 | 内容 |
| --- | --- |
| `main.ink` | 游戏编译的入口。新写的 `.ink` 在这里加一行 `INCLUDE` |
| `vocabulary.ink` | 游戏提供给剧本的函数，以及 Inky 预览时用的替身。由代码维护 |
| `world.json` | 登记剧情地点（`places`）、人物（`people`）、事实（`facts`）和说法（`claims`） |
| `portraits/` | 人物的像素立绘，PNG，64 KB 以内，构建时内嵌 |
| `pictures/` | 过场里的像素画面，PNG，256 KB 以内，构建时内嵌 |
| `test.ink`、`test-world.json` | 流水线验收用的剧本，只编进诊断构建 |

用 [Inky](https://github.com/inkle/inky) 打开 `main.ink` 或 `test.ink` 预览文字。构建时 `tools/story-content.cjs` 编译剧本，网页和离线版都内嵌编译结果，不用联网。

要在游戏里看演出（镜头、天气、插图、等待），打开诊断构建 `output/qa/lonelysail.html`（任一冒烟测试都会生成，或运行 `node -e "require('./tools/qa-build.cjs').qaGamePath()"`），在地址后加 `?test&story=段落名&facts=事实1,事实2`：航行开始后直接播放这一段，`knows` 只认地址里给的事实，选项照常可选，但不写存档、不发奖励。正式构建没有这个入口。

## 段落什么时候出现

段落（knot）开头的标签声明它订阅的事件：

```ink
=== lighthouse_first_sight ===
# on: arrive lighthouse_rock
# when: not_seen_lighthouse
# priority: 2
……
```

- `on: 事件 对象`：对象省略时，这类事件都会触发。
- `when: 函数名`：可选，一个返回真假的 Ink 函数，读事实、说法、时辰、天气和船型。
- `priority: 数字`：同一事件命中多个段落时，只运行数字最大的一个，默认 0。

事件词表（`src/story/events.js`）：

| 事件 | 对象 |
| --- | --- |
| `arrive` / `leave` | 剧情地点，在 `world.json` 的 `places` 登记坐标和半径 |
| `moor` | 港口：`home`、`cape` |
| `talk` | 人物，在 `world.json` 的 `people` 登记 |
| `catch` | 鱼种 id，如 `sardine` |
| `fishmarket` | 港口 |
| `refit`、`mailbag`、`salvage`、`camp` | 不分对象 |

## 人物与对话

`people` 里每个人写名字、能在哪里找到（`at`：剧情地点或港口）和立绘：

```json
"zhou": {"name": "老周", "at": ["cape"], "portrait": "portraits/zhou.png"}
```

船在这些地方时，港务按钮旁出现“交谈 · 老周”，点了发出 `talk zhou`。每个登记的人物都要有一段 `# on: talk 人物` 回应。

段落的文字在对话框里一句一句显示。行尾写 `# speaker: zhou` 换成该人物说话（显示名字和立绘），之后各行沿用，`# speaker: -` 回到旁白。Ink 的选项（`* [回答]`）显示成按钮：鼠标、触屏点选，数字键 1–9 直接选，Enter 或空格按下当前按钮，Esc 跳到选项或结尾。对话不暂停航行。只记事实、没有文字的段落不弹对话框。

## 读和记

`vocabulary.ink` 里的函数：`knows("事实")`、`heard("说法")`、`hour()`、`weather()`（`clear`、`rain`、`fog`、`storm`）、`ship()`；`~ learn("事实")` 记下事实，`~ hear("说法")` 记下某个来源的说法（来源就是当前段落）。事实和说法要先在 `world.json` 登记。

剧本不保存运行状态。每次从段落开头运行，读到的是账本里的事实。一段文字（到下一个选项为止）里记下的事实、说法和奖励，在文字显示前一起写入账本，所以跳过、刷新都不会漏记，也不会重复。

## 命令

写在行尾的标签：`# 命令: 参数`。

| 命令 | 参数 | 效果 |
| --- | --- | --- |
| `reward` | `coins 数额 事实` | 第一次得知该事实时付银币，和事实同一次提交；之后再运行不会重复付 |
| `speaker` | 人物或 `-` | 这一行起由该人物说话，`-` 为旁白 |
| `camera` | `follow`、`vista`、`deck` | 换镜头 |
| `clock` | 小时，如 `21` 或 `5.5` | 时钟走到该时刻并停住 |
| `weather` | 天气名，如 `小雨`、`暴雨`、`浓雾` | 换成该天气（名单见 `src/world/weather-presets.js`） |
| `helm` | `take` 或 `return` | 接管船舵：船保持航向，玩家的操舵、帆索暂不生效；`return` 交还 |
| `sound` | `thunder` | 播放声音 |
| `picture` | `pictures/文件.png` 或 `-` | 在对话框里显示像素画面，`-` 收起 |
| `wait` | `事件 对象`，对象可写 `-` | 对话框先收起，等这件事发生后再显示这一行 |

`camera`、`clock`、`weather`、`helm` 只在本段落内有效：段落结束（读完、跳过或回答完）时，镜头、时钟、天气和船舵都交还原状。一行可以写几个命令：`测试。 # clock: 21 # weather: 小雨`。

Ink 不直接改经济、船只、物理、钓鱼和存档；奖励只走这张表。需要新的事件、命令或界面形式时才改代码。

## 校验

`npm run check` 构建时校验剧本，出错就停下，并写明 `content/story/文件:行号`：

- Ink 编译错误；
- 不存在的事件、未登记的对象、不分对象的事件写了对象、`when` 指向不存在的函数、`priority` 不是整数；
- `on`、`when`、`priority` 写在段落开头以外的地方；
- 命令表外的命令、参数个数或格式不对；
- `knows`、`learn`、`heard`、`hear` 用了未登记的标识，或者参数不是直接写的字符串；
- 段落既没有 `# on:` 事件，也没有任何 `->` 指向它，永远到达不了；
- 人物的所在地不存在、立绘缺失或不是 PNG，或者没有段落回应交谈。
