# Spawn 引擎：真实 GPU 运行数据、调度与性能预算

本页讲 Spawn 自研 WebGPU 引擎在一次真实抓取里**每帧到底发了什么命令、在什么分辨率上写了多少像素、哪些通道每帧跑、哪些按需跑、上传了多少字节、占了多少显存**，再与孤帆当前的渲染目标并排比较，给出一张孤帆可参考的分辨率与频率预算表。

数据基础：套件 `ai-kit/data/` 里的 `live-gpu` 第二次录制，2026-12-09 的一个真实世界（Apple M3 系 / metal-3 适配器，Chrome 158，`ai-kit/data/device.json:1-30`）。窗口只有 400 次提交 = 230 帧 = 1366 ms，是稳态的一个片段，不含启动期与大量交互（`ai-kit/08_EVIDENCE.md` 第 7 节"局限"）。

两条先说清的限制：

- 录制给的是**调用与提交的时间戳**，没有 GPU 时间戳。提交间隔（平均 5.9 ms）与 RAF 间隔都不是 GPU 耗时，本页**不**据此推断任何通道的 GPU 毫秒数。唯一的"耗时"字段 `cpuMicros` 是录制钩子量到的 `beginPass` 到 `end` 之间的 JS 墙钟微秒（`output/spawn-tools/gpucapture.mjs:151`，不含 `finish`、`submit`、`writeBuffer`，且含钩子自身开销），只能当 CPU 编码量级的上界。
- 这一次抓取的资源数量（纹理 81、缓冲 240、管线 96、bind group 1118）是这个世界、这段会话的结果，**不是引擎容量上限**；缓冲按倍数增长、旧缓冲留在创建记录里，下文会区分"累计创建"与"当前存活"。

标注：无标记 = 对着源码或原始数据确认；"推断："= 由数据推出；"未确定："= 没查清。所有统计由 `/tmp/perf_an/` 下的脚本（`python3 -I`）对 `frame_trace.json`、`bundles.json`、`textures.json`、`buffers.json`、`pipelines.json`、`bindgroups.json` 直接计算，数字可复算。路径相对 `spawn-engine-kit/`。

---

## ① 核心算法与原理：这一帧是怎么排出来的

Spawn 的一帧不是"遍历场景、逐物体绘制"，而是下面这条固定骨架（顺序见 `ai-kit/data/FRAME.md:5-37`，阶段表是 230 帧的合并典型顺序）：

1. **计算通道先把"画什么"算好**：剔除与列表（`the cut: plain / sorts / listed / offsets`）、粒子链（`fxStep` 到 `fxLampCells` 共 7 个入口）、几何裁剪（`geometryCut`、`geometryCutBare`、`geometryEnds`）。结果写进 GPU 缓冲 `the cut's lists`，后面的绘制全部从它**间接**读参数。
2. **几何 ID 通道**（`geometry`）：全幅 `r32uint` + `depth32float`，只写"这个像素属于哪个几何单元"。
3. **表面通道**（`surfaces`）：全幅 `rgba32uint`（128 位/像素）G-buffer，深度 `load` 沿用上一通道的深度，**不重新清除**。材质、法线等压在这 128 位里（打包细节属于其他专题）。
4. **光照收集**（`light gathered`）：半幅线性（1/4 像素数）的一次 MRT，4 个目标共 28 字节/像素（3 个 `rgba16float` + 1 个 `r32uint`），收集天空份额、灯与太阳份额、镜面送出量。注释说明"缓慢变化的东西每个方块只问一次"（`engine/pretty/lib/light/light.js:1179-1182`）。
5. **场景合成**（`scene` ×2）：两次全幅通道写 `rg11b10ufloat`（32 位 HDR，**不是 rgba16float**），第一次做延迟光照 `lights` 与天空，第二次叠水面 `water/sheet`、火焰、笔触粒子。两张 scene 纹理每帧交替（见 ④.3）。
6. **反射图**（`reflections` 1/4 线性、`soft reflections` 1/16 线性）**画在场景之后**，镜面读的是**上一帧**的结果（`light.js:1296-1298` 注释"DRAWN BEHIND THE SCENE (late)… a mirror reads the frame before's"）。
7. **曝光**：`exposure metering` 每帧；`exposure` 只在忙碌段出现。
8. **上屏**（`onto the screen`）：一次全屏三角形的色调映射。

三个值得记住的设计取向（后文数据逐条印证）：

- **没有硬件 MSAA**：96 条管线的 `multisample` 全是 `null`（`ai-kit/data/pipelines.json`）；可选的边缘抗锯齿是单独的后处理模块，只在 `canvas.antialias` 为真时才导入（`engine/pretty/lib/frame/frame.js:4,7`），本次抓取没有跑。
- **大多数"算得慢的东西"在低分辨率上算**：光照收集 1/2，反射 1/4，软反射 1/16，几何隐藏 1/8（线性）。分辨率写在纹理声明的 `size` 里，是画布的**线性比例**（`light.js:46`、`engine/pretty/lib/geometry/cut.js:9`、`engine/pretty/lib/tone/tone.js:6`），实测与声明完全对得上（④.2）。
- **缓存与按需**：阴影、天空遮挡图、几何隐藏、曝光"开眼"都由变更检测或 `awake`、`times`、`due` 条件门控，静止帧几乎不跑（④.4）。

---

## ② 源码路径、行号、关键符号

| 主题 | 位置 | 关键点 |
| --- | --- | --- |
| 一帧的通道顺序、变体、提交切分 | `ai-kit/data/FRAME.md:5-37, 39-50, 51-84, 117-160` | 阶段表、4 种常见帧链、提交切分、通道目录 |
| 帧轨迹原始数据 | `ai-kit/data/frame_trace.json`（400 次提交；字段说明在 `_`） | `commands`、`cpuMicros`、`bundles`、`colorAttachments`、`writes` |
| 轨迹怎么录、怎么切帧 | `ai-kit/08_EVIDENCE.md` 第 4、5 节 | 以 `onto the screen` 作为一帧结尾；bundle 编码器被当成通道记 |
| 光照模块的纹理与通道声明 | `engine/pretty/lib/light/light.js:46`（纹理）、`:54`（通道）、`:1179-1182`、`:1296-1298` | `gathered*` size 0.5，`seenSmall` 0.25，`seenSoft` 0.0625；`late: true` |
| 阴影按变化重画 | `engine/pretty/lib/light/shadows.js:338-341` | 位置、俯仰、偏航、视场、远距、像素数任一变化才重画；`stale`、`due` 标记 `:154-169, :470-535` |
| 帧纹理 | `engine/pretty/lib/frame/frame.js:3-4` | `scene` rg11b10ufloat（备用 rgba16float）、`depth` depth32float，size 1（全幅） |
| 表面 G-buffer 声明 | `engine/pretty/lib/frame/surfaces.js:4-6` | `surfaceA` rgba32uint，可按需加 `surfaceB/C/D`（r32uint、rg32uint、rgba32uint），按"表面数 4/5/6/8"选通道 |
| 几何通道与隐藏图 | `engine/pretty/lib/geometry/cut.js:9, 12-16` | `geometryHides` r32float，size 0.125；各计算通道有 `count`、`awake`、`turn` 门控 |
| 色调、曝光、辉光声明 | `engine/pretty/lib/tone/tone.js:6, 17` | `bloom8` size 0.125（本次未运行）、`squared`、`exposure metering`、`exposure` |
| 每程序 uniform 块 | `engine/pretty/kernel/draws.js:4943-4947, 5205-5210` | `the programs' blocks`：每个程序占 128 个 u32（512 B）；`dl` 个程序；脏区间 `xp.tells` 与 `o2.puts` |
| 回读环 | `engine/pretty/kernel/draws.js:7014, 7090` | `what comes home`（MAP_READ），`mapAsync` 取一段 |
| 设备与会话总量 | `ai-kit/data/device.json:1-30` | 特性含 `timestamp-query`、`indirect-first-instance`、`rg11b10ufloat-renderable` |

