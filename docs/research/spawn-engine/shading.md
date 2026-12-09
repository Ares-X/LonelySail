# Spawn 引擎：渲染框架、WGSL 链接、材质与 G-buffer、延迟光照、透明、深度重建、HDR 与后处理

## 这一页讲什么

这一页研究 Spawn 自研 WebGPU + WGSL 引擎里“把几何变成屏幕上的像素”的那一半：帧通道怎样由各模块的 `passes` 声明拼出来；WGSL 模块怎样链接、同名函数怎样覆盖；G-buffer 的两张整数纹理与表面参数的精确位布局；延迟光照的入口链与由深度重建世界坐标；材质模型（`gloss/`、`surface/`、`mesh/`、世界文件 `look.js` 的 `lit`）；透明物体怎样画；HDR 格式、自动曝光、色调映射、泛光、上屏、抗锯齿与颗粒抖动。

依据是套件 `spawn-engine-kit/` 里 2026-12-09 抓到的一个真实世界（一座带室内的小屋场景，不是海面），设备是 Apple Metal-3，开了 `rg11b10ufloat-renderable` 与 `timestamp-query`（`ai-kit/data/device.json`）。本页路径都相对 `spawn-engine-kit/`；孤帆的路径相对孤帆仓库根。JS 是压缩发布的，局部变量名无意义，只引用属性名、标签、注释与 WGSL。**不贴 Spawn 代码**，需要代码的地方是我自己写的原创草稿。

标记约定：“推断：”是由数据推出但源码里没有直接说明的；“未确定：”是没查清的；其余都是对着源码或最终 WGSL 核对过的。

先给结论（细节在后面各节，最后一节“对孤帆的总判断”逐项展开）：

1. Spawn 的渲染结构是“整数 G-buffer + 全屏延迟光照 + 半幅慢变光 + 单采样 HDR 场景 + 全屏后处理一次上屏”，没有任何多重采样（96 条管线 `multisample` 全空，`ai-kit/data/pipelines.json`），抗锯齿是可选的形态学后处理（`engine/pretty/lib/frame/edges.js`）。
2. 它真正省钱的不是 G-buffer，而是把阴影、天光、灯光这些慢变量放在**半分辨率**的 `light gathered` 通道里算，全分辨率的延迟光照只做一次深度读取、一次 16 字节读取、两次双线性取样和少量算术（`ai-kit/data/shaders-fmt/0022_frame_surfaces.js_lights.wgsl:428-481`）。
3. 世界文件 `look.js` 的光照其实很朴素：漫反射 × 三种光 + 一个只对“上过清漆”或金属材质开启的假高光，不是 GGX（`engine/pretty/lib/look.js:14-20`）。
4. 自动曝光极便宜（一次 64 线程派发、768 次双线性取样、全程在 GPU 上），但**它的输出被限制在 0.3–1.3 倍**（只有约 2.1 档），本质上是“温和的眼睛适应”，不是大范围测光（`engine/pretty/lib/look.js:45`）。
5. 引擎自带一个启动时的 GPU 微基准，按得分选“延迟 + 半幅光”还是“前向 + 简化光”，并通过 WGSL `override` 常量切分支（`engine/pretty/kernel/draws.js:3967`、`engine/pretty/kernel/~realm.js:2146-2160`）。这对孤帆的核显路线最值得参考。

---

## 1. 帧通道怎样由 `passes` 声明组织起来

### ① 核心算法与原理

每个渲染库模块（`frame`、`tone`、`light`、`water` ……）导出五样东西：`listed`（要放进公共 WGSL 作用域的名字）、`textures`/`buffers`（它需要的资源）、`passes`（它要加入帧的通道）、`shader`（WGSL 模板）。内核把所有模块的 `passes` 数组按**通道标签**合并成一帧：同一个标签下的多条声明合成同一个通道，里面的“管线”由 `shader` 字段指向的入口函数产生；通道的目标写在 `target`（纹理名列表，最后常是 `depth`）。一个模块可以声明同标签的多个变体，用开关字段选哪个真正运行。已确认的开关字段：

- `hdr: true/false`：显示器是否能显示高于白的亮度时才选对应变体（`engine/pretty/kernel/draws.js:3967`；`tone.js` 里 `toned` 与 `tonedBright` 就是这样成对出现，`engine/pretty/lib/tone/tone.js:17`）。
- `slower` / `quicker`：与启动时 GPU 评分比较。评分 > 阈值时才跑 `slower` 的通道、评分 ≤ 阈值时才跑 `quicker` 的通道（同上 `:3967`）。阈值函数是 `lib/light/now.js:6-11` 的 `dear.benchmark = 2.8`。
- `antialias: true`：只有玩家开了平滑边缘才跑（`draws.js:8825`）。
- `awake`：指向一个“探测缓冲”，GPU 探测结果为 0 时整个通道跳过（像素画方块通道用它；`tone.js:17`）。
- `given` / `anew` / `settles`：计算通道里的“状态缓冲”乒乓：`anew` 表示每帧产生新值，`settles` 表示在同一帧里落定（`tone.js:17`）；具体交换顺序未确定。
- `surfaces: 4|5|6|8`：这条 G-buffer 通道一像素用几个 32 位字；`surfaces: true` 的通道（`light`）读它们（`engine/pretty/lib/frame/surfaces.js:6`）。

一帧里的通道（一帧的平均构成，`ai-kit/data/FRAME.md` 第 1–27 行）按顺序是：

1. 计算：剔除、粒子（本页不展开）。
2. `lamp shadows` / `sun shadows` / `sky shade depth`：阴影深度，按需运行（230 帧里太阳阴影只画了 4 帧，灯阴影 60 帧）。
3. `geometry`：写 `geometryIds`（r32uint）+ 深度。
4. `surfaces`：写 `surfaceA`（rgba32uint）+ 深度。
5. `light gathered`：每帧一次，半分辨率写 4 张纹理（3 张 rgba16float + 1 张 r32uint）。
6. `scene` ①：全屏延迟光照 + 天空。
7. `scene` ②：`in_` 拷贝前一张场景，再叠水、火、笔画（透明物体）。
8. 辅助：`geometry hiding`（1/8 幅）、`reflections`（320×178）、`soft reflections`（80×45）。
9. `exposure metering`（计算）。
10. `onto the screen`：色调映射 + sRGB + 抖动，写画布。

一帧提交 1–3 次，切分点随负载移动（`FRAME.md` “How a frame is split into submits”）。

### ② 源码路径、行号、关键符号

- `engine/pretty/lib/frame/frame.js:1-9`：导入 `words`、`listed`、`textures`（`scene`：`rg11b10ufloat`，`through: rgba16float`，尺寸 1 倍画布；`depth`：`depth32float`）、`passes`、玩家开抗锯齿时动态导入 `lib/frame/edges`（`on("frame")` 钩子，`:5-9`）。
- `engine/pretty/lib/frame/surfaces.js:3-8`：`surfaceA`（rgba32uint）、`surfaceB`（r32uint）、`surfaceC`（rg32uint）、`surfaceD`（rgba32uint）四张表面纹理；六条通道：四条 `surfaces`（4/5/6/8 个字，对应只用 A，或 A+B、A+C、A+D），一条 `light`（`shader: "lights"`，目标 `scene`+`depth`，`drew: true`），一条 `surfaces drawn`（`plainer: true`，`slower`：前向简化路径）。
- `engine/pretty/lib/tone/tone.js:17`：九条通道声明（`bloom wake`、`exposure metering`、`exposure`、`pixel art check`、`pixel art squares`、两条 `final picture`、`final picture, smooth edges`、`pixel art wake`）。
- `engine/pretty/lib/tone/bloom.js:4`：四条泛光通道。
- `engine/pretty/kernel/draws.js:213`：`rd(...)`——引擎自己合成的“拷贝通道”（标签后缀 `, copied`，着色器名 `in_`），见第 6 节。
- `engine/pretty/kernel/draws.js:3929`：纹理格式回退（见第 7 节）。
- `engine/pretty/kernel/draws.js:3967`：通道筛选（`hdr`/`slower`/`quicker`）。
- 实际帧：`ai-kit/data/FRAME.md:7-35`（阶段表）、`:36-` 常见变体与提交切分。

### ③ 数据结构与关键调用链

声明 → 内核合并同标签 → 对每个通道，找入口函数名（`shader` 字段）→ 链接 WGSL（第 2 节）→ 创建管线 → 录制。全屏通道的顶点阶段共用一个模块（0018 或 0021），每 6 个顶点是一个“图层”，实例号当 `turn`；片元阶段按 `fragment_` 包装（`ai-kit/03_SHADERS.md` 第 4 节，`0021…lights.wgsl:7-26`）。

### ④ GPU 资源、通道、执行频率

捕获中 1280×713（画布尺寸）的主要纹理（`ai-kit/data/TEXTURES.md`、`textures.json`）：

| 纹理 | 格式 | 尺寸 | 每像素字节 | 备注 |
| --- | --- | --- | --- | --- |
| `geometryIds` | r32uint | 全幅 | 4 | 编号纹理 |
| `surfaceA` | rgba32uint | 全幅 | 16 | 表面参数 |
| `depth` ×2 | depth32float | 全幅 | 4 | 乒乓，两个场景通道各一张（推断，见第 6 节） |
| `scene` ×2 | rg11b10ufloat | 全幅 | 4 | 乒乓 |
| `gatheredRound/Lamps/Sent` | rgba16float | 640×357（半幅） | 8×3 | 慢变光 |
| `gatheredBy` | r32uint | 半幅 | 4 | 深度+法线键 |
| `overBlock` | rgba16float | 512×128 | 8 | 天幕遮蔽 |
| `geometryHides` | r32float | 160×89（1/8） | 4 | |
| `seenSmall` / `seenSoft` | rgba16float | 320×178 / 80×45 | 8 | 倒影 |
| 画布 | bgra8unorm | 全幅 | 4 | `the glass (Spawn)` |

按 2560×1440（3,686,400 像素）折算（我的换算，不是 Spawn 的数）：`surfaceA` 59.0 MB、`geometryIds` 14.7 MB、`depth` 每张 14.7 MB、`scene` 每张 14.7 MB（对照 RGBA16F 是 29.5 MB）、半幅光 4 张合计约 25.8 MB。

### ⑤ 实际性能依据与限制

- 套件里**没有 GPU 分通道耗时**。唯一的时间数据是 `FRAME.md:3`：230 帧、400 次提交、1366 ms，即平均每帧 5.9 ms **墙钟**（含 CPU 与等待，不是 GPU 时间），每帧约 21 次渲染绘制和 14 次计算派发。
- 设备特性清单里有 `indirect-first-instance`、`timestamp-query`（`device.json`），说明它依赖间接绘制与时间戳查询（后者用于下面第 11 节的基准）。
- 一帧里“按需”的通道很多（阴影、粒子、剔除变体），所以不同帧的通道序列不同（`FRAME.md` 常见变体：72/67/47/26 帧四种链）。

### ⑥ 对孤帆的适用性

孤帆的帧顺序是手写的命令式序列（`src/render/frame.js:60-155`）：天空倒影、船影与港口阴影、海面倒影（`beginMirror`…`finishMirror`）、陆地与海面“着色图”、MSAA 通道、天空、云、雨与浪花、`finishScene`。**已有**，且比 Spawn 的声明式更直观；孤帆的迁移期间也不宜改成声明式（Issue #152 已定“自研渲染管线”，但算法与结构改动排在切换之后）。

值得借鉴的只有一点：**通道开关与评分联动**（`slower`/`quicker`）——孤帆已有 `renderProfiles`（`src/render/targets.js:7-14`，`high/medium/low`），是静态三档，没有基于实测 GPU 的选择。见第 11 节。

声明式 `passes` 数组整体不建议搬：它的好处是 100 多个异构通道由几十个模块各自声明，孤帆只有十几个通道、一个团队，手写序列更易读。

### ⑦ 可独立实现的原创方案

给孤帆的通道表加一个很小的“条件”字段，不做声明式合并：

```text
passTable = [
  { name:'sunShadow',  run: (f) => f.sun.up && f.boatMoved },
  { name:'bloom',      run: (f) => f.tier >= 1 },
  ...
]
for p of passTable: if p.run(frameState): execute(p)
```

只有当通道数超过二三十条、需要工具化统计时才值得。

### ⑧ 实施成本与验证方法

基本为零；它不是要做的项。验证：对每个条件通道，在固定模拟步下打开/关闭，比对 `tools/performance-baseline.cjs --gpu-passes` 的分通道时间（`docs/performance.md` “GPU 通道”一节）。

---

## 2. WGSL 模块链接与同名函数覆盖（`frame/words.js` 词汇表）

### ① 核心算法与原理

- 每个模块 `shader` 导出一段带 `${}` 的 WGSL 模板；模块用 `listed` 声明自己放进公共作用域的名字。
- 内核按管线入口，从入口函数出发做**可达性裁剪**：只收用得到的函数。结果是最终模块里没有 `pbr(`、`face_(`、`eyeOpen_`（对 `lights` 这条链用不到），见 `ai-kit/03_SHADERS.md` 第 2 节的核对（我抽查：`0022_frame_surfaces.js_lights.wgsl` 里确实没有 `eyeOpen_`；`0019_tone_tone.js_toned.wgsl:145` 里才有）。
- **同名函数只留一个定义**。`words.js` 是“默认实现”，被导入在每个模块最前（`frame.js:1`、`edges.js:1`、`tone.js:1`、`painted.js:1`、`bloom.js:1` 都 `import "lib/frame/words"`），子系统（`light`、`fog`、`water`……）与世界（`look.js`）覆盖它。最终模块里 `fn lit(` 只出现一次，是世界的那一版（`0022…lights.wgsl:344`），`words.js:5` 的默认版不在里面。内核判定“留哪个”的确切顺序规则**未确定**（从结果看是 世界 > 子系统 > `words.js`；这是推断，依据是导入顺序与最终模块）。
- 名字以 `_` 结尾的函数是链接器内部名（`words.js:12` 的注释）；内核生成的包装统一叫 `xxx_()`、`xxx_px_()`、`xxx_uv_()`、`fragment_()`、`vertex_()`、`compute_()`。
- WGSL 的 `override` 常量只有三种：`hair_`（f32，深度偏置，用于贴花类，建管线时给 4.77e-7 = 2^-21）、`steps_`（u32，场景格式档位）、`gpuBenchmark`（f32，GPU 评分）（`ai-kit/03_SHADERS.md` 第 5 节；`pipelines.json` 里 `lights` 与 `sky` 管线传 `steps_: 1`）。`gpuBenchmark` 在内核里还会被**文本替换**成实际评分（`engine/pretty/kernel/~realm.js:786`，`nf` 函数）——即同一份着色器按评分换常量，驱动再据此折叠分支。

### ② 源码路径、行号、关键符号

`words.js` 全表（`engine/pretty/lib/frame/words.js`，80 行）。每个钩子“谁来覆盖”依据文件内注释，覆盖者的实际文件我只核对了 `look.js`、`frame.js`、`tone.js`、`light.js`、`gloss.js`：

