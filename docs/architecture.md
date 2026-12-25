# 孤帆的源码与发布

在线版从页面头部预载游戏主程序。第一帧起就用实际航行的渲染器、船模及海况绘制起航港。海岸材质、泊位货具的模型和启航文件就绪后即可接舵，录音不必已解码；海图、日志与港务的图版，以及营地、海龟、船舱道具和沉船的模型在接舵后按需载入——文档仍然保留每一份文件，首次用到时只等自己那一份。离线版把同一份程序、样式、图片、字体和录音嵌入 `lonelysail.html`，下载后可以直接双击。

启动资源分两档，名单由构建写在页面脚本上（`data-assets` 与 `data-on-demand`）。首帧会画到、启航头几秒会听到的资源是启动资源：海岸六层材质、全部录音和泊位货具的 GLB；它们缺失时仍在接舵前停下并提示重试。海图和漂流瓶的装饰字体由浏览器在启动文件到齐后预热，缺失时使用系统字体，不阻止启航；在线缓存和单文件离线版仍包含字体。已下载但解码失败的录音不再阻止启航，合成环境声和其他正常录音仍可播放。其余按需资源在启动文件全部到齐后才开始下载，失败会自行重试，用到它的功能在它到达前保持各自的兜底（海图先用内嵌的小版纸纹和地标、营地先用程序化火塘、海龟先用程序化海龟）。新增资源时在 [game-runtime.cjs](../tools/game-runtime.cjs) 的 `onDemandPrefixes` 里归类，未列出的默认仍是启动资源。海岸六层材质从保留下来的文件解码成 ImageBitmap 再上传，不经过 `<img>` 的驱动回读；各向异性上限在创建上下文时、任何 GL 工作排队之前读取（[context.js](../src/render/context.js)）。

[海图制版](../tools/chart-atlas.mjs)在构建时用搁浅判定的地形函数取样，记录世界和近海两档矢量岸线、山脊和林地位置。地理数据和[十二海刻绘](../src/navigation/chart-seas.js)随游戏程序一起交付。网页版构建时从锁定的纸纹和地标原图生成小版并嵌入页面，原图在启航资源就绪后按需下载。每次开图选用已就绪的版本，翻看期间不换图。离线版只内嵌原图。[海图绘制](../src/navigation/chart-ink.js)按视口缓存底图，船位、天气和航线更新时复用。探索海图只在已测绘的格子内绘制已知海域的插画。更改地形后重新构建即可，无需导出世界底图。

## 从哪里改

| 任务 | 目录与入口 |
| --- | --- |
| 首屏航行、进度、提前启航与重试 | `src/page.html`、`src/startup/departure-passages.js`、`src/startup/cover.js` 和 `src/startup/web-entry.js` |
| 手册、海图、港务和垂钓面板 | `src/views/` 保存 HTML，`src/styles/` 保存样式，`src/ui/` 管仪表 |
| 海色、近岸光照和帆面 | `src/shaders/wgsl/` 是由冻结基线翻译出的 WGSL（脚本生成，不手改）；`src/shaders/*.js` 只留 CPU 与着色器共用的常量，以及还没移植的通道仍链接的 GLSL 片段；`src/render/` 负责网格、帧缓冲和每帧绘制 |
| 风浪、岛岸、船体和生物 | `src/world/`、`src/vessels/`、`src/wildlife/`；`src/core/math.js` 提供共享数学函数 |
| 航线、掌舵、镜头和海图 | `src/voyage/`、`src/input/`、`src/navigation/` |
| 港务、鱼市、垂钓、相册及存档 | `src/harbour/`、`src/fishing/`、`src/journal/`、`src/storage/` |
| 登岸、步行、营火与烤鱼 | `src/camping/` 定义营地位置、交互和燃烧状态，`shore.js` 只管登岸、步行和坐卧，可登岸的地点各自提供地形、阻挡和手边的东西（`camp-place.js`、`tower-life.js`），`reach.js` 判断眼前是哪一样并给出操作，`src/voyage/anchorage.js` 判定泊位，`src/audio/camp-ambience.js` 处理营火和天幕雨声 |
| 环境声、航行配乐和材质原图 | `src/audio/` 生成声音，`assets/` 恢复游戏锁定的正式素材 |

## 新增港务委托

以[外海测候](../src/harbour/weather-survey.js)为例，委托模块拥有自己的存档分节名、默认数据、校验、港务页面和海图航标。把新委托加入[港务目录](../src/harbour/contracts.js)即可接入对应的港务、账本和海图。需要逐帧推进或保存航行检查点时，实现与[海上邮栈](../src/harbour/offshore-mail.js)相同的钩子。持久化名称也是旧存档的字段名。付款、扣货和任务完结放在同一次 `Ledger.change` 回调中，读取事务内的最新账本再判定是否允许交割。

同一地点由[海岸与海图数据](../src/world/geography.js)提供给航线和动物行为。邮艇的[运动与拖缆](../src/vessels/mailboat.js)和[绘制](../src/render/passes/mailboat.js)各自拥有实现，[账户格式](../src/storage/account-schema.js)定义字段、默认值和旧档迁移，[账本](../src/storage/ledger.js)负责 IndexedDB 事务和跨标签页同步。

## 船位、时钟和界面暂停