---

## ③ 数据结构与关键调用链

**轨迹记录的形状**（`frame_trace.json` 的 `_` 字段）：一次 `queue.submit` 一条记录，内含 `writes`（自上次提交以来的 `queue.writeBuffer`，形如 `缓冲名:字节x次数`）和 `commands`。命令分两类：`{k, n}` 是复制或清除；`{kind:'render'|'compute', label, ...}` 是通道，带 `pipelines`、`byPipeline{d,i,q}`（直接绘制数、实例数、间接绘制数）、`dispatches`、`workgroups`、`bundles`（`bundles.json` 的 id）、颜色与深度附件（含 `load/store`）、`cpuMicros`。

**切帧与统计方法**：以含 `onto the screen` 的提交作为一帧结尾，400 次提交切成 230 帧，尾部多出 1 个不完整提交（`ai-kit/08_EVIDENCE.md` 第 5 节）。下文的"帧"都是这个口径。

**Render Bundle 的两种用法**（`ai-kit/data/BUNDLES.md:1-3`）：内核把间接绘制直接录在 bundle 编码器上，在 `geometry`、`surfaces`、阴影通道里 `executeBundles` 回放。通道记录里这些通道没有 `draws` 字段，**绘制数要去 `bundles.json` 里加**。本页的"总绘制数"已经把两处合在一起。

**调用链**（推断：由通道声明与轨迹顺序合成，源码里的调度函数是压缩代码，未逐行读）：

```
每帧
 ├─ 写入：CPU 脏区间 → queue.writeBuffer（视图、节拍、程序块 ~130 KB、列表等）
 ├─ 计算：culling / 粒子 / 几何裁剪（受 due、awake 门控，可合并成一个通道或拆成多个）
 ├─ 渲染：geometry(bundle) → surfaces(bundle) → light gathered → scene ×2 → [geometry hiding] → reflections → soft reflections
 ├─ 计算：exposure metering [→ exposure]
 └─ 渲染：onto the screen（第二次提交，通常单独一次）
```

---

## ④ GPU 资源、通道、执行频率

### ④.1 每帧命令量

窗口里 230 帧（口径：含 `onto the screen` 的提交结尾；"总绘制"= 通道直接绘制 + bundle 回放里的绘制）。

| 指标 | 均值 | 最小 | 中位 | p90 | 最大 |
| --- | ---: | ---: | ---: | ---: | ---: |
| Render Pass 数 | 8.99 | 8 | 9 | 10 | 12 |
| Compute Pass 数 | 6.12 | 3 | 4 | 13 | 15 |
| Dispatch 数 | 13.89 | 10 | 13 | 18 | 18 |
| 通道级直接绘制（不含 bundle） | 11.07 | 10 | 11 | 12 | 15 |
| bundle 内绘制 | 10.08 | 10 | - | - | 16 |
| **总绘制数** | **21.15** | - | - | - | - |
| 其中间接绘制 | 14.16 | - | - | - | - |
| **间接绘制占比** | **67%** | - | - | - | - |
| 提交次数 | 1.73 | 1 | 2 | 2 | 3 |
| `cpuMicros` 合计（上界） | 240 µs | 130 | 210 | 360 | 1175 |
| `queue.writeBuffer` 次数 | 6.5 | 3 | - | - | 48 |
| `copyBufferToBuffer` 次数 | 17.3 | - | - | - | - |

读数要点：

- 21 次绘制里，**非间接的 7 次全是全屏三角形**（`light gathered`、`lights`、`in_`、`seenSmalls`、`seenSofts`、`toned`，以及 `geometryHiding` 0.7 次/帧）；所有真实几何（地形、物件、粒子笔触、水面、火焰、阴影投射）都是间接绘制。`frame/frame.js in_` 的实例数记成 2147483648，含义未确定（`frame_trace.json` 的 `byPipeline.i`）。
- 整个世界每帧**只有约 10 个 bundle 内的绘制 + 约 10 个通道级绘制**。不是因为场景小，而是物件按"材质程序"合并后由 GPU 间接展开；实例数在 GPU 缓冲里，**没有回读，不知道一帧画了多少实例**（`08_EVIDENCE.md` 第 7 节）。
- 每帧 17 次缓冲复制（忙碌段前半 32 次/帧）和 6.5 次 `writeBuffer` 说明 CPU 与 GPU 之间有大量小搬运；窗口里还有每帧约 0.7 次 `resolveQuerySet`（`timestamp-query` 自测，`device.json:5-12`）。

**三个阶段（推断：按通道出现模式划分，不是引擎里的显式状态）**：

| 阶段 | 帧号 | 特征 | 渲染通道 | 计算通道 | Dispatch | 提交 | writeBuffer KB/帧 |
| --- | --- | --- | ---: | ---: | ---: | ---: | ---: |
| A 画面变动、粒子并成一个通道 | 0-71 | `culling` 3 个通道；`geometry hiding` 每帧；无阴影 | 9.0 | 4.0 | 18.0 | 2.0 | 127.8 |
| B 忙碌 | 72-134 | 灯影 60 帧、太阳阴影 4 帧、`culling what changed` 14 帧、粒子拆成 10 个具名通道 | 10.0 | 13.2 | 13.7 | 1.0 | 294.0 |
| C 静止 | 135-229 | 只有 `particles step` + 1 次 `culling` + 曝光；`geometry hiding` 与 `geometryCut` 在第 161 帧后消失 | 8.3 | 3.0 | 10.9 | 2.0 | 131.3 |

**纠正一个容易误读的点**：`FRAME.md` 阶段表里 `particles counted` 等只出现 63 帧，容易误读为"粒子链只跑 63 帧"。实际上粒子 7 个入口（`fxStep`、`fxNoughts`、`fxShowRows`、`fxBegins`、`fxOrders`、`fxLamps`、`fxLampCells`）**每帧都跑 230/230**（脚本按入口统计），只是在 A 段与 `culling` 合并成一个 14 次派发的通道、在 B 段拆成 10 个具名通道、在 C 段合并成一个 7 次派发的 `particles step`。**通道标签的差异是批处理方式，不是有无**。

