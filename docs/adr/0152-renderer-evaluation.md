# ADR 0152 · 航行引擎与渲染后端

**决定**　维护一个航行模拟和一套游戏状态。生产入口继续使用原生 WebGL2。Three.js WebGPURenderer 通过显式参数试验 WebGPU 和 Three 的 WebGL2 后端。推广条件是同等场景下同时获得可见的画质提升与可重复的性能收益。[提案 #152](https://github.com/Ares-X/LonelySail/issues/152)

## 基线

以 2026-12-07 的 `ae7a9eabe851602f7f4f36d4504ecbe4ac597938` 为 A。它与提案中的 `d4b40c9` 之间只有离岸邮班测试夹具变化。该版已有 64 个按清单编排的游戏脚本，七个着色器源文件共 8,953 行，帧绘制文件 1,279 行。主要迁移成本来自共享深度、天气历史、材质和资源寿命。给原有 GL 调用加一层 Three 接口无法解决这些依赖。[基线源码](https://github.com/Ares-X/LonelySail/tree/ae7a9eabe851602f7f4f36d4504ecbe4ac597938/src) · [夹具变更 #151](https://github.com/Ares-X/LonelySail/pull/151)

在上述提交的原始离线 HTML 上实测。环境为 macOS 27.0.1、40 核 GPU 的 M3 Max、Chrome 158.0.8127.107 前台窗口、ANGLE Metal、交流供电。每场景一个独立浏览器环境，种子 9848，固定内部 1280×720、DPR 1、画质 1，暖机 30 秒再采样 30 秒。

| 场景 | 呈现帧数 | 平均 FPS | rAF p50 / p95 / p99（ms） | CPU 模拟 / 绘制提交 p95（ms） | 超过 33.34 ms |
| --- | ---: | ---: | --- | --- | ---: |
| 港口 `?nostart` | 1,494 | 49.8 | 18.5 / 28.1 / 32.0 | 0.8 / 2.3 | 0.54% |
| 灯岬暴雨 `?scene=04` | 1,215 | 40.5 | 23.6 / 35.4 / 40.5 | 0.6 / 1.9 | 10.21% |

两次记录的内部分辨率全程一致、模拟时间约 1×、上下文丢失 0 次。每个场景各一轮，固定画质的本轮未启用 GPU 计时。本地产物位于 `output/issue152/baseline/{machine,harbour,storm}.json`。可在基线检出目录复现。

```sh
npm ci
node tools/performance-baseline.cjs --scenario=harbour --width=1280 --height=720 --quality=1 --warmup=30 --seconds=30 --output=output/harbour.json
node tools/performance-baseline.cjs --scenario=storm --width=1280 --height=720 --quality=1 --warmup=30 --seconds=30 --output=output/storm.json
```

#107 提供七场景基准、真实 rAF 和可选异步 GPU 查询。该 PR 的另一次 M3 Max 桌面长航使用无头 Chrome、自动画质，多数帧内部为 720p。#85 继续跟踪固定 1080p、移动设备、热量和功耗。#116 已在天空、海面和远景的采样点直接混合两层雨幕历史；其自然阵雨实测 3 轮 p95 的中位数由 28.0 变为 28.4 ms。#115 仍跟踪玩家端云运动及手机真机验收。[性能任务 #85](https://github.com/Ares-X/LonelySail/issues/85) · [工具与历史长航 #107](https://github.com/Ares-X/LonelySail/pull/107) · [雨幕实现及实测 #116](https://github.com/Ares-X/LonelySail/pull/116) · [云层验收 #115](https://github.com/Ares-X/LonelySail/issues/115)

## 模拟与绘制的边界

`src/startup/frame-loop.js` 拥有时钟、暂停和模拟步进预算。模拟更新风、解析波、浮力、船位、相机和音频。绘制协调器从完成的模拟步借用相机、波形数组、船型几何、码头、水色、光照、风程、模拟时刻与实际尺寸。后端拥有自己的网格上传、材质、目标、历史和释放。重复绘制同一时刻须保持相同的船位、波相和云相。增加渲染后端时，航行时钟和 IndexedDB 存档仍由原有模块管理。[帧循环](../../src/startup/frame-loop.js) · [绘制协调器](../../src/render/coordinator.js) · [海况步进](../../src/voyage/sea-state.js)

### A 的渲染通道和资源归属

下表按海面视图的实际执行顺序列出共享附件。进水下遗址时改走水柱、浮游粒子和最终合成。船厂另在自己的预览目标绘制。原生 GPU 上下文拥有各通道的纹理和 FBO；窗口尺寸和质量档变化时由 `render/targets.js` 回收并重建动态目标。[原生帧图](../../src/render/frame.js) · [静态目标](../../src/render/legacy/static-targets.js) · [动态目标](../../src/render/targets.js)

| 通道 | 主要输入 → 输出 | 下游约束和迁移成本 |
| --- | --- | --- |
| 天气图、阵雨历史 | 风场、云噪声、太阳、相机和世界坐标 → 双层光照与预乘距离纹理数组 | 16 条方位带按需轮换，0.32 秒混合。天空、倒影、远岸和海面共用权重；重定位和时间跳变使缓存失效 |
| 天空倒影、船影 | 当时的天空和雨幕 → 512×128 辐射图及 mip；主光方向和船姿 → 512² 深度比较纹理 | 辐射图按时间及变化阈值刷新，场景和海水使用相同的光源 |
| 场景倒影 | 镜像相机、船岸物体、生物和遮罩 → 镜面颜色、独立深度和 mip | 清空后写入，完成再采样；原生最长边最多 768 像素 |
| 主场景深度和海面 | 岛岸深度预通道、波参数、海床测量、尾流、船影与两类倒影 → 场景颜色及深度 | 岸线深度与着色共用地形细分。原生接触网格在船边加密，浪峰、船壳、折射和岸边必须对齐 |
| 船岸、生物和天空 | 完成的物体姿态、相机与主场景深度 → 船岸、远景天空及遮罩 | 不透明深度先拒绝昂贵的天空采样；半透明帆索和特殊场景另有顺序 |
| 海雾、飞沫、雨和航灯 | 首个可见面深度、风程、降水、岛影和光照 → 低分辨率雾，深度感知上采样后叠加透明物体 | 多采样路径按需解析颜色和深度。海雾合成读取已解析深度，写入单独绑定的颜色附件 |
| Bloom 与输出 | 已解析 HDR、深度、天空辐射、视网膜历史 → 阈值/降采样/上采样 → 画布 | 在最终显示变换前线性合成，保留太阳光束与天气曝光。默认画布无需深度 |

原生颜色目标以 `EXT_color_buffer_float` 决定 `RGBA16F` 或 `SRGB8_ALPHA8`，兼容路径通过 `ColorStorage` UBO 同步写入和采样倍率。主深度是可采样的 `DEPTH_COMPONENT24`。多采样同时受颜色、深度的支持采样数和实际 FBO 完整性限制。材质贴图遵守颜色空间，法线、深度和数值历史应按数据读取。迁移时要用岸线、船帆和倒影镜头分别核查纹理 Y 方向、混合和遮挡。[原生 GL 与格式选择](../../src/render/webgl.js) · [深度雾及合成着色器](../../src/shaders/composite.js)

## 候选实现及兼容范围

固定 Three.js `0.187.0`，构建工具 esbuild `0.28.2`。候选使用 `three/webgpu`、`three/tsl` 和 node materials。Three 的 WebGPURenderer 要求迁移自定义 GLSL 材质和原有后处理。生产源码继续通过清单构建为经典脚本。候选模块单独打包并附 Three 的 MIT 许可，在线以哈希命名、按需加载；离线 HTML 内嵌同一模块。启动须分别验证 HTTPS 和本地文件的 adapter、device、上下文、编译与首帧。[Three 迁移指南](https://threejs.org/manual/pages/webgpurenderer) · [TSL API](https://threejs.org/docs/pages/TSL.html) · [候选打包入口](../../tools/bundle-three.cjs)

| 请求 | 后端、坐标和资源 | 失败与诊断 |
| --- | --- | --- |
| 默认或 `?renderer=legacy` | 原生 WebGL2，裁剪深度 −1…1，沿用上表资源 | 沿用一次自动图形恢复、低显存档及航行检查点 |
| `?renderer=webgpu` | 优先请求 adapter/device，通过 Three 的公开坐标系统确认后端。保留原镜头偏移，转换投影 Z 至 0…1，TSL 生成 WGSL | 初始化失败时在新画布试 Three WebGL2，再退原生。启动后可查询 `window.LoneSailRenderer` 的请求、实际后端和原因 |
| `?renderer=forceWebGL` | Three WebGPURenderer 的 WebGL2 后端，GLSL、裁剪深度 −1…1，在独立画布创建全部资源 | 失败回原生。计时样本按实际后端标明。手动回到默认入口可移除 `renderer` 参数 |

候选 PBR 船壳、帆、近港码头、灯塔和礁石取自游戏的程序化几何，两处港湾的地表取自原有测深函数。海面移植几何波段、风浪波包、浪峰泡沫近似和镜面反射。天空使用两张 256² 云密度切片插值，雨滴接受场景深度遮挡。原型的海网格密度、泡沫、天空历史和雾算法与 A 有差异；原生完整的雨幕体积、船尾流、海床折射、生物、景观、接触阴影和后处理仍需逐项对齐。即使同为 1280×720，当前场景的帧率也只能反映各自工作量。[候选场景与后端](../../src/experimental/three/index.js) · [海面](../../src/experimental/three/ocean.js) · [云历史](../../src/experimental/three/clouds.js) · [船与港口](../../src/experimental/three/scene-assets.js)

容量验收需记录实际纹理尺寸上限、颜色格式的渲染/过滤能力、深度格式、MSAA 与成功分配的附件。WebGPU 的 `timestamp-query` 和 GL 的异步计时扩展各自探测；只有收到有效 GPU 查询结果才报告 GPU 毫秒。候选云历史用相同密度函数、纹理格式和更新周期；在 WebGPU 请求上追加 `cloudCompute=1` 可把全屏绘制换成 8×8 工作组的写纹理计算。能力不足时仍用全屏绘制，实测路径见 `LoneSailRenderer.capabilities.cloudHistory`。FFT 继续由 #114 对照。Three 的 storage texture 仅适用于 WebGPU；保留 CPU 浮力，使 GPU 工作不阻塞操船。[WebGPURenderer 参数](https://threejs.org/docs/pages/WebGPURenderer.html) · [StorageTexture 适用范围](https://threejs.org/docs/pages/StorageTexture.html) · [波谱实验 #114](https://github.com/Ares-X/LonelySail/issues/114)

实验支持港口和已接入的航线。未迁移的直达航线在创建图形设备前选择原生；在海上打开船坞、进入钓鱼或潜水等玩法时，会从航行检查点切换，首帧后恢复这次操作。移除查询参数即可重新从默认入口进入。切换沿用原有自由航行检查点的范围：绝对船位、船型、航向、速度、帆态、里程、航时和天气选择。瞬时波相、船身摇摆和镜头偏移没有序列化。IndexedDB 库名和存档结构保持兼容。

维护上，加入一个近港资产时，几何与局部坐标来自现有玩法资源，Three 适配层只负责几何属性、材质、姿态和释放。改变船岸遮挡顺序仍要在两个后端各自验证。原生图形通道合并到 `render/frame.js` 的 89 行编排中，后续修改着色器的并行分支应在对应的 `render/legacy/` 模块重新接入并生成离线 HTML。

## 推广门槛

沿用 #152 在候选设备对照前给出的预算。先选定港口和灯岬暴雨，补齐晴海、冰川、船钓、拉莱耶、黑珍珠，以及靠岸/露营、昼夜转场、近浪和水下镜头。固定船型与姿态、轨迹、种子、太阳和波相、实际内部分辨率、采样质量和资产。在每台设备上交替测 A、B、B-fallback 至少 3 轮，每轮预热和采样各 30 秒，给出中位值及波动。GPU 通道计时与真实帧间隔分别采集，另留固定帧及 10–30 秒原速视频。采集命令和统计口径见[性能基准](../performance.md)。

| 决策 | 必须取得的证据 |
| --- | --- |
| 继续扩大原型 | 线上及离线功能、上下文/设备丢失恢复通过。主要场景同画质 GPU 整帧与 CPU 提交 p95 额外开销分别 ≤5%，无新可见瑕疵、严重尖峰或持续泄漏。测量波动重叠时复测 |
| 默认启用 | 选定的港口/露营和复杂海况，同画质下瓶颈帧时间可重复改善，目标 ≥10%。非刷新率封顶时 rAF p95 改善；核心场景 p95/p99 无可重复的 >5% 退化，长帧比例不恶化。峰值显存估算增幅目标 ≤10%，移动 30 分钟长航无新增崩溃或持续热降频 |
| 画质和工程成本 | 同资产、同预算的增强镜头得到维护者对可见改善的确认，原有场景无可见退化。核对加载增量和首帧时间，记录添加同一资产涉及哪些模块、贴图/缓冲由谁释放、在哪些地方必须维护两种实现 |
| 保留实验并维持默认后端 | 关键指标无法测量、同画质工作量未对齐、关键设备未实测或结果未过门槛。先按具体缺口恢复场景或修复性能，再重新作决定 |

### 设备验收范围

| 设备 | 此次 A 基线 | 推广仍需的对照 |
| --- | --- | --- |
| M3 Max，Chrome Metal | 港口、暴雨，固定 720p 各一轮 | 三个后端的交替同画质测试、1080p 目标 60 FPS、长航与加载成本 |
| M3 Max，Safari | 此次未测 | 同场景时序、图像、设备恢复和本地离线首帧 |
| Windows 独显，Chrome/Edge | 此次未测 | 记录具体显卡与驱动，核对深度、计时器与性能 |
| iPhone Safari、中端 Android Chrome | 此次未测 | 竖横屏及真实 DPR、30 FPS 目标、30 分钟的温度/功耗、显存和恢复 |

桌面和移动视口模拟可检查布局与分支覆盖。生产决策采用所列设备实际跑出的数据及同机位的画质评审。