| 名字（钩子） | 默认 | 覆盖者 | 行 |
| --- | --- | --- | --- |
| `Lit`、`lit` | `Lit{color,at,normal}`；`lit` 调 `lighted_` | 世界 `look.js:11,14`（重定义 `Lit` 加粗糙度/金属度/自发光，重写 `lit`） | 4–5 |
| `lit_plainer`、`lightPlainer_`、`pbr_plainer`、`specular_plainer` | 简化光照（用于弱设备的前向通道） | `lightPlainer_` 由 `lib/light/light.js:1343` 覆盖 | 8–11 |
| `glossed_`、`face_`、`lit_`、`pbr` | 把参数装进 `Lit`；`face_` 是“只有颜色、全粗糙” | `pbr` 由 `look.js:36` 与 `lib/light/light.js:1362-1365`（通用 PBR）覆盖 | 13–17 |
| `lightsAt_(px)` | 空 | `lib/light`（每像素先调一次，让光照模块拿到像素坐标） | 19 |
| `sceneAir_`、`airFar_`、`airSeen_`、`airLaid_`、`sceneAired_`、`sceneOnAired_`、`airNear_`、`airNigh_`、`airHides_`、`fogHides_`、`airStirs_`、`airWalk_`、`cloudWalk_`、`skyAired_` | 无雾：0/真/1；`skyAired_` 调 `fogged` | `lib/fog`、`lib/light`、`lib/clouds`（上屏里的 `sceneAired_` 在 `0019…toned.wgsl:49` 被覆盖成读“流动雾”纹理） | 20–24、30–34、37–39、44、62–63、78–79 |
| `sceneBent_`、`sceneBends_`、`scenePicture_`、`airOff_`、`bentOff_` | 不扭曲像素 | 特效模块；注释提到旧版 `bloom.js` | 21、27–29、35–36 |
| `mirrorAir_` | 0 | `lib/light`（水面倒映流动空气） | 25–26 |
| `hidden`、`hiding_`、`hidBy_` | `hidden` 恒假 | `frame.js:32-34`（读深度判断遮挡） | 40–43 |
| `waterOver`、`waterRains` | 没有水 | `lib/water` | 45–47 |
| `geometryGrows`、`geometryLeans` | 0 / 原法线 | `lib/geometry`（地面立着的东西给地面颜色与遮蔽） | 48–50 |
| `eyeOpen_` | 1.0 | `tone.js:67`（读 `eyed`） | 51–52 |
| `airThrough`、`airGlow` | 1 / 0 | 雾 | 53–54 |
| `yonderFar_`、`yonderId_`、`yonderAir_`、`yonderCloud_` | 1e9 / 0 / 0 | `lib/portal`（透过开口看另一个地方） | 55–61 |
| `sceneOn_`、`sceneSays_`、`sceneDeep_`、`sceneOwn_`、`sceneBare_`、`sceneDrawn_`、`sceneDrew_` | 读 `scene` 像素与深度，判断“这里画过没有” | `frame.js`/`tone.js` 的绑定 | 64–72 |
| `Gathered_`、`gathered_` | 四个零 | `lib/light` | 73–75 |
| `backdropBy_` | `clearColor` | `lib/sky` | 76–77 |

世界 `look.js`（53 行）覆盖并新增的名字：`indoors`（`:10`）、`Lit`（`:11`）、`lit`（`:14`）、`evening`（`:22`）、`environment`（`:29`）、`sky`（`:31`）、`pbr`（`:36`）、`water`（`:37`）、`exposure`（`:45`）、`eyeSeconds`（`:46`）、`bloom`（`:47`）、`tonemap`（`:48-52`）。`tone.js:19-23` 里同名的默认版（`tonemap` 原样返回、`exposure` 返回 -1、`bloom` 返回 -1）是“没有这个功能”的哨兵值：`exposure(1.0) == -1.0` 在 WGSL 里让整个自动曝光变成空操作；`bloom(vec3(1)) != -1` 让泛光在 GPU 上被探测出来（`tone.js:33,35`，`0027_tone_tone.js_wakes.wgsl:10-13`）。**用哨兵值代替功能开关，让最终着色器里连分支都消失**，是这套链接方式的核心手法。

### ③ 数据结构与关键调用链

`fragment_`（内核生成）→ `lights(p)`（`frame/surfaces.js:7`）→ `lightsAt_(px)`（钩子）→ `litAt_(px)`（解码）→ `lit(Lit)`（世界）→ `sunlight_read_ / lamplight_read_ / ambient_read_`（光照模块的“读”版本）→ `fogged`（雾钩子）。最终模块里三个光源函数的名字多了 `_read_` 后缀：这是内核在同一程序里为“同一函数读取已缓存值”生成的变体（推断：依据 `0022…lights.wgsl:123,298,313` 的函数体读 `gatheredA/B` 私有变量而不再计算）。

### ④ GPU 资源、通道、执行频率

链接发生在管线创建时（一次），不是每帧。最终模块一共 122 个（`ai-kit/data/SHADERS.md`），96 条管线。组 0 每通道共享（`camera`、`mainCamera`、`win_`），组 1 通道私有；96 条管线里 6 条 `auto` 布局，其余显式（`ai-kit/03_SHADERS.md` 第 5 节）。

### ⑤ 实际性能依据与限制

没有链接耗时数据。限制：同名覆盖不可组合（只留一个），所以“世界”要么整体重写 `lit`，要么不写；`words.js` 里不少钩子是为了让**未启用的子系统在最终着色器里零成本**。副作用是阅读困难，大量 `xxx_` 钩子与 `_read_` 变体靠约定。

### ⑥ 对孤帆的适用性

孤帆现状：着色器是 JS 模板字符串拼接的 GLSL，由 `src/shaders/*.js` 导入共享片段（如 `BOAT_SHADOW`、`CLOUD_LIGHT`、`SURFACE_LIGHT`）后拼成每个程序（`src/shaders/vessels.js:1586`，`src/render/programs.js:1-35`）。这已经是“显式拼接”，没有同名覆盖。**没必要**搬同名覆盖：孤帆只有一个世界，没有“默认实现 + 覆盖”的需求，引入它只会增加心智负担。

值得借鉴的三点：

1. **`override` 常量做质量档**（缺失但值得补）：孤帆现在是 `renderProfiles` 三档，换档要换采样数、扇区、泛光层级，部分在 JS 里（`targets.js:7-14`）。WGSL 迁移后，对只改循环次数/分支的档位，用 `override` 常量 + 管线缓存比重编字符串更省（`createRenderPipelineAsync` 带 `constants`）。成本小，收益是低档与核显少一类着色器变体，没有画质风险。
2. **哨兵值关功能**（可选）：用 `override` 的布尔/整数让不使用的特效（如雷暴时才有的闪电）在管线里被折叠。孤帆已有 `if (uAir>0.)` 这类运行时分支（`src/shaders/composite.js:~415`），迁移时顺手改成 `override` 即可，不必另开一项。

> 汇总时的更正：上面两条要以编译时间为前提。Spawn 作者自己量过（`engine/pretty/lib/geometry/wear.js:90-92`，见 [architecture.md](architecture.md) 第 ⑤ 部分）：在调用处按 `gpuBenchmark` 分支，帧时间只从 12.9 ms 降到 12.1–12.5 ms，而含分支的版本在 iPhone 12 上编译整张画面要 54 s（不含时 8 s），所以他们改成两条不带分支的管线。孤帆海面片元着色器有 557 KB WGSL，画质档应继续用“每档一份更短的着色器”（Issue #327 的方向），`override` 只用于循环次数这类不增加代码量的常量，并且先量管线编译时间。
3. **可达性裁剪**：不需要。WGSL 编译器会剔除未调用函数；孤帆自己拼接时只拼需要的片段。

### ⑦ 可独立实现的原创方案

```text
// 管线创建，一次
const quality = { shadowTaps: 4, bloomLevels: 5, keyedUpsample: 1 };
device.createRenderPipelineAsync({
  fragment: { module, entryPoint:'fs', constants: quality }, ... });
// WGSL
override shadowTaps: u32 = 4u;
override keyedUpsample: u32 = 1u;   // 0 时 if 分支在管线编译后被折叠
```

### ⑧ 实施成本与验证方法

成本：1–2 天，随 WGSL 迁移走。验证：同一冻结帧下两档的 `canvas` 逐值对照（`tools/webgpu/ab.cjs`，见 [lonelysail-roadmap.md](lonelysail-roadmap.md)）；确认高档在迁移前后逐值相同。

---

## 3. G-buffer：两个整数通道的位布局（编码与解码两侧核对）

### ① 核心算法与原理

G-buffer 是两张整数纹理。

**`geometryIds`（r32uint）**：由 `geometry` 通道写，值是“几何图元编号”，0 表示这个像素没有这种几何。片元阶段输出 `Ided_{ c_: vec4u, id_: u32 }`：`c_.x` 是编号，另一个 `id_` 是实例记录里的 `site`；管线只有一个 r32uint 目标（`0095_geometry_d2.js_geometryId.wgsl:5-21`；`pipelines.json` 第 67、68 号）。第二个输出位置没有对应目标是否被忽略：**未确定**。读取侧（`0084_geometry_seen.js_fragment.wgsl:21-37`）：`(id-1) >> 4` 是 `geometryUnits` 的下标（每 16 个编号共享一个“单元”）；单元的 `x` 低 20 位是姿态（`geometryPoses`）下标，`y` 低 23 位加 `(id-1)&15` 乘 4 是 `geometryGeo` 里的行（每个图元 4 个 `vec4u`，64 字节）。这是一条“可见性缓冲”式的路：先只写编号，再按编号回查几何数据着色。深度比较在该通道是 `greater-equal`（反向深度）。叶片类图元在编号通道里按形状函数 `discard`（`0095…:5-16`）。

**`surfaceA`（rgba32uint，16 字节一像素）**：由 `surfaces` 通道写，包含光照所需的全部表面参数。两种材质种类（3 位 kind 字段）：**kind 2 = `Painted_`**（颜色、位置、法线、粗糙度、金属度、自发光、alpha、air 标志）与 **kind 1 = `Lit`**（`glossed_` 路线）。通道里还有一批只写深度/编号、不走 `fragment` 的管线，所以并非所有物体都先写编号：`pipelines.json` 里 `arch…`、`avatar/stead`、`geometry/c0 c1`、`geometry/d0 d1` 这些表面管线自己写深度（`depthWriteEnabled: true`、`greater-equal`），只有 `geometry/seen.js` 这一条读 `geometryIds`，深度 `less`、不写深度（推断：它的顶点阶段把深度翻成 `w - z`，`0083…:16`，所以比较方向相反）。

### ② 源码路径、行号、关键符号

- 编码：`ai-kit/data/shaders-fmt/0084_geometry_seen.js_fragment.wgsl:402-407`（`laid_out_`，kind 2）、`:408-416`（`way_`）、`:417-427`（`wide_`）、`:384-387`（`colored_`）、`:388-391`（`faceWay_`）；kind 1 的编码在 `0100_geometry_c0.js_geometry_c1.js_fragment.wgsl:65-77`（`laid_out_(Lit)`、`roughed_`），另有 `0017_avatar_stead…`、`0117_basket…`。
- 解码：`0022_frame_surfaces.js_lights.wgsl:428-481`（`litAt_`）、`:509-514`（`wayOf_`）、`:515-521`（`wideOf_`）、`:484-492`（`rooted_`、`roughOf_`、`single_`）、`:372-374`（`coloredOf_`）。
- 外部包装：编码入口的 `laid_out_` 包装由内核生成；材质入口 `fragment` 的返回类型 `Painted_` 定义在 `engine/pretty/lib/frame/painted.js:4`。

### ③ 数据结构与关键调用链

`Painted_` 八字段 → `laid_out_` → `vec4u` 四个字；`painted_()`（`painted.js:5-8`）是前向路径用的：如果 `air` 为真，自发光乘以“雾后的透射”，再调 `pbr`。延迟路径对应的 `painted__handed_`（`0022…:14-20`）同理。

### ④ 精确位布局

下面的位从 0 数。已逐字段对着编码与解码两侧核对，两侧一致。

**kind 2（`Painted_`）**

| 字 | 位 | 内容 | 编码 | 解码 |
| --- | --- | --- | --- | --- |
| w0 | 0–7 / 8–15 / 16–23 | 颜色 r/g/b（8 位 unorm） | 先把颜色除以 2 的幂 `by`（见 w2）使最大分量 ≤ 1，再取平方根，`pack4x8unorm` | 取 unorm，平方 |
| w0 | 24–31 | 粗糙度（8 位 unorm，0–1 线性） | 直接存 | `single_(w0>>24)/255` |
| w1 | 0–10 | 法线八面体 x（11 位） | `way_(n, 2047, …, 11)` | `wayOf_(…, 2/2047)` |
| w1 | 11–21 | 法线八面体 y（11 位） | 同上 | 同上 |
| w1 | 22 | 金属度第 7 位（最高位） | `(m8 & 128) << 15` | `(w1>>22)&1` 作为金属度高位 |
| w1 | 23 | `air`：自发光是否受雾影响 | `u32(air) << 23` | `((w1>>23)&1) != 0` |
| w1 | 24–26 | kind（2） | `2 << 24` | `(w1>>24)&7`，0 = 丢弃，1/2 分支 |
| w1 | 27–31 | 开放度/遮蔽（5 位，0–31） | `(1 - partShut)*31` | `/31`，交给 `occlusion` |
| w2 | 0–7 | 面法线（几何法线）八面体 x（8 位） | `faceWay_` | `f_.x` |
| w2 | 8–15 | 同上 y（8 位） | | `f_.y` |
| w2 | 16–20 | 柔软度 `soft`（5 位） | `saturate(partTold)*31` | `/31`，交给 `soft_` |
| w2 | 21–24 | 颜色指数 `by`（4 位，0–15） | `colored_` | `coloredOf_`：颜色乘 `2^by` |
| w2 | 25–31 | 金属度低 7 位 | `m8 << 25`（高位自然溢出） | 与 w1 第 22 位拼成 8 位，`/255` |
| w3 | 0–7 / 8–15 / 16–23 | 自发光 r/g/b 的 8 位尾数 | `wide_` | `wideOf_` |
| w3 | 24 / 25 / 26 | 自发光 r/g/b 的符号 | `(s >> 7/6/5) & 0x1000000…` | 位移回 31 位 |
| w3 | 27–31 | 自发光共享指数（5 位，= 实际指数 − 111） | `clamp(exp, 111, 142) - 111` | `2^(e-23)` 乘 255 倍尾数 |

**kind 1（`Lit`）与 kind 2 的区别**（解码 `0022…:465-480`，编码 `0100…:65-71`）：

- w0 的粗糙度字节存的是**扩展范围 0–2**：编码把 [0,1] 线性压到 [0,0.9373]，把 [1,2] 压到 [0.9373,1]（斜率 0.0627）；解码 `roughOf_` 反过来（分界 0.93921569，系数 1.0669 与 15.9375）。**1–2 这段粗糙度的含义**：未确定；`look.js` 里不用，通用 PBR 里也没用到。
- w1 第 22–23 位是金属度最高两位（`(m8 & 192) << 16`），没有 `air` 位。
- w2：`soft` 6 位（16–21），颜色指数 4 位（22–25），金属度低 6 位（26–31）。
- 自发光 w3 与 kind 2 相同。

