# 航行性能基线

性能工具通过无头 Chrome 运行正式游戏的动画帧循环。海况、船钟、船只与周围生物在预热和采样期间照常推进。每轮独立创建浏览器上下文，使用相同的玩法随机种子 9848 和场景起点。固定航线和黑珍珠号通过试航入口复现作者设定的船型与海况。港口和栈桥保留新玩家入口的船型。跨版本对照时，请核对报告中的 `initial.ship`、`final.ship` 及场景画面。

当前工具默认从本次检出的源码生成带采样钩子的独立 QA 单文件，保存在 `output/qa/lonelysail.html`。对照两个模块化版本时，分别检出并运行采样器，或用 `--file=<对应版本的 QA 单文件>`。发布用 HTML 省略这些内部钩子。旧版经典脚本单文件仍可直接传给 `--file`，工具从本地 Git 历史取出固定于 `dccb53a` 的采样器，在临时目录内运行。两条路径都输出 v5 报告，并记录采样器提交、游戏文件哈希与 `instrumentation`。

```sh
npm ci
npm run build
node tools/performance-baseline.cjs --scenario=all --warmup=30 --seconds=30 --output=output/perf-all.json
node tools/performance-baseline.cjs --scenario=storm --width=1280 --height=720 --quality=1 --rounds=3 --warmup=30 --seconds=30 --raw --output=output/perf-storm.json
```

`all` 依次运行港口、无风海面、灯岬暴雨、双脊冰川、礁坡船钓、拉莱耶和黑珍珠号。默认沿用游戏的自动画质，`--quality` 固定渲染比例。`--seconds=1800` 可连续记录单个场景半小时。对照两个构建时，分别指定 `--file=离线文件路径` 和各自的输出文件，保持场景、视口、DPR、预热、采样时长及画质一致。HTML 的 SHA-256 标识每次实际测试的构建。工具向尚未支持玩法种子的旧版注入同一条 Mulberry32 序列，便于复现此前的视点和物件。

## 读取报告

报告记录首次画面就绪时间、rAF 帧间隔 p50/p95/p99、长帧比例、CPU 模拟和绘制提交耗时、游戏时间、有效航速、实际画布尺寸、画质变化、显卡与渲染器信息。绘制提交频率与间隔单列，便于观察节能限帧或空回调。首次就绪从页面导航开始计时，同一进程内的驱动缓存可能跨轮复用。CPU 提交时间可能包含驱动阻塞。无头 rAF 描述浏览器的帧调度，实体屏幕呈现、移动设备温度与功耗需在相应设备上测量。

`--raw` 保存逐帧数据和实际返回的 GPU 样本。每轮结束后工具写出 JSON，全部结束时 `complete` 为真。`acrossRounds` 汇总有效轮次的最小值、中位数和最大值。运行中出现页面隐藏、帧数不足、上下文丢失或脚本错误时，该轮标记为失败。构建文件、原始数据和截图可放在忽略跟踪的 `output/` 目录。

`--visuals=目录` 在全部计时结束后另开会话，将同一模拟步数的世界画面保存为 PNG，再用正常 rAF 录制 10 秒 WebM。对照不同构建时分别指定录像目录。录像使用 Playwright 的 FFmpeg，可通过 `npx playwright-core install ffmpeg` 安装。

可用两位航线编号（`--scenario=01` 至 `--scenario=20`）单独复测同一条试玩航线。例如，`--scenario=04` 会按设计的船只和天气进入灯岬暴雨。对照海面裁剪时，同时核对 `device.multiDraw` 和实际画布尺寸。支持 `WEBGL_multi_draw` 的驱动会合并可见扇区；缺少扩展时，海面按原来的环带顺序提交。

## GPU 通道

```sh
node tools/performance-baseline.cjs --scenario=storm --width=1280 --height=720 --quality=1 --warmup=30 --seconds=30 --gpu-passes --output=output/perf-storm-passes.json
```

