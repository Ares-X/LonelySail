# 灯塔浅水场景的架构对照

为 #152 从同一起点比较四条路径。场景有一座带栏杆与灯室的红白灯塔、一段岩岸、浅海和低角度日光。六张连续画面取自同一条移动镜头轨迹。标准几何共 4,591 个三角形，另有一个全屏三角形绘制天空与海面；每帧两次绘制。[实验源码](https://github.com/Ares-X/LonelySail/tree/888a68da9af7cbc8fedcd7238b42756baf5a6cb2/tools/renderer-study) · [架构决策](adr/0152-renderer-evaluation.md)

| 运行路径 | 接入机制 |
| --- | --- |
| 原生 WebGL2 | 直接提交几何、GLSL、采样器和纹理 |
| 经典 Three `WebGLRenderer` | 同一份 GLSL 作为 `RawShaderMaterial`，通过 Three 场景和几何提交 |
| Three `WebGPURenderer` 的 WebGPU 后端 | 用 TSL 表达同一光照与波形，由 Three 生成 WGSL |
| Three `WebGPURenderer` 的 WebGL2 后端 | 同一份 TSL 显式选择 `forceWebGL` |

## 实际优化了什么

1. 基线在每个海面像素求 24 组细浪的坡度，再计算法线、菲涅耳反射、太阳高光和浅水色。独立的大尺度涌浪持续运动。
2. 第一次优化把同一细浪场烘成可平铺的 256² RGBA8 纹理和 9 级 mip，改变时刻只移动采样坐标。三线性过滤减少远处波纹闪烁，但掠射角下一个像素覆盖的海面又长又窄，近处水纹也被抹平。
3. 第二次优化把这组纹理的采样改成 8× 各向异性过滤。每条路径验证实际纹理设置或 WebGPU 采样器描述。波谱、贴图字节、材质、绘制次数和输出尺寸相同。预滤纹理占 349,524 字节，每个方向的细浪按相同漂移速度移动。变风、多向异速波系和浮力需要另外验证。

## 画面结果

每个姿态的参考图均由 3840×2160 的解析版渲染，在线性显示亮度下把每 16 个样本合成为 960×540 的一个像素。下表汇总六帧与参考图的亮度误差，单位为 8 位显示色阶；SSIM 越接近 1，结构越接近参考图。帧间误差衡量相邻两帧明暗变化与参考序列的差异。参考图评估采样稳定性与细节保留，无法据此评价整款游戏的美术风格。

| 采样方法 | 全画面平均绝对误差 ↓ | 地平线误差 ↓ | 近处海面误差 ↓ | SSIM ↑ | 帧间变化误差 ↓ |
| --- | ---: | ---: | ---: | ---: | ---: |
| 逐像素 24 波 | 1.446 | 2.884 | 1.389 | 0.9565 | 0.962 |
| 预滤、三线性 | 1.170 | 1.902 | 1.502 | 0.9736 | 0.544 |
| 预滤、8× 各向异性 | 0.630 | 1.679 | 0.476 | 0.9881 | 0.467 |