**`faceWay_` 的细节（w2 低 16 位）**：普通情况存几何法线的 8×8 位八面体；如果 `partShade`（“这个法线只用作遮蔽方向”）为真，则把它压成一个 1–121 的粗格子编号放在高字节、低字节置 0；解码时 `f_.x == 0 && (f_.y - 1) < 127` 判为“只有遮蔽标志”，并不恢复方向，只是调用 `shadeNormal_` 把 `partFace` 置成非零并标记 `partShade`（`0022…:455-460`，`0084…:388-391`）。为了避免真实面法线 x 字节恰为 0 时撞上这个标志，编码对该情况做了镜像（`65280 - f`）——这一点是读代码的推断，未单独验证。`f_` 全零表示“没有面法线”。

**自发光的共享指数写法**：三个分量共用一个 5 位指数、各 8 位尾数、各 1 位符号，共 32 位。思路与 RGB9E5 相同，但这里自带符号位、尾数 8 位，所以自发光可以为负（用于“吸光”类效果，推断；`look.js` 里没有负自发光的使用点）。**颜色**也有一个 4 位指数，让反照率可以大于 1（到 2^15），主要给自发光近似的发亮颜色用。

**八面体法线**：标准八面体（L1 归一，z<0 的半球按符号折叠），每轴 11 位。编码先用浮点加 2^23 的“魔数”把小数部分挤掉得到整数，不做 `round`（`way_` 里的 `+ 8388608.0` 技巧，`0084…:408-416`）；0 保留为“没有法线”，真实落到 0 的法线被改写成最大值，避免与“无”撞车。

### ⑤ 实际性能依据与限制

- 套件里只有尺寸，没有实测带宽：`surfaceA` 在 1280×713 下 14.6 MB，在 2K 下 59 MB，写一次、读一次，再加 `geometryIds`（14.7 MB）与深度。
- 限制：没有多重采样；法线 11 位量化对平滑曲面足够，但与法线贴图叠加后的高频细节会被 11 位量化（约 0.1 度级）；金属度/粗糙度/软度都是 5–8 位。
- 通道内用 4/5/6/8 个字的变体说明 G-buffer 可以扩展，但这次捕获只用了 4 个字。

### ⑥ 对孤帆的适用性

孤帆没有 G-buffer。海面（占半帧）与陆地目前走“着色图”：先在单采样的合成目标里逐像素着色一次，alpha 存到眼睛的距离，之后 MSAA 通道取最近的像素（`src/render/frame.js:115-148`，`src/render/targets.js:270`，`docs/performance.md:67-87`）。这实际上是一个**单层、单材质的“延迟着色图”**。

对孤帆而言，Spawn 的位布局本身**没必要**搬：孤帆只有几类材质，不需要 kind 切换、共享指数自发光、颜色指数。**真正可借用的是打包手法**，在孤帆做“海面延迟着色”（[lonelysail-roadmap.md](lonelysail-roadmap.md) 第 4 节设计）时：

- 海面的 G-buffer 要存 `vXZ`（`rg32float`）与它的屏幕梯度（`rgba16float`），16 字节/像素，与 Spawn 的 `surfaceA` 同量级。如果把静水坐标改存“网格局部坐标 + 网格编号”，就可以用一个 32 位整数；但海面是 `vXZ` 再算一遍顶点阶段的输出，坐标精度要求高，不建议省。
- 八面体 + 魔数取整的编码在孤帆将来要存法线时可直接用（原创草稿见 ⑦）。

不建议重做陆地/船只的 G-buffer：它们没有几百盏灯，G-buffer 带来的好处主要是延迟光照的“光源数独立于几何”，孤帆没有这个需求（见第 4 节）。

### ⑦ 可独立实现的原创草稿

八面体法线（原创写法）：

```wgsl
fn octEncode(n: vec3f) -> vec2f {
  var p = n.xy / (abs(n.x) + abs(n.y) + abs(n.z));
  if (n.z < 0.0) { p = (1.0 - abs(p.yx)) * select(vec2f(-1.0), vec2f(1.0), p >= vec2f(0.0)); }
  return p * 0.5 + 0.5;                       // 0..1
}
fn octDecode(e: vec2f) -> vec3f {
  let f = e * 2.0 - 1.0;
  var n = vec3f(f.xy, 1.0 - abs(f.x) - abs(f.y));
  let t = max(-n.z, 0.0);
  n = vec3f(n.xy + select(vec2f(t), vec2f(-t), n.xy >= vec2f(0.0)), n.z);
  return normalize(n);
}
// 打包两个 11 位：u32 = u32(round(e.x*2047)) | u32(round(e.y*2047)) << 11
```

共享指数自发光（原创，RGB 无符号，尾数 8 位，指数 5 位）：

```wgsl
fn packEmissive(c: vec3f) -> u32 {
  let m = max(c.r, max(c.g, c.b));
  if (m <= 0.0) { return 0u; }
  let e = clamp(i32(floor(log2(m))) + 1, -8, 23);       // 让 m / 2^e 落在 [0.5,1)
  let scale = exp2(f32(-e));
  let q = vec3u(round(clamp(c * scale, vec3f(0.0), vec3f(1.0)) * 255.0));
  return q.x | (q.y << 8u) | (q.z << 16u) | (u32(e + 8) << 27u);
}
```

### ⑧ 实施成本与验证方法

只在做海面延迟着色时用到：约半天写编码解码；验证用往返测试（随机法线编码后点积 ≥ 0.9999，11 位应能做到约 0.0007 弧度的最大误差），再用 `tools/webgpu/ab.cjs` 比较前后画面。

---

## 4. 延迟光照入口链、深度重建与反向深度

### ① 核心算法与原理

**入口链**：全屏三角形（实际 6 个顶点一组，前 3 个有效）→ `fragment_` → `lights(p)` → `lightsAt_(p.px)`（钩子，通知光照模块“现在要点亮这个像素”）→ `litAt_(px)`：

1. `textureLoad(depth, px)`；为 0 表示“没有几何”，设置 `thrown_` 并 `discard`（天空由后面的天空管线画）。
2. `textureLoad(surfaceA, px)` 取四个字；kind 为 0 也丢弃。
3. `storedHeld_`：用深度重建世界坐标。
4. `wayOf_`：解码法线。
5. `lightsBy_`：取半幅慢变光（`lightsMixed_`，见下）。
6. `occlusion(open/31)`：登记遮蔽。
7. 解码面法线（`f_`），设置 `partFace`/`partShade`。
8. 按 kind 解码颜色/粗糙度/金属度/自发光，调 `soft_`（柔软度）。
9. `lit(...)`（世界的光照）→ `+ more_` → 输出。
10. 输出前经 `small_`：把结果截到 `rg11b10ufloat` 可表示范围并做随机舍入（第 7 节）；同时写 `frag_depth = dep_`，把深度原样写进场景通道自己的深度附件（`0022…:394-402`）。

**深度重建**（`0022…:499-508`、`:403-406`，顶点阶段射线 `0021…:15-26`）：

- 顶点阶段对全屏三角形每个顶点算一个“射线偏移” `here_`：`right * (ndc.x / fx) - up * (ndc.y / fy)`，其中 `1/fx, 1/fy` 由投影矩阵前三列的 xy 分量平方和的平方根取倒数得到（等价于 `tan(fov/2)` 与宽高比，但不依赖 `fov` 字段），再加弯曲项 `bent_`。
- 片元里 `m = front_(d, deep, fov, b)`：透视时 `m = deep / max(d - b, 0)`，其中 `deep` 是近平面距离（`camera.deep_`），所以 **`d = near / z`**——这是**无限远反向深度**：近处 d 大，无限远 d→0，清除值 0。正交时 `m = (1 - d - b) * deep`，`deep` 是远平面。
- 世界坐标 = `camera.at + forward * m + here_ * m`（透视）。`m` 是沿前向轴的深度（view-space z），不是射线距离；`here_` 里带的是右/上方向的归一化偏移，所以加起来的射线分量正好是 `m * (forward + right*x/fx - up*y/fy)`。
- 深度比较：几何管线 `greater-equal`，天空 `greater-equal` 且不写深度，所以天空只出现在深度为 0 处；`lights` 与 `in_` 通道 `always` 且写深度（它们是在“重写深度”）。

**半幅慢变光与带键放大**（`lightsMixed_`，`0022…:245-288`；`squaresAre_`，`:191-217`）：`light gathered` 通道在**半分辨率**一次性算好阴影到达量、天光、灯光，写 `gatheredRound`（天空/环境）、`gatheredLamps`（rgb = 灯光，alpha = 太阳遮蔽 `sunShade_`）、`gatheredBy`（r32uint，每个半幅纹素的“键”：高 16 位是深度的半精度浮点，低 16 位是两字节的八面体法线）。全幅像素取光时：

1. 以本像素对应的半幅位置为中心，按本像素法线的屏幕方向（`dot(normal, right)`, `dot(normal, up)`）把取样点偏向“更可能是同一表面”的一侧，然后 `textureGather` 取四个邻居的键。
2. 每个邻居算一个权重：深度差按相对值 `1 - |d - z|*20/max(d,z)`（5% 以内为正），法线用方向余弦的 8 次方（`cos^8`，很强），再加一个 0.0001 的下限。
3. 与双线性权重相乘，**把四个权重折进两次双线性取样的纹理坐标**：先合并成两行，行内用权重比例把取样点移到两个纹素之间；这样 4 个加权邻居只需 2 次硬件双线性取样。
4. 若四邻居都不合格（`most < 0.000102`），把取样点镜像到相反一侧的 2×2 再试一次。
5. 这套做法只在 `gpuBenchmark <= 2.8`（快 GPU）才启用；慢 GPU 退回一次普通双线性（`0022…:258` 的 `if (gpuBenchmark <= 2.8)`，其内才有带键权重）。

### ② 源码路径、行号、关键符号

- `engine/pretty/lib/frame/surfaces.js:7-8`（`lights`、`cameraLit`）。
- `ai-kit/data/shaders-fmt/0021…lights.wgsl:15-26`（顶点）、`0022…:394-402`（`fragment_`）、`:428-481`（`litAt_`）、`:499-508`（`storedHeld_`）、`:403-406`（`front_`）、`:245-288`（`lightsMixed_`）、`:191-217`（`squaresAre_`）、`:221-244`（`gatheredAt_`、`gatheredBy_`、`gatheredIn_`）。
- 世界光照：`engine/pretty/lib/look.js:14-20`（`lit`）；最终模块里 `lit` 在 `0022…:344-371`。

### ③ 数据结构与关键调用链

私有变量 `partShut`、`partTold`、`partGive`、`partLuma`、`partFace`、`partShade`、`partOpen_kept_`、`wld_`、`dep_`、`gatheredA/B/C/Low` 是“这个像素的上下文”，在 `litAt_` 里依次设置后，`lit` 与光源函数读取。这是**用模块级私有变量代替参数传递**，让钩子函数签名保持小。`soft_` 把 `soft`（0–1）与颜色算成 `partTold`（软度）与 `partGive`（按色相的偏红因子），用于软化阴影终止线与皮肤类材质的次表面近似（`0022…:61-79`，`softly_`、`softFill_`、`opened__read_3_` 在 `:80-100`）。这些是 `lib/light` 的主题，不展开。

### ④ GPU 资源、通道、执行频率

延迟光照每帧一次，全幅，输入 `depth`（`texture_depth_2d`）、`surfaceA`（`texture_2d<u32>`）、`gatheredRound`、`gatheredLamps`、`gatheredBy`、`overBlock`、`nearestSampler`、`linearLevel_`（`0022…:417-428` 附近绑定声明）。每像素：1 次深度读取、1 次 `rgba32uint` 读取、2 次 `rgba16float` 双线性取样（`gatheredAt_` 取 Round 与 Lamps 各一）、1 次 `textureGather`（键）、少量算术。**没有任何阴影图采样**（阴影已在半幅 gather 里算过，`gatheredB.a`）。

### ⑤ 实际性能依据与限制

- 无实测时间。结构上的限制：慢 GPU 路径放弃带键放大，改成普通双线性，法线/深度边缘会有光渗；因此它只在评分 ≤ 2.8 时启用。
- `light gathered` 每帧一次（230/230 帧），输出 4 张半幅纹理合计 28 字节/半幅像素（1/4 的全幅像素数）。

### ⑥ 对孤帆的适用性

孤帆只有太阳、月亮和少量灯（灯塔、船灯、营火），海面占半帧。**延迟着色（G-buffer + 全屏光照）对孤帆整体没有意义**，理由：

1. 延迟的经典收益是“光源数与几何解耦”，孤帆的光源数少，没有这个压力。
2. 孤帆 2K 高档帧卡在像素着色（海面 48%、天空 12%、倒影 6–13%、MSAA 10%）。把全部材质改成写 G-buffer 会**增加**带宽：16 字节/像素写入与读出，2K 下约 118 MB 往返，而孤帆目前的着色图路径只是把单采样 RGBA16F 写一次。
3. 延迟与多重采样不兼容，必须同时换抗锯齿（见第 9 节）。
4. 孤帆已经有 Spawn 延迟光照最有价值的部分：**海面与陆地“着色一次、MSAA 只管覆盖”**（`frame.js:115-148`），避免了细条三角形在 MSAA 下被多次着色。

**值得借鉴的有两点**：

(a) **海面延迟着色**（已在 [lonelysail-roadmap.md](lonelysail-roadmap.md) 设计，切换后第一项）：G-buffer 只有海面一层，不需要 kind、不需要材质打包，目的只是去掉 2×2 四边形补算，并为下一条铺路。

(b) **半幅慢变光 + 带键放大**：天空与云的大部分着色在孤帆里是慢变化的；这条的价值在于“慢变量半幅，细节全幅，再用深度/法线做键放大”。孤帆的键可以更简单：海面一层，键只用深度（海面法线变化大，但慢变量本来不依赖法线）。这条已在 [lonelysail-roadmap.md](lonelysail-roadmap.md) 的表里排“切换后”。

反向深度（**缺失且值得补**）：孤帆使用传统深度，近平面 0.3 m、远平面 60 km、DEPTH_COMPONENT24（`docs/performance.md:65`）；16 位倒影深度在远处已经出现分层问题，文档里记了需要换 24 位。WebGPU 下改用 `depth32float` + 无限远反向深度，可以：精度在 60 km 范围内近似均匀、去掉“远处山脊层层通过深度测试”的问题、让 `forwardDepth`/雾合成里用 `near/d` 直接得到视深。成本小，但**改变深度值，影响所有读深度的着色器**（`MIST_DEPTH`、`forwardDepth`、海雾合成），所以不能放进“只迁 API”的迁移期，要在切换之后单独做。

### ⑦ 可独立实现的原创草稿

无限远反向深度的投影矩阵（列主序，右手系，WebGPU 深度范围 0..1，原创）：

```text
f = 1 / tan(fovY/2)
P = [ f/aspect, 0,  0,    0 ]
    [ 0,        f,  0,    0 ]
    [ 0,        0,  0,   near ]      // z_clip = near,   w_clip = -z_view
    [ 0,        0, -1,    0 ]
// 深度 d = z_clip / w_clip = near / z_view （z_view 为正的前向距离）
// 清深度到 0，depthCompare = 'greater'（或 'greater-equal'）
// 重建：z_view = near / max(d, 1e-9)； d == 0 即无限远
```

由深度重建世界坐标（原创）：