### ④.2 每个通道的频率、附件、分辨率、load/store

画布实测尺寸 1280×713（912,640 像素，`frame_trace.json` 附件 `size`；画布本身 `size: null`，下表按同尺寸 4 B/px 估，推断）。"分辨率比例"是相对画布的**像素数**比，线性比例的平方。

| 通道 | 类型 | 跑了多少帧/230 | 颜色目标（格式 分辨率） | 深度 | load/store | 分辨率比例（像素数） | 每次写出像素 |
| --- | --- | ---: | --- | --- | --- | --- | ---: |
| `geometry` | render（bundle，3 绘制） | 230 | `geometryIds` r32uint 1280×713 | depth32float 1280×713 | 色/深 clear/store | 全幅 1 | 912,640 |
| `surfaces` | render（bundle，7 绘制） | 230 | `surfaceA` rgba32uint 1280×713 | 同一张深度 | 色 clear/store；深度 **load**/store | 全幅 1 | 912,640 |
| `light gathered` | render（MRT 4 目标） | 230 | rgba16float×3 + r32uint，640×357 | 无 | clear/store | 1/2 线性 = 1/4 | 228,480 |
| `scene`（第 1 次：天空、光照） | render | 230 | `scene` rg11b10ufloat 1280×713 | depth32float | clear/store | 全幅 1 | 912,640 |
| `scene`（第 2 次：水面、火焰、笔触） | render | 230 | 另一张 `scene` 1280×713 | 同一张深度 | 色 clear/store；深度 clear/**discard**（多数帧） | 全幅 1 | 912,640 |
| `geometry hiding` | render | 161 | `geometryHides` r32float 160×89 | 无 | clear/store | 1/8 线性 = 1/64 | 14,240 |
| `reflections` | render | 230 | `seenSmall` rgba16float 320×178 | 无 | clear/store | 1/4 线性 = 1/16 | 56,960 |
| `soft reflections` | render | 230 | `seenSoft` rgba16float 80×45 | 无 | clear/store | 1/16 线性 = 1/256 | 3,600 |
| `onto the screen` | render | 230 | 画布 | 无 | clear/store | 全幅 1（推断） | 912,640 |
| `exposure metering` | compute | 230 | - | - | 每帧 2 次派发，工作组 (1,1,1) | - | - |
| `exposure` | compute | 63 | - | - | 1 次派发 (1,1,1) | - | - |
| `culling (Spawn)` | compute | 230（1.6 个/帧） | - | - | `plain` 工作组 (40,1,1)；`offsets` (1,1,1) | - | - |
| `culling what changed (Spawn)` | compute | 14 | - | - | `listed`、`offsets`、`sorts`，共 5 次派发 | - | - |
| `geometryCut / Walks / Ends` | compute | 161/161/163 | - | - | `geometryCut` 工作组 (463,1,1) | - | - |
| `lamp shadows` | render | 60 | 无 | `lampDepth` depth16unorm 8192×256 | **load**/store | 固定尺寸（32 个 256² 槽，推断） | - |
| `sun shadows` | render | 4 | 无 | `sunDepth` depth16unorm 4096×1024 | load/store | 固定尺寸（4 个 1024² 级联并排） | - |
| `sky shade depth` / `sky shade of what stands smoothed` | render | 1 / 1 | `overBlock` rgba16float 512×128（后者） | `overDepth` depth16unorm 768×256 | load/store | 固定尺寸 | 65,536 |

声明与实测对得上的三处（源码印证数据）：`gathered*` 声明 size 0.5 对应 640×357（`light.js:46`）；`seenSmall` 0.25 对应 320×178、`seenSoft` 0.0625 对应 80×45（同行）；`geometryHides` 0.125 对应 160×89（`cut.js:9`）。size 是**画布的线性比例**，不是像素数比。

**单帧写出量**（颜色目标像素之和，窗口 230 帧）：

| 口径 | 均值 | 范围 | 折成画布像素倍数 |
| --- | ---: | ---: | ---: |
| 每帧所有颜色目标写出像素（MRT 按 1 张计） | 4.86 Mpx | 4.85-4.93 Mpx | 5.33× |
| 每帧 `store` 字节（颜色 + 深度，不含 `discard`） | 45.9 MB | 43.4-59.7 MB | - |
| 每帧 `load` 字节（只有深度 `load`） | 4.9 MB | 3.7-16.2 MB | - |

**按通道的写出字节**（静止帧，1280×713）：`surfaces` 18.3 MB（`surfaceA` 14.6 MB + 深度 3.65 MB）≈ 40%；`geometry` 7.3 MB；第 1 次 `scene` 7.3 MB；`light gathered` 6.4 MB；第 2 次 `scene` 3.7 MB；画布约 3.7 MB（估）；低分辨率三张合计不足 0.6 MB。**128 位 G-buffer 是最大的单项带宽**。

折到 2560×1440（画布像素是窗口的 4.04 倍，纯线性外推，推断）：每帧 `store` 约 185 MB；若 120 fps 即 22 GB/s 仅写入。M3 Max 带宽 400 GB/s 量级，对它不是瓶颈；对核显才有意义（见 ⑤）。

### ④.3 附件的交替使用（推断：由附件 id 序列得到）

- `scene` 有两张纹理（id 366、775），**两次 `scene` 通道每帧交换顺序**；深度也有两张（354、427）。A 段（0-78 帧）几何深度每帧在 354/427 间交替，第 79 帧起固定为 427、`scene` 通道固定用 354。含义推断：旧版交替用于"镜面读上一帧"（`light.js:1298` 注释），之后稳定到固定分工。精确含义**未确定**。
- 第 2 次 `scene` 的深度多数帧 `discard`，说明深度只在当前帧内需要，不跨帧保留；这是对 Apple 这类分块渲染 GPU 友好的写法（推断）。

### ④.4 缓存与按需通道（哪些不是每帧）

| 通道 | 帧数/230 | 触发模式（连续帧号） | 触发条件（源码） |
| --- | ---: | --- | --- |
| `sun shadows` | 4 | 76、80、84、88，**每 4 帧一个级联** | 4 个级联（`light.js:9` 的 `ac = 4`），变化检测 `shadows.js:341` |
| `sky shade depth` + `sky shade of what stands smoothed` | 1 + 1 | 第 92 帧 | `times: inStill`（`light.js:54`），天空遮挡图只在静止或变动时重画 |
| `lamp shadows` | 60 | 75-134 连续 | 灯影槽 stale/due（`shadows.js:154-169, :521-535`） |
| `culling what changed` | 14 | 75-76、78-80、83-85、87-88、91-92、95、162 | 场景变更触发重新规划（`the cut's asking`、`plan` 大批写入同出，见 ④.5） |
| `geometry hiding`、`geometryCut` | 161 | 0-160 | `awake: geometryWake`（`cut.js:16`），第 161 帧后画面静止即停 |
| `exposure`（开眼） | 63 | 72-134 | 只在曝光需要调整时 |
| 粒子 7 个入口 | 230 | 每帧 | 并成 1-10 个通道不等 |
| 辉光（`bloom wake`、1/8 线性 `bloom8`）、像素化 | 0 | - | 声明在 `tone.js:6, 17`，本次未运行（`bloom8` 只有 1×1 占位纹理） |
| `gathersOpen`（`gatheredOpen/Near`） | 0 | - | `light.js:54` 声明了第二个收集通道，本次未跑 |

