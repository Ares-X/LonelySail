# 《雨中的灯塔》三套剧情运行时对照

**建议保留 Ink + inkjs，世界由 Ledger 和事件来源负责。** 对《第九盏灯》最重要的改动是把等待、选择和实际发生的行为当作存档边界。Storylet Studio 的优势在同一世界状态下挑选多张可用卡和查看覆盖率。若将来支线策划的主要时间花在排查“为什么这段没出现”，值得再试它的编辑器和条件工具。现在不需要自研完整 Story Studio，也不建议同时部署两个叙事运行时。

实验基线 [eba759ab](https://github.com/Ares-X/LonelySail/tree/eba759aba37d807545e3e5ab03702d9e939cb368)。分支已快进到 a5029c5d，增加 #775 的设定文档。复核了 #322、#548、#549、#563、#714、#731、#742、#746、#747，以及仍在审的 #725、#657 等工作的边界。遵守自由模式闸门。没有改正式入口、正式剧情、发布构建内容或存档格式。只在显式实验构建中向 QA 的临时源码副本加入口和独立账本前缀。不要把实验分支当作发布候选。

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
node tools/story-lab/live.js
npx --yes --package @storylet-studio/cli@1.1.3 -c 'node tools/story-lab/bench.js'
```

[验收摘要与样本](results.txt) · [完整双语内容和演出参数](cues.json) · [Ink](prologue.ink) · [Storylet](storylets.storylets/prologue/) · [Yarn](prologue.yarn) · [三套运行器](engines.js) · [原生 Storylet 编辑流程](storylets.md)

## 所选实现与限制

- 三个原生脚本分别控制顺序、选项与汇合。演出 ID 把同一份中英文、说话人、时间和事实绑定到相同的舞台。共享内容共 46 行、3,792 B，包含两个选项。英文默认，改语言只查表。第 5 幕不编入值夜簿原文，玩家日志也不写内部真相。作者附件与旧草稿不同处以附件为准，包括无开场旁白、系缆前两句招呼、梦里先称呼船长、靠港不放主题。未增写第一篇内容。结束后恢复沙盒驾驶。
- 游戏内的片头大字只在船离开时作为完整标题出现。大雨试航以游戏海图的安全航段起步，小雨过渡阈值为 85 m。进入灯岬 40 m 泊位后还要降至 30% 帆面以内、船速低于 1.1 m/s，点系缆才连接船体约束并画出缆绳。次晨解缆、帆面超过 30%、距离至少 85 m 才切标题。距离阈值是实验选择。现海图不保证西南来船与绕岬遮挡，灯光按距离熄灭，船体沿用白鹭，未补破帆、积水、湿日志等正式船模。
- 共享像素图层、人物肖像、哼声和浏览器双语梦语均为占位。没有给活人或主角配音。三盏灯在独立时钟上亮起。长动作、口型、人物与栈桥的三维位置等只做示意。器乐版从官网音源联网播放，浏览器用户手势、系统语音库和网络会影响实播。不是新编曲，未作主观听感验收。原生 HUD 仍为中文，实验对白、选择及新增驾驶提示支持双语。
- 共享代码按源码计，舞台与音频 3 文件 735 行 34,077 B，世界接入 162 行 6,903 B，入口、界面、推进和构建 5 文件 298 行 15,727 B。运行时借用游戏画布、天气、灯光、海港绘制、HomeBay 的系泊状态、相机、驾驶输入、Snd、账本和航行快照。诊断控制层另画对白框，以免复用旧的“先结算后展示”路径。没有新增后端。世界状态采样在诊断帧循环，正式接入应在系缆、解缆发生处发事件，避免把实验里的 getter 替换和每秒检查点照搬到生产。
- 本实验对比的是同样的逐节点调度与副作用边界，基线使用真实 inkjs，未让旧 StoryRunner 直接运行新剧本。事实由游戏写入，每一笔包含下个节点、分支、事件和世界快照。恢复只在 VM 里重走已选路径，不重复执行演出与记账。只适用于这里无随机数、无外部副作用的短剧本。八幕预览从相应场景开始，不伪造先前事实。普通航行每秒保存一次，异常终止可能退回最近一次检查点。未验证跨版本剧本改名、多标签争用或写盘瞬间断电。

## 截图

[雨夜操舵](evidence/ink-sail.png) · [系缆前](evidence/ink-tie.png) · [炉边](evidence/storylets-towel.png) · [梦境](evidence/ink-captain.png) · [日志](evidence/ink-wrong.png) · [离港](evidence/yarn-title.png)

## 测试证据

|编号|实际验证与边界|
|---|---|
|T01、T03、T05|Chrome 使用正式游戏模拟的 QA 入口，三套分别完成一次进出港。通过键盘事件、船舵、帆面和物理积分加速航程，没有写入目标坐标。检查未抵达无事实、靠近未系缆、必须点系缆及解缆按钮、离岸后才有标题、跳过后时钟恢复。定时过场多数使用跳过，未逐帧人工验收每个动作。另用 430×932 Chrome 视口走正常入口，触屏开始，WebGPU 实时操舵，音频上下文 running。|
|T02、T06|每个引擎用 Node 走两个分支、核对全部节点及选项、事实与证词来源、逐节点恢复。三次全程浏览器回放合计覆盖两个回答，炉边切换语言并核对原句。中英共用同一组 ID，未以两份独立剧本重复维护。|
|T04、T07|每个引擎实际重载 9 次，分别在航行、近港、系缆后、炉边、选择前后、梦语、解缆前和标题中。核对 ID、事实时间与来源、证词、选择和事件数组。近港和标题主动刷入检查点。分别直达第 2–8 幕，核对不同的实验账本及空事实。|
|T08|见下表。变异只发生在测试副本，复用原句。|
|T09|每引擎 120 种顺序，合照、索尔、约拿反应与家信、冰川日志、暗格字条任两独立来源才确认。约拿拆成证词与笔迹，缺一不算。重复取得不增加来源，客观条件和玩家知情分离。|
|T10|同一换袋事件产生三条候选。先执行 pouch，重新查询后剔除过时的 stale，执行 extra，再次投递无结果。重查是宿主责任。|
|T11–13|在游戏 AccountSchema 读回记录后核对苔丝状态、皮普接班与记录入口，47 号邮袋保留或拆信的后效，东西北六种先后和不解封时的壁画替代路径。只模拟可用动作和后果，不声称实装 NPC、经济、邮件或后续章节。|

### 八种改写

|动作|Ink|Storylet|Yarn TS|
|---|---|---|---|
|一句阿莫斯英文、一个镜头时长、一条事实、一个触发条件、一条中文、一项演出资源，分别对应 1/3/4/5/6/7|每项改 cues.json 一条记录|相同|相同|
|2 增选项|原生 +2 行|一个牌组 +9 行，导出物另变|原生 +2 行|
|8 条件对白|follow 分支多 1 行|一个牌组 +12/−1 行，导出物另变|follow 分支多 1 行|

六项共享变更用 [prologue.test.js](prologue.test.js) 的内存副本实际推进至选项并断言。台词替换只影响目标语言，中文增补使用测试副本里的英文行，复用原文验证补译不改变英文。资源变更测试同类已有镜头 ID，触发变更限游戏已提供的条件。新增选项要另配一条双语选项记录。新增选项与条件对白对 Ink、Yarn 重编脚本测试，Storylet 使用 CLI 在两个独立项目副本导出后跑 JS。均无需改游戏核心。演出新动作、全新外部事件仍需宿主实现。未计量 token，文件数和变更行数只反映所需上下文的一部分。

## 引擎开销

用同一台 Apple M3 Max、Node 26.5.0、Chrome 158.0.8127.108、esbuild 0.28.2 测试。只测八幕序章，不混入 T09–13 或 GPU。下表是 `bench.js` 的一次结果。脚本列为文件数 / 行数 / 字节数，适配列不计共享宿主，包为独立压缩 JS 含编译内容，gzip 另列。游戏本来就带 Ink，所以保留它不需要再打一次 runtime 包。

|运行时|序章脚本|T09–13 脚本|序章适配|编译 JSON B|JS / gzip B|构建 ms|
|---|---:|---:|---:|---:|---:|---:|
|Ink|1 / 45 / 284|1 / 26 / 904|1 / 12 / 388|866|129510 / 32318|4.72|
|Storylet|6 / 442 / 8781|5 / 313 / 6718|1 / 27 / 902|31904|80730 / 23875|95.91|
|Yarn TS|1 / 47 / 294|1 / 72 / 1037|2 / 18 / 864|2192|20377 / 6054|0.14|

|运行时|JSON 解析 ms|新建实例 ms|单次推进 ms|完整路径 ms|每实例保留 JS 堆约 B|
|---|---:|---:|---:|---:|---:|
|Ink|<0.005 / 0.005|0.01 / 0.03|0.00268 / 0.00390|0.11 / 0.16|13274|
|Storylet|0.030 / 0.035|0.02 / 0.04|0.00854 / 0.01024|0.35 / 0.42|23717|
|Yarn TS|0.005 / 0.010|<0.01 / 0.01|0.00024 / 0.00049|0.01 / 0.02|2582|

- 引擎分别在空白页跑，预热 5 批，取 50 批中位数 / p95。每批解析 20 次，初始化 10 个实例，各走一次直到结束，交替两个分支。单次推进是批均值。低于时钟分辨率的值只给上界。初始化用预编译对象，独立解析列只表示手动 JSON.parse 的成本，不代表浏览器冷启动。
- 内存取 CDP GC 前后保留 100 个已到选项的实例所增加的堆除以 100，排除共享代码，受 GC 与引擎缓存影响。构建取本地 5 次中位数，Ink、Yarn 是进程内编译，Storylet 走官方 CLI 含启动和写文件，表示实际工作流。上述差别不足以推断几十小时游戏的表现，未测全游戏 FPS 变化。
- Ink 沿用已有依赖。Storylet 增加 1 个直接开发依赖和 6 个传递包，锁文件均标 MIT。Yarn 路线增加 1 个直接开发依赖和 2 个传递包（js-yaml MIT、argparse Python-2.0）。三套适配都没有改游戏核心代码。

## 初筛与工具证据

核查日为 2026-12-13。下列版本来自 Release、实际包及源代码。桌面 GUI 只核对源码，实际运行范围是编译器、CLI、浏览器与测试。

- **Ink**。[ink 1.2.1](https://github.com/inkle/ink/releases/tag/v1.2.1) 和 [inkjs 2.4.0](https://github.com/y-lohse/inkjs/releases/tag/v2.4.0) 均 MIT。上游 HEAD 分别为 [11 月 16 日](https://github.com/inkle/ink/commit/4011b8c0a01828c61dd2331613c1038a3a5f294b) 和 [12 月 6 日](https://github.com/y-lohse/inkjs/commit/827f5f53168b079a4e4f8641f0b07d50be588d39)。本实验用 inkjs/full 的 Compiler 构建，用 Story 的 Continue 和 ChooseChoiceIndex 逐节点读取。[Inky 0.15.2](https://github.com/inkle/inky/tree/3d46aa92bf1572797f35d338bf75e37bb047f2e3/app/renderer) 有实时编译、符号、表达式监视。这里 Inky 直接显示的是 ID，编剧还要开对照页。正式保留 Ink 时宜把英文原句放回 Ink，用稳定行号关联中文，不让作者在脚本和词典里重复写原句。
- **Storylet Studio**。[Storyletter 1.4.3](https://github.com/storylet-studio/storylets/tree/b297f2811cd2147ffdb3323b186c1eca3ff9cef9/packages/studio) 为 Electron + Vite，仓库 12 月 11 日仍有提交。CLI 1.1.3 和 [JS Runtime 1.1.1](https://github.com/storylet-studio/storylets/blob/b297f2811cd2147ffdb3323b186c1eca3ff9cef9/packages/runtime/src/engine.ts) 已实跑。能用宿主状态、条件、优先级及 peek 替代部分候选筛选。[关系图代码](https://github.com/storylet-studio/storylets/blob/b297f2811cd2147ffdb3323b186c1eca3ff9cef9/packages/studio/src/main/link-graph.ts)和[覆盖界面](https://github.com/storylet-studio/storylets/blob/b297f2811cd2147ffdb3323b186c1eca3ff9cef9/packages/studio/src/main/read/coverage.ts)最适合借鉴。卡片图不能直接推导海上事件、账本证据或跨章因果。T10 发现编译器把宿主属性名折成小写，修正映射后才排除失效分支。
- **Yarn Spinner**。[官方 3.3.0](https://github.com/YarnSpinnerTool/YarnSpinner/releases/tag/v3.3.0) 为 MIT，[11 月 29 日源码](https://github.com/YarnSpinnerTool/YarnSpinner/tree/96a0e53835d6224cedeacb29f893fc9f8c293138) 的 YarnSpinner.csproj 面向 netstandard2.1。Chrome 实访 [Try Yarn Spinner](https://try.yarnspinner.dev/) 返回 YarnSpinner.wasm、YarnSpinner.Compiler.wasm、dotnet.native.wasm，证明官方有浏览器演示。未验证可直接分发的独立官方 JS 接口，故官方路线未过接入门槛。第三方 [runner 0.1.5-c](https://github.com/oleksii-chekhovskyi/yarn-spinner-runner-ts/tree/d1628ccc8b19b7fceec3fd40406904008ba4314d) 的 npm 元数据标 MIT，未查到独立许可文件，最近更新 2025-11-09，正式分发前需核实。公共入口直接导入会因缺 React 报错，实验固定版本只用 dist 内部模块。解析器有条件、行号标签、节点组，当前实验使用原生选项和 if。运行中 `not $pouchSeen` 对 false 未如预期，嵌套同组 if 漏掉 extra，改显式比较并拆分条件后通过。最后一行不能以 currentResult 非空判断是否继续，测试循环曾因此耗尽堆，现用结束标识。未验证官方本地化与配音管线可在此移植版直接用，自动序号也不能充当跨版本录音键。
- **Narrat**。[4.1.18 源码](https://github.com/liana-p/narrat-engine/tree/5ab42d5fcd798011770093e5148baffde2cbef6f/packages/narrat/src) 与 npm 版本一致，MIT，9 月 9 日提交。Vite 构建。Chrome 单独加载 UMD 报缺 Vue 的 defineComponent。[main.ts](https://github.com/liana-p/narrat-engine/blob/5ab42d5fcd798011770093e5148baffde2cbef6f/packages/narrat/src/main.ts#L69-L117) 创建 Vue 应用及 Pinia、读配置并挂载，[VM](https://github.com/liana-p/narrat-engine/blob/5ab42d5fcd798011770093e5148baffde2cbef6f/packages/narrat/src/vm/vm.ts#L88-L103) 直接取 store。inventory-store、quest-log、dialog-store、scenes-store 和存档槽均有独立状态。要用这套人物/任务/演出需重新划分状态所有权，未找到可直接用现有 Ledger 运行的独立解释器，初筛淘汰。未为它另写一套游戏。

## 选型与最低成本的管理方式

每项满分 10，按附件权重折合 100。分数是基于上述实测的工程判断。未过接入门槛的官方 Yarn 和 Narrat 不以分数参与排序。Yarn TS 只计实验表现，依赖私有路径且许可文件待核，排除生产采用。

|维度（权重）|Ink|Storylet|Yarn TS|依据|
|---|---:|---:|---:|---|
|创作修改 20|9|6|9|分支需 2 行或 9 行，卡片原生分片另有导出物|
|非线性 20|8|9|6|三套通过 T09–13。Storylet 原生条件选卡，Yarn 需改写嵌套判断|
|集成演出 15|9|8|6|Ink 已在游戏，Storylet 有公开接口，Yarn 依赖内部文件|
|测试恢复 15|9|9|7|相同的重载结果，Storylet 另有 CLI，Yarn 的结束与条件语义增加回归成本|
|维护与 Agent 15|9|6|5|Ink 脚本短且不添依赖。Storylet 分片更多，Yarn 有维护与兼容风险|
|管理可视化 10|6|9|5|Storyletter 有卡片关系与模拟覆盖，Inky 有监视与跳转，第三方未验证官方工具链|
|性能体积 5|8|8|10|三者绝对延迟都小，第三方包最小|
|加权总分|84.5|77.5|67|只比较本次切片|

**补齐四项即可继续用 Ink。**

1. [StoryRunner.advance](https://github.com/Ares-X/LonelySail/blob/eba759aba37d807545e3e5ab03702d9e939cb368/src/story/runner.js#L82-L116) 会先读到选项再整批提交。用 live.js 在真实 QA 页面复现 #731，等 arrive 时 after_wait 已存在。改为遇到等待即停，完成后再求值，不能让跳过或纯命令段跨过操作边界。本分支只验证候选实现。
2. [StoryPlaces](https://github.com/Ares-X/LonelySail/blob/eba759aba37d807545e3e5ab03702d9e939cb368/src/story/places.js) 的 moor 表示进入区域。给真实系缆、解缆和驶出分别发事件。世界、时间、控制权、经济、物品、证词来源和恢复由游戏持有。主线与支线共享事件时区分互斥组和可并行订阅，保留候选并在执行前重查。
3. 用稳定节拍和选项 ID 保存中断位置，在 Ledger.change 内同时写事实及回执。对 #714 和 #746 做双语完整性、角色、音频键、缺资源校验。Ink 管对白、选择、条件与汇合，3D 镜头轨道留给 #747。
4. 沿用 Inky 和现有构建器，生成只读索引。入口现有全句检索、两语、说话人、演出 ID、前置等待、事实与出边，预览能检查指定幕。缺失素材统一标为占位。后续把人物关系、时间线、伏笔与回收从设计文档、证据来源从词表与账本提取，叠加覆盖轨迹与素材状态。三者都没有在这次实测中直接给出完整全局管理视图。不要要求编剧再手填一份全局图。