```wgsl
fn worldFromDepth(uv: vec2f, d: f32) -> vec3f {
  let zView = cam.near / max(d, 1e-9);
  let ndc = (uv * 2.0 - vec2f(1.0)) * vec2f(1.0, -1.0);
  let ray = cam.forward + cam.right * (ndc.x * cam.tanHalfFov * cam.aspect)
                         + cam.up    * (ndc.y * cam.tanHalfFov);
  return cam.pos + ray * zView;          // ray 的前向分量为 1
}
```

带键的双线性折叠（原创，思路与 Spawn 相同：权重折进采样坐标）：

```wgsl
// w: 四邻 (x,y)(x+1,y)(x,y+1)(x+1,y+1) 的权重（已乘上双线性与键权重）
let rowSum = vec2f(w.x + w.y, w.z + w.w);
let t = vec2f(w.y / max(rowSum.x, 1e-6), w.w / max(rowSum.y, 1e-6));   // 行内偏移
let v = rowSum.y / max(rowSum.x + rowSum.y, 1e-6);                     // 行间偏移
// 两次硬件双线性：取样点 (x + t.x, y) 与 (x + t.y, y + 1)，再按 v 混合
let a = textureSampleLevel(tex, linSamp, (base + vec2f(t.x, 0.0)) * invSize, 0.0);
let b = textureSampleLevel(tex, linSamp, (base + vec2f(t.y, 1.0)) * invSize, 0.0);
let result = mix(a, b, v);
```

### ⑧ 实施成本与验证方法

- 反向深度：改投影、清除值、比较函数、所有读深度的着色器，约 2–3 天；验证用 `tools/webgpu/ab.cjs` 做前后对比（预期画面逐值不同的只有远处的深度分层处），加上远山脊/倒影的深度测试像素数统计（`docs/performance.md:65` 已有这类计数）。
- 海面延迟着色与半幅慢变光：见 [lonelysail-roadmap.md](lonelysail-roadmap.md)，各约一周，切换后做，用 GPU 时间戳对（`ab.cjs`）验收。

---

## 5. 材质模型：`gloss/`、`surface/`、`mesh/`、`look.js` 的 `lit`

### ① 核心算法与原理

**材质来源（`mesh/`）**：模型顶点属性是 5 个压缩属性：`normal`（snorm8x4，w>0.5 表示颜色乘上物件的色调）、`color`（unorm8x4，sRGB 编码）、`material`（unorm8x4：x=粗糙度，y=金属度，z=贴图槽，w=表面重复尺寸，对数编码）、`emissive`（unorm8x4：rgb + a=对数强度，12 步一个倍频）、`uv`（float16x2）（`engine/pretty/lib/mesh/mesh.js:5`）。创作时颜色用 OKLab 的“明度、色度、色相”三个数写（`mesh.js:20-29`，`W`）。片元阶段：`fragment`（`mesh.js:1080-1086`）把顶点颜色解 sRGB→线性，乘上表面纹理（若 `material.z` 指向一张表面纹理，调 `surfaceOf_`）或普通贴图（≥128 的槽），返回 `Painted_`。`keep(c)` 做 alpha 测试（`:1079`）。

**表面纹理（`surface/`）**：一组“三平面投影”的纹理数组：`surfaces_color` 与 `surfaces_normal`，三个轴向平面各取一份（`surfacePlane_`，`surface.js:43-46`），按法线最大分量选主平面；`surfaceFaced_` 对“站着的面”改用其面法线选平面，避免拉伸；`surfacePlanes_`/`triplanar` 用法线分量的 16 次方（`w *= w` 四次）做软混合。纹理 LOD 在没有硬件导数时自算（`surfaceLevel_`，`:37-40`）；远处的法线贴图平滑量折算进粗糙度（`surfaceFar_`，`:77-81`，“远处的平滑倾斜都变成粗糙，不再闪”），类似 Toksvig 的思路。`surfaceWarp_`（`:61-67`）用一个由整数哈希产生的平滑噪声把纹理在世界里轻微扭动，打破重复。`blend`/`surfaceOver_`（`:97-100`）按高度图做“高度混合”（`seam` 控制接缝宽度）。

**光照（`look.js` 的 `lit`，`:14-20`）**：

```text
sun     = sunlight(at, normal)        // 太阳 × N·L × 遮蔽（阴影来自半幅 gather）
light   = sun + lamplight + ambient × mix(1.4, (2.3,2.05,1.85), indoors)
varnish = max( 1 - smoothstep(0.006,0.014, |roughness - 0.2|),  smoothstep(0.4,0.8, metalness) )
if varnish > 0:
  f     = varnish × mix(0.025 + 0.4 (1-N·V)^5,  0.9,  metalness)
  sheen = min( lampsAt(mirror dir, roughness²) + sun × glint(mirror dir, sunDir, 0.1) + 0.48 light, 1.4 )
          × mix(1, color, metalness) × mix(1, (0.5,0.42,0.34), indoors) × f
out     = fogged( color × (1 - 0.7 metalness) × light + sheen + emissive )
```

要点：

- **漫反射项里没有菲涅耳、没有能量守恒系数**（只有 `1 - 0.7*金属度`）。
- **高光是“清漆”开关**：只有粗糙度恰为 0.2 的物体（8 位量化下约 ±0.008 内）或金属度 ≥ 约 0.4 的物体才有高光；其余全是纯漫反射。作者注释写得明白：木、灰泥、石头是哑光，涂过漆的地板与黄铜才映（`look.js:12-13`）。
- 高光强度：Schlick 近似（5 次方），F0 在 0.025 与金属 0.9 之间插值。反射内容是灯光的镜面项、太阳的 `glint`、再加 0.48 倍的整体光照（当作“环境镜面”的便宜替身），整体截断到 1.4。
- `glint`（`gloss/gloss.js:4`）是一个归一化的指数瓣：`exp(2(cosθ - 1)/w) / (π w)`，其中 `w` 对应粗糙度的平方；上限 64。**不是 GGX**，没有几何遮蔽项、没有归一化到 `D·G·F` 的完整形式。
- `mirrorSent`（`gloss.js:6`）是另一个 Schlick 变体，F90 取 `max(1 - 粗糙度, F0)`，并带“肉质”`flesh` 参数削弱掠射角反射；只被 `lib/light` 的通用 `specular` 使用（`light.js:1356-1358`），本世界不用。
- 通用 PBR（`lib/light/light.js:1346-1365`）：`F0 = mix(0.04, color, metalness)`，漫反射用 `color*(1-metalness)`，高光 = 灯光镜面 + 环境镜面（取世界的 `environment` 方向色，经 `mirrorOpen` 的可见度）+ 太阳 `glint`，乘 `mirrorSent`；粗糙度 ≥1 且无金属时直接返回 0。

**金属度的处理**：`color × (1 - 0.7 × metalness)`——金属仍保留 30% 漫反射。这是美术取向，不是物理。

### ② 源码路径、行号、关键符号

- `engine/pretty/lib/gloss/gloss.js:1-7`：`glint`、`mirrorSent`。
- `engine/pretty/lib/surface/surface.js`：`surfaceAt:30`、`surfaceLevel_:37`、`surfacePlane_:43`、`surfaceFaced_:49`、`surfaceParted_:59`、`surfaceWarp_:61`、`surfaceOne_:69`、`surfaceFar_:77`、`triplanar:92`、`surfaceOver_:97`。
- `engine/pretty/lib/mesh/mesh.js`：属性 `:5`、LOD 表 `:9`（`1024…32`）、`TEXTURES = 128 :12`、对数编码 `:18-19`、`roughness/metalness/emissive :654-670`、`material():1064-1088`、`afloat` 钩子 `:1089`。
- `engine/pretty/lib/look.js:14-20,22-35,36,37-44,45-52`。
- 最终 WGSL：`0022…:344-371`（`lit`）、`:334-343`（`indoors`）。

### ③ 数据结构与关键调用链

`mesh.js fragment` → `Painted_` → 编码（第 3 节）→ `litAt_` 解码 → `Lit` → `look.js lit`；`pbr()` 对世界是“`lit(Lit(...)).rgb`”的薄包装（`look.js:36`）。`painted.js painted_`（前向路径）：把 `emissive` 乘以“雾后的透射”（`air` 为真时），再调 `pbr`。

### ④ GPU 资源、通道、执行频率

材质读取在 `surfaces` 通道（每个几何绘制）；`lit` 在 `lights` 通道，全屏一次。`surfaces_color`/`surfaces_normal` 是纹理数组。

### ⑤ 实际性能依据与限制

没有分材质耗时。限制：粗糙度只有“0.2 清漆”与“金属”两种有高光的材质，是世界作者的取舍；通用 PBR 路径更完整但本世界不走。

### ⑥ 对孤帆的适用性

孤帆已有海面（自己的 BRDF，近似 Fresnel + 太阳 glint）、船体材质（`src/vessels/materials.js` 的材质编号表）、纯 GLSL 的帆与木头着色（`src/shaders/vessels.js`）。逐项：

- **OKLab 创作颜色**：孤帆颜色写成 RGB 常数或表（`src/world/weather.js`），没有统一的颜色创作约定。对“天气与季节渐变”这种需要在感知均匀空间插值的场景，OKLab 值得用（**缺失，低成本**）：现在 `mix3` 在线性 RGB 里插值，黄昏过渡的色相会发灰，改 OKLab 做插值能得到更干净的过渡。成本是几十行 JS，不改着色器。
- **清漆开关 + 假环境镜面**：对船体漆面、铜件的价值在于便宜；孤帆已经有 `uSkyReflection`（天空反射纹理，`updateSkyReflection`）可用，比 Spawn 的“0.48 倍整体光”更真实。**已有且更好**，不需要。
- **三平面表面纹理 + 远处法线平滑进粗糙度**：孤帆的海浪细节纹理已有各向异性设置（`docs/performance.md:133`），陆地用距离细分。`surfaceFar_` 这个“远处法线细节折进粗糙度”的思路对**海面**很有价值：海面远处的法线闪烁（日光碎闪，`docs/performance.md:87` 提到“远处的日光碎闪”）可以通过把法线方差折进粗糙度（Toksvig/LEAN 类）压住。**已有但较差/缺失**（未核对孤帆海面着色器里是否已做；需要单独查 `src/shaders/ocean.js` 的高光项）。这条属于海洋专题，建议转交海洋研究。
- **高度混合 `surfaceOver_`**：岛屿与港口材质过渡可用，孤帆陆地着色器是否已有类似混合未核对。

### ⑦ 可独立实现的原创方案

法线方差折进粗糙度（原创，Toksvig 风格）：

```wgsl
// nAvg：对法线图在像素足迹内取平均得到的向量（未归一化），长度 < 1 表示足迹内法线分散
fn roughnessFromNormalSpread(rough: f32, nAvg: vec3f) -> f32 {
  let len = clamp(length(nAvg), 0.05, 1.0);
  let spread = (1.0 - len) / len;                 // 分散度：len = 1 时为 0
  let alpha2 = rough * rough + spread * 0.5;      // 把分散度当作额外的 α²；系数 0.5 需标定
  return sqrt(min(alpha2, 1.0));
}
```

（这段只演示接口；系数需要按孤帆的海面 mip 与法线图实际标定。）

### ⑧ 实施成本与验证方法

OKLab 插值：半天，验证看黄昏/黎明过渡的逐帧截图对比。海面法线方差折进粗糙度：属于海洋专题，应单独立项，用日光碎闪区域的亮度方差（帧间变化量）做指标，参考 `docs/performance.md:87` 的做法。

---

## 6. 透明物体：第二个 `scene` 通道、预乘 alpha、读前一张 `scene`

### ① 核心算法与原理

一帧里有**两个**标签都是 `scene` 的通道（`FRAME.md` 第 21 行），画到两张不同的 `scene` 纹理上：

1. `scene` ①：`frame/surfaces.js lights`（延迟光照，全屏、写深度）+ `sky/sky.js`（测试深度、不写）。
2. `scene` ②：先是 `frame/frame.js in_`，然后 `water/sheet.js`、`flame.js`、`fx/strokes.js`。

`in_` 是引擎自己合成的“**拷贝通道**”（`engine/pretty/kernel/draws.js:213`，函数 `rd`）：当某个通道里有着色器要**读它自己正在画的目标**（水要采样 `scene`，做折射与按厚度吸收），引擎就把这个通道拆成两个，第二个通道开头先用一次全屏绘制把上一张 `scene` 与深度拷进另一张纹理（颜色与深度各有一个位掩码决定是否拷贝；默认深度写入关闭时 `writeMask: 0` 变体；`0088` 写深度、`0089` 不写深度，对应 `pipelines.json` 第 60、61 号）。拷贝着色器很短：当实例号 `turn > 0x7fffffff`（哨兵）时，把 `scene` 与 `depth` 在同一像素直接读出写入；否则调用一个可覆盖的 `in_()` 钩子，默认返回全零（`0088_frame_frame.js_in.wgsl:28-35`、`0089…:17-25`）。深度的拷贝用 `frag_depth` 写出（`depth_` 函数，`0088…:21-27`，会把世界提供的距离换回深度）。

接着画的透明物体：

- 管线：颜色混合 `one` / `one-minus-src-alpha`（颜色与 alpha 同参），即**预乘 alpha**；深度写入关闭，深度比较 `greater-equal`，`depthBiasSlopeScale: 0.03125`（`pipelines.json` 第 58、63、94 号）。
- 因为场景目标 `rg11b10ufloat` 没有 alpha 通道，混合的“目标 alpha”恒为 1，所以结果就是 `src.rgb + dst.rgb × (1 - src.a)`。
- 水：片元阶段**自己**读 `scene`（折射偏移采样，`0077_water_sheet.js_fragment.wgsl:164,173`）与深度（`:38,164,1541-1553`），按水柱厚度算透射并混合（`:1560`）。世界的 `water()`（`look.js:37-44`）把反射（菲涅耳权重）与水体色加起来作为预乘颜色，alpha = `1 - 透射 × (1 - 菲涅耳)`，由硬件混合把原有背景按剩余透射加回去。折射内部细节属于水专题，这里不展开。
- 火焰、笔画（粒子、天气笔触）同样预乘混合、不写深度。

### ② 源码路径、行号、关键符号

`engine/pretty/kernel/draws.js:213`（`rd`）、`:3967`；`ai-kit/data/shaders-fmt/0088_frame_frame.js_in.wgsl`、`0089_…`；`engine/pretty/lib/frame/words.js:64-72`（`sceneOn_` 家族）；`pipelines.json` 第 58、60、61、63、94 号；`FRAME.md:21`。

### ③ 数据结构与关键调用链

`passes` 声明里某个着色器读了通道目标 → 内核判断“读写同一纹理”→ 插入 `in_` 拷贝通道 → 目标换成乒乓纹理。`scene` 与 `depth` 在帧里各有两张（`textures.json`：id 366/775 两张 `scene`，id 354/427 两张 `depth`）：推断，场景通道 ① 读深度 X 写深度 Y，通道 ② 把深度 Y 拷贝回深度 X，所以两张深度够用。

### ④ GPU 资源、通道、执行频率

每帧一次，全幅。额外成本：一次全屏拷贝（读 4 字节颜色 + 4 字节深度，写 4 + 4 字节；2K 下合计约 59 MB 流量，我的换算）。**录制里 `in_` 走的是哨兵分支**（推断：它绑定的恰好是通道 ① 的输出，且没有别的东西写 `in_()`）；两个变体（0088/0089）在录制里用了哪个：未确定。

