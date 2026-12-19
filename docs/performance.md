# 航行性能基线

性能工具通过无头 Chrome 运行正式游戏的动画帧循环。海况、船钟、船只与周围生物在预热和采样期间照常推进。每轮独立创建浏览器上下文，使用相同的玩法随机种子 9848 和场景起点。固定航线和永夜通过试航入口复现作者设定的船型与海况。港口和栈桥保留新玩家入口的船型。跨版本对照时，请核对报告中的 `initial.ship`、`final.ship` 及场景画面。

当前工具默认从本次检出的源码生成带采样钩子的独立 QA 单文件，保存在 `output/qa/lonelysail.html`。对照两个模块化版本时，分别检出并运行采样器，或用 `--file=<对应版本的 QA 单文件>`。发布用 HTML 省略这些内部钩子。旧版经典脚本单文件仍可直接传给 `--file`，工具从本地 Git 历史取出固定于 `dccb53a` 的采样器，在临时目录内运行。两条路径都输出 v5 报告，并记录采样器提交、游戏文件哈希与 `instrumentation`。

```sh
npm ci
npm run build
node tools/performance-baseline.cjs --scenario=all --warmup=30 --seconds=30 --output=output/perf-all.json
node tools/performance-baseline.cjs --scenario=storm --width=1280 --height=720 --quality=1 --rounds=3 --warmup=30 --seconds=30 --raw --output=output/perf-storm.json
```

`all` 依次运行港口、无风海面、灯岬暴雨、双脊冰川、礁坡船钓、拉莱耶和永夜。默认沿用游戏的自动画质，`--quality` 固定渲染比例。`--seconds=1800` 可连续记录单个场景半小时。对照两个构建时，分别指定 `--file=离线文件路径` 和各自的输出文件，保持场景、视口、DPR、预热、采样时长及画质一致。HTML 的 SHA-256 标识每次实际测试的构建。工具向尚未支持玩法种子的旧版注入同一条 Mulberry32 序列，便于复现此前的视点和物件。

## 读取报告

报告记录首次画面就绪时间、rAF 帧间隔 p50/p95/p99、长帧比例、CPU 模拟和绘制提交耗时、游戏时间、有效航速、实际画布尺寸、画质变化、显卡与渲染器信息。绘制提交频率与间隔单列，便于观察节能限帧或空回调。首次就绪从页面导航开始计时，同一进程内的驱动缓存可能跨轮复用。CPU 提交时间可能包含驱动阻塞。无头 rAF 描述浏览器的帧调度，实体屏幕呈现、移动设备温度与功耗需在相应设备上测量。

`--raw` 保存逐帧数据和实际返回的 GPU 样本。每轮结束后工具写出 JSON，全部结束时 `complete` 为真。`acrossRounds` 汇总有效轮次的最小值、中位数和最大值。运行中出现页面隐藏、帧数不足、上下文丢失或脚本错误时，该轮标记为失败。构建文件、原始数据和截图可放在忽略跟踪的 `output/` 目录。

`--visuals=目录` 在全部计时结束后另开会话，将同一模拟步数的世界画面保存为 PNG，再用正常 rAF 录制 10 秒 WebM。对照不同构建时分别指定录像目录。录像使用 Playwright 的 FFmpeg，可通过 `npx playwright-core install ffmpeg` 安装。

可用两位航线编号（`--scenario=01` 至 `--scenario=20`）单独复测同一条试玩航线。例如，`--scenario=04` 会按设计的船只和天气进入灯岬暴雨。对照海面裁剪时，同时核对实际画布尺寸。海面按 16 个扇区提交视野内的部分，船体接触区的网格在索引缓冲里留作零面积三角形，一帧通常是 3 到 4 次绘制。

## 首次启航的阶段诊断

```sh
mkdir -p output
node tools/startup-profile.cjs --mode=normal --rounds=4 > output/startup-normal.jsonl
node tools/startup-profile.cjs --mode=safe --rounds=4 > output/startup-safe.jsonl
# 可切换为有窗口的 Chrome，核对正常桌面路径实际使用的 GPU（需图形会话）
node tools/startup-profile.cjs --mode=normal --rounds=4 --headed > output/startup-normal-headed.jsonl
```