**归纳**：Spawn 里"每帧必跑"的渲染通道只有 8 个（`geometry`、`surfaces`、`light gathered`、`scene`×2、`reflections`、`soft reflections`、`onto the screen`）加 `exposure metering` 与粒子/剔除计算；阴影、天空遮挡、几何隐藏、曝光调整、重新规划都是**变更驱动或轮转**。太阳阴影的"每 4 帧一个级联"是窗口里直接看到的轮转。

### ④.5 `writeBuffer` 上传

窗口里 41.2 MB，**均值 179 KB/帧，中位 131 KB/帧，p90 133 KB/帧**，最大单帧 5.2 MB（`culling what changed` 帧）。

| 缓冲 | 有写的帧 | 总次数 | 每次字节 | 均值 KB/帧 | 占比 |
| --- | ---: | ---: | ---: | ---: | ---: |
| `the programs' blocks` | 230 | 231 | 130,048 | 127.6 | **73.0%** |
| `the cut's asking` | 14 | 66 | 131,072 | 36.7 | 21.0% |
| `the cut's plan` | 14 | 20 | 98,376 | 8.4 | 4.8% |
| `the cameras` | 5 | 5 | 44,032 | 0.9 | 0.5% |
| `a pass's lays` | 60 | 65 | 2,048 | 0.6 | 0.3% |
| `geometryView` | 160 | 160 | 624 | 0.4 | 0.2% |
| `the cut's lists` | 87 | 101 | 28 或 1540 | 0.1 | 0.1% |
| `geometryPast` | 161 | 161 | 64 | 0.04 | 0.0% |
| `memory` | 230 | 230 | 36 | 0.04 | 0.0% |
| `geometryBeat` | 229 | 229 | 16 | 0.02 | 0.0% |
| `what comes home` | 230 | 230 | 4 | 0.004 | 0.0% |

- **每帧都传的**：`the programs' blocks`（130,048 B = 254 个 512 B 程序块）、`memory`、`geometryBeat`、`what comes home`；`geometryView`（624 B）约每帧。其余是事件驱动。
- `the programs' blocks` 的机制（对着源码）：每个"程序"占 128 个 u32（512 B）的块，CPU 侧 `Uint32Array` 里改动，脏区间由 `xp.tells(起, 止)` 记录，`o2.puts(...)` 把脏区间一次 `writeBuffer`（`draws.js:4943-4947`）；每帧会往每个块的开头写一个值，只在值变化时才标脏（`draws.js:5209-5210`）。数据显示每帧上传恰为 254 块的整段，说明每帧至少有一个块靠近首、一个靠近尾被改动，区间合并后几乎整段上传（推断）；是否每个块都真的变了**未确定**。
- 该写入 130,048 B **大于** `buffers.json` 里同名缓冲的最大尺寸 102,400 B（3 个同名缓冲：id 371 等）。说明表里的缓冲清单不是写入目标的最终容量，或这个缓冲在窗口内被更大的版本替换（`the programs' blocks` 随程序数 `dl` 按倍数增长，`draws.js:4947-4954`）。**未确定**。
- 整会话对照：`device.json:21-24` 记 5154 次 `writeBuffer`、190.4 MB，换算约 31 KB/提交；窗口里 103 KB/提交，高于整会话平均（推断：会话含启动与加载期，写入较少）。**不能把 179 KB/帧外推为引擎的常态上限**。

### ④.6 Render Bundle 的复用

`bundles.json` 共 428 个，窗口内只有 **8 个被回放**，其余 420 个"not in the trace window"：

| 用途 | 个数（428 中） | 窗口内回放 |
| --- | ---: | --- |
| `geometry` 的 r32uint 几何 ID bundle（3 绘制） | 71 + 少量变体 | id 2600：230 帧每帧回放一次 |
| `surfaces` 的 rgba32uint 表面 bundle（7 绘制） | 61 + 若干变体 | id 2606：230 帧每帧回放一次 |
| 阴影（深度 only，depth16unorm，3-21 绘制） | 约 300 | 6 个，各回放 1 次（太阳阴影 4 个、`sky shade depth` 2 个） |

- 回放次数分布（窗口内）：两个主 bundle 各 230 次（`replayedIn` 记 231，多出的 1 次是窗口尾部不完整帧），6 个阴影 bundle 各 1 次，其余 420 个 0 次。
- **主 bundle 在 230 帧内一次都没有重录**（id 2600、2606 创建在窗口开始之前）。阴影 bundle 则是**每次更新重录一次、回放一次**：太阳阴影 4 个 bundle id（3139、3154、3163、3172）对应 4 个级联，各只用一次（`frame_trace.json` 的 `bundles` 字段）。
- **多久重录一次**：窗口内主 bundle 零重录，所以窗口只能给"至少 230 帧不重录"的下界。整会话 428 个 bundle 对应 6096 次提交（约 3500 帧），按"主 bundle 约 130 个"粗算约每 25 帧一个（推断，且创建时间戳未记，**未确定**）。bundle 重录的触发条件是"绘制列表变了"（`BUNDLES.md:3`）：新增材质程序、物件类别出现或消失时，绘制列表项数变化（3→5→7→…→27，`bundles.json` 里同形的 bundle 按绘制数 3-27 分布）。
- 按用途归并：阴影 bundle 里 `radio/needle.js# castShadow`、`avatar/stead.js# castShadow`、`geometry/e0.js# castShadow` 的组合占大头。

### ④.7 资源规模

**纹理**（`textures.json`，81 个创建记录）：

| 分组 | 个数 | 估算显存（累计创建） | 窗口内被写 | 说明 |
| --- | ---: | ---: | ---: | --- |
| 全幅 G-buffer 与场景（`depth`×3、`scene`×3、`surfaceA`、`geometryIds`、`the glass`×2） | 8 个有效 | 40.2 MB | 32.9 MB | `the glass`（bgra8unorm 叠加层）窗口内未被写 |
| 阴影与深度图（`sunDepth`、`sunMoving`、`lampDepth`×7、`overDepth`） | 11 | 28.1 MB | 13.0 MB | `lampDepth` 反复重建：8192×256 创建了 3 次 |
| SDF 三维纹理（`sdfShine` 64×64×1024、`sdfLightA-D`、`sdfBricks`） | 5 | 21.0 MB | 0 | 窗口内未渲染写入，大概率是计算或存储写 |
| 光照/反射/天空低分辨率（`gathered*`、`seen*`、`overBlock/Stood/Moved`、`skyWay`、`geometryHides`） | 11 | 8.1 MB | 7.5 MB | |
| 几何（`geometryCover` 64×64×192、`geometryWearing` 128×2600） | 2 | 4.5 MB | 0 | |
| 水（`waterLoopA/B` 64×64×96、`waterPatterns` 512²） | 3 | 4.2 MB | 0 | 程序化水纹 3D 纹理 |
| 粒子（`fxLists`、`fxPuff` 48×48×13） | 2 | 1.0 MB | 0 | |
| 其他 | 5 | 0.3 MB | 0 | |
| 1×1 占位（尺寸在加载前的初始值） | 34 | ~0 | 0 | 之后被换成真实尺寸 |
| **合计** | **81** | **107.1 MB（累计）** | 窗口内被写 17 个、53.3 MB | |

