# 航行性能基线

```sh
npm ci
npm run build
node tools/performance-baseline.cjs --scenario=all --warmup=30 --seconds=30 --output=output/perf-all.json
node tools/performance-baseline.cjs --scenario=storm --width=1280 --height=720 --quality=1 --warmup=30 --seconds=30 --output=output/perf-storm.json
node tools/performance-baseline.cjs --scenario=storm --width=1280 --height=720 --quality=1 --warmup=30 --seconds=30 --gpu-passes --output=output/perf-storm-passes.json
```

默认用无头 Chrome 和游戏的正常动画帧驱动。无头 rAF 反映浏览器调度，实体屏幕的刷新和呈现延迟需另测。每个场景使用独立浏览器环境、固定的随机种子、船型和场景初始时间、天气。暖机和采样期间海况继续演变。场景包括港口、无风海面、灯岬暴雨、双脊冰川、礁坡船钓、拉莱耶和黑珍珠号。每次对照使用相同的场景、预热时长、视口、DPR 和画质。

报告记录 rAF 帧间隔 p50/p95/p99、长帧比例、绘制次数、CPU 模拟与提交时间、模拟时间和船钟的推进比例、有效航速、实际渲染尺寸、画质档变化及 HTML SHA-256。CPU 提交耗时可能包含驱动阻塞。自动画质的整帧 GPU 数据由游戏按需采样。正常帧间隔以未开启通道诊断的样本为准。