采样器以 960×600 CSS 像素在本机回环地址提供当前源码的网页构建，关闭 Service Worker、阻断外部请求，每轮重新启动 Chrome，默认无头运行。`bootMs` 分别记录 WebGL 上下文、首帧提交、界面就绪与工具发起启航后的实际开船；「首帧提交」不等于实体屏幕完成呈现。WebGL 调用毫秒数是 JavaScript 观测到的阻塞时间，也可能包含等候之前提交的 GPU 工作，不能直接当作着色器执行耗时。输出仅写本机；报告可能包含显卡/驱动名称，分享前先自行核对。跨版本请在同一台机器、同一浏览器、同一种子与画质交错运行，保留失败和慢样本。软件渲染对比不能代替发生故障的设备，也不衡量长时间航行稳定性。

`startup` 同时记录初始化前安装的 GPU 设备丢失监听、主文档导航与事件当时的启动状态。只观察，不触发恢复；失败样本也保留该记录。

## GPU 通道

```sh
node tools/performance-baseline.cjs --scenario=storm --width=1280 --height=720 --quality=1 --warmup=30 --seconds=30 --gpu-passes --output=output/perf-storm-passes.json
```

自动画质使用游戏按需返回的整帧 GPU 样本。`--gpu-passes` 在固定画质下轮流测量整次绘制，以及海面、阵雨图集、天空与场景倒影、船影、港口物件与灯塔的阴影、天空、海雾、飞沫和后处理。港口阴影只在相机 700 米内有可投影物件、且光线或视野变化后才重画，远海场景该项留空，靠港时样本数也远少于其他通道。每个采样帧至多提交一次异步 GPU 查询。报告记录各通道样本数、计时中断和丢弃的查询。某个通道未绘制时，其耗时留空。驱动缺少计时能力时，CPU 与 rAF 数据仍可使用。