按"每个标签只算最新那一个"的存活估算约 **82.5 MB**（脚本取最大 id；推断，因为记录里没有 `destroy`，不知道旧纹理是否释放）。**重要**：显存里最大的不是屏幕尺寸的目标，而是 `surfaceA` 14.6 MB、`sdfShine` 16.8 MB、`sunDepth` 8.4 MB 这三项。

**缓冲**（`buffers.json`，240 个）：累计创建 **160.3 MB**，按"每个标签只算最新"约 **58.6 MB**（推断）。

| 标签 | 个数 | 累计 MB | 最大 MB | 增长轨迹 |
| --- | ---: | ---: | ---: | --- |
| `geometryGeo`（几何数据池） | 9 | 86.2 | 30.2 | 0.02 → 1.35 → 2.03 → 3.98 → 5.97 → 8.96 → 13.4 → 20.2 → 30.2 MB，每次约 ×1.5 |
| `geometryIn` | 23 | 20.2 | 2.3 | 同上反复扩容 |
| `the frame` | 5 | 9.4 | 3.3 | 1.05 → 3.26 MB |
| `geometryUnits` | 1 | 7.1 | 7.1 | |
| `the cut's lists` | 14 | 6.0 | 1.1 | 0.07 → 1.1 MB（间接参数与列表） |
| `geometryPoses` | 5 | 5.7 | 2.2 | |
| `sdfFar` | 1 | 4.3 | 4.3 | |
| 其余约 100 个标签 | - | 21.4 | - | |

- 用途分布：带 `INDIRECT` 的 STORAGE|UNIFORM 通用池 159 个，139.1 MB（87%）；纯 STORAGE 19 个 10.1 MB；`the cut's lists` 14 个 6.0 MB；索引/网格 4 个 4.2 MB（`the meshes` 每次 1,048,572 B）；MAP_READ 回读 7 个 0.46 MB。
- **所有大池都是 `UNIFORM|STORAGE|INDIRECT|COPY_SRC|COPY_DST` 同一组标志**，同一缓冲可当数据、参数和间接缓冲，减少绑定变体。
- 152 个缓冲 ≤ 64 KB，42 个 > 1 MB（共 143.8 MB）。**增长是倍数扩容 + 复制到新缓冲**：这一次抓取里 `geometryGeo` 连续扩了 8 次，是"随内容增长而分配"的结果，不是引擎容量上限。

**管线、bind group**：

| 项 | 数 | 备注 |
| --- | ---: | --- |
| 管线 | 96（render 57 + compute 39） | 窗口内被用到 42 条；89 条 variant 1、7 条 variant 2 |
| 其中：计算 | 39 | |
| 其中：几何/G-buffer 渲染（`fragment`、`geometryId`） | 24 | |
| 其中：全屏渲染 | 23 | |
| 其中：阴影投射渲染 | 10 | |
| 渲染管线颜色格式 | 13 条 `rgba32uint`、12 条 `rg11b10ufloat`、11 条无颜色（阴影）、6 条 `rgba16float`、6 条 `bgra8unorm`…… | 8 条带混合；**0 条多重采样** |
| 深度格式 | 29 条 depth32float、11 条 depth16unorm、17 条无深度 | |
| bind group 创建 | 1118 个（`bindgroups.json` 按布局归并为 81 组） | 同一布局最多 146 个实例（`geometryBeat`、`Geo`、`Poses`、`Units`、`View` 这一组） |
| 绑定布局 | 155（`layouts.json`） | |

- bind group 创建 1118 个而会话里只有约 3500 帧：说明缓冲增长（`geometryGeo` 重建）和纹理换尺寸会让 bind group 整批重建，而不是每帧新建。每帧 `setBindGroup` 的数量见 `byPipeline` 里的 `bindGroups` 列表，窗口内通道级每帧只有 2-7 个。
- 管线 96 条是**这个世界用到的并集**，与 `device.json:15-19` 记的会话创建 84 次不同（窗口外有未重现的管线，`08_EVIDENCE.md` 第 4 节）。

---

## ⑤ 实际性能依据与限制

### ⑤.1 能从数据直接得出的

1. **一帧只有 8-12 个渲染通道、3-15 个计算通道、约 21 次绘制、10-18 次派发**（④.1）。Spawn 把绘制数压到极低，靠的是 GPU 间接绘制与 bundle 复用，而不是减少画面内容。
2. **67% 的绘制是间接绘制**，其余全是全屏三角形。
3. **全幅每帧 5 个目标写出**：`geometryIds`、`surfaceA`、两张 `scene`、画布，加两次深度；其余都是 1/4 以下像素数。
4. **平均每帧写出 45.9 MB（1280×713）**，静止帧 43.4 MB；`surfaceA`（rgba32uint）一项约占 40%。
5. **上传量几乎是一个常数**：每帧一块 130 KB 的程序块表，占 73%；其他的上传是事件驱动。

### ⑤.2 可能的 CPU 瓶颈（推断）

- **每帧 130 KB 的 uniform 上传**：每帧一次约 130 KB 的 `writeBuffer`。WebGPU 的 `writeBuffer` 会先把数据拷到实现内部的暂存区再入队复制（一般性知识，本录制未测）。120 fps 下约 15 MB/s，带宽量级很小；CPU 成本无实测，**未确定**。更值得关注的是它让"每帧必有大块写入"成为常态，且写入的是**整个程序块表**而不是真正变化的几项（推断，见 ④.5）；孤帆若做同类 uniform 表，应只上传真正变化的区间。
- **回读环**：整会话 4555 次 `mapAsync` 回读（`device.json:30` 的 `bufferReadbacks`），约每提交 0.75 次（`what comes home` 环，`draws.js:7014, 7090`）。引擎靠它拿到可见数量等 CPU 要用的结果，**必然晚一帧或几帧**，是设计取舍：用延迟换不阻塞。孤帆若引入同样的回读，也必须按"晚几帧"来写 CPU 逻辑。
- **CPU 编码时间很短**：`cpuMicros` 合计均值 240 µs/帧，p90 360 µs，最大 1.2 ms（含钩子开销，上界）。窗口里的 CPU 提交成本远低于 1 ms，**CPU 不是 Spawn 在这个场景的瓶颈**（推断）。对照：孤帆的 CPU 底在 0.87 ms/帧（任务说明给出）。
- **每帧 1.7 次提交**：提交切在"计算 + 前半渲染"与"上屏"之间，忙碌段 1 次。提交切分位置不固定（`FRAME.md:51-84`：62 帧 1 次、167 帧 2 次、1 帧 3 次），由"就绪顺序"决定，不是固定的两段；最常见的 2 次是"所有通道 + `onto the screen`"（72 帧）与"几何、表面 + 其余"（67 帧）。

