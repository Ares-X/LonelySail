# 航行性能基线

性能工具通过无头 Chrome 运行正式游戏的动画帧循环。海况、船钟、船只与周围生物在预热和采样期间照常推进。每轮独立创建浏览器上下文，使用相同的玩法随机种子 9848 和场景起点。

```sh
npm ci
npm run build
node tools/performance-baseline.cjs --scenario=all --warmup=30 --seconds=30 --output=output/perf-all.json
node tools/performance-baseline.cjs --scenario=storm --width=1280 --height=720 --quality=1 --rounds=3 --warmup=30 --seconds=30 --raw --output=output/perf-storm.json
```

`all` 依次运行港口、无风海面、灯岬暴雨、双脊冰川、礁坡船钓、拉莱耶和黑珍珠号。默认沿用游戏的自动画质，`--quality` 固定渲染比例。`--seconds=1800` 可连续记录单个场景半小时。对照两个构建时，分别指定 `--file=离线文件路径` 和各自的输出文件，保持场景、视口、DPR、预热、采样时长及画质一致。HTML 的 SHA-256 标识每次实际测试的构建。工具向尚未支持玩法种子的旧版注入同一条 Mulberry32 序列，便于复现此前的视点和物件。

## 读取报告

报告记录首次画面就绪时间、rAF 帧间隔 p50/p95/p99、长帧比例、CPU 模拟和绘制提交耗时、游戏时间、有效航速、实际画布尺寸、画质变化、显卡与渲染器信息。首次就绪从页面导航开始计时，同一进程内的驱动缓存可能跨轮复用。CPU 提交时间可能包含驱动阻塞。无头 rAF 描述浏览器的帧调度，实体屏幕呈现、移动设备温度与功耗需在相应设备上测量。

`--raw` 保存逐帧数据和实际返回的 GPU 样本。每轮结束后工具写出 JSON，全部结束时 `complete` 为真。`acrossRounds` 汇总有效轮次的最小值、中位数和最大值。运行中出现页面隐藏、帧数不足、上下文丢失或脚本错误时，该轮标记为失败。构建文件、原始数据和截图可放在忽略跟踪的 `output/` 目录。

`--visuals=目录` 在全部计时结束后另开会话，将同一模拟步数的世界画面保存为 PNG，再用正常 rAF 录制 10 秒 WebM。对照不同构建时分别指定录像目录。录像使用 Playwright 的 FFmpeg，可通过 `npx playwright-core install ffmpeg` 安装。

## GPU 通道

```sh
node tools/performance-baseline.cjs --scenario=storm --width=1280 --height=720 --quality=1 --warmup=30 --seconds=30 --gpu-passes --output=output/perf-storm-passes.json
```

自动画质使用游戏按需返回的整帧 GPU 样本。`--gpu-passes` 单独在固定画质下轮流测量海面、阵雨图集、天空与场景倒影、船影、天空、海雾、飞沫和后处理。每个采样帧至多提交一次异步 GPU 查询。报告记录各通道样本数、计时中断和丢弃的查询。某个通道未绘制时，其耗时留空。驱动缺少计时能力时，CPU 与 rAF 数据仍可使用。

ANGLE Metal 的查询边界会影响命令缓冲区提交，细分耗时应结合单独采集的正常帧间隔解读。[WebGL 计时扩展](https://registry.khronos.org/webgl/extensions/EXT_disjoint_timer_query_webgl2/) · [ANGLE Metal 查询实现](https://chromium.googlesource.com/angle/angle/+/refs/heads/main/src/libANGLE/renderer/metal/QueryMtl.mm)

## 起航港主画面与倒影

```sh
node tools/performance-baseline.cjs --scenario=home-landing --rounds=3 --width=1280 --height=720 --quality=1 --warmup=30 --seconds=30 --raw --output=output/harbour-cadence.json
node tools/performance-baseline.cjs --scenario=home-landing --rounds=3 --width=1280 --height=720 --quality=1 --warmup=5 --seconds=10 --harbour-profile --raw --output=output/harbour-profile.json
```

`home-landing` 将相机固定在起航港驳船前方，在独立测试存档中把玻璃浮球和船钉匣放回货架。报告记录海浪细节纹理的实际各向异性参数、主画面与镜面目标、MSAA、辉光和海雾分辨率，以及港口物件在两个视图的绘制次数和批次数。

`--harbour-profile` 测量主画面和倒影中整批可见港口物件的 Three WebGLRenderer 提交，记录驳船出现次数、物件次序与三角形数。GPU 查询轮流测主画面港口批次、镜面港口批次和整次游戏渲染。在未发起 GPU 查询的帧，工具记录每次港口提交的 CPU 墙钟耗时。短调用可能低于浏览器时钟粒度，分析时应核对样本数、均值和原始零值。