ANGLE Metal 的查询边界会影响命令缓冲区提交，细分耗时应结合单独采集的正常帧间隔解读。[WebGL 计时扩展](https://registry.khronos.org/webgl/extensions/EXT_disjoint_timer_query_webgl2/) · [ANGLE Metal 查询实现](https://chromium.googlesource.com/angle/angle/+/refs/heads/main/src/libANGLE/renderer/metal/QueryMtl.mm)

## 实时诊断面板

设置里的「性能诊断」开关（手册「声音与画质」页）、画面右上角菜单下方的淡色 `Perf` 按钮（同一个已保存的设置，刷新后保留）或网址参数 `?telemetry=1` 打开；默认关闭，网站观景页没有。网址参数只对当前页面有效，不写入设置。打开后画面右侧中部出现一个小面板：标题行带有 FPS、帧间隔 p95 与整帧 GPU 时间，点 `Collapse` 收成一行，点 `Report` 再展开。窄屏和触屏默认收起，上方是菜单、罗盘带和提示，面板改放在帆装按钮上方并向上展开。面板只由 DOM 文本与 CSS 宽度条组成，每 100 毫秒改写已有节点，没有画布、模糊或额外 GPU 通道。卡片版式参考了 [webgpu-virtual-mesh](https://github.com/ericflo/webgpu-virtual-mesh)（提交 563e2b04，Apache-2.0）的遥测面板，代码与样式为本项目自写，没有取用其源码。

关闭时不采样：没有环形缓冲、没有额外时间戳查询、没有逐通道计数，`gpu.js` 里只剩每次调用一次空值比较。显存账本例外：`makeTexture` / `makeBuffer` 建立资源和 `destroy()` 时各加减一次计数，不分开关，这样打开面板时就能看到此前建好的资源。打开时才分配固定长度的环形缓冲（帧样本最多 7,200 个，约 30 秒；GPU 样本 512 个；低频事件 64 条），百分位只在面板刷新或导出时排序。统计函数在 `src/diagnostics/stats.js`，没有 DOM 与 GPU 依赖，单元测试是 `tools/telemetry-stats.test.cjs`。

### 各项数字的含义与限度

| 项目 | 含义 | 限度 |
| --- | --- | --- |
| 帧间隔 mean / p50 / p95 / p99 | 可见页面里相邻两次动画帧回调的间隔，毫秒；FPS 取均值的倒数 | 暂停、后台和第一帧不计；节能模式跳过的帧仍计入，「呈现 FPS」另算实际绘制的帧 |
| 1% low | 最慢 1%（至少一帧）的帧间隔均值折成的 FPS | 是尾部平均，不是 p99 |
| 长帧 | 间隔大于 40 毫秒、大于 100 毫秒的帧数 | |
| 帧回调 CPU | 一次 `frame` 回调的 CPU 毫秒（模拟、绘制提交与其余）；另列模拟与 `render()` 提交 | 提交时间可能含驱动阻塞，不是 GPU 时间 |
| GPU 整帧 | `timestamp-query`：最后一个通道的结束减第一个通道的开始，约每 200 毫秒取一帧，异步读回，读回未完成就跳过，绝不等待 GPU | 设备没有此功能时显示 N/A，不用 rAF 或 CPU 时间代替；Chrome 把时间戳舍入到 100 微秒 |
| GPU 通道 | 同一次读回里每个通道自己的起止时间，只列当前渲染配置里取到样本的通道，条形取最近 64 个样本的 p50 | Apple GPU 上各通道区间互相重叠，**不可相加，仅供同配置内相对比较**，只有整帧可信；条形以最长一项为满格 |
| 通道 / 绘制 / 三角形（每帧） | 本帧经 `gpu.js` 的 `beginPass` 与 `draw` 提交的数量，按通道标签分为主视图、倒影、阴影 | 提交数，不是光栅化或剔除后的数量；`generateMips` 与深度解析这类工具通道只计通道数 |
| 画质档与内部分辨率 | `RenderResolution` 的档位（high / medium / low）、等级、场景缓冲实际尺寸、画布尺寸、DPR | |
| 档位切换 | 目标重新分配或档位变化的时刻与前后状态，最近 16 次 | 自适应画质请求新档位后要等该档管线编译完才生效，记录的是生效时刻 |
| 管线编译中 | `tierPipelines` 里已开始、尚未完成的异步编译数 | 只含档位切换触发的编译 |
| 资源（估算） | 页面载入以来经 `makeTexture` / `makeBuffer` 建立且尚未 `destroy()` 的数量与估算字节（尺寸 × 格式 × mip × 采样数） | 估算，不是驱动报告的显存占用；画布自身的交换链不计；未知格式只计数 |
| 诊断结论 | 面板最上方。`src/diagnostics/diagnosis.js` 只读报告里的数字，给出瓶颈（GPU / CPU / 帧调度 / 无）与依据，再列通道构成、固定与像素开销、最重的部分、环境（安全模式、最低档、节能、电池、集成显卡、第二块显卡、软件适配器、窗口未占满）、卡顿与长任务、GPU 时间随时间上升 | 规则与阈值见源码；数据不足时只说缺什么，不下结论。单元测试 `tools/telemetry-diagnosis.test.mjs` |
| 主场景逐项 | 点 `Full diagnosis` 后，在当前场景缓冲尺寸与一半像素（线性 ×0.707）下各做一遍：全开，再轮流关掉画面的六部分（海面；陆地、船与港口；天空、闪电与雾幕；索具；雨、浪花、灯光与漂浮物；海雾与营火），每种状态 3 轮 × 8 帧，取整帧 GPU 时间中位数。与全开相减是该部分省下的毫秒；两种尺寸联立得到固定开销与每百万像素开销（计时噪声会让直线越过零，开销按 [0, 全部] 截取），并推算 60 帧所需的分辨率 | 各部分共用深度与重叠，省下的时间相加不等于主场景；测量约 50 秒，期间画面被遮住，自适应画质暂停调整（`RenderResolution.held`、`measureScale`）；测量中画出的帧不计入帧与 GPU 样本，30 秒窗口相应往前延伸，复制报告时的统计仍是正常航行的画面；没有 `timestamp-query` 时改用帧间隔，受垂直同步取整影响 |
| 流式 / 稳定 | 海岸地块、景物、林木、岸线任务的排队数，驻留景物数，待用模型数，设备丢失次数，是否安全模式 | 失败数与传输字节没有现成来源，显示 N/A |

同一帧的计时请求由 `gpu.js` 的 `timeNextFrame()` 合并：画质控制器与面板同时请求时共用一次读回，控制器的行为不变。

### 导出报告

面板用英文显示读数、完整诊断结论和最近事件的类型。导出的结论与事件原文不变。面板底部的 `Copy report` 和 `Download JSON` 都会得到同一份本地 JSON，不上传。启动失败、没有 WebGPU 或显卡中断时，报错框里有「复制诊断报告」：不需要先打开面板，内容是 `lonelysail-failure/1`（报错文字与技术细节、失败阶段、浏览器与客户端提示、WebGPU 是否存在、适配器描述与支持的功能、是否安全模式与最近一次设备丢失），游戏模块已载入时再附上 `game`（面板开着为完整报告，否则为不含帧历史的基础报告）。内容只有计时、计数、图形配置、浏览器给出的适配器描述与系统信息（系统和浏览器版本、处理器核数、内存档位、屏幕），没有存档内容、船位坐标或玩家身份。设备丢失时页面会以低显存模式重载一次，丢失前保存的紧凑快照（最近 30 秒摘要与 12 条事件）留在本标签页的会话存储里，重载后面板提示 `Previous interruption recorded`，导出时放进 `previousSession`。

`schema` 为 `lonelysail-telemetry/5`（第 2 版起逐通道时间按渲染配置分开保存，第 3 版加入 `system` 与 `backend.capabilities`，第 4 版加入 `context`、`breakdown`、安全模式成因与常驻显存账本，第 5 版加入 `diagnosis`、`environment`、`trend`、`cpu.longTasks` 与两种尺寸的完整诊断），顶层字段：

- `diagnosis`：`bottleneck`（`gpu`、`cpu`、`pacing`、`none`、`unknown`）、`summary`（一句话结论）、`findings`（每项 `topic`、`text`）、`missing`（还缺哪些数据才能判断）。

- `generatedAt`、`uptimeMs`、`windowSeconds`（30）。
- `build`：`id`（网页版取游戏脚本文件名中的 16 位指纹，单文件版为 null）、`edition`（`web` 或 `single-file`）、`userAgent`。
- `system`：浏览器报告的系统信息（`src/diagnostics/system.js`）。`source` 为 `client-hints`（Chromium 系，版本精确）或 `user-agent`（Safari、Firefox 只能读用户代理字符串，macOS 版本固定报 10.15.7）；`os`、`osVersion`、`browser`、`browserVersion`、`architecture`、`bitness`（仅 Chromium 系）、`mobile`、`cpuCores`、`memoryGB`（仅 Chromium 系，取整到 2 的幂、最多 8）、`screen`（`width`、`height`、`colorDepth`）、`colorGamut`（`srgb`、`p3`、`rec2020`）、`hdr`。Windows 的 `os.version` 写成 `11 (15.0.0)` 这样，平台版本 13 及以上是 Windows 11。
- `environment`：`battery`（`charging`、`level`；浏览器不提供时为 null）、`integratedGpu`（按适配器推断，Intel 非 Arc 与 Apple 为 true，其余 null）、`secondAdapter`（低功耗模式下浏览器会选的另一块显卡，与当前相同则为 null）、`lowPowerSameAdapter`、`window`（`width`、`height`、`fullscreen`、`fillsScreen`）、`visible`、`probedAt`。电池与低功耗适配器在面板打开和完整诊断前异步探测。
- `backend`：`api`（`webgpu`）、`adapter`（`vendor`、`architecture`、`device`、`description`）、`timestampQuery`、`maxTextureDimension2D`、`capabilities`（`fallbackAdapter`（软件适配器为 true，浏览器不报时为 null）、`canvasFormat`、`features`（设备已启用）、`adapterFeatures`（适配器支持）、`limits`（纹理尺寸、缓冲与绑定、颜色附件、计算工作组等 11 项上限）、`wgslLanguageFeatures`）。
- `graphics`：`tier`、`automatic`、`level`、`eco`、`safeMode`、`canvas`、`internal`、`devicePixelRatio`、`pixelLimit`、`configuration`（当前配置的 id）、`pipelinesCompiling`、`switches`（每项 `t`、`fromLevel`、`toLevel`、`fromTier`、`toTier`、`from`、`to`）。
- `context`：画面在做什么，不含位置。`scene`、`practice`（网址参数，无则 null）、`activity`（`fishing`、`temple`、`naturalist`、`trial`、`survival`）、`ship`（船型 id）、`seaRegion`（海况分区 id）、`weather`（`preset`（选定的天气名，自然天气为 null）、`hour`、`clockPaused`、`storm`、`rain`、`fog`、`cloud`、`lightning`、`wind`）。
- `frame`：`paused`、`intervalMs`、`presentMs`（各含 `count`、`p50`、`p95`、`p99`、`mean`、`max`、`onePercentLow`、`over40`、`over100`）、`rafFps`、`presentFps`。
- `cpu`：`callbackMs`、`simulationMs`、`submitMs`（同上结构）、`longTasks`（最近 30 秒超过 50 毫秒的主线程任务 `count`、`totalMs`、`maxMs`；Safari 与 Firefox 不报，为 null）。
- `gpu`：`supported`、`wholeFrameMs`（不支持时为 null）、`sampleAgeMs`、`requests`、`samples`、`passes`（只含当前配置里取到样本的通道，每项 `label`、`role`、`config`、`gpuMs`（该配置里最近一次）、`gpuAgeMs`、`gpuSamples`（该配置里的样本数）、`draws`、`triangles`）、`passesAdditive`（恒为 false）；`wholeFrameMs` 也只取当前配置最近 30 秒的样本。
- `configurations`：最多保留最近 6 个渲染配置（画质档 + 是否 ×4 多重采样 + 内部分辨率，任一变化即新配置），每项 `id`（如 `high · ×4 · 1329×815`）、`tier`、`multisampled`、`width`、`height`、`current`、`sinceMs`、`intervalMs`（`count`、`p50`、`p95`，该配置下的帧间隔）、`wholeFrameMs`（`count`、`mean`、`p50`、`p95`）、`passes`（每项 `label`、`role`、`samples`、`mean`、`p50`、`p95`（最近 64 个样本）、`last`、`lastAgeMs`）、`graph`（每个通道标签一项，开通道时记一次：`colour` 数组每项 `samples`、`loadOp`、`storeOp`、`resolve`，`depth` 为 `samples`、`loadOp`、`storeOp` 或 null）。面板的逐通道条只列当前配置里取到样本的通道，卡片标题写明配置与样本数；换档后上一配置独有的通道（如 ×4 才有的 `depth resolve`）不再出现。
- `trend`：每 10 秒一点、最多 30 点（5 分钟）：`t`、`gpuP50`、`intervalP50`、`level`、`configuration`，看同一配置下 GPU 是否随时间变慢。
- `geometry`：`drawsSubmitted`、`trianglesSubmitted`、`passes`、`byRole`（`main`、`reflection`、`shadow`）。
- `resources`：`estimated`（true）、`since`、`textures`（`count`、`bytes`、`unknownSize`）、`buffers`（`count`、`bytes`），均为当前存活。
- `breakdown`：未测量时为 null；测量后为 `measuredAt`、`method`（`gpu timestamps` 或 `frame interval`）、`configuration`、`samplesPerState`、`full` 与 `half`（`width`、`height`、`pixels`、`frameMs`、`scenePassMs`（`scene` 与 `scene late` 之和）、`passes`（各通道中位数））、`frame` 与 `scenePass`（`fixedMs`、`perMegapixelMs`、`pixelShare`）、`parts`（按省下时间降序，每项 `id`、`label`、`savedMs`、`savedHalfMs`、`share`、`fixedMs`、`perMegapixelMs`、`pixelShare`）。
- `streaming`：`coast`（`tiles`、`scenery`、`groves`、`shoreJobs`、`resident`）、`modelsAwaitingUse`、`failures`（null）、`bytesTransferred`（null）。
- `stability`：`deviceLostEvents`、`safeMode`、`safeModeCause`（非安全模式为 null；`device lost` 为本标签页发生过设备丢失，`address` 为网址带 `graphics=safe`，`tab session` 为本标签页的会话标记）、`lastDeviceLoss`（`src/startup/graphics-recovery.js` 在丢失时记下的原因、当时的画布与内部尺寸、等级、是否已在安全模式，无则 null）。安全模式持续到标签页关闭，只删网址参数不会退出；手册设置页的「按原画质重新启航」才会退出。`events`（至多 64 条，`t`、`kind`、`text`）、`eventsDropped`；`previousSession`（无则 null）。

未取得的数一律是 null（面板显示 N/A）。`tools/telemetry-smoke.cjs` 按这份结构校验导出，并检查没有位置或存档字段。验证命令：`node tools/telemetry-smoke.cjs`（浏览器，覆盖开关、折叠、导出、完整诊断、报错框的诊断报告、无时间戳查询、暂停、缩放、强制切档与设备丢失快照）、`node --test tools/telemetry-stats.test.cjs` 与 `node --test tools/telemetry-diagnosis.test.mjs`。

## 逐项开关归因

`render-ablation.cjs` 靠包装 WebGL 的绘制调用逐项关掉着色程序，随 WebGL 一起移除。下面的数字是迁移前 WebGL 基线上的测量，没有 WebGPU 上的对应复测。

2026-12-09 在 Apple M3 Max、无头 Chrome 158（ANGLE Metal）、高档 1280×720 上，晨航 16 的整帧约一半花在已测绘岛屿的片元着色上，而这些岛屿只占画面一条窄带。贴近海平面看地形时三角形被压成细条，4× 多重采样下一个像素被几个三角形各着色一次。关掉多重采样后同一着色约为原来的五分之一。

倒影目标先写陆地深度再着色，深度为 24 位。近平面 0.3 米、远平面 60 公里时，16 位深度在 500 米处的分辨率约 13 米，3 公里处约 460 米，远处的山脊层层通过深度测试，各自跑一遍完整的陆地着色，远近遮挡也不稳定。同一帧内对照，无风 02 的倒影陆地片元由 21,967 降到 8,980（覆盖 8,932 个像素），暴雨 04 由 5,662 降到 2,464；旧配置的整帧耗时是新配置的 1.21、1.13、1.20、1.20 倍（无风、暴雨、冰川、港口，各 32 对）。

多重采样且使用半浮点颜色时，陆地和海面先在单采样的合成目标里逐像素着色一次，alpha 写入到眼睛的距离（陆地为正，海面为负）；多重采样通道再用同一套顶点画一遍，每个片元取距离最接近自己的那个像素（本像素或四邻），因此山脊、海岸线对天空和海面的覆盖率仍由多重采样决定。合成目标本来要等场景画完才接收解析结果，这一步不增加附件。单采样的低档与 8 位回退路径保持原样。

| 场景 | 陆地在多重采样通道内着色时的整帧耗时（相对现在） | 四分位 |
| --- | ---: | --- |
| 晨航 16 | ×1.67 | ×1.52–×1.96 |
| 风剪松岛 08 | ×1.37 | ×1.33–×1.51 |
| 灯岬暴雨 04 | ×1.23 | ×1.18–×1.31 |

只有陆地走图像时，同一帧上对照两条路径：灯岬暴雨 26,058 个陆地像素最大相差 3/255；风剪松岛 80,718 个陆地像素中 141 个相差超过 3/255，最大 14/255。此后同样的开关显示，灯岬暴雨里场景倒影占整帧一半以上，海面着色约三成。

远处的海面网格同样是细条：环距按半径的 3.4% 增长，眼高 4 米时 100 米外一圈在 1080p 上只有约 1.5 像素高、22 像素宽。2026-12-09 在同一台机器的 1920×1080 高档上，把海面换成纯色前后相减得到海面着色的耗时：

| 分辨率 | 4× 多重采样 | 单采样 | 折合每 207 万像素（单采样） |
| --- | ---: | ---: | ---: |
| 960×540 | 1.8 ms | 1.4 ms | 5.6 ms |
| 1920×1080 | 4.7 ms | 3.8 ms | 3.8 ms |
| 3840×2160 | 15.2 ms | 13.1 ms | 3.3 ms |

同一个着色器，像素越少每像素越贵：细条三角形在多重采样下被几个三角形各着色一次，单采样下仍按 2×2 像素块补算相邻像素。海面改走单采样图像后，多重采样那一份消失；水下的海床也不再进陆地着色器（海面不透明，先于陆地着色）。船体内被切掉的水在图像里记为负色，复制时丢弃，不会从邻像素取回。两个构建在同一浏览器交替计时，无风 02 整帧 10.0 → 8.8 ms（×0.88），灯岬暴雨 04 整帧 14.4 → 13.1 ms（×0.90）。按 2×2 像素块补算的那一份还在（1080p 约 0.8 ms，540p 约占海面着色的一半），低档不开多重采样，这次改动对它没有影响。

`node tools/shaded-image-smoke.cjs` 在同一帧上对照两条路径（960×540，整帧 518,400 像素）：灯岬暴雨 1,842 个像素相差超过 3/255，136 个超过 24/255，都在浪峰轮廓上，原来由多重采样混合两层水面的地方现在取其中一层邻像素；风剪松岛 8,817 个像素相差超过 3/255，128 个超过 24/255，集中在远处的日光碎闪，原来每个细条三角形各算一次再平均，现在只算一次。碎闪区的平均亮度不变。在同一组模拟步上交替渲染两条路径，水面的帧间变化量之比为松岛 1.007、无风 1.000、暴雨 1.005，运动中不比原来更闪。

### 已测绘海岸的距离细分与半幅倒影

已测绘海岸按距离连续细分：每个 64 格地块按自己到眼睛的最近水平距离选晶格级别，晶格单元在屏幕上不小于 2.5 像素，顶点再按各自的距离向上一级晶格过渡。相邻地块最多相差一级，较粗一级的过渡从较细地块的范围加一条地块对角线之后才开始，两侧在共边上落在同一晶格。阈值取 3.5 像素时，夜航 09 的山脊对天空能看出直线折角，坡面的顶点光照成块；2.5 像素与逐格绘制的轮廓一致。

海面对倒影的固定模糊达到一整级 mip（暴雨、大浪）时，倒影场景画进分配时一并建立的半幅目标，着色器按全幅纹素计算模糊再减去这一级，采样到的 mip 与全幅路径相同。

2026-12-09 同机、高档 1280×720，两个构建在同一浏览器里交替计时，画面取同一模拟帧：

| 场景 | 之前的整帧耗时（相对现在） | 水面像素最大差 |
| --- | ---: | ---: |
| 灯岬暴雨 04（半幅倒影） | ×1.44 | 9/255 |
| 达贡碑礁暴雨 18（半幅倒影） | ×1.24 | 3/255 |
| 灯岬浓雾 05 | ×1.14 | 5/255 |
| 晨航 16 | ×1.08 | 13/255 |
| 风剪松岛 08 | ×1.07 | 12/255 |
| 鸬鹚灯岬夜航 09 | ×1.07 | 3/255 |

陆地内部像素相差超过 3/255 的不到 0.4%（960×540 的夜航 09 为 1.2%），差异集中在山脊轮廓线上。半幅倒影只对照了静止帧，细桅杆和灯光的倒影在运动中是否闪烁尚未验证。

## 同画布分辨率的画质对照

```sh
node tools/performance-baseline.cjs --scenario=storm --width=1280 --height=720 --quality=1 --render-scale=1 --warmup=30 --seconds=30 --output=output/perf-high.json
node tools/performance-baseline.cjs --scenario=storm --width=1280 --height=720 --quality=.5 --render-scale=1 --warmup=30 --seconds=30 --output=output/perf-low.json
```

`--render-scale` 将场景缓冲区固定为 CSS 视口尺寸乘以指定倍率，画质档继续由 `--quality` 控制。工具核对预热后和采样中的实际尺寸，尺寸变化或触发显存降级时将该轮标记为失败。报告列出实际画质档、海面扇区、MSAA 和尺寸相关渲染附件的理论字节数。附件估算覆盖场景、MSAA、含 mipmap 的倒影、海雾及辉光，24 位场景深度按 4 字节计。可以另跑 `--gpu-passes` 检查同配置的 GPU 开销。

2026-12-07 用 `release/next` 的 `1fbf72a` 在 Apple M3 Max、无头 Chrome 158 和 ANGLE Metal 上复测灯岬暴雨。两档固定实渲 1280×720 和随机种子。每档正常帧循环预热 3 秒、采样 8 秒，另开会话采样 10 秒 GPU 查询。两个档位在正常帧循环里均以 1.00× 推进模拟。

| 画质 | 海面扇区 | MSAA | 理论附件大小 | 平均 FPS | rAF p95 | GPU 整次绘制 p95 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 高 | 320 | 4× | 58.30 MiB | 29.9 | 50.0 ms | 109.4 ms（17 个样本） |
| 低 | 128 | 关 | 12.19 MiB | 52.5 | 33.4 ms | 43.5 ms（20 个样本） |

GPU 列为 ANGLE Metal 命令缓冲区间隔，正常帧间隔来自独立录像前的采样。固定同一机位与浪相时，低档保留船体水线和远岸轮廓，雨线更稀疏，桅杆与地平线边缘的锯齿较明显。桌面 1080p 均衡档的 60 FPS 目标、半小时长航及移动真机仍需单独验收。

## 起航港主画面与倒影

```sh
node tools/performance-baseline.cjs --scenario=home-landing --rounds=3 --width=1280 --height=720 --quality=1 --warmup=30 --seconds=30 --raw --output=output/harbour-cadence.json
```

`home-landing` 将相机固定在起航港驳船前方，在独立测试存档中把玻璃浮球和船钉匣放回货架。报告记录海浪细节纹理的实际各向异性参数、主画面与镜面目标、MSAA、辉光和海雾分辨率，以及港口物件在两个视图的绘制次数和批次数。


## 风剪松岛航行与营地

2026-12-07 在 Apple M3 Max、无头 Chrome 158（ANGLE Metal）上，用同一种子、同一艘船、DPR 1 和中档实渲 1280×720 测量。每组预热 30 秒、连续采样 30 秒。海上两组都从航线 08 同一船位出发，营地组在岛岸固定站位点燃稳火。旧版取自主线 `1a568e8`，集成版取自 `f504ea0`。这次每组一轮，营地镜头另有构图，三个场景的帧率应分别解读。

| 场景 | 帧数 | 平均 FPS | 帧间隔 p95 | 模拟 CPU p95 | 绘制提交 CPU p95 |
| --- | ---: | ---: | ---: | ---: | ---: |
| 旧版海上 | 928 | 30.92 | 50.0 ms | 0.70 ms | 1.00 ms |
| 集成版同一航线 | 911 | 30.35 | 50.0 ms | 0.80 ms | 1.30 ms |
| 集成版岸上稳火 | 1,110 | 36.97 | 33.4 ms | 0.70 ms | 2.00 ms |

海上两组采样后的诊断帧均提交 626 次绘制，途经岛外时营地提交、营火目标及营地音频节点为零。岸上镜头诊断帧共 778 次绘制，摄像机可见的地形、树木和船舶也随镜头改变。该设备在这组镜头下未稳定达到 60 FPS。竖屏触控覆盖功能流程，手机真机的持续帧率与耗电仍需实测。

在最终发布候选的高档固定机位，石圈和合批道具在主视角与倒影各提交两次。48 对开关测试中，两个场景通道合计的配对 GPU 增量 p95 为 0.369 ms。整个游戏帧的高档单次开关波动较大。营火另测 384 对，覆盖三档及两种颜色目标，固定机位同档配对 GPU 增量 p95 为 0.094–1.016 ms，含所需的深度解析。每档提交两次，使用一个不超过 160×160 的局部目标。详见[营地道具基准](../tools/camp-props-profile.cjs)与[营火通道测试](../tools/camp-fire-pass-smoke.cjs)。

复跑相同的两种镜头可使用以下命令。`pine-approach` 也接受 `--file=<旧版离线文件>`，用于对照此前的完整游戏包。

```sh
node tools/performance-baseline.cjs --scenario=pine-approach --width=1600 --height=900 --dpr=1 --quality=0.8 --warmup=30 --seconds=30 --gpu-passes --raw --output=output/perf-pine-approach.json
node tools/performance-baseline.cjs --scenario=pine-camp --width=1600 --height=900 --dpr=1 --quality=0.8 --warmup=30 --seconds=30 --gpu-passes --raw --output=output/perf-pine-camp.json
```