### ⑤.3 可能的 GPU 瓶颈（推断，无 GPU 时间戳）

- **全幅 128 位 G-buffer**：`surfaceA` 写 16 B/像素，外加 `geometryIds` 4 B + 深度 4 B。在 2560×1440 上单这一项约 59 MB/帧写入、后续光照还要读一遍。Apple 统一内存下不是问题，**核显（共享系统内存）才是风险**。
- **`light gathered` 的 MRT 28 B/像素**：虽然只有 1/4 像素数，但 4 个目标一起写，约 6.4 MB/帧（1280×713）；按目标数、格式压缩是潜在优化，数据里看不出实际耗时。
- **两次全幅 `scene` 通道**：两次都 clear + 写 32 位 HDR，第二次叠水面和粒子要读深度；"两次"的原因是水面折射需要读第一次的颜色（推断，未对着水面着色器核对）。
- **阴影图大小固定**：`sunDepth` 4096×1024（8.4 MB）、`lampDepth` 8192×256（4.2 MB）一旦分配就不随画布变化，静止时不重画（④.4）。
- 每个计算通道的工作组数极小（多数 (1,1,1) 到 (463,1,1)）：**这些通道是延迟和同步受限，不是算力受限**（推断）。在 WebGPU 里每个计算通道边界都有隐式屏障，窗口里每帧 3-15 个计算通道，意味着最多 15 个同步点。

### ⑤.4 限制

- 窗口只有 230 帧，只有一个相机、一个状态变化事件；太阳级联的完整更新、粒子大量生成、水面大浪都没有出现。
- 没有 GPU 时间戳，**无法对任何通道报毫秒数**；录制期间帧间隔约 5.9 ms 不能当成 GPU 耗时（也不能当成帧率上限）。
- 实例数在 GPU 缓冲里，**不知道每帧实际画了多少三角形、多少实例**。
- 画布实际像素 1280×713 与设备像素比的关系未知（**未确定**），所以"2560×1440 折算"是线性外推，不是实测。

---

## ⑥ 对孤帆的适用性

先查孤帆现状（`migrate/webgpu` 分支的 `src/render/targets.js:2-12, :146-184`；孤帆性能事实见 `docs/performance.md`）：

| 项 | 孤帆现状 | 说明 |
| --- | --- | --- |
| 场景颜色 | `rgba16float`（`context.js:20`）全幅 | 8 B/像素 |
| 深度 | `depth24plus` 全幅 | |
| 抗锯齿 | 4× MSAA（`msC`、`msD`），高/中档开，低档关 | 高档再多一份单采样"着色图像"合成（`shadedImage`） |
| 倒影 | `mirrorScale` 高 .5 / 中 .38 / 低 .28，上限 `768 / max(w,h)` | 2560 宽时被限制在 768×432（约 0.3）；暴雨/大浪时再画半幅（`mirrorHalf`） |
| 海雾 | `mistScale` .26 / .21 / .17，上限 `mistLimit/max(w,h)`（高档 320） | 2560 宽时是 320×180（1/8 线性） |
| 辉光 | 6 级（高档），第 0 级为画布的 1/2（`bloomShift` 1） | 6 级金字塔，约 0.33 倍画布像素数 |
| 分辨率档 | 自动：`min(dpr, 2, √(1920·1080/(w·h))) · level/6`，即自动档内部像素不超过约 1920×1080 | 固定档：`min(dpr, 1.25) · quality` |

### ⑥.1 并排：一帧在什么分辨率上算什么

两列都折算到 **2560×1440（3.69 Mpx）** 并按线性外推。Spawn 一列用实测的分辨率比例乘以 4.04；孤帆一列由 `targets.js` 的分辨率规则算出（通道与实际绘制次数未逐个核对，**推断**）。

| 项目 | Spawn（实测比例 → 2560×1440） | 孤帆（高档，`targets.js`） | 比较 |
| --- | --- | --- | --- |
| 主场景颜色 | rg11b10ufloat 4 B，2 张全幅，每张每帧清除写入一次 | rgba16float 8 B 全幅，4× 采样（MSAA 32 B/像素）+ 解析 + 合成 | 孤帆颜色字节更多 |
| 深度 | depth32float，2 张全幅；第 2 次 `discard` | depth24plus ×4 采样 + 解析深度 | |
| 材质/几何 ID | `geometryIds` 4 B + `surfaceA` 16 B 全幅 | 无（前向着色） | Spawn 多一层 G-buffer 写入，换来每像素只着色一次 |
| 光照收集 | **1/4 像素数**，28 B MRT | 无对应通道（光照在片元着色器里，随 MSAA 边缘重复） | 孤帆缺失；见 ⑥.2 |
| 水面倒影 | 1/16 像素数 rgba16f（`seenSmall`）+ 1/256（`seenSoft`），读上一帧 | 768×432 ≈ 0.09 倍像素数（上限 768），暴雨再画 384×216；本帧画本帧 | 孤帆倒影是真场景重画，更准但更贵；Spawn 是屏幕空间 + 上一帧 |
| 阴影 | 太阳 4096×1024 固定、灯 8192×256 固定，变更才重画，太阳每 4 帧一个级联 | 船影/灯塔影在相机 700 米内按需重画（`docs/performance.md`） | 相近；孤帆可加轮转 |
| 雾 | 无独立低分辨率雾通道（雾在光照里算，推断） | 320×180 | |
| 辉光 | 本次未启用（`bloom8` 1/8 线性声明了但未跑） | 6 级，约 0.33 倍像素数 | |
| 曝光 | 每帧 2 次 (1,1,1) 派发 | 未核对 | |
| 上屏 | 1 次全屏三角形 | 合成通道 | |
| 全幅每帧颜色写出 | 5 个目标 + 2 个深度（5.3 倍画布像素） | 主 MSAA + 解析 + 着色图像 + 合成（推断 3-4 倍画布像素，样本数另计） | 数量接近，字节差异在格式 |
| 屏幕尺寸目标显存 | 约 161 MB（G-buffer 59 + ids 15 + 深度 30 + scene 30 + 收集 26 + 反射 + 隐藏） | 约 237 MB（MSAA 色 118 + MSAA 深 59 + 解析色 29 + 解析深 15 + 倒影 + 半幅 + 雾 + 辉光 10） | 孤帆约 1.5 倍，**差异主要是 4× MSAA** |
| 固定阴影图显存 | 约 13 MB | 未核对 | |
| 抗锯齿 | 无硬件 MSAA；可选后处理边缘 | 4× MSAA | |

要点：孤帆的 237 MB 里 4× MSAA 的两张就占 177 MB（75%）。在 1920×1080 的自动档上限下，同一套目标约 133 MB（线性缩放，推断）。

### ⑥.2 孤帆可参考的分辨率与频率预算表