### ⑤ 实际性能依据与限制

无实测。限制：整套透明依赖“预乘 + 不写深度 + 无排序”，没有按深度排序；半透明物体彼此交叠时顺序错误（套件里 `fx/strokes` 有 `fxOrders` 计算通道排序，推断：笔触/粒子是自己排序的，`FRAME.md` 第 6 行）。

### ⑥ 对孤帆的适用性

孤帆已有同类：海雾合成（`RT.mistComposite` 读解析后的深度、写场景颜色，`src/render/targets.js:228-231`）、`drawRainAndSpray`、`breakerLips.drawSpray`、`drawSpindrift`（后者在 `frame.js:153-157` 混合绘制）、帆索预乘混合（`src/render/passes/vessels.js:211`，`gl.blendFunc(ONE, ONE_MINUS_SRC_ALPHA)`）。**已有**。

迁移到 WebGPU 时要注意：**不能在一个通道里同时读写同一张纹理**（WebGL2 里靠“帧缓冲对象与纹理分离”绕过的情况，在 WebGPU 里是校验错误）。孤帆的海雾、折射类着色器需要“先拷贝再画”：WebGPU 里首选 `copyTextureToTexture`（命令编码器内，无需着色器；颜色 RGBA16F 与深度 `depth32float` 都可以按 aspect 拷贝，要求纹理带 `COPY_SRC/COPY_DST` 用途），比 Spawn 的“全屏拷贝着色器”更便宜。Spawn 选绘制式拷贝的原因是它要把“拷贝 + 之后的混合”留在**同一张纹理上继续作为渲染目标**，并且深度要重新写入（`always` 比较、写深度）——孤帆的两个目标用途相同，用 `copyTextureToTexture` 即可（推断，需在孤帆目标格式下验证带多重采样的深度能否拷贝；多重采样纹理不能直接拷贝，要先解析）。

预乘 alpha：孤帆已用；**不需要改**。

### ⑦ 可独立实现的原创方案

```text
// 需要读自己目标的透明通道（海雾、折射）：
encoder.copyTextureToTexture({texture: sceneTex}, {texture: sceneCopy}, [w,h]);
encoder.copyTextureToTexture({texture: depthTex, aspect:'depth-only'},
                             {texture: depthCopy, aspect:'depth-only'}, [w,h]);
pass = beginRenderPass(color: sceneTex (load), depth: depthTex (load, 只读));
// 着色器采样 sceneCopy/depthCopy，输出预乘颜色，blend = one / one-minus-src-alpha
```

### ⑧ 实施成本与验证方法

迁移时必做（WebGPU 校验强制）；每处 1–2 小时。验证：对比 WebGL2 构建同一冻结帧（`ab.cjs`），海雾与折射区域逐值相同。

---

## 7. HDR 格式选择：`rg11b10ufloat` 与写入前的抖动舍入

### ① 核心算法与原理

场景目标格式是 `rg11b10ufloat`（`frame.js:3`）：32 位，红绿各 11 位（5 位指数 + 6 位尾数），蓝 10 位（5 + 5），无符号，无 alpha，最大可表示约 65024。它是 WebGPU 的**可选特性** `rg11b10ufloat-renderable`；内核在设备缺该特性时，或世界需要 alpha 时，把纹理格式改成 `through` 字段指定的 `rgba16float`（`engine/pretty/kernel/draws.js:3929`；特性检测 `:10277`）。`frame.js:3` 的 `through: "rgba16float"` 就是这个回退格式。

由于没有 alpha，两件事要处理：

1. **“这里画过没有”的标记**：`lights` 的输出经 `drew_`（`0022…:381-383`）：当不是“每像素都写”的模式时，把蓝通道抬到不小于 2^-14（约 6.1e-5，是这个格式蓝通道的最小规格化数）。于是“蓝通道非零”就等于“这里有东西”。读取侧：`sceneBare_`（`0024…:61-66`）在 `bare_ == 1` 时用 `textureGather(2, scene …)` 取四个像素的蓝通道取符号，算“未画占比”；`sceneOwn_`（`0019…:93-103`）同理。`steps_` 这个 override 常量就是这个模式开关（我的推断：`steps_ = 0` 为完整 alpha 的 rgba16float；`1` 为 rg11b10 + 蓝标记；`2`（默认）按相机的 `bare_` 运行时选，依据 `every_()` 的定义 `0022…:384-386` 与 `pipelines.json` 里 `lights`/`sky` 传 `steps_: 1`）。
2. **精度**：尾数只有 6/6/5 位，相对步长最大约 1.6%/1.6%/3.1%，暗处渐变（夜空、雾）会出现色带。解决办法是**写入前做随机舍入**：`small_`（`0022…:493-497`）：

   - 先 `fits_`（`:390-393`）：把位型大于 `0x477c0000`（= 64512）的分量压到 64512，负数与 NaN（位型大于 `0x7f800000`）置 0。（rgba16float 档位用 `finite_` 做数值钳制。）
   - 再取每个像素的噪声 `k`：用一个“可加递推序列”（常数 0.7548777、0.5698403，即二维 R2 序列）对像素坐标做 `fract(dot(...))`，加上 1 后用位型取尾数高 17 位；三个通道用 `k`、`k ^ 65536`、`k << 1` 三个不同的噪声。
   - 把噪声**加到浮点位型的整数表示上**，再屏蔽低 17 位（红绿）/ 18 位（蓝）。等价于“把尾数舍到 6 位/5 位，但舍入方向由均匀噪声决定”——**随机舍入**，期望无偏；进位直接传到指数，也正确。

### ② 源码路径、行号、关键符号

`engine/pretty/lib/frame/frame.js:3`；`engine/pretty/kernel/draws.js:185,3929,10277`；`0022_frame_surfaces.js_lights.wgsl:381-393,493-497,498`；`0024…:61-66`；`0019…:93-103`；`ai-kit/data/device.json`（特性清单）。

### ③ 数据结构与关键调用链

`fragment_` → `lights` → `litAt_` → `lit` → `drew_`（标记）→ `small_`（`fits_` + 随机舍入）→ 写 `rg11b10ufloat`。

### ④ GPU 资源、通道、执行频率

两张 `scene`（各 4 字节/像素）。每帧一次写入、数次读取（天空管线、`in_` 拷贝、透明物体、上屏、泛光、测光）。

### ⑤ 实际性能依据与限制

- 套件里无格式对比的耗时。带宽账（我的换算，2560×1440，对比 RGBA16F 的 8 字节）：每次写入或读出整张 `scene` 省 14.7 MB。在 M3 Max（约 400 GB/s）上单次约 0.037 ms，按一帧 6–8 次全幅访问估计 0.2–0.3 ms，即约 2%；孤帆已实测的“把场景目标换成 `rg11b10ufloat` 省带宽收益约 1%”（[lonelysail-roadmap.md](lonelysail-roadmap.md)）与此一致。核显（带宽约 50–100 GB/s，**估计**）上同样的字节数是 4–8 倍时间，收益约 5–10%，**这是推断，未测**。
- 限制：无 alpha；精度 6/6/5 位（要靠随机舍入）；不能存负数；不是所有设备都有 `rg11b10ufloat-renderable`（Spawn 必须保留 rgba16float 回退）；多重采样与解析的支持以 WebGPU 规范的格式能力表为准，本页**未核对**。

### ⑥ 对孤帆的适用性

**不建议采用**，理由：

1. 孤帆的场景目标把 **alpha 当作“眼睛距离”通道**（陆地为正、海面为负，`docs/performance.md:67`），`rg11b10ufloat` 没有 alpha，要改成单独的距离纹理，反而多一张附件。
2. 孤帆是 4× MSAA：多重采样颜色目标的字节数是 4 倍，格式选择影响更大，但多重采样 `rg11b10ufloat` 的支持与解析行为需单独验证；而且 Spawn 的随机舍入是单采样的写入前处理，MSAA 下每个样本各自舍入，噪声会被解析抹平，效果不同。
3. 已测约 1% 的收益（M3 Max）。唯一有可能有意义的场合是核显，需要先在核显上测，才能决定要不要维护两条格式路径（高档 rgba16float，低档 rg11b10）。

可以采用的部分：**写入前随机舍入**这个想法可以单独用在孤帆的 8 位输出前（孤帆已有 `dither=h12(gl_FragCoord.xy)`，`src/shaders/composite.js:~395`，是均匀白噪声；见第 8 节关于颗粒的比较）。

### ⑦ 可独立实现的原创草稿

随机舍入到 `m` 位尾数（原创，浮点正数）：

```wgsl
fn stochasticTruncate(x: vec3f, keepBits: vec3u, noise: vec3u) -> vec3f {
  // noise 是均匀的 23 位整数；keepBits = 6/6/5
  let drop = vec3u(23u) - keepBits;                  // 要丢掉的低位
  let mask = ~((vec3u(1u) << drop) - vec3u(1u));
  let u = bitcast<vec3u>(x);
  let noise23 = noise & ((vec3u(1u) << drop) - vec3u(1u));   // 只取要丢弃的位数
  return bitcast<vec3f>((u + noise23) & mask);
}
// 噪声：对像素坐标 p，q = fract(dot(p, vec2f(0.7548777, 0.5698403)))；
//        noise = u32(q * 8388608.0)；三个通道取不同的位移或翻转，避免相关
```

### ⑧ 实施成本与验证方法

只有在核显上实测证明带宽是瓶颈才值得做。验证：核显（Intel Xe 或 Apple 之外的集显）上用 `tools/webgpu/ab.cjs` 交替计时两种格式的场景目标，只留安静对；同时检查夜海与雾的渐变带状。成本 3–5 天（alpha 距离另存、MSAA 路径、回退路径），因此优先级低。

---

## 8. 自动曝光：采样、对数平均、适应速度

### ① 核心算法与原理

全程在 GPU 上，两个计算入口、同一个“`exposure metering`”通道里各派发一次（`FRAME.md` 第 25 行；`tone.js:17`）：

**`eyeSees`**（测光，64 个线程，一个工作组，`0024…:74-160,197-203`）：每个线程处理 3 个取样块，共 192 个块。块的位置由一个固定的格子序列给出：第 j 个块的横坐标是 `(j + 0.5)/192`，纵坐标是 `((j × 105) mod 256 + 0.5)/256`（`eyeAt_`，`0024…:162-164`；这是一个“每列一个样本、行按 105 倍乘置换”的秩 1 格子，推断）。每个块是 8×8 像素，在块内的 4 个固定位置做**双线性取样**：偏移 (1,5)、(3,1)、(5,7)、(7,3) 像素（`0024…:93-117`）——这是一个旋转网格式的 4 点图案，每次双线性覆盖 2×2 像素。合计每线程 12 次取样，全体 768 次，覆盖 3072 个像素（2K 下约 0.08%）。每个样本的权重取场景 alpha（`bare_ > 0` 时 alpha = 1 − 未画占比，即**天空/未绘制的像素不参与测光**，`0024…:61-66,105-155`）；亮度取线性 HDR 的 Rec.709 Y，下限 2^-16（`DARK`，`engine/pretty/lib/tone/eyed.js:1`），取 log2。每线程输出 `(Σ w·log2 Y, Σ w)`。如果该点有“流动雾”（`sceneAir_`），先把雾叠到像素上再测（`eyeLook_`，`0024…:165-193`）。

**`eyeOpens`**（适应，`0025…:18-42`）：对 64 个 `sights` 求和，得到加权对数平均 `mean = Σw·logY / Σw`（即**几何平均亮度**的 log2）。然后：

- 如果总权重为 0，或 `mean < -16 + 0.01`（全黑）→ 保持当前值；
- 目标 `want = exposure(2^mean)`，世界的 `exposure` 是 `clamp(0.21 / max(L, 0.05), 0.3, 1.3)`（`look.js:45`）：**中灰目标 0.21，输出夹在 0.3–1.3 之间**（约 2.1 档的调节范围）；
- 速度：`eyeSeconds(brighter)`：`want < open`（画面变亮、曝光要下降）时 0.5 s，反之 1.2 s（`look.js:46`）——**亮适应快、暗适应慢**；
- 在 log 域一阶低通：`open ← open × (want/open)^(1 − exp(−dt/τ))`，`dt` 是 `mainCamera.dt`；
- 死区：`|log2(want/open)| < 0.01`（约 0.7%）保持不变；
- 第一次有效测光（`eyed[1] == 0`）直接跳到目标。线程 1 在一旦有有效数据时把 `eyed[1]` 写成 1，作“已初始化”标志（`:36-37`）。

输出写到 `eyed_next_` 缓冲，上屏用 `eyeOpen_()` 读 `eyed[0]`（`tone.js:67`，`0019…:145-150`）。`exposure(1.0) == -1` 的世界（没有定义曝光）里整个测光是空操作。

### ② 源码路径、行号、关键符号

`engine/pretty/lib/tone/tone.js:36-67`（`eyeSees`、`eyeAt_`、`eyeLook_`、`eyeLight_`、`eyeOpens`、`eyeOpen_`）；`engine/pretty/lib/tone/eyed.js`（`DARK`、初始 `[1, 0]`）；`engine/pretty/lib/look.js:45-46`；`ai-kit/data/shaders-fmt/0024…eyeSees.wgsl:74-203`、`0025…eyeOpens.wgsl:18-50`。

### ③ 数据结构与关键调用链

缓冲：`eyed`（2 个 f32：开度、已初始化标志）、`sights`（64 个 `vec2f`，`tone.js:11`）、各带 `_next_` 乒乓。链：场景通道 → `eyeSees` 读 `scene` → `sights` → `eyeOpens` 求和并更新 `eyed` → `toned` 读 `eyed`。一帧内同一提交完成，没有 CPU 回读。（派发与乒乓交换的先后：未确定。）

### ④ GPU 资源、通道、执行频率

每帧一次；两次 1 工作组的派发，共 768 次纹理取样，64 个 `vec2f` 缓冲写入，一次 64 项求和。成本在微秒量级（我的估计，未实测）。

### ⑤ 实际性能依据与限制

- 取样图案固定在屏幕空间，**不是**每帧抖动，所以小而亮的物体经过取样点时亮度均值会跳变，靠 0.5/1.2 s 的低通与几何平均抑制。
- 几何平均对高光不敏感，适合“眼睛适应”；但因为输出夹在 0.3–1.3，它不会把黑夜提亮到白天。
- 天空不计：只测量“画了几何的像素”。

### ⑥ 对孤帆的适用性

孤帆的曝光是**脚本化的**：`Sky.expo = W.expo × (1 − 0.15 × bankCloud) × lerp(1, 2.15, night) × lerp(1, 1.25, 日出日落)`（`src/world/sky.js:195`），`W.expo = 1 + 0.25 s + 0.1 fogA`（`src/world/weather.js:434`），再乘 `1/(1+0.52 r²)` 的暗角（`src/shaders/composite.js:~443`）。没有测光，雷暴闪电由 `sceneStorageRange` 处理 8 位回退路径（`composite.js` 通道里 `sceneStorageRange`）。孤帆已经有一套小型亮度取样（`FS_RETINA`，`src/shaders/composite.js:~375`，4×4 取样、`log2(.003+亮度)/12` 编码，给“视网膜残影”用）。

