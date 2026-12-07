# 航行性能基线

```sh
npm ci
npm run build
node tools/performance-baseline.cjs --scenario=all --warmup=30 --seconds=30 --output=output/perf-all.json
node tools/performance-baseline.cjs --scenario=storm --width=1280 --height=720 --quality=1 --warmup=30 --seconds=30 --output=output/perf-storm.json
node tools/performance-baseline.cjs --scenario=storm --width=1280 --height=720 --quality=1 --warmup=30 --seconds=30 --gpu-passes --output=output/perf-storm-passes.json
```

默认用前台 Chrome 和游戏的正常动画帧驱动。每个场景使用独立浏览器环境、固定的随机种子、船型和场景初始时间、天气。暖机和采样期间海况继续演变。场景包括港口、无风海面、灯岬暴雨、双脊冰川、礁坡船钓、拉莱耶和黑珍珠号。每次对照使用相同的场景、预热时长、视口、DPR 和画质。

报告记录 rAF 帧间隔 p50/p95/p99、长帧比例、绘制次数、CPU 模拟与提交时间、模拟时间和船钟的推进比例、有效航速、实际渲染尺寸、画质档变化及 HTML SHA-256。CPU 提交耗时可能包含驱动阻塞。自动画质的整帧 GPU 数据由游戏按需采样。正常帧间隔以未开启通道诊断的样本为准。

`--quality` 固定渲染比例，默认沿用游戏自动画质。`--gpu-passes` 在固定画质下轮流测量海面、阵雨图集、天空和场景倒影、船影、天空、海雾、飞沫与后处理，每个采样帧至多提交一次异步 GPU 查询。未绘制的海雾等通道没有样本，阵雨图集包含缓存检查。JSON 包含采样数、计时中断次数及丢弃查询数。ANGLE Metal 的计时边界会提交命令缓冲区，通道结果用于排查，发布时以独立的帧间隔测量交叉核对。浏览器没有扩展或未返回样本时，报告 GPU 计时不可用。[WebGL 计时扩展](https://registry.khronos.org/webgl/extensions/EXT_disjoint_timer_query_webgl2/) · [ANGLE Metal 查询实现](https://chromium.googlesource.com/angle/angle/+/refs/heads/main/src/libANGLE/renderer/metal/QueryMtl.mm)

`--seconds=1800` 可连续记录单场景半小时的帧时间与渲染上下文状态。设备温度及功耗要在真机上另行记录。`--headless` 适合验证工具。软件渲染、移动视口和模拟 DPR 仅用于功能验证。JSON 放在忽略跟踪的 `output/` 目录。
