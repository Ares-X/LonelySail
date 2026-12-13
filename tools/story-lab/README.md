# 《雨中的灯塔》剧情引擎与创作流程对照

**建议保留 Ink + inkjs，世界由 Ledger 和事件来源负责。** 对《第九盏灯》最重要的改动是把等待、选择和实际发生的行为当作存档边界。Storylet Studio 的优势在同一世界状态下挑选多张可用卡和查看覆盖率。两款桌面编辑器已实际运行。Storyletter 对关系图和条件排查有明显优势，Ink 在主线编排、插入台词和通读整段时占优。现在不需要自研完整 Story Studio，也不建议同时部署两个叙事运行时。

实验基线 [eba759ab](https://github.com/Ares-X/LonelySail/tree/eba759aba37d807545e3e5ab03702d9e939cb368)。第二轮同步到 [c0797124](https://github.com/Ares-X/LonelySail/commit/c0797124)，包括 #778。验收结束时目标已到 [d6e833c2](https://github.com/Ares-X/LonelySail/compare/c0797124...d6e833c2)，另改船只和航行。本文的航程、时序和性能数字仅对应上述固定基线。复核了 #322、#548、#549、#563、#714、#731、#742、#746、#747，以及 #725、#657 等工作的边界。遵守自由模式闸门。没有改正式入口、正式剧情、发布构建内容或存档格式。只在显式实验构建中向 QA 的临时源码副本加入口和独立账本前缀。不要把实验分支当作发布候选。

## 复现

从仓库根目录执行，使用项目 Node 版本和已安装的 Chrome。

```sh
npm ci
npm run assets:prepare
npm run story:test
npm run story:lab
python3 -m http.server 4179 --bind 127.0.0.1 --directory output/story-lab
```

打开 [比较入口](http://127.0.0.1:4179/)。也可直接打开构建产物 `output/story-lab/index.html`，验收用 HTTP 以保证 IndexedDB 的同源行为。每个引擎与起始幕有一份实验存档。“重开”清空该组合的剧情记录，“继续”读回同一组合。第八幕从解缆开始，不能预览绕过出港的标题。右边 Lab 展开事件、事实、证词、等待、演出时钟、航海数据和本次建实例与推进耗时。记录的测试成绩在入口下方，和实时值分开。局域网用已有 Test Lab，运行 `LAB_STORY=1 LAB_PORT=38972 npm run lab:serve`，在该实例的 HTTPS 地址打开 `/story/`。仅在启用此变量后提供两个固定静态页面。两页 HTTPS 请求均实测 200。已有共享 Hub 保持原样，查询时有一台 Windows 在线，不占用自由航行设备排期。未在 Windows、iPhone 真机、预生产或生产运行。

第二个终端执行以下命令。CLI 用上游固定版本，可通过 npm exec 临时提供，不写入游戏运行时依赖。

```sh
RESTORE=1 node tools/story-lab/play.js
FULL=1 node tools/story-lab/play.js
FULL=1 REVERSE=1 node tools/story-lab/play.js
node tools/story-lab/live.js
npx --yes --package @storylet-studio/cli@1.1.3 -c 'node tools/story-lab/bench.js'
npx --yes --package @storylet-studio/cli@1.1.3 --package js-tiktoken@1.0.21 --package json5@2.2.3 -c 'NODE_PATH="$(dirname "$(dirname "$(command -v storyletengine)")")" node tools/story-lab/author.cjs'
# macOS，可选，已安装官方 Inky 0.15.2 时
INKY_EXE=/Applications/Inky.app/Contents/MacOS/Inky node tools/story-lab/inky-desktop.js
```

[验收摘要与样本](results.txt) · [中文译文](zh.json) · [英文和演出参数](prologue.ink) · [Ink](prologue.ink) · [Storylet](storylets.storylets/prologue/) · [Yarn](prologue.yarn) · [三套运行器](engines.js) · [原生 Storylet 编辑流程](storylets.md)

## 所选实现与限制

- 三个原生脚本分别持有英文正文、选择、顺序、等待、演出参数和事实。中文版按稳定 ID 关联，24 条、26 行、1,183 B。构建逐分支比较三套原生输出，44 项与首轮共享表逐字段相等后移除了旧表。回归测试留有规范化摘要。正式项目只需维护胜出的一种源格式。英文默认，改语言只查表。第 5 幕不编入值夜簿原文，玩家日志也不写内部真相。作者附件与旧草稿不同处以附件为准，包括无开场旁白、系缆前两句招呼、梦里先称呼船长、靠港不放主题。未增写第一篇内容。结束后恢复沙盒驾驶。
- 游戏内的片头大字只在船离开时作为完整标题出现。大雨试航以游戏海图的安全航段起步，小雨过渡阈值为 85 m。进入灯岬 40 m 泊位后还要降至 30% 帆面以内、船速低于 1.1 m/s，点系缆才连接船体约束并画出缆绳。次晨解缆、帆面超过 30%、距离至少 85 m 才切标题。距离阈值是实验选择。现海图不保证西南来船与绕岬遮挡，灯光按距离熄灭，船体沿用白鹭，未补破帆、积水、湿日志等正式船模。
- 共享像素图层、人物肖像、哼声和浏览器双语梦语均为占位。没有给活人或主角配音。三盏灯在独立时钟上亮起。长动作、口型、人物与栈桥的三维位置等只做示意。器乐版从官网音源联网播放，浏览器用户手势、系统语音库和网络会影响实播。不是新编曲，未作主观听感验收。原生 HUD 仍为中文，实验对白、选择及新增驾驶提示支持双语。
- 共享代码按源码计，舞台与音频 3 文件 735 行 34,077 B，世界接入 162 行 6,903 B，入口、界面、推进、状态对照与构建 9 文件 480 行 23,729 B。运行时借用游戏画布、天气、灯光、海港绘制、HomeBay 的系泊状态、相机、驾驶输入、Snd、账本和航行快照。诊断控制层另画对白框，以免复用旧的“先结算后展示”路径。没有新增后端。世界状态采样在诊断帧循环，正式接入应在系缆、解缆发生处发事件，避免把实验里的 getter 替换和每秒检查点照搬到生产。
- 本实验对比的是同样的逐节点调度与副作用边界，基线使用真实 inkjs，未让旧 StoryRunner 直接运行新剧本。事实由游戏写入，每一笔包含下个节点、分支、事件和世界快照。恢复只在 VM 里重走已选路径，不重复执行演出与记账。只适用于这里无随机数、无外部副作用的短剧本。八幕预览从相应场景开始，不伪造先前事实。普通航行每秒保存一次，异常终止可能退回最近一次检查点。未验证跨版本剧本改名、多标签争用或写盘瞬间断电。

## 截图

[雨夜操舵](evidence/ink-sail.png) · [系缆前](evidence/ink-tie.png) · [炉边](evidence/storylets-towel.png) · [梦境](evidence/ink-captain.png) · [日志](evidence/ink-wrong.png) · [离港](evidence/yarn-title.png)

## 测试证据

|编号|实际验证与边界|
|---|---|
|T01、T03、T05|Chrome 使用正式游戏模拟的 QA 入口，三套分别完成跳过回放和两路保留定时演出的进出港。通过键盘事件、船舵、帆面和物理积分加速航程，没有写入目标坐标。检查未抵达无事实、靠近未系缆、必须点系缆及解缆按钮、离岸后才有标题、跳过后时钟恢复。FULL 两轮都保留定时过场，对白仍由测试点击，航程仍加速。反向分支轮记录到四个梦语调用，主题播放器只在标题被调用且实际发出 playing。未逐帧或逐句听审。另用 430×932 Chrome 视口走正常入口，触屏开始，WebGPU 实时操舵，音频上下文 running。|
|T02、T06|每个引擎用 Node 走两个分支、核对全部节点及选项、事实与证词来源、逐节点恢复。每个引擎都用两次保留定时过场的浏览器回放覆盖两个回答，炉边切换语言并核对原句。中英共用同一组 ID，未以两份独立剧本重复维护。|
|T04、T07|每个引擎实际重载 9 次，分别在航行、近港、系缆后、炉边、选择前后、梦语、解缆前和标题中。核对 ID、事实时间与来源、证词、选择和事件数组。近港和标题主动刷入检查点。分别直达第 2–8 幕，核对不同的实验账本及空事实。搜索后点 ▶ 可用所选语言与引擎独立预览第 4–7 幕节点。另实测 Storylet 搜索 A light? 后直达中文回答、重载及汇合。|
|T08|见下表。变异只发生在测试副本，复用原句。|
|T09|每引擎 120 种顺序，合照、索尔、约拿反应与家信、冰川日志、暗格字条任两独立来源才确认。约拿拆成证词与笔迹，缺一不算。重复取得不增加来源，客观条件和玩家知情分离。|
|T10|同一换袋事件产生三条候选。先执行 pouch，重新查询后剔除过时的 stale，执行 extra，再次投递无结果。重查是宿主责任。|
|T11–13|在游戏 AccountSchema 读回记录后核对苔丝状态、皮普接班与记录入口，47 号邮袋保留或拆信的后效，东西北六种先后和不解封时的壁画替代路径。只模拟可用动作和后果，不声称实装 NPC、经济、邮件或后续章节。|

### 八种改写

[author.cjs](author.cjs) 每次在独立临时目录改文件，重新编译、枚举分支、核对其余字段、走到终点并通过游戏事实接口提交。再按修改前的稳定 ID 和两种回答恢复到 `window`。测试复用原文，改动没有进可玩剧本。表内为手写源文件增加 / 删除行，含中文，不含生成物。[文件、分词、校验用时和路径数](results.txt) 可逐项复核。

|T08 操作|Ink|Storylet|Yarn TS|
|---|---:|---:|---:|
|1 改阿莫斯一句英文，中文保持不变|1/1|1/1|1/1|
|2 增第三选项，接回已有回答，另加中文|4/1|11/1|4/1|
|3 停手从 2 秒改为 3 秒|1/1|1/1|1/1|
|4 看到毛巾后提交一条新事实|1/1|1/0|1/1|
|5 既有等待条件从可系缆改为到达，最终系缆仍须实际操作|1/1|1/1|1/1|
|6 先让缺译校验失败，再补回原有中文|2/1|2/1|2/1|
|7 把 lift 对应的演出键改为 fire|1/1|1/0|1/1|
|8 只在 follow 路径插入一句，另加中文|3/1|15/2|3/1|

三套均无需改游戏核心。1、3、4、5、7 各改一个英文源文件，6 只动中文，2、8 各动两个文件。测试 7 核对资源键。测试 8 是已有分支内的条件对白。新动画、全新世界信号仍需宿主提供。Storylet 表内是直接编辑分片后格式化的成本，界面首次改一处标题时另补写了 14 处空 outcomes，见[实际差异](evidence/storyletter/edit.diff)。

|同一个分词器 o200k_base|Ink|Storylet|Yarn TS|
|---|---:|---:|---:|
|原生序章全量，不含共用中文 393|765|3,775|734|
|8 项逐项读完整修改前文件，累计|6,514|8,905|6,297|
|8 份 Git 差异正文，累计|1,145|869|1,119|
|单项编译与回归耗时中位数 ms|6.75|200.35|0.70|

用 js-tiktoken 1.0.21 实际编码各文件和 `git diff --no-index --unified=2` 从首个 @@ 起的文本，按文件求和。每项独立冷读，没有计入搜索、提示、工具返回、思考、缓存或人工时间。**这些数值不是模型账单。** 校验计时含编译、路径断言、提交和恢复，Storylet 含两次 CLI 启动，不含编辑、格式化或分词。每种修改各跑一次。若 Agent 只读补丁，卡片分片有优势。若需要了解整段因果并修改，Ink 更省上下文。Yarn TS 最短，但行号、条件解析及发行依赖增加风险。

### 编辑和排错

- 实测官方 Inky 0.15.2 桌面版，隔离配置，打开脚本、选择 follow、替换一句、保存并回读、实时预览，再把结束跳转改坏。[桌面截图](evidence/inky-desktop.png) · [第 45 行错误](evidence/inky-error.png) · [脚本](inky-desktop.js)。另用 Inky 的 [EditorView 和 PlayerView 实测截图](evidence/inky.png) 显示英文、选择和舞台标签。[inky.js](inky.js) 在 Chrome 加载 0.15.2 原版视图，用 inkjs 代替 Electron IPC 和 inklecate。先走 follow，再搜索一句、用键盘换成另一句原文，重新编译预览，两处文本匹配，走 memory。把结束跳转指向不存在的目标时，编译器报第 45 行，编辑器对应行收到错误标记。
- Storyletter 能从属性反查写入和读取、展示卡片关系，提供可独立打开和刷新恢复的 Board。[编辑器、关系图和覆盖测试](evidence/storyletter/editor.md) 与 [CLI 流程](storylets.md) 有截图与复现步骤。对同一张卡的同一字段做并行修改时，三方合并精确报告 `cards[c_light].title`，结果暂用 ours 并产生冲突文件。
- 破坏汇合点，把 `count_played("light")` 写成 `count_played("lgiht")`。CLI 1.1.3 的 validate 和 coverage --fail-on-gap 都退出 0，42 张全发出，20 次中 **9 次卡住**。另一条路径已覆盖后半段。逐路径回放稳定报 `Dead end after light`。未声明属性则能在 validate 直接定位。两类错误要分开测。
- Yarn TS 的 `#line:call` 被拆分，冒号后的文本混入对白。采用 `#id_call` 及该解释器能读的下划线标签。破坏稳定 ID 的样本能被双语回放拒绝。正式 Yarn Spinner 的工具能力不能移算到第三方 JS 实现。

## 引擎开销

用同一台 Apple M3 Max、Node 26.5.0、Chrome 158.0.8127.108、esbuild 0.28.2 测试。只测八幕序章，不混入 T09–13 或 GPU。下表是 `bench.js` 的一次结果。脚本列为文件数 / 行数 / 字节数，适配列不计共享宿主，包为独立压缩 JS 含编译内容，gzip 另列。游戏本来就带 Ink，所以保留它不需要再打一次 runtime 包。

|运行时|序章脚本|T09–13 脚本|序章适配|编译 JSON B|JS / gzip B|构建 ms|
|---|---:|---:|---:|---:|---:|---:|
|Ink|1 / 45 / 2172|1 / 26 / 904|1 / 11 / 374|4110|133206 / 33312|6.28|
|Storylet|6 / 644 / 12883|5 / 313 / 6718|1 / 28 / 931|37696|83221 / 24594|102.93|
|Yarn TS|1 / 47 / 2034|1 / 72 / 1037|2 / 19 / 865|4267|22846 / 7035|0.45|

|运行时|JSON 解析 ms|新建实例 ms|单次推进 ms|完整路径 ms|每实例保留 JS 堆约 B|
|---|---:|---:|---:|---:|---:|
|Ink|0.010 / 0.015|0.030 / 0.070|0.00854 / 0.00976|0.35 / 0.40|28172|
|Storylet|0.040 / 0.050|0.020 / 0.040|0.010 / 0.01146|0.41 / 0.47|25246|
|Yarn TS|0.010 / 0.015|<0.01 / 0.010|0.00049 / 0.00073|0.02 / 0.03|1902|

- 引擎分别在空白页跑，预热 5 批，取 50 批中位数 / p95。每批解析 20 次，初始化 10 个实例，各走一次直到结束，交替两个分支。单次推进是批均值。低于时钟分辨率的值只给上界。初始化用预编译对象，独立解析列只表示手动 JSON.parse 的成本，不代表浏览器冷启动。
- 内存取 CDP GC 前后保留 100 个已到选项的实例所增加的堆除以 100，排除共享代码，受 GC 与引擎缓存影响。构建取本地 5 次中位数，Ink、Yarn 是进程内编译，Storylet 走官方 CLI 含启动和写文件，表示实际工作流。上述差别不足以推断几十小时游戏的表现，未测全游戏 FPS 变化。
- Ink 沿用已有依赖。Storylet 增加 1 个直接开发依赖和 6 个传递包，锁文件均标 MIT。Yarn 路线增加 1 个直接开发依赖和 2 个传递包（js-yaml MIT、argparse Python-2.0）。三套适配都没有改游戏核心代码。

## 初筛与工具证据

核查日为 2026-12-13。下列版本来自 Release、实际包及源代码。Inky 和 Storyletter 运行了桌面发行版及源码组件。

- **Ink**。[ink 1.2.1](https://github.com/inkle/ink/releases/tag/v1.2.1) 和 [inkjs 2.4.0](https://github.com/y-lohse/inkjs/releases/tag/v2.4.0) 均 MIT。上游 HEAD 分别为 [11 月 16 日](https://github.com/inkle/ink/commit/4011b8c0a01828c61dd2331613c1038a3a5f294b) 和 [12 月 6 日](https://github.com/y-lohse/inkjs/commit/827f5f53168b079a4e4f8641f0b07d50be588d39)。本实验用 inkjs/full 的 Compiler 构建，用 Story 的 Continue 和 ChooseChoiceIndex 逐节点读取。[Inky 0.15.2](https://github.com/inkle/inky/tree/3d46aa92bf1572797f35d338bf75e37bb047f2e3/app/renderer) 有实时编译、符号、表达式监视。Inky 直接显示英文、选择及舞台标签。中文只在对照入口与游戏中显示。
- **Storylet Studio**。[Storyletter 1.4.3](https://github.com/storylet-studio/storylets/tree/b297f2811cd2147ffdb3323b186c1eca3ff9cef9/packages/studio) 为 Electron + Vite，仓库 12 月 11 日仍有提交。CLI 1.1.3 和 [JS Runtime 1.1.1](https://github.com/storylet-studio/storylets/blob/b297f2811cd2147ffdb3323b186c1eca3ff9cef9/packages/runtime/src/engine.ts) 已实跑。能用宿主状态、条件、优先级及 peek 替代部分候选筛选。[关系图代码](https://github.com/storylet-studio/storylets/blob/b297f2811cd2147ffdb3323b186c1eca3ff9cef9/packages/studio/src/main/link-graph.ts)和[覆盖界面](https://github.com/storylet-studio/storylets/blob/b297f2811cd2147ffdb3323b186c1eca3ff9cef9/packages/studio/src/main/read/coverage.ts)最适合借鉴。卡片图不能直接推导海上事件、账本证据或跨章因果。T10 发现编译器把宿主属性名折成小写，修正映射后才排除失效分支。
- **Yarn Spinner**。[官方 3.3.0](https://github.com/YarnSpinnerTool/YarnSpinner/releases/tag/v3.3.0) 为 MIT，[11 月 29 日源码](https://github.com/YarnSpinnerTool/YarnSpinner/tree/96a0e53835d6224cedeacb29f893fc9f8c293138) 的 YarnSpinner.csproj 面向 netstandard2.1。Chrome 实访 [Try Yarn Spinner](https://try.yarnspinner.dev/) 返回 YarnSpinner.wasm、YarnSpinner.Compiler.wasm、dotnet.native.wasm，证明官方有浏览器演示。未验证可直接分发的独立官方 JS 接口，故官方路线未过接入门槛。第三方 [runner 0.1.5-c](https://github.com/oleksii-chekhovskyi/yarn-spinner-runner-ts/tree/d1628ccc8b19b7fceec3fd40406904008ba4314d) 的 npm 元数据标 MIT，未查到独立许可文件，最近更新 2025-11-09，正式分发前需核实。公共入口直接导入会因缺 React 报错，实验固定版本只用 dist 内部模块。解析器有条件、行号标签、节点组，当前实验使用原生选项和 if。运行中 `not $pouchSeen` 对 false 未如预期，嵌套同组 if 漏掉 extra，改显式比较并拆分条件后通过。最后一行不能以 currentResult 非空判断是否继续，测试循环曾因此耗尽堆，现用结束标识。未验证官方本地化与配音管线可在此移植版直接用，自动序号也不能充当跨版本录音键。
- **Narrat**。[4.1.18 源码](https://github.com/liana-p/narrat-engine/tree/5ab42d5fcd798011770093e5148baffde2cbef6f/packages/narrat/src) 与 npm 版本一致，MIT，9 月 9 日提交。Vite 构建。Chrome 单独加载 UMD 报缺 Vue 的 defineComponent。[main.ts](https://github.com/liana-p/narrat-engine/blob/5ab42d5fcd798011770093e5148baffde2cbef6f/packages/narrat/src/main.ts#L69-L117) 创建 Vue 应用及 Pinia、读配置并挂载，[VM](https://github.com/liana-p/narrat-engine/blob/5ab42d5fcd798011770093e5148baffde2cbef6f/packages/narrat/src/vm/vm.ts#L88-L103) 直接取 store。inventory-store、quest-log、dialog-store、scenes-store 和存档槽均有独立状态。要用这套人物/任务/演出需重新划分状态所有权，未找到可直接用现有 Ledger 运行的独立解释器，初筛淘汰。未为它另写一套游戏。

## 编剧能直接用到什么

下表限定在本项目验证的版本。Yarn 指第三方 TS 运行器，Narrat 只做过依赖与源码初筛。空缺表示没有验证出可独立接入的现成功能。最右列说明现有只读入口或仍需要的最小补充。

|需求|Ink / Inky|Storylet / Storyletter|Yarn TS|Narrat|孤帆|
|---|---|---|---|---|---|
|全局主支线图|跳转、符号|有局部卡片图和跨组边|节点和选项|未验|已列序章出边，外部世界边要接游戏事件|
|人物档案与关系|标签|可声明属性|说话人|角色 store|沿用设计档案，关系变化来自事实，不从对白猜|
|历史时间线|需外部|需外部|需外部|未验|幕序和事件轨迹已有，历史年代仍按设定档|
|事实、证词、证据来源|外部函数、标签|属性读写追踪|变量和标签|独立 store|Ledger 来源、界面事实和证词，T09 验证独立来源|
|前置与触发|原生条件|条件、优先级、usage、links|if，嵌套有风险|脚本条件|只读面板切换状态，看命中顺序|
|全部对白搜索|实测搜索修改|实测 Find 和替换|文本检索|未验|双语逐句筛选|
|双语对照|稳定自定义标签|Game ID|下划线标签|未验|唯一中文表，构建拒绝缺译、孤项及两路差异|
|伏笔与回收|无语义索引|读写链可辅助|需外部|未验|需将设计档的伏笔关联到稳定 ID，不导出内部真相|
|演出素材关联|节拍、标签|字段与卡片 ID|节拍、标签|整套演出框架|已列演出键和占位状态|
|缺失素材|需外部|需外部|需外部|未验|搜索 placeholder 可列出替代项，正式缺件仍需比对 #746|
|完成度|编译诊断|项目校验|解释器编译|未验|可达节点计数，不代表美术、声音和编剧验收|
|覆盖率|逐路径回放|原生发牌覆盖、Board、逐路径回放|逐路径回放|未验|两条序章路径，16 个候选动作及 168 组独立输入|
|指定状态预览|Inky 播放|Board 及世界参数|运行器变量|未验|分幕、选定台词、T09–T13 只读预览，未模拟任意完整存档|

[状态面板](matrix.js) 把每组实际输入送给三个运行时，再对输出顺序逐项断言。证据 128 组，邮班 8 组，人物 4 组，邮袋 12 组，路线 16 组。另用一次混合事件验证全局顺序。未穷举五组的笛卡尔积。对照页只带结果，不重复解释原生触发逻辑。生产采用单一剧情源即可。

## 选型与最低成本的管理方式

每项满分 10，按附件权重折合 100。分数是基于上述实测的工程判断。未过接入门槛的官方 Yarn 和 Narrat 不以分数参与排序。Yarn TS 只计实验表现，依赖私有路径且许可文件待核，排除生产采用。

|维度（权重）|Ink|Storylet|Yarn TS|依据|
|---|---:|---:|---:|---|
|创作修改 20|9|7|8|24 次修改都成功。线性插入须改 1 行或增加卡并重接条件，Storyletter 有图形操作|
|非线性 20|8|9|6|168 组输入结果一致。Storylet 有原生条件选卡和优先级，Yarn 需改写嵌套条件|
|集成演出 15|9|8|6|都能驱动八幕，Ink 不加生产依赖，Yarn 用私有模块路径|
|测试恢复 15|9|9|7|同样的重载结果，Storylet 多出 CLI 和 Board，但发牌全覆盖仍可能断路|
|维护与 Agent 15|9|7|5|全量与整文件修改 Ink 较省，Storylet 局部 diff 反胜，Yarn 依赖兼容风险|
|管理可视化 10|6|9|5|实测 Inky 预览与定位，Storyletter 图、读写搜索与覆盖更强|
|性能体积 5|8|9|10|三者路径耗时都小，Storylet 包小于 Ink，Yarn 最小|
|加权总分|84.5|81.5|65|只比较本次切片，评分包含工程判断|

**判定边界。** 以 20% 的创作修改和 15% 的长期维护权重，建议选 Ink。若把 10 个百分点从创作修改移到管理可视化，Ink 为 81.5，Storylet 为 83.5。对于主要依赖关系图、条件卡和多人图形编辑的团队，选择会反转。这里未测百小时成品、长期多人协作或编剧学习时间。不能把每张卡的成本线性外推到整部作品。

**正式接入 Ink 需补齐四项。**

1. [StoryRunner.advance](https://github.com/Ares-X/LonelySail/blob/eba759aba37d807545e3e5ab03702d9e939cb368/src/story/runner.js#L82-L116) 会先读到选项再整批提交。用 live.js 在真实 QA 页面复现 #731，等 arrive 时 after_wait 已存在。改为遇到等待即停，完成后再求值，不能让跳过或纯命令段跨过操作边界。本分支只验证候选实现。
2. [StoryPlaces](https://github.com/Ares-X/LonelySail/blob/eba759aba37d807545e3e5ab03702d9e939cb368/src/story/places.js) 的 moor 表示进入区域。给真实系缆、解缆和驶出分别发事件。世界、时间、控制权、经济、物品、证词来源和恢复由游戏持有。主线与支线共享事件时区分互斥组和可并行订阅，保留候选并在执行前重查。
3. 用稳定节拍和选项 ID 保存中断位置，在 Ledger.change 内同时写事实及回执。对 #714 和 #746 做双语完整性、角色、音频键、缺资源校验。Ink 管对白、选择、条件与汇合，3D 镜头轨道留给 #747。
4. 沿用 Inky 和现有构建器，生成只读索引。入口现有全句检索、两语、说话人、演出 ID、前置等待、事实与出边，预览能检查指定幕。缺失素材统一标为占位。后续把人物关系、时间线、伏笔与回收从设计文档、证据来源从词表与账本提取，叠加覆盖轨迹与素材状态。三者都没有在这次实测中直接给出完整全局管理视图。不要要求编剧再手填一份全局图。