自动画质使用游戏按需返回的整帧 GPU 样本。`--gpu-passes` 在固定画质下轮流测量整次绘制，以及海面、阵雨图集、天空与场景倒影、船影、天空、海雾、飞沫和后处理。每个采样帧至多提交一次异步 GPU 查询。报告记录各通道样本数、计时中断和丢弃的查询。某个通道未绘制时，其耗时留空。驱动缺少计时能力时，CPU 与 rAF 数据仍可使用。

ANGLE Metal 的查询边界会影响命令缓冲区提交，细分耗时应结合单独采集的正常帧间隔解读。[WebGL 计时扩展](https://registry.khronos.org/webgl/extensions/EXT_disjoint_timer_query_webgl2/) · [ANGLE Metal 查询实现](https://chromium.googlesource.com/angle/angle/+/refs/heads/main/src/libANGLE/renderer/metal/QueryMtl.mm)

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
node tools/performance-baseline.cjs --scenario=home-landing --rounds=3 --width=1280 --height=720 --quality=1 --warmup=5 --seconds=10 --harbour-profile --raw --output=output/harbour-profile.json
```

`home-landing` 将相机固定在起航港驳船前方，在独立测试存档中把玻璃浮球和船钉匣放回货架。报告记录海浪细节纹理的实际各向异性参数、主画面与镜面目标、MSAA、辉光和海雾分辨率，以及港口物件在两个视图的绘制次数和批次数。

`--harbour-profile` 测量主画面和倒影中整批可见港口物件的 Three WebGLRenderer 提交，记录驳船出现次数、物件次序与三角形数。GPU 查询轮流测主画面港口批次、镜面港口批次和整次游戏渲染。在未发起 GPU 查询的帧，工具记录每次港口提交的 CPU 墙钟耗时。短调用可能低于浏览器时钟粒度，分析时应核对样本数、均值和原始零值。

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


## Tidewright 对照实验：隔离场景镜面通道（#326）

仅本地 QA 构建可通过 `--no-scene-mirror` 关闭 planar scene mirror；不改变正式游戏默认行为。原天空 probe、月日高光、船影、海岸、模拟与后处理仍保留，镜面 FBO 暂不释放，以隔离每帧提交及海面镜面采样的成本（不是显存降级方案）。

```sh
node tools/performance-baseline.cjs --scenario=storm --width=1280 --height=720 --quality=.5 --render-scale=1 --warmup=30 --seconds=30 --rounds=3 --gpu-passes --output=output/mirror-on.json
node tools/performance-baseline.cjs --scenario=storm --width=1280 --height=720 --quality=.5 --render-scale=1 --warmup=30 --seconds=30 --rounds=3 --gpu-passes --no-scene-mirror --output=output/mirror-off.json
```

核对 `sharedTargets.sceneMirrorEnabled`、实际尺寸、GPU `sceneReflection` 无采样（未绘制留空）、`ocean`、`gameRender`、rAF p95/p99、context loss；普通 cadence 另做不带 GPU probes 的 A/B。用 `--visuals=output/mirror-off` 另录同机位视频，检查海上月光、船侧/近岸缺少真实倒影的视觉代价。home-landing 双视图基准故意禁止该开关。此实验不代表视觉或真实核显性能已验收，不能据此默认关闭镜面或关闭 #298。

快速功能回归：`npm test -- scene-mirror-smoke`。独立 Chrome 页面检查默认开启、关闭、关时改尺寸及恢复，覆盖可用的默认颜色格式与强制 8-bit 回退；只验证提交、mipmap、着色器开关和 WebGL 错误，不做耗时断言。

`--no-scene-mirror-allocation` 是另一组 QA 对照：从首次分配起省略镜面附件，同时关闭镜面场景提交和采样；`--no-scene-mirror` 仍然只关闭提交和采样。核对 `sharedTargets.sceneMirrorAllocated` 和实际内部像素，别把可选附件故障隔离当作广泛的显存或核显改善。普通游戏不读取 QA 设置。