这是**建议表**，每行标明依据。"全幅每帧"= 每个画布像素每帧至少一次。

| 量 | 建议分辨率（线性比例） | 建议频率 | 依据 | 状态 |
| --- | --- | --- | --- | --- |
| 主场景颜色、深度 | 全幅 | 每帧 | Spawn 与孤帆都是 | 已有 |
| 材质/可见性缓冲 | - | - | 孤帆的海面着色是片元主瓶颈（48%），Spawn 的做法是"先写 ID/128 位，再逐像素着色一次"；但孤帆迁移期不改画面，且海面是程序化网格，不适合延迟 | **没必要**（近期） |
| 光照/阴影采样的低频项（天空份额、云影、雾透射、太阳与灯的软遮挡） | 1/2 线性（1/4 像素数），双线性上采样 | 每帧 | Spawn `gathered*` 的做法：先在 1/2 分辨率收集，最终着色用 `gatheredBy` 里存的方向与深度做纠偏（`light.js:1179-1182`） | **缺失且值得评估**（算法改动，排在 WebGPU 切换之后） |
| 水面倒影 | 现状 ≤768 宽；半幅仅暴雨 | 每帧；**可降到每 2 帧交错** | Spawn 反射 1/4 线性且读上一帧（`light.js:1298`），不是每像素重画 | 已有；"读上一帧 + 低分辨率"为可选降级档 |
| 软反射/粗糙反射 | 1/16 线性 | 每帧，由 1/4 图下采样得到 | Spawn `seenSoft` 由 `seenSmall` 取 16 个均值（`light.js:1297-1298`） | 推断可借用，孤帆已有 mip |
| 海雾 | 320×180 上限 | 每帧 | 孤帆已经是这个量级 | 已有 |
| 辉光 | 第 0 级半幅 | 每帧；**可按曝光/亮度触发** | Spawn 辉光默认不跑（`bloom wake` 条件门控，`tone.js:17`） | 已有；暴雨与夜间才开可省 |
| 太阳/月影级联 | 固定尺寸（Spawn 4×1024²） | **每 4 帧一个级联，变更才重画** | 窗口里直接看到 76/80/84/88 轮转，且 `shadows.js:341` 的变更检测 | 孤帆有按需重画；**缺轮转** |
| 灯塔与灯影 | 固定尺寸（Spawn 8192×256 = 32 槽） | 按变更重画 | `shadows.js:154-169` | 已有 |
| 天空遮挡/岛屿高度图 | 固定尺寸（Spawn 512×128、768×256） | **只在相机或内容变化时重画** | `overBlock` 等 `times: inStill/inDepth` | 孤帆岛屿遮挡值得考虑 |
| 曝光 | 1 个工作组，每帧 2 次派发 | 每帧 | `tone.js:17` | 已有或可简化 |
| 剔除/规划（若引入 GPU 驱动） | 工作组 (1~463,1,1) | 每帧 1.6 个通道；**变更时才整体重规划**（每 230 帧 14 帧） | `culling what changed` 14 帧 | 属于 GPU 驱动路线（Issue #152 长期） |
| 间接绘制 | - | 约 67% 的绘制是间接 | `FRAME.md`、④.1 | 长期路线，非近期 |

**需要警惕的三点**：

1. **Spawn 没有硬件 MSAA**，所以它的 G-buffer 路线不需要为每个样本付带宽；孤帆有 4× MSAA 才有边缘质量，**不能直接照搬 128 位 G-buffer**。MSAA + 128 位 G-buffer 的显存（2560×1440 下 4 倍样本约 236 MB 仅 G-buffer）不可接受。
2. **Spawn 的低分辨率项依赖屏幕空间的方向与深度纠偏**（`gatheredBy`），这套纠偏是算法的一部分，不是"降低分辨率"这个动作本身。孤帆如果把任何光照项降到半幅，必须同样带深度/法线边缘保护，否则海面与船体边缘会漏光。
3. 反射读上一帧在孤帆的海面场景里会出现"相机快速转动时倒影拖尾"，孤帆的高档当前每帧重画真场景倒影，这是画质优势，不应为性能降级，除非核显档。

### ⑥.3 结论

| 发现 | 孤帆对应 | 判断 | 画质收益 | 性能收益 | 工程成本 | 显存/核显风险 |
| --- | --- | --- | --- | --- | --- | --- |
| 低频光照在 1/4 像素数上收集 | 光照全在片元里 | 缺失，值得评估，算法改动，排在迁移之后 | 持平，若有边缘保护 | 估计 5-15%（推断：海面 48% 里光照占一部分，未测） | 中，需要新通道与 G 缓冲的方向/深度 | 增加 3 张半幅目标约 26 MB（2560×1440），核显偏紧 |
| 太阳级联轮转（每 4 帧 1 个） | 变更才重画 | 缺轮转，小改动 | 轻微（慢速太阳） | 峰值帧降低 | 低 | 无 |
| 辉光/重算按条件触发 | 辉光 6 级全开 | 已有开关，可再按场景门控 | 不变 | 估计 0.3-0.6 ms（推断） | 低 | 降低 |
| 去掉 MSAA 后用后处理 AA | 4× MSAA 占 10% 帧 | 属画面变化，不在迁移期做 | 看实现 | 约 10%，且显存省 177 MB | 高 | 显存大降，**核显最大受益** |
| 128 位 G-buffer 延迟着色 | 前向 | 没必要 | - | - | 极高 | 高 |
| 间接绘制 + bundle | 逐批提交 | 长期路线 | - | CPU 提交更少 | 高 | 无 |

---

## ⑦ 可独立实现的原创伪代码或方案

### ⑦.1 帧预算统计脚本（可直接用于孤帆 WebGPU 迁移后的录制）

孤帆自己的 WebGPU 层（`render/gpu.js`）可以包一层很薄的命令计数，得到与本页同口径的表：

```js
// 原创草稿：每帧统计，写入环形缓冲，页面调试面板或 CLI 读取
const stats = { passes: [], writes: new Map(), draws: 0, indirect: 0, dispatches: 0 };
function wrapEncoder(enc, label) {
  const rec = { label, kind: 'render', draws: 0, indirect: 0, att: [] };
  for (const name of ['draw', 'drawIndexed']) wrapCount(enc, name, () => rec.draws++);
  for (const name of ['drawIndirect', 'drawIndexedIndirect']) wrapCount(enc, name, () => { rec.draws++; rec.indirect++; });
  return rec;
}
function frameReport(frames) {
  // 每个通道：出现帧数、颜色/深度格式、尺寸/画布比例、load/store → 与 ④.2 同一张表
  // 每帧：Σ(宽×高×字节) 仅对 storeOp==='store'；writeBuffer 按缓冲名累计字节
}
```

要点：按 `storeOp==='store'` 累加字节，忽略 `discard`；`writeBuffer` 按缓冲标签归并；通道按标签统计出现帧数。**不记录提交间隔**，GPU 耗时一律用 `timestamp-query`（见 ⑧）。

### ⑦.2 轮转的级联更新