**判断：自动曝光对画质有改善，但幅度有限，不应替换脚本曝光**：

- 改善的场景：雷暴闪电（`Storm.flash`）、近灯笼与舱内光线、突然从暗处到亮处。脚本曝光对这些事件只能靠预先写的曲线，自动适应更自然。
- 不改善的场景：日出日落、夜、雾（脚本里已按时间与天气精细调过）。
- 风险：自动曝光会和孤帆的**氛围预设**打架（夜 2.15 倍、雾的增亮是创作意图）。Spawn 用 `0.3–1.3` 的窄夹限，实际上就是“只让眼睛有一点适应”。
- 成本：很小（一次 64 线程派发 + 768 次取样），无 CPU 读回。核显上也可忽略。

**建议**：作为“小幅修正项”做（**缺失，低优先**）：脚本曝光 × 一个夹在 ±0.5 档的 GPU 适应因子，只用于闪电与灯光突变，保留 `Sky.expo` 为主。另需注意孤帆的海面占半帧、天空占半帧：Spawn 排除天空的做法对孤帆大致合理（海面像素测光），但孤帆的海面本身亮度受太阳高度剧烈变化，测光会和脚本曝光同向，叠加后会放大变化，所以才需要夹限。

### ⑦ 可独立实现的原创草稿

测光（原创，WebGPU 计算，单工作组 64 线程，规则网格代替格子序列）：

```wgsl
@compute @workgroup_size(64)
fn meter(@builtin(local_invocation_index) i: u32) {
  var sum = vec2f(0.0);
  for (var k = 0u; k < 12u; k++) {
    let j = i * 12u + k;                                  // 0..767
    let uv = (vec2f(f32(j % 48u), f32(j / 48u)) + 0.5) / vec2f(48.0, 16.0);   // 48×16 规则网格
    let c = textureSampleLevel(scene, linSamp, uv, 0.0).rgb;                  // 双线性取样
    let a = select(0.0, 1.0, textureLoad(depth, vec2i(uv * dims), 0) > 0.0);  // 反向深度：>0 为有几何
    let y = max(dot(c, vec3f(0.2126, 0.7152, 0.0722)), 1.52587890625e-5);
    sum += a * vec2f(log2(y), 1.0);
  }
  partial[i] = sum;                                       // workgroup 内再 reduce，写 sights
}
// 适应（单线程）：
//   mean = Σlog/Σw ；want = clamp(0.21 / max(exp2(mean),0.05), lo, hi)
//   tau  = want < open ? 0.5 : 1.2
//   open = open * pow(want/open, 1 - exp(-dt/tau))
```

### ⑧ 实施成本与验证方法

成本约 2 天（计算通道 + 缓冲，WebGPU 迁移后才有意义）。验证：固定模拟步与闪电序列，记录每帧曝光系数曲线，要求在无闪电时与脚本曝光差在 ±2% 内（夹限保证），闪电时曝光在 0.5 s 内回落。

---

## 9. 色调映射、泛光、上屏、颗粒抖动

### ① 核心算法与原理

**上屏通道 `onto the screen`**（`tone/tone.js toned`，全屏、目标 `bgra8unorm` 画布，无深度无混合，`pipelines.json` 第 90 号；`0019_tone_tone.js_toned.wgsl:229-236`）：

1. `tonedAt_`（`:175-202`）：读 `scene` 的这一像素（`sceneOn_`，`textureLoad`；若场景比画布小，或有像素扭曲则改用 `scene_at_` 的线性取样，`sharp` 做“锐利双线性”，`:311-315`），读 `bloom8`（1/8 分辨率，双线性），需要时叠“流动雾”（`sceneAired_`，读 `flowSeen`/`flowSeenZ`，已有 `overWhite` 的高光软压缩，`:16-23`）。
2. `tonedLight_`（`:203-217`）：`light = scene.rgb × eyeOpen_()`；若 `blooming_()` 为真，再**加上** `bloom8`（泛光在曝光之后、色调映射之前相加）。
3. `looked`（`:156-162`）：调用世界的 `tonemap`；任一分量大于 1（高亮度显示器用 `peak` 余量）时走 `peaked_`（对数域压缩，`frame.js:29-30`）；否则 `saturate`。
4. `post` 钩子（默认原样）。
5. `tonedBytes_`（`:225-228`）：手写 sRGB 分段曲线（≤0.0031308 走 12.92，否则 `1.055 x^(1/2.4) − 0.055`；目标是非 sRGB 的 `bgra8unorm`，所以编码在着色器里做）。再加**颗粒**：`grain(px) × alpha / 255`（`:151-155`）。

**色调映射（`look.js:48-52`）**：先按 `1.08` 倍把颜色往“灰度（0.21,0.72,0.07 权重）”之外推（轻微增饱和）；取最大分量 `m`；对 `m` 用 Narkowicz 的 ACES 近似（2.51、0.03、2.43、0.59、0.14）得到 `k`；输出 `x × k/m`（**保持色相的“按最大分量缩放”**）；`m` 在 1.5–12 之间逐渐混向 `vec3(k)`（最多 45%，即高光去饱和）；最后夹 [0,1]，若显示器有 `peak > 1` 余量，再乘 `over = min((1 + (m/7.25)^4)^(1/4), peak)`（让高亮在 HDR 屏幕上超出白）。`tone.js:90-115` 的 `over_` 是另一条通用路径：对“结束于白”的色调曲线，用二分法求“恰好到达白的光量”，再按“比白高几倍”映射到 `peak`（`tonedBright` 变体用）。

**泛光（`tone/bloom.js`）**：三级金字塔 + 一次合并：

| 通道 | 目标 | 尺寸（相对画布） | 格式 | 做法 |
| --- | --- | --- | --- | --- |
| `bloom bright parts` | `bloom4` | 1/4 | `rg11b10ufloat` | 对 4×4 像素块做 **4 次双线性取样**（块内四个角位置，等于完整的 4×4 盒式滤波），**每个取样点先乘曝光、再套 `bloom()` 提亮阈值、再平均**（`bloom.js:10-18`） |
| `bloom shrink` | `bloom16` | 1/16 | `rgba16float` | 3×3 的双线性取样（权重 0.125/0.375/0.5），并用 `dpdxFine`/`dpdyFine` 在四边形内借邻居像素的值，省掉一半取样（`:21-26`） |
| `bloom shrink wide` | `bloom64` | 1/64 | `rgba16float` | 3×3 双线性（权重 0.25/0.5/0.25，间距 1.75 纹素）（`:28`） |
| `bloom spread` | `bloom8` | 1/8 | `rgba16float` | 合并三级：`bloom4` 4 点取样 + `bloom16` 与 `bloom64` 各用**三次 B 样条上采样**（4 次双线性取样实现，`bloomCubic`，`:31-34`），三者取平均（`/3`）（`:35-40`） |

阈值函数是世界的 `bloom()`（`look.js:47`）：`color × 0.12 × max(m − 2.6, 0) / m`，即**以最大分量 2.6（曝光后）为阈值、斜率 0.12 的线性斜坡**。泛光的开关在 GPU 上决定：`wakes`（`0027…`）探测 `bloom(vec3(1)) != -1`，写 `had` 缓冲，再由 CPU 一次读回（`gpu.readBuffer(had …)`），决定是否动态导入 `bloom.js`（`tone.js:13-16`；否则导入 `grid.js`，是像素画格子用的）。**本次捕获的 230 帧里一个泛光通道都没有跑**，`bloom8` 只有 1×1 占位纹理（`textures.json` id 348），原因未确定（可能是 `had` 读回结果、可能是世界当时没有够亮的物体触发；`blooming_()` 在本世界为真）。所以泛光的**运行频率与实际成本没有实测数据**。

**颗粒抖动**：`grain`（`:151-155`）：`u = fract(52.9829189 × fract(dot(px, (0.06711056, 0.00583715)))) × 2 − 1`，这是 Jimenez 的“交错梯度噪声”常数；再做 `v = 1 − sqrt(1 − |u|)`，让分布向 0 集中（“大多接近 0”，注释）；乘符号。`× alpha/255`，即最大约 ±1 个 8 位台阶。**静态**（无时间项），所以静止画面不闪。

**最终上屏与 HDR 画布**：普通显示器上画布是 `bgra8unorm`；如果媒体查询 `(dynamic-range: high)` 匹配并且 `toneMapping: {mode: "extended"}` 可配置，则画布改为 `rgba16float` 并用 `tonedBright` 变体（`engine/pretty/kernel/~realm.js:2165-2168`、`:2198`）。

**分辨率与成本一览**（捕获 1280×713；2K 栏是我的折算）：

| 步骤 | 分辨率 | 备注 |
| --- | --- | --- |
| 测光 | 768 次取样 | 见第 8 节 |
| 泛光 4 级 | 1/4、1/16、1/64、1/8 | 总像素约为画布的 0.0625+0.0039+0.0002+0.0156 ≈ 0.082 倍 |
| 上屏 | 全幅 | 每像素 1 次 `scene` 读 + 1 次 `bloom8` 双线性取样 + 手写 sRGB |
| 抗锯齿（可选） | 全幅，并入上屏 | 第 10 节 |

### ② 源码路径、行号、关键符号

`engine/pretty/lib/tone/tone.js:13-17,29,88-115,117-169`；`engine/pretty/lib/tone/bloom.js:3-41`；`engine/pretty/lib/look.js:47-52`；`engine/pretty/lib/frame/frame.js:28-30`；`ai-kit/data/shaders-fmt/0019_tone_tone.js_toned.wgsl:16-23,114-162,203-236,243-254,288-292`；`0027…wakes.wgsl`；`0020_tone_tone.js_up.wgsl:11-24`（`up_`：当画面表面纹理小于画布时的放大通道，用 `sharp` 双线性，推断为动态分辨率/放大用）；`0018_tone_tone.js_toned.wgsl`（全屏顶点着色器，被很多管线共用）。

### ③ 数据结构与关键调用链

`scene`（rg11b10）→ `×eyed` → `+ bloom8` → `tonemap` → `peaked_` → `post` → sRGB → `+grain` → 画布。泛光：`scene` → `bloom4` → `bloom16` → `bloom64` → `bloom8`（合并）→ 上屏读取。

### ④ GPU 资源、通道、执行频率

见上表。泛光四通道每帧各一次，若启用；`wakes` 是启动时的一次性探测（`anew: true`，在帧列表里没有出现）。

### ⑤ 实际性能依据与限制

- 无实测。泛光总像素量只有画布的 8%，第一级的 4 次双线性取样等价于读全幅一次（4×4 块 / 每块 4 次取样 = 每个全幅像素 0.25 次取样，约 0.9M 次取样 @2K），非常便宜。
- 限制：泛光在曝光**之后**用固定阈值 2.6，所以对不同曝光的场景阈值相对亮度不同；`bloom4` 在阈值化之后做平均，细小的高光会被平均掉（先阈值再平均，而不是先平均再阈值，这样小亮点保留了能量，但抗闪烁较弱）。
- 色调映射用最大分量缩放保持色相，但高光区去饱和（45%）使得“强烈色光”（红色灯笼）在高亮度下会偏白。

### ⑥ 对孤帆的适用性

逐项比较：

| 项目 | Spawn | 孤帆 | 判断 |
| --- | --- | --- | --- |
| 场景格式 | rg11b10ufloat（单采样） | RGBA16F（4×MSAA，`src/render/context.js:21`） | 见第 7 节 |
| 曝光 | GPU 测光，夹 0.3–1.3 | 脚本 `Sky.expo` | 见第 8 节 |
| 色调映射 | ACES 近似按最大分量缩放 + 高光去饱和 + 可选 HDR 超白 | `filmResponse`：逐通道 ACES 近似，在 1 以上用“同值同斜率”的软肩延伸，再用 18% 色相恢复（`composite.js:~387-397`，`:~446-450`） | 已有；孤帆的肩延伸与色相恢复是更细的处理，不需要换。唯一缺的是 **HDR 画布输出**（`rgba16float` 画布 + `extended` 色调映射），见下 |
| sRGB 编码 | 精确分段曲线 | `pow(c, 1/2.2)`（`composite.js:~451`） | **已有但较差**：用 1/2.2 与标准 sRGB 在暗部差约 1–2%（相对），近黑的亮度偏高。改成精确分段曲线几乎零成本，画质收益很小但无风险；但改动会使整幅画面产生轻微逐值差异，需在迁移完成后做（迁移期“不改画面”） |
| 颗粒 | 交错梯度噪声，集中于 0，静态 | 均匀白噪声 `h12`，±0.5/255，静态 | **已有但较差**：IGN 的频谱更接近蓝噪声，台阶更不明显；改法 5 行，收益小 |
| 泛光 | 3 级（1/4、1/16、1/64）+ 合并到 1/8，约 4 通道，阈值在 4×4 块取样点上 | `bright`（半幅）→ 下采样链 5–6 级 → 逐级加性上采样（权重 0.85）→ 合成时乘 0.06（`composite.js:38-60`，`targets.js:240-244`） | **已有，通道更多**：孤帆高档泛光总像素约为画布的 0.67 倍（半幅提亮 0.25 + 下采样链约 0.08 + 上采样链约 0.33，我的估计），Spawn 约 0.08 倍。差 8 倍左右，但每级只是一次采样/几次双线性，绝对值很小。可作为**低优先优化**：把泛光从 6 级压到 3–4 级，`bright` 直接从 1/4 开始（用 4 次双线性取样），预计 <0.2 ms @2K（估计，未量）。先用 `--gpu-passes` 的 `postProcess` 项量一下现在的泛光占多少，再决定。 |
| 阈值位置 | 对**取样点**阈值（先阈值再平均） | 对整个像素阈值（`uTh = 1.1/Sky.expo`，`composite.js:43`） | 孤帆阈值随曝光变化是更合理的设计，**已有** |
| 雾/空气 | 在上屏里叠“流动雾” | 在合成里做太阳光柱（`uAir`，6 次积分，`composite.js:~416-432`） | 题外，已有 |
| 动态分辨率放大 | `up_` 通道 | 孤帆有 `RT.quality` 与 `--render-scale` | 已有 |

**HDR 画布输出**（**缺失，值得评估**）：Spawn 在支持的设备上把画布设成 `rgba16float` + `toneMapping: extended`，输出超出白的亮度（月光碎闪、灯笼、闪电在 HDR 显示器上真的“亮出去”）。孤帆的画面主打夜晚、闪电、灯塔，这是潜在的质感收益。成本：WebGPU 画布配置几行 + 一个把 `looked` 的肩部延伸并乘以 `peak` 的上屏变体；风险：不同浏览器对 `extended` 模式的支持与 `dynamic-range` 媒体查询不一致，需要回退；改动会影响所有 HDR 屏幕上的外观，因此要在迁移之后、作为独立特性做。收益取决于玩家显示器比例，未知。

### ⑦ 可独立实现的原创草稿

精确 sRGB 与 IGN 颗粒（原创）：