读取船位、速度、航向或帆态时，直接从 [boat-state.js](../src/vessels/boat-state.js) 引入 `Boat`。船宽、舷高、龙骨、船壳截面和可站立的甲板面从 [hullData(ship)](../src/vessels/hull-data.js) 读取；站位、视点、船灯、货位和钓位等挂点从船体几何返回的 `attach` 表读取，命名沿用序章小船 GLB 的 `anchor.*` 标记。每个物理子步由模拟器调用 [updateBoat](../src/vessels/sailing.js)，将船体、操舵输入和海况一起传入。航行、界面和音效从 [state.js](../src/voyage/state.js) 读取同一航行时钟，菜单与自动航线共用[暂停判断](../src/ui/voyage-pause.js)。船体状态、海区坐标和邮艇拖缆都可在 Node 中直接载入和测试。

绘制、船体物理和生物读取玩法状态（钓鱼、营地、港务、声音等）时，从 [voyage/aboard.js](../src/voyage/aboard.js) 引入。官网观景页保留其中的空替身，只打包海面场景；游戏启动前由 [startup/aboard.js](../src/startup/aboard.js) 换成真实对象。新增这类读取时两处一起登记，替身只写观景页会读到的字段。`tools/observer-budget.test.cjs` 拒绝玩法模块进入观景包。

## 剧情事实与事件

剧情按“事实与事件”运行（[剧情设计](story-design.md)第二节）。事实和说法记在账本的 `story` 分节（[facts.js](../src/story/facts.js)）：事实记首次得知的时间和全部来源，说法按来源分开记。只在 `Ledger.change` 里写入，和教会它的那件事同一次提交。旧档升级后 `story` 为空；硬核档清档时整份账本连同 `story` 一起删除。

事件由真正拥有该行为的模块发出（[events.js](../src/story/events.js) 的 `storyEvents` 是词表）：钓获在 `Fishing.finishLanding`，打捞在 `ShoreSalvage.hook`，邮班换袋在 `MailRelay.act`，船坞改装在船坞的付款按钮，登岸营地在 `CampShore.land`，查看鱼市在港务页。剧情地点写在内容文件 `content/story/world.json`，`StoryPlaces` 每个航行步按船位发出抵达和离开，进港发出 `moor`；开局所在的地点不算抵达，刷新不会重复。构建时 `tools/story-content.cjs` 读取内容并作为 `STORY_CONTENT` 常量写进程序；诊断构建改编 `test.ink` 并加上 `test-world.json`。新增事件只在确定要写的内容用得到时才加。

剧本用 Ink 写，构建时用 inkjs 编译器编译（`tools/story-content.cjs`），段落开头的 `on`、`when`、`priority` 标签编成触发表。[运行器](../src/story/runner.js)只在剧情档和硬核档订阅事件：选出一个段落，从头运行，把一段文字里的事实、说法和奖励在显示前用一次 `Ledger.change` 提交，结束即丢弃运行状态。命令表在 [commands.js](../src/story/commands.js)。文字由[对话框](../src/story/dialogue.js)逐句显示（非模态的 popover，不暂停航行），人物与像素立绘写在 `world.json`，构建时内嵌为 data URL。过场命令由[编排](../src/story/cutscene.js)执行：镜头走 `Cam.selectView`，时钟走 `Weather.jumpHour` 并暂停，天气走 `Weather.setOverride`，接管船舵时模拟步把玩家的操舵输入清零、由辅助保持航向；段落结束时全部还原。写法见[写剧本](story-writing.md)。

## 两种构建

在仓库根目录运行 `npm ci`、`npm run build`。esbuild 从 [游戏入口](../src/game-entry.js) 解析玩法与 Three 场景的静态依赖，同一份运行代码生成网页和单文件。网页按内容哈希加载程序和素材，离线版将所需字节内嵌。网页可用 `python3 -m http.server 8000 --directory dist` 试玩，本地离线版可直接双击根目录的 `lonelysail.html`。

发布工作流从源码生成 `dist/`，其中 `download/lonelysail.html` 是供玩家下载的完整离线文件。开发分支只提交源码和原始素材。`npm run check` 会验证模块引用、运行代码、资源和存档规则，并重新生成两个版本。功能 PR 进入 `release/next` 预生产，验收后的大版本通过发布 PR 晋级 `main`。[发布流程](../AGENTS.md)

[联机架构](online-architecture.md)记录匿名身份、漂流瓶、预生产 Worker 与后续双人直连的接口和费用边界。

## 运行顺序

游戏模块通过具名 `import` / `export` 引用状态所有者。新增文件从实际使用处导入。入口保留启动时必须执行的步骤，样式的层叠顺序在 [game.css](../src/styles/game.css) 中声明。

首屏和接舵后都由 `src/render/frame.js` 的 `drawVoyageFrame` 在同一张画布绘制。网页和离线版共用船模、海浪、云雨和闪电实现。清晨薄雾、午后微风、晴朗黄昏、小雨夜航、风暴、雷暴和暴雨每约 11 秒自动轮换，一轮内七种海况各出现一次。普通入口记住上次开场，再次打开从另一种海况开始。首屏只在 `src/startup/departure-passages.js` 指定时刻和游戏天气预设，点击启航即停止换景。启动页（[start-screen.js](../src/startup/start-screen.js)）提供继续、新游戏、自由模式和硬核模式；新开页面时船停泊在存档位置，选继续才启航。其他选项换到对应存档位的页面并直接启航。换船或把航程挪到别处用 `VoyageSurvival.relocate`：写进账本后由恢复流程摆放船只，自由模式的换船和海图传送（[free-sail.js](../src/voyage/free-sail.js)）走这一个入口。提前点击启航会解锁声音并登记一次接舵请求，待启动文件载入、模型解析、海岸纹理及首个游戏画面就绪后执行；录音解码并行进行。海图和图鉴从已准备的资源中取图，离线版使用内嵌数据。