`--quality` 固定渲染比例，默认沿用游戏自动画质。`--gpu-passes` 在固定画质下轮流测量海面、阵雨图集、天空和场景倒影、船影、天空、海雾、飞沫与后处理，每个采样帧至多提交一次异步 GPU 查询。未绘制的海雾等通道没有样本，阵雨图集包含缓存检查。JSON 包含采样数、计时中断次数及丢弃查询数。ANGLE Metal 的计时边界会提交命令缓冲区，通道结果用于排查，发布时以独立的帧间隔测量交叉核对。浏览器没有扩展或未返回样本时，报告 GPU 计时不可用。[WebGL 计时扩展](https://registry.khronos.org/webgl/extensions/EXT_disjoint_timer_query_webgl2/) · [ANGLE Metal 查询实现](https://chromium.googlesource.com/angle/angle/+/refs/heads/main/src/libANGLE/renderer/metal/QueryMtl.mm)

`--seconds=1800` 可连续记录单场景半小时的帧时间与渲染上下文状态。设备温度及功耗要在真机上另行记录。`--headed` 可显式使用有窗口模式。软件渲染、移动视口和模拟 DPR 仅用于功能验证。JSON 放在忽略跟踪的 `output/` 目录。

## #152 引擎对照

```sh
node tools/performance-baseline.cjs --scenario=storm --renderer=legacy,webgpu,forceWebGL --rounds=3 --width=1280 --height=720 --quality=1 --warmup=30 --seconds=30 --raw --visuals=output/renderer-storm --output=output/renderer-storm.json
node tools/performance-baseline.cjs --scenario=storm --renderer=webgpu --gpu-passes --width=1280 --height=720 --quality=1 --warmup=30 --seconds=30 --raw --output=output/renderer-storm-webgpu-passes.json
```

`--renderer` 默认测 `legacy`。`webgpu` 请求 Three 的 WebGPU 后端，`forceWebGL` 请求 Three 的 WebGL2 后端。每轮轮换首个后端，分别启动新浏览器上下文。使用 `--headed` 时，Chrome 窗口固定在主显示器，报告记录窗口坐标，便于核对刷新率。所有后端统一用 `?seed=9848` 生成玩法随机数（Mulberry32），引擎创建对象时的随机调用不会消耗它。报告保留每轮的请求、首帧后的实际后端、回退原因、能力、实现版本、采样结束时的后端及画布实际尺寸。发生回退的请求返回失败状态，报告仍可用于排查。历史离线版可通过 `--file=路径` 对照。HTML 哈希标识被测文件，Git 提交和工作树状态描述运行工具的检出目录。

`firstFrameReadyMs` 记录导航开始到游戏首次标记画面就绪的时间。`--raw` 在报告内保留逐帧的 rAF 时间戳、模拟时间、CPU 耗时和实际返回的 GPU 样本。每轮结束时工具写出 JSON，全部完成后 `complete` 为真。`acrossRounds` 列出成功轮次中 rAF、CPU 提交和可用整帧 GPU 三项 p95 的最小值、中位数和最大值。WebGPU 与强制 WebGL2 原型只覆盖部分场景。渲染比例、资源、通道与设备一致后，才能用多轮分位数评估迁移收益。

请求 WebGPU 并使用 `--gpu-passes` 时，工具启用 `gpuProfile=1`。支持 `timestamp-query` 的设备可返回异步 GPU 渲染通道耗时，并报告跳过的不完整样本，通道间隔与整帧耗时仍缺测。对应样本中的绘制次数、三角形数和资源字节来自 Three 的统计，资源字节仅覆盖引擎跟踪的分配。Three WebGL2 路径以及缺少计时能力的设备会标出不可用。正常 rAF 对照单独采集。

WebGPU 默认用全屏绘制更新云历史。将同一条 `--renderer=webgpu` 命令分别以默认方式和 `--cloud-compute` 运行，可以比较该项计算工作。后者会核实 `backend.capabilities.cloudHistory.actual` 为 `compute`，缺少能力而回到全屏绘制的结果会标记失败。

`--visuals=目录` 会在所有计时结束后，为各场景和后端另开会话。工具在固定种子和模拟步数下输出 PNG，再从同一船位用正常 rAF 录制 10 秒 WebM。报告同时记录静帧的相机、船型、模拟时刻和像素尺寸，便于检查对照条件。录像需要 Playwright 的 FFmpeg，可通过 `npx playwright-core install ffmpeg` 安装。桌面结果只覆盖报告标注的浏览器和图形后端，iPhone、Android 和其他桌面平台需各自实测。

### 起航港主画面与水面倒影

```sh
node tools/performance-baseline.cjs --scenario=home-landing --renderer=legacy,classic --rounds=3 --width=1280 --height=720 --quality=1 --warmup=30 --seconds=30 --raw --output=output/harbour-cadence.json
node tools/performance-baseline.cjs --scenario=home-landing --renderer=legacy,classic --rounds=3 --width=1280 --height=720 --quality=1 --warmup=5 --seconds=10 --harbour-profile --raw --output=output/harbour-profile.json
```

`classic` 使用 Three WebGLRenderer 提交码头、驳船及灯塔，沿用游戏的 WebGL2 上下文、着色器和主画面及镜面目标。`home-landing` 在独立测试存档中把玻璃浮球和船钉匣归还至驳船的货架，相机固定在起航港驳船前方，随浮动原点校正视点，海况、船只和世界照常更新。每轮记录起止后端、实际主画面与镜面目标尺寸、MSAA、辉光与海雾分辨率、海浪细节纹理的各向异性参数，以及 Three 成功提交至主画面和倒影的场景批次和物件数。普通航行基线的 `--scenario=all` 保留原有七个航行场景，专用码头视点需显式请求。

`--harbour-profile` 单独采样可见港口物件在主画面与镜面中的整批提交，包括原生和 Three 的参数设置与状态交接。报告按视图记录驳船的出现次数、同批物件及三角形数。GPU 查询轮流包围主画面港口批次、镜面港口批次及整次游戏渲染。同一帧至多开启一项查询。未被选作 GPU 查询的帧提供每次绘制调用的 CPU 墙钟耗时，浏览器时钟粒度会留下零值。报告保留原始样本及丢弃数。首次就绪耗时从导航开始计算，包含离线页面、引擎及首帧准备；各轮开新上下文，共用浏览器进程，驱动缓存可能复用。