```wgsl
fn srgbEncode(c: vec3f) -> vec3f {
  return select(1.055 * pow(c, vec3f(1.0 / 2.4)) - 0.055, c * 12.92, c <= vec3f(0.0031308));
}
fn ign(p: vec2f) -> f32 { return fract(52.9829189 * fract(dot(p, vec2f(0.06711056, 0.00583715)))); }
// 三角形分布的 ±1 LSB 颗粒（两次 IGN 相减，p 偏移一个整数）：
fn grain(p: vec2f) -> f32 { return ign(p) - ign(p + vec2f(97.0, 41.0)); }   // 范围 -1..1，集中在 0
// 输出： srgbEncode(c) + grain(fragCoord) / 255.0
```

精简泛光链（原创设计，3 级）：

```text
pass A: 全幅 scene → B4 (1/4)：对 4×4 块用 4 次双线性（块四角）取样，阈值后平均
pass B: B4 → B16 (1/16)：3×3 双线性（权重 1/4,1/2,1/4 每轴）
pass C: B16 → B64 (1/64)：同 B
pass D: 合成（并入上屏）：每像素对 B4/B16/B64 各 1 次双线性（B16、B64 用 B 样条上采样 4 次取样），取平均 × k，加在曝光后的颜色上
```

### ⑧ 实施成本与验证方法

- sRGB 精确曲线 + IGN 颗粒：半小时；迁移之后做，验证用暗海与夜空渐变截图（放大 8× 看色带）。
- 泛光瘦身：1 天；先量现状（`--gpu-passes`），验证亮点（灯塔灯光、月光碎闪）形状与亮度在 ±5% 内。
- HDR 画布：2–3 天，需要 HDR 显示器与浏览器的实机验证。

---

## 10. 抗锯齿：`frame/edges.js`（形态学边缘平滑）

### ① 核心算法与原理

Spawn **完全不用多重采样**，也没有时域抗锯齿（库里没有抖动与重投影；`fog/near.js` 里出现的 “temporal” 与抗锯齿无关）。抗锯齿是玩家可选的，开关 `canvas.antialias`，开了才动态导入 `lib/frame/edges`（`frame.js:5-9`）；运行时进入 `tonedSmooth` 变体（`tone.js:165-169`，通道标签 `final picture, smooth edges`，`antialias: true`）。**本次捕获里它没有出现**（玩家没开），所以以下来自源码阅读，没有实测。

只在“场景纹理与显示尺寸相同”时用（`tonedSmooth`：场景小于显示、像素画方块、扭曲时回到普通路径，`tone.js:166-167`）。算法是一个**MLAA 风格的、直接在场景纹理上做的单通道边缘平滑**，在 `edged_(k, open)`（`edges.js:30-59`）里完成：

1. **感知空间**：读邻居时先对线性 HDR 颜色取平方根（`seenAt_`，`:9`），差值在这个空间比较。
2. **选通道**：在四邻差值里找最大差所在的通道 `e`（红/绿/蓝之一），之后只用这个通道做一维比较（`:34`；作者注释说驱动对循环里按下标取向量会丢设备，所以不用下标）。
3. **边缘判定**：对上下左右四个方向，若 `|差|` 大于 `max(2 × 同一表面内自身变化, max(0.5 × 最大差, 1.55% × 本像素值))` 就算“有边”；再用往外 2 个像素的值排除“本来就是渐变”。若没有边，**立即返回原像素**（绝大多数像素只付 4 次读取 + 几次算术）。
4. **走边**：对有边的像素，选“延伸最长”的一侧，沿边每两个像素读一次（每次 3 个 `textureGather`，每个通道一个，`nears_` `:8`），最多走 13 个像素（`gBv = 13`，`:3`），找到两端的“台阶”形状（L 形/Z 形/U 形等）。
5. **覆盖率**：用经典 MLAA 梯形面积公式算出混合量 `by = 0.5 − (b − 0.5)/(bx + by − 1)`（`:53`）；孤立的单像素阶梯固定混合 1/6（`vQH`，`:55`）。
6. **在压缩后的 HDR 空间混合**：混合前先把两个像素用 `e/(1 + 最大分量)` 压缩（`taken_`，`:5`），混合后再还原（`:58`）。**这一步是 HDR 边缘平滑能成立的关键**：在线性 HDR 里直接混合，一个亮得多的像素会把整条边“烧白”（等价于没抗锯齿），压缩后混合就和色调映射后混合近似。

### ② 源码路径、行号、关键符号

`engine/pretty/lib/frame/edges.js`（`taken_:5`、`nears_:8`、`seenAt_:9`、`edgeRuns_:15-29`、`edged_:30-59`）；`engine/pretty/lib/frame/frame.js:5-9,23-27`（`smoothed`）；`engine/pretty/lib/tone/tone.js:165-169`（`tonedSmooth`）；`engine/pretty/kernel/draws.js:8825`（`antialias` 通道跳过条件）。

### ③ 数据结构与关键调用链

玩家设置 → `canvas.antialias` → 导入 `edges` → 内核选 `antialias: true` 的变体 → `tonedSmooth` → `edged_` → `tonedLight_` → 色调映射。

### ④ GPU 资源、通道、执行频率

无额外纹理、无额外通道，**并入上屏通道**。每像素：非边缘像素 4 次 `textureLoad` + 4 次 `sqrt`；边缘候选再加 4 次远邻读取与 4 个对角读取；确认有边的像素再走边，最坏约 6 轮 × 2 侧 × 3 次 `textureGather`（36 次）。

### ⑤ 实际性能依据与限制

- 无实测。结构上成本集中在边缘像素（占画面比例很小），非边缘像素只多 4 次读取，且这些读取与上屏通道本来要读的 `scene` 像素相邻，缓存命中好（推断）。
- **限制（这是关键）**：形态学抗锯齿只能处理已经走样的**阶梯边缘**，对**子像素细线**没有帮助：一条比像素还细的线在光栅化后已经变成断续的点，输入里没有覆盖率信息可以恢复。边缘判定里的“孤立单像素阶梯”特例（1/6 混合）只能缓解，不能还原。Spawn 的细线（笔触、绳）没有走这条路：`fx/strokes.js` 是单独的屏幕空间笔触通道（`pipelines.json` 第 63 号，预乘混合）。
- 无时域稳定：运动中的亮点（水面高光）仍会爬行，多重采样同样解决不了这个，但 TAA 能。

### ⑥ 对孤帆的适用性

**判断：去掉 MSAA 改后处理抗锯齿，对孤帆值得做一次实验，但前提是已经核对了帆索的现状——孤帆的帆索并不依赖 MSAA。**

事实核对：

- 孤帆帆索（`PR.rigging`，`src/render/passes/vessels.js:204-219`，`src/shaders/vessels.js:1553-1600`）已经是**屏幕空间笔触**：实例化四边形，顶点阶段按像素宽度膨胀，片元阶段对“一个方形像素投影到绳法线上的梯形”做**覆盖率积分**（`ropePixel`，注释写明“窄于一个像素的拉索用物理直径积分，而不是取整到 MSAA 样本”）。所以绳索的抗锯齿是解析的，**去掉 MSAA 不会让帆索走样**（它们现在恰好和 Spawn 的 `fx/strokes.js` 是同一思路）。
- 孤帆当前 MSAA 的成本：2K 高档约 10% 帧时间（13.3 ms 里约 1.3 ms，[lonelysail-roadmap.md](lonelysail-roadmap.md) 开头的实测），再加 4× RGBA16F 颜色（118 MB）与 4× 深度附件；加上 **只因 MSAA 存在才需要的“陆地与海面着色图 + MSAA 覆盖复制”两条路径**（`frame.js:115-148`、`copyOceanSurface`、`drawSurfaceObjects(...,'resolve')`、`RT.shadedImage`，`docs/performance.md:67-87`），一并可以删除——这是一次**净删代码**的机会。低档本来就关闭多重采样（`targets.js:13`，`multisample:false`），所以“单采样路径”已存在并长期被使用。
- 失去的东西：船体、桅杆、帆缘、岛屿剪影、远处海岸线这类**几何边缘**的覆盖率会从“硬件 4 个样本”变成“后处理猜”；桅杆这类**窄于 2 个像素的实体**（不是笔触绘制的）会出现断续；海平线与海天交界处靠 MSAA 的覆盖在 `oceanResolve` 里处理。这些的实际劣化程度，只能在孤帆自己的画面上用 A/B 判断，套件里没有可比数据。
- Spawn 的形态学抗锯齿对孤帆的 HDR 场景是适用的（压缩混合 `taken_` 这条）。孤帆的夜、闪电、灯塔光束都是高动态范围，**必须像 `taken_` 那样在压缩空间混合**，否则亮灯与暗海的边会烧白。
- 成本估计（**估计，未量**）：全幅一个片元通道，非边缘像素 4 次邻读；2K 下按 0.3–0.6 ms 估，比 1.3 ms 的 MSAA 低，且 MSAA 的带宽账（118 MB 往返）在核显上更重，所以核显收益比 M3 Max 大。同时可以去掉的“着色图复制通道”也省一次几何绘制（不再需要 MSAA 覆盖复制）。**预期净省 0.7–1.0 ms @ M3 Max 2K，核显更多；若 A/B 里船体与岛屿边缘退化可接受**。
- 去掉 MSAA 之后，每像素着色 4×MSAA 下“细条三角形被几个三角形各着色一次”的问题也消失（`docs/performance.md:63,85`：关掉多重采样后同一着色约为原来的五分之一），这对陆地着色是更大的收益，尽管孤帆已经用着色图绕过它。

**不建议**：TAA。Spawn 没有，孤帆的海面高光会爬、云体积在动，TAA 的重投影与历史拒绝代价与复杂度都高，且与“核显”目标冲突。

建议步骤：切换到 WebGPU 之后，先把 `multisample` 在高档也设为关闭，用 `tools/render-ablation.cjs --only=MSAA`（`docs/performance.md:56`）出对照图与耗时，**人工看三类画面**：船体与桅杆（近景）、岛屿剪影（中景）、海平线与日落（远景）；再决定要不要移植 `edges.js` 思路的形态学通道（并入合成通道），最后删着色图路径。

### ⑦ 可独立实现的原创草稿（简化版形态学边缘通道）

```wgsl
// 在合成通道里对线性 HDR 场景做简化的形态学边缘平滑：只处理“和某个邻居差异很大”的像素，
// 不做走边（完整版需要沿边量出台阶长度并用梯形面积算混合量）。仅示意。
fn maxc(c: vec3f) -> f32 { return max(c.r, max(c.g, c.b)); }
fn tame(c: vec3f) -> vec3f { return c / (1.0 + maxc(c)); }                   // 压缩到 [0,1)
fn untame(c: vec3f) -> vec3f { return c / max(1.0 - maxc(c), 1e-5); }
fn perc(c: vec3f) -> vec3f { return sqrt(max(c, vec3f(0.0))); }              // 近似感知空间

fn smoothEdge(k: vec2i) -> vec3f {
  let c = textureLoad(scene, k, 0).rgb;
  var nb = array<vec3f, 4>(
    textureLoad(scene, k + vec2i(0, -1), 0).rgb, textureLoad(scene, k + vec2i(0, 1), 0).rgb,
    textureLoad(scene, k + vec2i(-1, 0), 0).rgb, textureLoad(scene, k + vec2i(1, 0), 0).rgb);
  var best = 0; var bestD = 0.0;
  for (var i = 0; i < 4; i++) {
    let d = maxc(abs(perc(nb[i]) - perc(c)));
    if (d > bestD) { bestD = d; best = i; }
  }
  if (bestD < max(0.0155 * maxc(perc(c)), 0.02)) { return c; }                // 不是边
  let w = 0.25;                                                                // 完整版由台阶长度决定
  return untame(mix(tame(c), tame(nb[best]), w));
}
```

完整的走边版思路见 `edges.js:15-59`（沿边方向读两侧，找 L/Z/U 形的两端，用梯形面积算混合量）；重新实现时应按 MLAA/SMAA 论文自己写，不要照抄其条件分支。

### ⑧ 实施成本与验证方法

- 实验阶段：半天（高档关 MSAA + 出对照）。
- 完整移植：2–4 天（形态学通道 + 删除着色图与覆盖复制路径 + 低档统一）。
- 验证：`tools/webgpu/ab.cjs` 交替计时（M3 Max + 一台核显机）；画质用固定帧截图人工对比三类场景；渲染线程估计的“暴雨在噪声内”需要多对样本，只留安静对（多个会话同时占用 GPU 时，只保留安静的对照对）。

---

## 11. 运行时 GPU 评分与路径选择

### ① 核心算法与原理

引擎启动时在设备上跑一个**计时微基准**：创建一个“a timing (Spawn)”管线（r8unorm 目标的小型片元工作负载，`kernel/~realm.js:2133` 附近），用 `timestamp-query` 计时 8 次，取最小的“时间/工作量”（`xb`，`engine/pretty/kernel/~realm.js:2146-2160`）。设备没有 `timestamp-query` 或在 WebKit 上，返回 NaN（`:2243`：`features.has("timestamp-query") && !webkit`）。结果取三位有效数字，保存并作为 `gpu.benchmark`（`:11032`）。数值越大越慢（推断：`affords()` 在评分 ≤ 2.8 时返回真，`lib/light/now.js:6-11`；单位未确定）。

用法：

- **通道筛选**：`slower`/`quicker` 字段（第 1 节）。`frame/surfaces.js:6` 的 `surfaces` 与 `light` 通道标 `quicker: shortLine`（评分 ≤ 2.8 才跑，即“快 GPU 走延迟光照”），`surfaces drawn` 标 `slower: shortLine`（评分 > 2.8 才跑，“慢 GPU 走前向简化光照”，`words.js:8-11` 的 `lit_plainer` 等）。
- **WGSL 文本替换**：`override gpuBenchmark` 的默认值被替换成评分（`~realm.js:786`），于是同一份着色器里 `if (gpuBenchmark <= 2.8)` 在编译期折叠。已确认使用点：带键放大（`0022…:258`）、陆地的几处细节分支（`lib/land/land.js:2578,2618,2656-2664`）、`lib/geometry/wear.js:27,91`（注释写明在 Pixel 5a 上实测过：该通道 9.4 ms 对 12.9 ms，一个“孪生着色器没有分支”优于“运行时分支”：12.1–12.5 ms）、`lib/light/light.js:1249`。
- 前向简化路径的光照 `lightPlainer_`（`lib/light/light.js:1343`）：太阳 × 朝向 × 天空开放度 + 天空色 + 0.25 倍灯光环绕，**没有阴影图、没有每灯阴影、没有雾**。

### ② 源码路径、行号、关键符号

`engine/pretty/kernel/~realm.js:786,2133-2160,2243-2247,11032`；`engine/pretty/lib/light/now.js:6-11`；`engine/pretty/kernel/draws.js:3967`；`engine/pretty/lib/frame/surfaces.js:6`。

### ③ 数据结构与关键调用链

启动 → 设备就绪 → 微基准 → `yard` → `scored(...)`/`gpu.benchmark` → 通道筛选与着色器文本替换 → 管线创建。

### ④ GPU 资源、通道、执行频率

启动时一次（微基准最多跑 8 次小提交）；结果持久化（`kept`，推断，`~realm.js:2243` 中 `t2.kept(t2.yard)` 会把上次的值作为初值，读 `yard` 的来源未确定，可能来自 localStorage）。

### ⑤ 实际性能依据与限制