```js
// 原创草稿：每帧最多重画 1 个级联；变更检测同 Spawn 的"位姿或视场变化才重画"
function pickCascadeToRedraw(frame, cascades) {
  for (let k = 0; k < cascades.length; k++) {
    const c = cascades[(frame + k) % cascades.length];
    if (c.dirty(viewPose, sunDir)) return c;   // 太阳方向变化或相机移出覆盖盒
  }
  return null;                                  // 全都干净：本帧不画阴影
}
```

### ⑦.3 半幅光照收集（方案，非代码）

- 一个半幅 MRT：`gathered0`（rgba16f：天空份额 + 云影）、`gathered1`（rgba16f：太阳/灯软遮挡）、`gatheredKey`（r32uint：该像素的方向与深度的压缩）。
- 最终着色时对相邻 4 个半幅纹素按 `|depth - depth0|` 与法线夹角加权取样（Spawn 的 `textureGather` 路线，见 `light.js:1239-1243`）。
- 边缘处退回逐像素计算，保持船体与水线的轮廓不被抹平。

---

## ⑧ 实施成本与验证方法

| 事项 | 成本 | 验证方法 |
| --- | --- | --- |
| ⑦.1 的帧统计 | 小：约 100 行，写进 `render/gpu.js` 的封装 | 与本页同口径对照：渲染通道数、总绘制数、`store` 字节、`writeBuffer` 字节；同一场景（灯岬暴雨 04、晨航 16）各录 230 帧 |
| GPU 耗时 | 小：`timestamp-query` 每通道一对（设备已支持，Spawn 即用，`device.json:5-12`） | 用 `performance-baseline.cjs --gpu-passes` 同样的场景；不要用 rAF 间隔；报告 p50/p95 并记录采样数（Metal 上通道边界会影响提交，参见 `docs/performance.md` "GPU 通道"一节） |
| 级联轮转 | 小：一个函数 | 阴影图像素差异（静止帧）≤ 1/255；移动太阳时无闪烁；峰值帧 GPU 时间降低 |
| 半幅光照收集（迁移后） | 中：1 个新通道、3 张半幅目标、着色器改造 | 固定帧像素对比（沿用 `shaded-image-smoke.cjs` 口径）：船体与水线轮廓差异 < 3/255 的像素占比；`render-ablation.cjs` 配对计时 |
| 显存 | - | 用 `--render-scale` 在 2560×1440 实渲，读 `RT` 理论附件大小（`docs/performance.md` "同画布分辨率的画质对照"表的口径） |

> 汇总时的更正：孤帆迁移分支 `migrate/webgpu` 已经有整帧与逐通道的时间戳计时（提交 `1c6e515`：`gpu.js` 的 `timeNextFrame()`，`seaFrameTimer` 由它驱动），不需要再加。已知限制：Apple GPU 上各通道的时间戳区间互相重叠，分项不可相加，只有整帧时间可用；改动前后的对照用 `tools/webgpu/ab.cjs`（分支 `tools/webgpu-ab`）。

**需要孤帆自己测，Spawn 数据回答不了的问题**：半幅光照收集在海面片元里到底省多少、反射读上一帧在大浪下是否可接受、4× MSAA 去掉后的画质与带宽。以上都要在孤帆的场景里用 `timestamp-query` 与固定帧配对测。**本页不给任何 GPU 毫秒预测**。

---

## 已读文件

- 本次研究的任务说明：全文。
- `ai-kit/08_EVIDENCE.md`：全文（来源、录制方法、局限、总表）。
- `ai-kit/data/FRAME.md`：1-160 行（阶段表、变体、提交切分、典型一帧、通道目录）。
- `ai-kit/data/device.json`：全文。
- `ai-kit/data/frame_trace.json`：脚本统计（`_` 说明、400 次提交、230 帧；逐帧通道、附件、写入）；没有整份读入上下文。
- `ai-kit/data/bundles.json`、`pipelines.json`、`buffers.json`、`textures.json`、`bindgroups.json`：脚本统计；`layouts.json` 仅看键结构与条数。
- `ai-kit/data/BUFFERS.md`（前 100 行）、`TEXTURES.md`（前 80 行）：与 JSON 对照。`BUNDLES.md` 仅看前 3 行说明；`PIPELINES.md`、`BINDGROUPS.md`、`LAYOUTS.md` 未逐行读（内容由对应 JSON 统计覆盖）。
- 引擎源码（`engine/pretty/`）：`lib/light/light.js:40-56, 1176-1182, 1296-1300`；`lib/frame/frame.js:1-7`；`lib/frame/surfaces.js:1-6`；`lib/geometry/cut.js:9-16`；`lib/tone/tone.js:6, 17`；`lib/light/shadows.js` 以 grep 定位 `:154-169, :338-341, :470-535`；`kernel/draws.js:4943-4954, 5205-5212, 7014, 7090`（grep 后读单行）。
- 录制工具：`output/spawn-tools/gpucapture.mjs:151`（`cpuMicros` 的含义）、`output/spawn-tools/buildkit.py:159`。
- 孤帆：`docs/performance.md`（前 200 行）；`（`migrate/webgpu` 分支）src/render/targets.js` 全文；`.../render/context.js:20`。
- 统计脚本：`/tmp/perf_an/a1.py` 至 `a10.py`（可复算本页全部数字）。

## 未确认

1. **GPU 耗时**：录制无 GPU 时间戳，所有通道的毫秒数都没有；`cpuMicros` 含钩子开销。
2. **画布真实尺寸与设备像素比**：画布附件 `size` 为 `null`，本页按 1280×713 同尺寸估（推断）；2560×1440 外推是线性的。
3. **`the programs' blocks` 为什么每帧整段上传**：只确认了脏区间机制与每帧 130,048 B 的结果；写入大于 `buffers.json` 里同名缓冲最大尺寸 102,400 B 的原因未查清。
4. **`frame/frame.js in_` 的实例数 2147483648** 的含义；两张 `scene` 与两张 `depth` 纹理的精确分工与"镜面读上一帧"的对应关系。
5. **bundle 重录周期**：窗口内主 bundle 零重录，整会话创建时间戳未记；"每约 25 帧"只是由个数粗算。
6. **窗口内 72 帧左右发生了什么变化**（阴影、`culling what changed` 的集中出现）：推断为一次场景或光照变化，起因未确定；因此"忙碌段"数据不应当作稳态。
7. **纹理与缓冲的存活量**：记录没有 `destroy`，"最新标签"口径可能高估或低估；`sdfShine` 16.8 MB 等是否常驻未确定。
8. **孤帆一栏的像素与显存估算**：来自 `targets.js` 的分辨率规则，没有逐个核对孤帆各通道实际绘制次数与深度格式字节数（`depth24plus` 按 4 B 估）。
9. 抗锯齿：本次抓取没有运行边缘后处理；世界是否开启 `canvas.antialias` 未确定。
10. **总结性的"每秒 22 GB/s"带宽**只是 `store` 字节外推，没有计入读取、混合与 MSAA 解析，不是实测带宽。