原生与经典 Three 的全部 18 对图逐像素一致。Three WebGPU 与原生输出之间的整幅 RGB 平均绝对误差低于 0.001 个色阶，个别边缘像素有更大的差异。72 张测试图覆盖四条路线、三种采样和六个姿态。镜头、波相和太阳方向由模拟时刻确定。[场景与波谱](https://github.com/Ares-X/LonelySail/blob/888a68da9af7cbc8fedcd7238b42756baf5a6cb2/tools/renderer-study/scene.mjs) · [画质评分](https://github.com/Ares-X/LonelySail/blob/888a68da9af7cbc8fedcd7238b42756baf5a6cb2/tools/renderer-study/quality.py)

## 性能结果与架构选择

在 M3 Max、Chrome 158、1920×1080 上，每条路径交替测试 8 轮，每轮采集 36 个有效 GPU 查询，合计 2,304 个。下表为各轮 GPU 中位数再取中位数，范围仅含这个场景的两次绘制。四条路径各自的 8 轮配对中，优化后均更快。

| 运行路径 | 逐像素 24 波 | 预滤、8× 各向异性 |
| --- | ---: | ---: |
| 原生 WebGL2 | 0.613 ms | 0.456 ms |
| 经典 Three WebGLRenderer | 0.661 ms | 0.453 ms |
| Three WebGPU / TSL | 0.590 ms | 0.328 ms |
| Three WebGL2 / TSL | 0.619 ms | 0.417 ms |

WebGPU 报出了最低的通道时间，其采集粒度在本机约为 0.0655 ms。ANGLE 与 WebGPU 的计时边界不同，绝对毫秒数不足以确定完整游戏的后端排名。同为 WebGL2 时，经典 Three 与原生使用同一个计时扩展和相同的 GLSL，逐轮耗时差有正有负。

960×540 另测了 12 轮、共 5,184 个有效 GPU 查询。两种分辨率的测试均无丢弃、无 disjoint。在 540p 下原生与经典 Three 的 8× 版本画面相同，经典 Three 每帧 CPU 提交比原生多约 0.008 ms（配对中位数）；各配置的实际 rAF p95 约 9.1–9.2 ms，接近显示上限。540p 的早期经典实现给全屏三角形提供二维位置，Three 首次计算包围球时发出警告。改为三维位置后，在无头 Chrome 重拍的 72 张图和 6 张参考原图均与原样逐像素相同，1080p 最终测试没有页面错误或控制台警告。

**《孤帆》当前综合首选经典 Three WebGLRenderer 管理场景与标准资产，海洋、天气及后处理沿用自研 GLSL。** 对这个已有海天管线的项目，它复用现有着色公式，又能接入标准模型、材质和动画。实验中的原生直接提交有最低的 CPU 开销，历史构建可用于对照。WebGPU/TSL 适合单独验证确实受计算限制的效果，等收益覆盖迁移与兼容成本后再决定推广。小场景的实际设备性能仅覆盖 Apple M3 Max 和 Chrome；移动、Windows、极端海况、材质种类和 draw 数量显著增加时需要另测。此处的工程判断依据实际改动面和导入试验，未测团队开发工时。

## 正式海面上的过滤选择

游戏已将 144 组细浪烘成 1024²、11 级 mip 的坡度纹理，并对其使用最高 4× 各向异性过滤。在相同游戏构建上只切换这张实际纹理的过滤倍率，暴雨和石拱落日各取六个姿态，与 2880×1620 的参考图比较。960×540 下，静态亮度平均误差分别从 1.229 到 1.227、从 2.031 到 2.021；落日的帧间误差从 1.748 上升到 1.755。用 4× 和 8× 两组高分辨率参考复核得到了相同方向。

M3 Max 的无头 Chrome/Metal 上共测 320 次游戏海面 GPU 通道。两种天气的 8 轮配对各有 6 轮在 8× 时更慢。分轮中位数再取中位数，暴雨从 8.83 增至 9.20 ms，落日从 5.83 增至 6.10 ms。正式海面继续按设备能力使用最高 4×。这一选择与港口后端独立。[正式版海面与纹理](../src/render/passes/ocean.js)

## 测量方法与复现

画面读取、正常绘制与 GPU 查询分别采集。Chrome 在同一台交流供电的 M3 Max 上运行，DPR 1。每轮轮换四个后端与三种采样方法的次序。CPU 提交计入相机计算和提交命令，GPU 取两次绘制的设备时间戳；rAF 帧间隔还包含显示刷新和浏览器调度。WebGL2 的异步计时和 WebGPU 的通道时间戳边界并不完全一样，细小跨 API 差异要结合量化精度和逐轮波动解读。[测试驱动](https://github.com/Ares-X/LonelySail/blob/888a68da9af7cbc8fedcd7238b42756baf5a6cb2/tools/renderer-study/browser.mjs) · [GPU 查询](https://github.com/Ares-X/LonelySail/blob/888a68da9af7cbc8fedcd7238b42756baf5a6cb2/tools/renderer-study/timer.mjs)

安装项目锁定的 Node 依赖；画质评分脚本使用 Python 3、Pillow 和 NumPy。在下述固定实验提交的独立目录执行，运行器使用无头 Chrome，不创建前台窗口。无头环境的 rAF 调度可与已记录的屏幕呈现结果有差异，应同时核对报告内的实际 GPU 和设备计时。默认产物在 `output/issue152/minimal/`。

```sh
git clone https://github.com/Ares-X/LonelySail.git lonelysail-render-study
cd lonelysail-render-study
git checkout --detach 888a68da9af7cbc8fedcd7238b42756baf5a6cb2
npm ci
node tools/renderer-study/run.cjs --rounds=12 --frames=120 --groups=6 --cadence=48
node tools/renderer-study/run.cjs --gpu-only --rounds=12 --frames=36
node tools/renderer-study/run.cjs --gpu-only --width=1920 --height=1080 --variants=analytic,anisotropic --rounds=8 --frames=36 --output=output/issue152/minimal-1080
python3 tools/renderer-study/quality.py output/issue152/minimal --prepare-refs --temporal p00,p01,p02,p03,p04,p05 --horizon 0.40 0.56 --crop 580 248 320 160 --require-complete
node tools/renderer-study/summarize.cjs output/issue152/minimal
```