套件里没有微基准的具体数值。`wear.js:91` 的注释是唯一出现“在 Pixel 5a 上实测”的地方，可以作为“移动 GPU 对分支敏感”的旁证。限制：微基准是合成负载，不一定代表真实游戏的瓶颈（填充率 vs 带宽 vs ALU）；评分只有一个阈值 2.8，分档很粗。

### ⑥ 对孤帆的适用性

孤帆的画质档已有（`renderProfiles` 与自动画质根据整帧 GPU 样本、`EXT_disjoint_timer_query_webgl2` 的 `seaFrameTimer`，`src/render/targets.js:16-18`、`docs/performance.md` “GPU 通道”），是**运行时反馈式**（看到掉帧就降档），不是**启动前测量式**。两者互补：

- 反馈式的缺点是首几秒的卡顿与反复升降档；启动评分可以直接选好起始档。
- **缺失且值得补（低成本）**：WebGPU 下用 `timestamp-query` 做一个 10–20 ms 的启动微基准，选**起始画质档**与核显路径（泛光层数、倒影分辨率、`override` 常量）。收益：核显首帧就在合适档位；成本：半天到一天，加一次持久化。风险：不同浏览器对 `timestamp-query` 的暴露不一致（需要特性检测与回退到现有的帧时间反馈，这也是 Spawn 在 WebKit 上跳过评分的原因）。这是孤帆“核显性能”目标里最便宜的一项。
- 孤帆不需要“前向简化光照”这条路径，因为它本来就是前向。

### ⑦ 可独立实现的原创方案

```text
if (device.features.has('timestamp-query')):
  q = device.createQuerySet({type:'timestamp', count:2})
  for r in 0..7:
    encode a render pass: 全屏三角形，片元做固定 ALU+纹理量（工作量 W 个“单位”）
    resolve → map → t_ms
    best = min(best, t_ms / W)
  tier = best <= T_fast ? 'high' : best <= T_mid ? 'medium' : 'low'
else:
  tier = 沿用现有的帧时间反馈
// 阈值 T_fast / T_mid 必须在孤帆自己的设备矩阵（M3 Max、典型核显、移动）上标定
```

### ⑧ 实施成本与验证方法

成本 1 天（+ 在设备矩阵上标定阈值，另需 1–2 天机时）。验证：在 3–4 档设备上跑，检查评分的单调性与重复性（同一设备 10 次的变异系数 < 10%），再看选档后的首 5 秒帧时间 p95 是否低于现有“先高后降”的方式。

---

## 对孤帆的总判断：逐项比较与四个问题

### 逐项比较表

| 项 | Spawn | 孤帆现状 | 分类 | 说明 |
| --- | --- | --- | --- | --- |
| 渲染结构 | 整数 G-buffer + 全屏延迟光照 | 前向 + 4×MSAA + 陆地/海面“着色图” | 没必要整体换 | 孤帆光源少，延迟的收益不成立；着色图已拿到“着色一次”的主要好处 |
| 海面延迟着色 | 无（Spawn 无海面） | 设计在案，切换后第一项（[lonelysail-roadmap.md](lonelysail-roadmap.md)） | 缺失且值得补 | G-buffer 只有一层，写 `vXZ` 与导数；位打包手法可参考第 3 节 |
| 半幅慢变光 + 带键放大 | 核心设计 | 无 | 缺失且值得补（切换后） | 见第 4 节，见 [lonelysail-roadmap.md](lonelysail-roadmap.md) 第 1 行 |
| 反向无限远深度 | 有 | 传统深度 24 位，近 0.3 m 远 60 km | 缺失且值得补 | 迁移后单独做；去掉远处分层与 `forwardDepth` 的非线性 |
| WGSL 同名覆盖链接 | 有 | JS 模板拼接 GLSL | 没必要 | 与 #152 一致；只借 `override` 做质量档 |
| `override` 常量质量档 | 有（`gpuBenchmark`、`steps_`、`hair_`） | `renderProfiles` JS 档位 | 缺失，低成本 | 随 WGSL 迁移做 |
| 材质：清漆开关 + 假环境镜面 | 有 | 有（并有更真的天空反射） | 已有且更好 | 无需改 |
| 远处法线细节折进粗糙度 | `surfaceFar_` | 未核对海面是否有 | 待核对 | 转交海洋专题；对日光碎闪有价值 |
| OKLab 颜色创作/插值 | 有 | RGB 插值 | 缺失，低成本 | 天气渐变更干净 |
| 透明：预乘混合 + 拷贝通道 | 有 | 有（海雾、浪花、帆索预乘） | 已有 | WebGPU 下用 `copyTextureToTexture` 代替全屏拷贝 |
| 场景格式 `rg11b10ufloat` | 有（带 rgba16float 回退） | RGBA16F | 不建议 | 孤帆 alpha 存眼睛距离；实测收益约 1%；核显未测 |
| 写入前随机舍入 | 有 | 8 位输出前均匀白噪声 | 可借鉴（小） | 只在 `rg11b10` 路径才需要；8 位输出换 IGN 颗粒即可 |
| 自动曝光 | GPU 测光，夹 0.3–1.3 | 脚本曝光 | 缺失，低优先 | 只做 ±0.5 档的小幅修正，用于闪电与灯光突变 |
| 色调映射 | 按最大分量缩放 ACES 近似 | 逐通道 ACES + 软肩延伸 + 色相恢复 | 已有，且更细 | 不换 |
| sRGB 编码 | 精确分段 | `pow(·, 1/2.2)` | 已有但较差 | 迁移后改，收益小、零风险 |
| HDR 画布输出 | 支持 `extended` | 无 | 缺失，值得评估 | 迁移后独立做，需要实机验证 |
| 泛光 | 3 级 + 合并，约 0.08 倍画布像素 | 6 级下上采样链，约 0.67 倍画布像素（估计） | 已有但较重 | 先量，再考虑瘦身，预计 <0.2 ms @2K（估计） |
| 抗锯齿 | 无 MSAA；可选 MLAA 风格边缘通道 | 4×MSAA（10% 帧）；帆索已解析抗锯齿 | 实验后再定 | 见第 10 节：去 MSAA 可连带删除着色图路径，净删代码 |
| 启动 GPU 评分 | 有，驱动通道与着色器 | 运行时帧时间反馈 | 缺失，低成本 | 为核显选起始档 |

### 四个问题的明确回答

**1. 延迟着色对孤帆是否有意义？**
整体没有意义。孤帆只有太阳、月亮与少量灯，海面占半帧：延迟的经典收益（多光源）不存在，反而要付 16 字节/像素的 G-buffer 带宽（2K 下写 59 MB、读 59 MB）并放弃 MSAA。孤帆已经有“着色一次”的着色图路径。**有意义的只有两件事**：(a) 海面一层的延迟着色（去掉 2×2 补算，也是下面(b)的前提），(b) 半幅慢变光 + 深度键放大。两者都排在 WebGPU 切换之后。

**2. 去掉 MSAA 改后处理抗锯齿的代价（帆索是细线）？**
帆索不是问题：它们已经是解析覆盖率的屏幕空间笔触（`src/shaders/vessels.js:1553-1600`），不依赖 MSAA。真正的代价是几何边缘（船体、桅杆、剪影、海岸线）的质量，Spawn 的形态学方法在这些阶梯边缘上有效，在子像素实体上无效。收益是：约 1.3 ms（2K、M3 Max）、118 MB 的多重采样颜色往返、以及**可以连带删除的着色图/覆盖复制路径**。建议切换后先做“高档关 MSAA”实验，人工看三类画面再决定。

**3. `rg11b10ufloat` 的带宽收益？**
已实测约 1%（M3 Max）。我的推算与之相符（每次访问整张场景省 14.7 MB，约 0.037 ms）。核显上同样的字节数更贵，推断收益约 5–10%，**但未测**。同时孤帆的场景 alpha 存眼睛距离，6 位尾数在暗海/夜空会出色带（Spawn 靠随机舍入压住）。结论：不采用；若核显实测证明带宽是瓶颈，再单独评估低档专用路径。

**4. GPU 自动曝光是否改善画质？**
有限改善。Spawn 的实现便宜（768 次取样、一次 64 线程派发、无 CPU 读回），但输出被夹在 0.3–1.3，只做温和的眼睛适应。孤帆的脚本曝光已按时间与天气精调，自动曝光会与创作意图打架。只在闪电、灯笼、突然明暗变化这几类事件上有明确价值，建议作为“±0.5 档的小幅修正”低优先做，保留 `Sky.expo` 为主。

### 最值得做的三件事

1. **切换后：高档关 MSAA 实验，决定是否移植形态学边缘通道并删除着色图/覆盖复制路径。** 估计净省 0.7–1.0 ms @M3 Max 2K，核显更多；成本实验半天、完整 2–4 天；风险是船体与岛屿边缘退化，需要人工 A/B。
2. **迁移时顺手做 `override` 常量质量档，切换后加启动 GPU 评分选起始档。** 成本 1–2 天 + 1 天；收益是核显首帧选对档位、少一类着色器变体，无画质风险。
3. **切换后：海面延迟着色 + 半幅慢变光（带键放大）。** 已有设计，估计 1080p ×0.92、540p ×0.86（[lonelysail-roadmap.md](lonelysail-roadmap.md)），各约一周。反向无限远深度作为同期的低成本伴随项（2–3 天）。

---

## 已读文件

均在 `spawn-engine-kit/` 下。

讲解与数据：
- `ai-kit/02_RENDER_PIPELINE.md`（全文）、`ai-kit/03_SHADERS.md`（全文）。
- `ai-kit/data/SHADERS.md`（前 40 行）、`ai-kit/data/PIPELINES.md`（`frame/`、`tone/`、`water/sheet`、`sky/sky`、`flame`、`strokes`、`light/light` 各行；全表未读）、`ai-kit/data/FRAME.md`（阶段表、变体与提交切分、一帧样例；通道目录前部）。
- `ai-kit/data/pipelines.json`（脚本抽取 `frame/`、`tone/`、`water/sheet`、`sky/sky`、`flame`、`strokes`、`light/light gathers` 及表面/几何管线的混合、深度、`multisample`、`constants`）、`ai-kit/data/textures.json`（脚本抽取场景相关纹理）、`ai-kit/data/device.json`、`ai-kit/data/TEXTURES.md`（`rg11`/`scene`/`bloom`/`depth` 行）。
- 已有结论：[lonelysail-roadmap.md](lonelysail-roadmap.md) 第 6 节（第一轮提取结论）（全文）。

引擎库（`engine/pretty/lib/`）：
- `frame/frame.js`、`frame/surfaces.js`、`frame/painted.js`、`frame/words.js`、`frame/edges.js`（全文）。
- `surface/surface.js`、`gloss/gloss.js`、`mesh/feet.js`（全文）。
- `mesh/mesh.js`（1091 行：读了前 30 行、`:640-680`、`:1030-1091`；其余是几何构建器，与材质无关，未读）。
- `tone/tone.js`、`tone/bloom.js`、`tone/eyed.js`、`tone/grid.js`、`tone/squares.js`（全文）。
- `look.js`（全文）。
- `light/now.js`（前 30 行）、`light/light.js`（`:1335-1370` 的 `fogged`/`lighted_`/`lightPlainer_`/`specular`/`pbr`）。

内核（只读定位，用于确认通道筛选、拷贝通道、格式回退、评分与 HDR 画布）：
- `kernel/draws.js:213`（`rd`、`zd`）、`:3929`、`:3967`、`:8825`、`:10277`（格式回退与特性检测）；`:185`（常量）。
- `kernel/~realm.js:786`（`gpuBenchmark` 替换）、`:2133-2160`（基准）、`:2165-2168,2198`（HDR 画布）、`:2243-2247`（评分）、`:11032`（`benchmark` 访问器）。

最终 WGSL（`ai-kit/data/shaders-fmt/`）：
- `0018_tone_tone.js_toned.wgsl`（全 19 行）、`0019_tone_tone.js_toned.wgsl`（全 318 行）、`0020_tone_tone.js_up.wgsl`（全）、`0021_frame_surfaces.js_lights.wgsl`（全）、`0022_frame_surfaces.js_lights.wgsl`（全 521 行）、`0024_tone_tone.js_eyeSees.wgsl`（`:51-117`、`:144-203`）、`0025_tone_tone.js_eyeOpens.wgsl`（全）、`0027_tone_tone.js_wakes.wgsl`（全）、`0088_frame_frame.js_in.wgsl`（全）、`0089_frame_frame.js_in.wgsl`（全）。
- 为核对 G-buffer 编码另读：`0084_geometry_seen.js_fragment.wgsl`（`:1-60`、`:100-200`、`:380-427`）、`0095_geometry_d2.js_geometryId.wgsl`（全）、`0100_geometry_c0.js_geometry_c1.js_fragment.wgsl`（`:55-77`）、`0077_water_sheet.js_fragment.wgsl`（仅 `scene`/`depth` 的取样点：`:38,164,173,1541-1560` 与绑定行）。

孤帆源码：
- `src/render/frame.js:60-165`、`src/render/passes/composite.js`（全）、`src/shaders/composite.js:370-515`、`src/render/targets.js:1-20,200-250,270`、`src/render/passes/ocean.js:100-120`、`src/render/passes/vessels.js:131-235`、`src/shaders/vessels.js:1548-1600`、`src/render/programs.js:1-40`、`src/world/sky.js:185-197`、`src/world/weather.js:425-440`、`src/render/context.js:11-22`、`docs/performance.md:1-90`。

## 未确认

1. 内核决定“同名函数留哪个”的确切顺序规则（只能从结果推出：世界 > 子系统 > `words.js`）；以及可达性裁剪算法本身。
2. `geometryIds` 管线片元有两个输出（位置 0 `vec4u`、位置 1 `u32`）而管线只有一个 r32uint 目标，第二个输出是否被忽略、`id_`（`site`）最终去了哪里。
3. kind 1 的粗糙度 1–2 区间的含义；`faceWay_` 避免与“只有遮蔽标志”撞车的镜像编码是读代码推断，未单独验证。
4. `steps_` 三档含义（0/1/2）与格式的对应是由 `every_()` 定义和管线常量推出的，没有找到内核里设置它的位置。
5. `in_` 在录制里用哪个变体（0088 或 0089）；两张 `depth` 的乒乓安排（推断）；`o2.alpha`/`o2.clear` 触发 `through` 回退的确切条件。
6. 泛光在录制里一次也没跑的原因（`had` 探测读回结果？世界当时是否有 2.6 以上的亮度？）；因此泛光各级的实际运行频率与成本**没有数据**。
7. `edges.js` 抗锯齿在录制里没有出现，所以其实际画面与成本没有数据；本页对成本的判断是结构推断。
8. 测光的计算通道里 `eyeSees` 与 `eyeOpens` 的派发顺序、乒乓交换时机，以及第 1 帧 `eyed[1]` 的初始化路径。
9. 微基准的工作量定义与分数单位，阈值 2.8 的含义；评分是否持久化（`kept`）及来源。
10. `rg11b10ufloat` 在 WebGPU 规范里的多重采样与解析支持（未查规范）；孤帆在核显上的带宽实测（未测）；去 MSAA 后的画质与成本（未测）。
11. 套件里没有任何分通道 GPU 耗时，所以 Spawn 各通道的真实成本无法给出；本页的带宽数字都是按纹理格式与分辨率折算，不是实测。