航线入口继续使用 `?scene=13` 等参数，`?test` 供测试显式推进时间。`src/startup/voyage.js` 负责启航与恢复。`src/startup/frame-loop.js` 的 `frame` 先推进模拟，再通过 `src/render/coordinator.js` 绘制。物理更新在 `src/voyage/simulation.js`，风浪演化在 `sea-state.js`，浮动原点随模拟步移动，船位恢复在 `position.js`。两种交付共用这些代码，也沿用原有的 IndexedDB 库名和设置键。每个存档位有自己的账本与进度键（[keys.js](../src/storage/keys.js) 的 `voyageSlot`）：剧情、硬核（`?voyage=hardcore`）、自由（`?voyage=free`）和手册试航（`?practice`）互不读写，读档时补齐船队记录。只有剧情档能导出与恢复备份；硬核死亡先在本机记下标记，下次打开账本前删除整份存档（[hardcore.js](../src/storage/hardcore.js)）。第 3 版备份包含船队与海难记录。

航行循环用浏览器提供的单调帧时间。前台出现长帧时，最多处理半秒墙上时间，手动 3× 最多用其中 0.25 秒推进航行。每帧最多推进 1.2 秒模拟时间，船体每步最多 20 毫秒。每批模拟结束后检查 7 毫秒的处理预算，剩余时间舍弃。连续两次帧间隔在 40–500 毫秒之间，且上一次游戏帧结束到本帧时间戳之间超过 16 毫秒时，可再用超出部分的四分之一，最多追加 9 毫秒。航行、测铅与任务按实际模拟时间推进，手舵和帆索按本帧处理的现实时间更新。页面隐藏、浏览器暂停和模态面板会停住模拟，恢复时从新的帧时间起算。

会暂停航行的面板在开关时重置帧时钟，即使在同一次绘制间隔内打开又关闭。开始循标时，手动查看海图所用的时间不会计入航程。循标中的海图和舱内手记随船继续运行。

每次帧回调最多更新一次音频与面板。天气图和飞沫缓冲在绘制时上传，追赶期间可以继续计算而无需反复上传。`npm test -- frame-pacing` 注入长帧并检查航行、测铅和恢复。

官网的观景页和可操作的游戏共享船体几何、航行动力、海况、相机和绘制模块。修改船壳、帆装或掌舵人时，在 `src/vessels/` 修改几何，`src/render/` 负责上传与绘制。官网通过独立的[观景入口](../src/startup/spectator.js)播放永夜的航行。航线、镜头和三语文字集中在[官网镜头清单](../tools/website-passages.cjs)。

## 修改渲染或玩法

| 改动 | 所属模块和验证入口 |
| --- | --- |
| 改浪高、风向或浮力 | 先检查 `world/waves.js`、`voyage/sea-state.js` 和船体求解。后端只读取这一模拟步的结果。用相同浪相、航向和浮动原点对照 CPU 与画面 |
| 改洋流，或让别的东西随流漂 | `world/currents.js` 的 `currentAt(x, z)` 是唯一的流场，只由位置决定，单位米/秒，+X 向西、+Z 向北。船体、自动水手、漂流物、浮冰、尾迹和海图都读它；离岸约四百米内减为零。`Boat.stream` 是船此刻受到的流，抛竿（拖钓除外）或落水时归零，因为浮漂和落水者还固定在海底坐标上 |
| 改潮汐，或让别的东西随潮升降 | `world/tide.js` 的 `Tide.level` 是唯一的潮位，只由航行时钟 `S.wt` 决定，单位米，从平均水面算起，存档不另记。陆地和海床不动，动的是海面：`Waves.height` 和 `Waves.bind` 写入的 `uTide` 都含潮位，`Islands.chartDepth`、`heightAt` 仍是从平均水面量的海床。算水深用 `Tide.level - 海床高`；要停一阵就用 `Tide.lowest(小时)`。`Tide.turns(n)` 给出接下来的高低潮，`Tide.wetMark` 是岸上还湿着的高度。拿海面高度当浪高用时先减去潮位 |
| 增加海面、雾或其他渲染通道 | 在 `render/passes/` 写具体绘制，在 `render/frame.js` 登记先后顺序。明确使用的颜色、深度和历史。阴影、倒影与主画面读取同一模拟步的姿态 |
| 改画质与资源寿命 | `render/targets.js` 管可变尺寸目标和像素预算，`render/static-targets.js` 管固定目标。网格创建者拥有顶点缓冲，`render/scene/` 管 Three 节点、材质和 VAO |
| 新增港口物件 | 在所属玩法模块向 `HarbourScene.addPortProps` 注册一次收集函数，提供可见实例的稳定标识、网格、世界变换与灯光。可参考打捞物架的实现 |
| 新增海上或岛岸物件 | 归帆湾、漂灯和考古浮瓶在初始化时向 `worldPropCollectors` 注册。每个视图使用自己的可见范围筛选实例，按稳定键提交给同一个 Three 场景 |
| 改存档、钓鱼、登陆等玩法 | 在对应领域模块改状态与输入，从每个模拟步得到画面需要的数据。港务、打捞与任务完成状态仍由航簿持有 |

### 如何接入港口与岛岸内容

正式游戏只有一个帧循环和一个 GPU 设备。模拟步更新风浪、浮力、船位和相机。绘制阶段的所有设备调用都经过 [gpu.js](../src/render/gpu.js)，它按页面外壳打开的设备选择后端：有 WebGPU 时用 [gpu-webgpu.js](../src/render/gpu-webgpu.js)；没有 WebGPU、拿不到适配器或设备、或本标签页的 WebGPU 编译启动管线失败时，[cover.js](../src/startup/cover.js) 改开 WebGL2，用 [gpu-webgl2.js](../src/render/gpu-webgl2.js)（`?gpu=webgl2` 可强制）。两个后端读同一批 WGSL；WebGL2 读的是构建时由 naga 翻译的 GLSL ES 3.00（[wgsl-glsl.cjs](../tools/wgsl-glsl.cjs)），网页版是单独的 `glsl.<hash>.json`，只在 WebGL2 路径下载，离线版内嵌。两个后端共用的渲染状态、目标描述和 uniform 写入在 [gpu-common.js](../src/render/gpu-common.js)。WebGL2 的着色器缓存里没有天空、海面、岛屿和船这五个大程序时（Windows 上的 ANGLE 编译它们要半分钟以上），[startup.js](../src/render/startup.js) 先用它们的简化版本画出第一帧，再在后台编译完整版本，编好后用抖动在 2 秒内淡入替换。主画面与水中倒影各有自己的镜头和目标，同一物件在两个视图中使用同一姿态。网页、离线版和低显存画质运行这套相同的代码。[帧绘制顺序](../src/render/frame.js) · [Three 场景实现](../src/render/scene/index.js)

以起航港的打捞物为例，航簿保存玩家归还了哪些物品。打捞模块从物品类型取得共享网格，按陈列位置生成稳定键，把局部姿态乘以当前浮驳的变换，再将实例交给港口场景。场景按键复用节点，依次提交至倒影与主画面，码头夜灯也照亮架上的物品。这个入口接受由 MeshBuilder 创建、使用船体材质的网格，几何资源与实例键分别管理。新增同类内容只需在玩法模块里组装实例，可沿用同一套相机、遮挡与资源释放流程。[已有物件示例](../src/harbour/shore-salvage.js) · [港口通道](../src/render/harbour-pass.js) · [灯岬实景](https://lonelysail.app/?scene=01)

可以过夜的海滩都在 [beaches.js](../src/camping/beaches.js)：停泊点、沿岸和向岸的坐标轴、能走的范围、潮线、树，以及一处地面能不能支天幕（`refuses`）。[camp-place.js](../src/camping/camp-place.js) 把一片海滩变成可登岸的地点，所有海滩共用一套营地，加一处只在表里加一行，量好水深、坡度和背风。海滩坐标以平地中央为原点，`CampSite` 是同一套坐标轴搬到火塘上。全船只有一张天幕，支在哪里记在锚泊检查点里（`CampLife.pitched`），起锚就收；石圈的位置记在账本（`camp.hearths`），留在岸上。风剪松岛的「林边锚地」同时是手册里的场景航线，其余四处在海图上标着小帐篷（[camp-anchorages.js](../src/navigation/camp-anchorages.js)）。船在沙底抛锚后，登岸按钮切换到步行镜头。营地直接使用海岛地形，`CampLife` 按航行时钟更新火势、风雨和遮蔽。火由柴量决定（[campfire.js](../src/camping/campfire.js)），架在火里的柴写在 [camp-canopy-layout.js](../src/world/camp-canopy-layout.js) 的 `campBillets`，模型和火焰读同一份，火苗从木头上起（[camp-flame-and-smoke.frag.wgsl](../src/shaders/wgsl/camp-flame-and-smoke.frag.wgsl)）。火光照不到的地方由 [fire-shade.js](../src/render/fire-shade.js) 告诉沙地和近景物件：石圈多高量自模型，天幕的柱子和长凳按布局算。柴是每天清晨按种子摆在潮线和林边的漂木与枯枝（[firewood.js](../src/camping/firewood.js)）。地点用 `things()` 列出手边的东西，每样写明位置、大小、够得着的距离和一两件能做的事，[reach.js](../src/camping/reach.js) 按鼠标或视线选中一样，加一种操作只在地点里加一项。近处的地面由岛屿着色器按海滩画（`uBeach`，[island.frag.wgsl](../src/shaders/wgsl/island.frag.wgsl)），散在地上的石头、海草和枯叶在 [beach-ground.js](../src/render/scene/beach-ground.js)。各处夜里独有的东西也按海滩区分：椰洲的浪和脚印发光，红树湾有萤火虫（[fireflies.js](../src/render/passes/fireflies.js)），黑石滩有绕火飞的海燕（[storm-petrels.js](../src/render/scene/storm-petrels.js)），冰脚滩在极夜的月份看得见极光。少数夜里海上会过一盏灯，或者整道浪发蓝光，由 [night-sea.js](../src/camping/night-sea.js) 按海滩和第几夜排定，海面、岛屿、远灯和航海日志都问它。清早潮线上的东西在 [strandings.js](../src/camping/strandings.js)，捡起与入账在同一次事务，外形和船舱里的托盘在 [keepsakes.js](../src/vessels/keepsakes.js)。热食和睡一夜让舀水、修补变快，只算在 [rested.js](../src/camping/rested.js)。这些记录都存在账本的 `camp` 里（[camp-record.js](../src/storage/camp-record.js)）。旧帆布、旧木和毛毯的材质在 [camp-wear.wgsl](../src/shaders/wgsl/camp-wear.wgsl)，和船上共用木纹扫描。近景物件、火焰通道、声音与烤鱼共用这份模拟状态。登岸时营地按需解析火塘 GLB，字节来自文档保留的文件。再次登岸可以从已保留的模型数据重建。返船时营地取消在途请求，释放自有几何、材质与纹理，移除火焰渲染目标和程序。[营地交互](../src/camping/shore.js) · [场景与资源生命周期](../src/render/scene/camp.js) · [素材来源](https://github.com/Ares-X/LonelySail-Assets/blob/main/docs/asset-library.md)

北半球七座旧灯塔开局熄灭，可以登岸修好。[northern-lighthouse-sites.js](../src/world/northern-lighthouse-sites.js) 给每座塔写明点亮的剧情事实（`relight`）、修理步骤（`steps`）、用掉的物料（`supplies`），航标下不能停船的另给停泊点（`berth`）。是否点亮只看账本里那条事实，点灯时和扣除物料在同一次事务写入。风暴海峡塔下的旧石堤在 [old-mole.js](../src/world/old-mole.js)，挡浪（[anchorage.js](../src/voyage/anchorage.js)）、船体碰撞、自动航线和模型用同一条弧线。灯质、海图注记、港里人的话和过夜都读 `towerState()`，一座塔不读别座的事实。每座塔的建筑、灯室高度、门、长凳、登岸点和阻挡在 [lighthouse-forms.js](../src/world/lighthouse-forms.js)，按塔的本地坐标写，朝向由停泊点决定，[keepers-tower.js](../src/world/keepers-tower.js) 按修到哪一步生成网格。石墙、木板、木瓦、檐托、狭窗等部件在 [lighthouse-parts.js](../src/world/lighthouse-parts.js)，廊台和灯室在 [lighthouse-mesh.js](../src/world/lighthouse-mesh.js)。旧石墙的材质在 [aged-masonry.wgsl](../src/shaders/wgsl/aged-masonry.wgsl)，用 `masonry(石料, 石灰剥落的份额, 平面)` 取编号。登岸后的动作在 [tower-life.js](../src/camping/tower-life.js)，文字在 `src/i18n/towers.*.js`。点亮后还能修的设施写在同一份塔数据的 `fittings` 里（料的重量、价钱、工序），哪座塔有就能修哪座，修好的事实名由 `fittingFact()` 给出。料是一种货（[tower-stores.js](../src/harbour/tower-stores.js)），买、退、落海和用掉都走 [freight.js](../src/harbour/freight.js) 的账本事务，用料和记下修好在同一次事务。`piles` 给两根系船桩的位置，[mooring-posts.js](../src/world/mooring-posts.js) 由它算出泊位、首尾缆长和船体碰撞，[anchorage.js](../src/voyage/anchorage.js) 用两根缆的受力把船拉住，没有另设固定状态。塔屋的外观和屋内在 [lighthouse-lodge.js](../src/world/lighthouse-lodge.js) 与 [lodge-room.js](../src/world/lodge-room.js)，外形里写了 `room` 的塔才能进屋，人在屋里时只画屋内那份网格，光照由 `keeper.room` 给出。炉火是营地那套火（[fire-tending.js](../src/camping/fire-tending.js)）换了个屋顶，状态在 [tower-hearth.js](../src/camping/tower-hearth.js)，跟锚泊检查点一起存。地点的 `fireside` 指向手边的火，烤鱼、声音和火焰通道都读它。窗前的预报和海图共用 [forecast.js](../src/navigation/forecast.js)。窗灯和炊烟在 [lived-in-towers.js](../src/render/passes/lived-in-towers.js)。设施全修好、又有系船桩的塔能当海难后的出发点，存档里的 `navigation.berth` 记塔所在的海区名，位置由 [berths.js](../src/voyage/berths.js) 算，货物和打捞仍归上一个港口。加一座塔：写一份数据、一个外形、两种语言的文字，再在 `content/story/world.json` 登记事实和说法。

少见的海上异闻由 [strange-turns.js](../src/world/strange-turns.js) 排班：船上时钟每四小时一段、海图每 6.4 公里一格，同一段时间在同一片水里问多少次都是同一个答案，刷新和反复切换天气改不了它。见过之后的歇息按船上时钟计，和进行中的遭遇一起写进船位存档。[雾中旧船](../src/voyage/fog-ship.js)是第一个用它的，船体在 [vessels/fog-ship.js](../src/vessels/fog-ship.js)，绘制在 [passes/fog-ship.js](../src/render/passes/fog-ship.js)。她隐去时先被更浓的雾盖住，剩下的按 `uVeil` 逐点让给背后的海天。[水下巨影](../src/voyage/deep-shadow.js)没有模型，只是一个位置、航向和深度，由海面着色器的 `deepBody` 沿折射后的视线算到那个深度，把水色和倒影压暗，再在它上方留一片较平的水。它从深处升起，又沉回去，看得见多少全由深度决定。

岛上的树平时是和整座岛一起烘好的交叉面片。除冰岛和沙洲外，[coastlines.js](../src/world/coastlines.js) 和 [landmarks.js](../src/world/landmarks.js) 另记下每棵树和灌木的种类、位置、高度、朝向和迎风程度，走近后由 [near-trees.js](../src/world/near-trees.js) 换成有枝有叶的树，[绘制](../src/render/passes/near-trees.js)按实例批量进行。阔叶树和灌木的骨架是烘好的数据；松树和杉树的骨架由 [conifers.js](../src/world/conifers.js) 首次用到时按轮生规则长出来，种子固定。针叶、枝皮和树皮在 `boat.frag.wgsl` 里画，松、杉的区别写在色调的整数部分（`needleTone`），不另占材质编号。约 26–44 米以内是单片叶子或单束松针，再远是成簇的，190–260 米换回面片；一米出头以下的矮丛数量多，按三成的距离切换。每棵树在这段距离里有自己的切换位置，用同一套颗粒逐点交换，面片和近景树不会同时变。远处面片的颜色按近景树实测调过，改其中一边时另一边要一起看。棕榈和石头仍只有面片。观景包不带近景树。

浮翠环礁的六座红树小岛（`buildAtollGrove`）全部走这条路，树形另有三种红树骨架。支柱根按每棵树的位置由 [mangroves.js](../src/world/mangroves.js) 生成，从弯着的树干分出，落到脚下实际的滩面并伸进沙里 0.6 米，所以高低潮都对得上。它们在离岸约 0.9 公里以内才绘制，第一次靠近时在帧间分步生成，每二十来棵树一份网格，免得哪一帧要上传整座岛；读档到岛边时随挪船一起生成（`Islands.update`），赶在加载页收起之前，再远只剩树干和树冠面片。根上的淤泥线、褐色水膜和藤壶按海拔画在 [boat.frag.wgsl](../src/shaders/wgsl/boat.frag.wgsl) 的 `stiltRoot`，湿痕跟着 `Tide.wetMark` 升降。最外一圈树长在平均海面下半米到上半米之间，灯塔登岸处 15 米内不长。

日影使用一张三层的深度纹理数组（[static-targets.js](../src/render/static-targets.js)，每层 512×512）：第 0 层是船体投影，第 1 层是附近港口物件、灯塔和树冠的投影，第 2 层另给船灯照雾时的船体遮挡使用。[drawWorksShadow](../src/render/passes/vessels.js) 选择相机附近的一组投影物；船停靠在旁边时，第 1 层的范围会纳入船体，但船在日月光下的投影仍画在第 0 层。没有参与投影的树冠时，深度缓存仍有效、目标和泊位货具及世界原点没变、光向未偏出阈值且原拟合仍覆盖当前范围，就复用第 1 层。附近树冠参与投影时会随岸风更新这一层；离开树冠后也会先重绘一次，再恢复静态缓存。船体、港口、岛屿和海面着色器通过 `solidLightAt` 读取同一张图，所以浮驳的立柱、货箱和遮阳篷会在甲板与海面上留下影子，灯塔把影子铺到草坡上。接收面沿法线退后一个纹素，并按受光斜率加大深度偏置，圆柱形的塔身和竖直的板墙在受光面不再出现自阴影条纹。附近没有可用的投影物或日月都未升出地平线时，`uWorksReady` 让接收面不取样第 1 层；缓存仍有效时，一帧没有重新绘制并不表示没有阴影。起航港泊位上的 GLTF 货具两头都接上这一层：木桶、果箱、船箱等在场景渲染器里用一层只写深度的材质补画进第 1 层（Three 的相机直接带上拟合好的光线矩阵，模型矩阵不用再传一套），它们的 PBR 材质经 `shadeVoyageObject` 用同一套 `solidLightAt` 读取两层，所以邻箱和遮阳篷的影子会落到货具上，货具也在甲板与海面上留影；缆绳、抄网这类细件的影子小于一个纹素，分辨不出。风剪松岛营地和漂流灯等世界物件保留各自的着色器，不参与这一层。

实体材质对天空的反射由 `envK` 统一分类：每种船体材质在 `src/shaders/wgsl/` 里船体着色器的材质分支里说明自己返回多少预过滤天空，分类表列出未自行说明的材质；没有列出的材质只保留原有的边缘光，不会扣减天空。新增材质 `paintedPlank`（油漆之下的浮驳壳板，水线以下保持湿润并积出盐线）和 `uprightBoard`（竖板货箱）。[阴影取样](../src/shaders/sky.js) · [物件阴影的拟合](../src/render/passes/vessels.js)

## 显存与中断恢复

`src/render/targets.js` 负责画面尺寸、抗锯齿和缓冲区寿命。调整窗口会合并相邻的重建请求。显存紧张时先保留必需的颜色和深度目标，申请失败才降低像素预算。首次上下文丢失后，本标签页会以低显存配置重启一次；再次中断会等待玩家手动重试。

自由航行把中断时的绝对船位、航向和帆态临时放在当前浏览器历史条目，恢复首帧后消费。货运、邮班等任务沿用自己的航簿检查点。中断处理在 `src/startup/graphics-recovery.js`，船位的保存和恢复在 `src/voyage/position.js`。

锚泊记录另存锚点，刷新时用当前船型和载荷复核水深与回转余量。从营地恢复会回到锚位，可再次登岸。自由航行和锚泊的船位检查点都携带本航次的日志标识和启航时间。日志正文、发现、归帆湾装饰和海图实测记录由 IndexedDB 航簿保存，随存档备份导出。[锚泊检查点](../src/voyage/anchorage.js) · [日志](../src/journal/voyage-log.js) · [航簿](../src/storage/ledger.js)

远海云雨的体积计算沿方位分 16 条更新。每条轮流写入两层图集，天空、海面及远景采样时在 0.32 秒内平滑过渡，统一插值光照、覆盖率、雨量和预乘距离。条带接缝和 360° 环绕两侧分别按各自进度采样。缓存启用、时间跳转或相机迁移时直接重建；同一时刻重复取样不会推进历史。两层图集较原版增加约 9 MiB（RGBA16F）或 4.5 MiB（SRGB8_ALPHA8）。只在过渡区域对两层取样，捕获频率、体积采样次数和固定帧缓冲数量不依赖窗口尺寸。

## 验证

`npm test` 运行项目的航行和渲染检查。`npm test -- web-entry startup render-memory` 检查网页入口、早点击、离线启动和显存不足后的恢复；设备丢失另用 `node tools/webgpu/robustness.cjs --test=loss`。涉及海面或船模时，固定船位、时刻和浪相对照原版；涉及存档时，加跑 `npm test -- save-archive save-album voyage-storage`。实机截图和性能报告保留在仓库外。网页入口测试操作正式产物的按钮、海图和下载文件。需要固定海况、推进模拟或读 GPU 计数器的检查使用单独的诊断构建，相应探针在 `tools/qa-bindings.cjs` 中声明。

`npm test -- film-response` 检查最终合成的有限场景色、雨弓，以及暮光与风的逐帧连续。

## 船边的水

船边的水是一条因果链，每一环只读上一环的结果，没有单独的触发条件：

1. `src/world/hull-water.js` 记下每个模拟步的船位和姿态，交给绘制阶段。
2. `hull-imprint` 把船壳按当前姿态压进水里，逐格写出压到水下多深，双体船的两个船体各算各的。和上一步的差就是这一步推开的水。
3. `hull-evolve`、`water-fft`、`hull-spectrum` 把推开的水当作深水波往前推一步。每个波长按 ω²=gk 精确走，所以船头浪、横波和船后的 V 形都由船的运动产生，停船后浪自己离开。窗口为 512² 格，小船每格 8 厘米，窗口跟船，水留在世界里。选傅里叶而不选浅水方程，是因为浅水方程里长短波同速，出不来开尔文尾波；逐格的 iWave 卷积在长波上误差大。
4. `hull-climb` 算贴着船壳爬升的水：船板推水的速度决定水爬多快，船在这一处吃水多深决定水脊多厚、多高（Noblesse 等，J. Fluid Mech. 600，2008 的船首波公式）。深水波给不出这一段，因为推开的水要靠重力波才能从船底下漏出来。水脊是逐格的水柱，各带自己的速度，向外倒；堆高了就靠自重塌开、向四周流，不会聚成尖锥；塌多快看约一米宽的整体坡度，小起伏不算，否则会自己荡成一排折痕。`hull-raise` 把它叠到水面上，滤掉网格画不出的尖峰；船壳里面的水面接着壳外的高度平着延伸，否则网格会在水线上露出三角尖片。船头往下砸时，外飘的船壳再按下落速度把水顶起来；船首柱正前方的水向两侧分开。
5. `hull-froth` 在浪面太陡处、水脊顶上和落回处生成白水，船身划过后合拢的那片水（第 2 步里深度为负的格子）也会搅出白沫，船越宽、船速和短浪的水速越大就越多；气泡在平静水里大多溶解或一浮上来就破，短浪越急，留成水面薄沫的越多：堆起的厚度、留下的薄沫、水下的气泡和湍动，随水的流速移动，在原地老去；湍动的水很稠，会抹掉一两米长的短波，涡自己鼓起的小坡也算在内，否则小坡又被当成破浪，船后就一直白下去；泡沫变薄时先成片破开，再只剩细丝。花纹按船边的水挪动之后的位置铺，只跟着水的缓慢流动走，不跟小涡，否则会被拉成一道道笔触。船板刚顶起的水墙来自水下，正面是清的，会把旧泡沫甩在身后。`bubble-raft` 是烘焙一次的泡沫花纹。
6. `spray-evolve` 从船壳和水面的交线、从水脊顶上抛水，力度由船壳对水的相对速度和迎水面决定；水大多成片飞出，边飞边散成一颗颗水珠落下；`spray-blobs` 按水珠相对船的速度和 1/250 秒快门画拖影，面积摊开多少就淡多少。`spray-landing` 把落点的水和下落速度还给第 3、5 步。
7. `ocean.vert` 用船边约 10 厘米的细网格抬起水面，`ocean.frag` 给白水按厚度受光。

快进时船边的水停算，恢复后从静水重新长起来。声音、舷边积水等需要船头迎水强弱的模块读 `Boat` 的状态，不读显存。

## 立体的碎浪

岩岸的卷浪和外海大风里破碎的浪峰共用一套截面、着色和飞沫，只是破在哪里、怎么破由各自的模拟决定。

### 岩岸

只有测过传播场的岩岸（登记在 `ShorePropagation.sites`，现在是石林和月门岩）有立体的碎浪，其余海岸只有水面上的泡沫。

1. `src/world/shore-rays.js` 在传播场算好后，从迎浪一侧并排放出射线，沿到岸时间的梯度走，每 0.2 秒一步。各条射线的同一步在同一道浪峰上，所以画出的浪峰和海面、薄沫是同一个相位。
2. `src/world/shore-breakers.js` 每帧算出各道浪峰走到哪一步。浪高取外海长浪在这条射线上的高度，按 Komar 和 Gaughan 的公式换成碎浪高度；浪高到水深 0.78 倍就破。水深沿岸不同，破碎就沿浪峰一段接一段地走。破波相似参数（坡度与波陡之比）决定抛不抛浪唇：缓坡只从浪顶漫下白水，陡坡抛出浪唇，再陡只涌上去。没有按地名写的特例，也不看镜头位置。
3. `shore-breaker.vert.wgsl` 按这些数摆截面：背坡、浪唇上下两面、前脸和前方的水。浪唇以波速的一半离开浪峰，受重力下落；落水后空腔合拢，变成翻滚的白水往岸上推。截面立在 `sea-point.wgsl` 算出的海面上，和海面网格同一套位移。浪峰在离船四十多米处开始放低变缓，到船边只剩普通涌浪；镜头比浪低时，最后几米也不抛浪唇，浪从镜头下面过去。
4. 水色、天空反射、细波、海床和残沫都调用 `sea-light.wgsl`，海面 `ocean.frag.wgsl` 用的也是这一份，阵风共用 `wind-patches.wgsl`；改海水的着色改这一处，两边一起变。碎浪自己只加薄处透光、浪唇下的暗处和白水。这份着色不便宜，所以截面按屏幕上的大小分四档疏密，WebGPU 还先只写一遍实心水面的深度，被挡住的水不再着色。JS 侧由 `src/render/sea-light.js` 统一绑定。
5. 浪唇落水的半秒里按落点分几次抛出飞沫，之后滚浪前沿还零星带起一些，和礁石飞沫共用 `rock-surf.js` 的水滴份额。白水过后留下的薄沫由 `ocean.frag.wgsl` 画。

### 外海

`src/world/storm-breakers.js` 用海面同一组波算出浪峰处水质点的速度和浪峰自己的速度，前者追到后者的一定比例就破，所以破的总是当时最高最陡的浪峰。破碎从那一点沿浪脊往两边传开，随浪前进，浪峰缓下来就停，残沫再留几秒。多数浪只从峰顶往下漫白水；破的时候还在急剧变陡的少数几道会抛出一小段浪唇。风把破碎浪峰上的细水吹向下风。浪峰按世界坐标保存，搜索围着船进行，镜头转动和浮动原点搬动都不会触发或取消一道浪；离岸 60 米内不处理。

截面里的 `form.w` 是白水沿前脸往下淌多远（以浪高计）：岸边的滚浪抱成一团，外海的白水顺着坡面摊开，着色也由它在两种样子之间过渡。

浪只有样子，不改海面高度、船的受力、碰撞和水深。

## 海水与云光的实现参考

- 岩岸浅水从 `uShoreSurvey` 读取船只测深所用的海床剖面。波面法线决定视线在水底的落点，阳光入水和海床反光返回水面的两段路径分别计算颜色衰减。[Tideline 的水下折射](https://github.com/ProfRino/tideline/blob/7999581dcd61e158e8277d9b54592b45c790e2b3/src/tideline.js#L713-L729)
- 浅滩上的光网由 `src/render/passes/sun-net.js` 每帧画出：一张光线网格穿过一小片细浪，按折射落到海床，三角形被挤小多少就亮多少，折叠处叠加，平均亮度始终是 1。三个深度各画一张，深处用更长的浪，网眼更大。近处没有晒得到太阳的浅滩时不画。水下神殿头顶的海面读同一组细浪的坡度。浅水里怎么用这张网由 `sea-light.wgsl` 的 `netOnBed` 决定：大浪把光聚成一片一片，网眼有大有小，太阳低、水深、下雨或阴天时变淡。
- 沙滩的水边由陆地和海面共用一份着色（[strand.wgsl](../src/shaders/wgsl/strand.wgsl)），水到哪里、浪推多高、泡沫、薄水、湿沙都只在这里算。地形网格的格子有十几到四十米，直接拿它和海面相交会露出直边，所以 [strand.js](../src/world/strand.js) 每帧在镜头周围补两张平滑过的岸边水深图（每格 1 米和 6 米），存高度、沙的多少和沙色。平滑沙面在水下的地方陆地网格让开，在水上的地方海面网格让开（`strand-bed.wgsl` 的 `underStrand` 和 `overStrand`，深度、着色和多重采样各阶段都要用）。这张图只管画面，搁浅、测深和靠泊仍用原来的地形函数。玄武岩、冰、淤泥和没有沙的岬角不走这一份，见 `strandSand`；两处营地例外，黑石滩铺黑砾，冰脚滩铺灰雪泥。冰岸的网格比真实坡面低，那里沙量压在一半以下，海陆都不让，由深度决定。夜里发光的浪由 `uSeaFire` 控制（`Strand.fire`）。
- 破浪会在退下去的水面留下残沫。海面顶点着色器用现有波速重建同一水团在两个较早时刻的挤压程度，片元着色器用它调整泡沫覆盖。[SeedOcean 的泡沫补充与消散](https://github.com/reed-soul/SeedOcean/blob/115e0ba0d79c46fcb1a0fe27df2046651aa2c103/src/core/fft/maps.js#L63-L86)
- 层云和积云共用随透光率变化的间接散射近似。天空和海面倒影复用同一组云光函数，太阳移动时两者的受光方向一致。[Takram 的云内多次散射](https://github.com/takram-design-engineering/three-geospatial/blob/b012ad06d858fc035d88aacfd73f092f93c994e4/packages/clouds/src/shaders/clouds.frag#L397-L415)

`src/diagnostics/` 是玩家可开关的性能诊断（#435）：`stats.js` 是无 DOM、无 GPU 的环形缓冲与百分位；`telemetry.js` 是只在开启时存在的采集器，由 `frame-loop.js` 每帧调用，并通过 `gpu.js` 的 `observeGpu` 接收提交计数；`report.js` 组装面板数字与本地 JSON 报告；`panel.js` 是设置开关与 DOM 面板。网站观景页的包不经过这个目录。说明见 `docs/performance.md`。
