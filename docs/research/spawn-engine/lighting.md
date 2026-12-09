# Spawn 引擎研究：光照、阴影、反射与 SDF 全局光照

这一页讲 Spawn 自研 WebGPU 引擎怎么算光：太阳与级联阴影、局部灯与灯阴影图集、稀疏 SDF 及其上的一次弹射间接光、天空光与天空遮蔽、“慢变光算到半幅、全幅带键放大”的 gather 通道、两级屏幕空间反射，以及光照与材质之间的接口。每节最后判断对《孤帆》值不值得用。

依据是 `套件根目录 ` 里 2026-12-09 从一个真实世界抓取的数据：Apple `metal-3` 适配器（`ai-kit/data/device.json`），画面 1280×713，230 帧命令轨迹（`ai-kit/data/FRAME.md`），以及浏览器实际执行的最终 WGSL（`ai-kit/data/shaders-fmt/`）。下文路径都相对 `spawn-engine-kit/`。套件是私有源码，本文不贴其 JS 或 WGSL，只用自己的话讲算法，代码草稿都是原创。

标注约定：不带标记的结论已对着源码或最终 WGSL 确认；“推断：”是由数据或代码结构推出来、没有直接证据的；“未确定：”是没查清的。`ai-kit/04_LIGHTING.md` 是未复核的初稿，本文用它定位，关键结论都回源码核过，初稿里引用的 `ai-kit/data/shaders/` 行号在本文中一律换成 `shaders-fmt/` 的行号。

---

## 0. 总览

### 0.1 一帧里与光有关的通道

| 通道（标签） | 类型 | 目标 | 着色器（最终 WGSL） | 230 帧中运行帧数 |
|---|---|---|---|---|
| `lamp shadows` | 渲染，只写深度 | `lampDepth`（depth16unorm 图集） | `a pass's lay`（0105/0106）＋各物件 `castShadow` | 60 |
| `sun shadows` | 渲染，只写深度 | `sunDepth`（depth16unorm 4096×1024） | `a pass's lay`＋`geometry/e0.js# castShadow`（0101）等 | 4 |
| `sky shade depth` | 渲染，只写深度 | `overDepth`（768×256） | 同上 | 1 |
| `sky shade of what stands smoothed` | 渲染 | `overBlock`（rgba16float 512×128） | `overStands`（0045 顶点＋0046 片元） | 1 |
| `light gathered` | 渲染，4 个颜色附件 | `gatheredRound/Lamps/Sent/By`（半幅 640×357） | `gathers`（0047＋0048） | 230 |
| `scene`（第一段） | 渲染 | `scene`（rg11b10ufloat） | `frame/surfaces.js lights`（0021＋0022，延迟光照合成）＋天空 | 230 |
| `reflections` | 渲染 | `seenSmall`（rgba16float 1/4 幅 320×178） | `seenSmalls`（0070） | 230 |
| `soft reflections` | 渲染 | `seenSoft`（rgba16float 1/16 幅 80×45） | `seenSofts`（0071） | 230 |

出处：`ai-kit/data/FRAME.md:19-36`（阶段表）、`ai-kit/data/FRAME.md` 的 Pass catalog、`ai-kit/data/PIPELINES.md:47,69,73-83`、`ai-kit/data/TEXTURES.md`。

在录制窗口里**没有运行**的光照管线：`sun shadows of what moves`、`what moves under the sky`、`sky shade smoothed`、`sky light samples`/`sky light gathered`、`flat shadows`、8 个 SDF 间接光 compute（`light/indirect.js sdf*`）、`sdf/paint.js sdfLays`；`lamp shadows marched` 的管线根本没建（`ai-kit/data/PIPELINES.md:26-34,80,84-85`；`engine/pretty/lib/light/shadows.js:576-582` 只在有灯排队时才动态 `import("./marched.js")`）。`sdfBricks`、`lampFar` 在会话里只是 1×1×1 的占位纹理（`ai-kit/data/TEXTURES.md` 中 id 368、420）。**所以本次抓取不能为 SDF 间接光与 SDF 灯阴影提供任何运行数据，下文关于它们的内容全部来自源码。**

### 0.2 模块与文件

| 主题 | 文件 | 说明 |
|---|---|---|
| 太阳、级联、天空遮蔽、gather、反射、默认光照模型 | `engine/pretty/lib/light/light.js`（106 KB，1376 行） | 导出 `listed`（`:45`）、`textures`（`:46`）、`passes`（`:54`）、`shader`（`:836` 起） |
| 每帧 uniform 布局、设备分档 | `engine/pretty/lib/light/now.js` | `ringNow` 的分段常量 `:12`；`dear.benchmark = 2.8`、`affords()`、`shortLine` `:6-11` |
| 灯表、空间网格、灯光着色 | `engine/pretty/lib/light/lamps.js`（62 KB） | 常量 `:8-25`；入网格 `:145-230`；网格跟随 `:662-683` |
| 灯阴影调度 | `engine/pretty/lib/light/shadows.js` | `lamp shadows` 通道 `:14`；评分 `:255-302`；分辨率与逐面增长 `:304-351`；淡入淡出 `:514-536` |
| SDF 步进的灯阴影 | `engine/pretty/lib/light/marched.js` | `lamp shadows marched`，八面体图 |
| SDF 间接光 | `engine/pretty/lib/light/indirect.js`（94 KB） | 常量 `:10-17`；资源 `:24-27`；8 个 compute 通道 `:30` |
| 天空光 | `engine/pretty/lib/light/skies.js`、`ways.js` | 128 方向斐波那契球、8 个卦限的积分 |
| 天空遮蔽辅助 | `engine/pretty/lib/light/stirred.js` | `overMoved`、`WIDES` |
| 平面世界 | `engine/pretty/lib/light/flats.js` | 本世界不走 |
| 颜色 | `engine/pretty/lib/light/oklab.mjs`、`now.js:19-23` | OKLCH→线性 RGB |
| SDF 形状 | `engine/pretty/lib/sdf/sdf.js`（100 KB）、`make.js`（57 KB，Worker）、`paint.js`、`levels.js`、`ground.js`、`marched.js` | 稀疏砖块、页表、表面颜色 |
| CPU 射线 | `engine/pretty/lib/ray/*.js` | 物理与玩法用的 CPU 射线（盒子、地形、角色扫掠），**不参与渲染光照** |
| 世界的光照模型 | `engine/pretty/lib/look.js` | `lit`、`evening`、`sky`、`environment` |

`ray/` 的 7 个文件（`ray.js` 的 `raycast`、`box.js` 的盒子相交、`land.js` 的地形 `met`/`slope`、`near.js`/`ring.js`/`round.js`/`fore.js` 的角色周围扫掠）全部是 CPU 上给物理和玩法用的查询，没有任何 GPU 光照入口，后文不再展开（`engine/pretty/lib/ray/ray.js:6-48`、`engine/pretty/lib/ray/near.js:117-130`）。SDF 也有一个 CPU 版 `raymarch`（`engine/pretty/lib/sdf/sdf.js:2490`，`sdf/marched.js` 包装），同样是玩法查询。

---

## 1. 直接光：太阳与级联阴影

### ① 核心算法与原理

**太阳是唯一的方向光**，由 ECS 上的 `light/sun` 给出方向（`rotation.x` 为俯仰、`.y` 为方位）、OKLCH 颜色×强度、视直径 `angle`；多于一个太阳就报错（`engine/pretty/lib/light/light.js:275-287`）。只有太阳的旋转或颜色变化时才重算（`:240-244`）。

**级联阴影图**：4 级正交深度图并排在一张 `depth16unorm` 图集里，每级 1024²（`:9-10`，`PX = 1024`；`ai-kit/data/TEXTURES.md` 中 `sunDepth` 4096×1024）。默认宽度 24/96/384/1536 m（`SIDE`，`:10`），沿光方向深度 `DEEP = 1024` m（`stirred.js:3`），16 位深度一步约 1.6 cm。

- **级宽随“眼前距离”自适应**（`sCQ`，`:17-27`）：用 `eye.ahead`（相机看向的焦点有多远）换算出第一级宽度 `t = 24·2^(n/2)`，`n` 取 0…7（`Fm5`），其余三级在 `t` 与 1536 m 之间几何分布；换档有 ±0.75 档的滞回（`N8P`）。所以近景时第一级是 24 m（2.3 cm/texel），远眺时可放宽到约 136 m。
- **每级只负责宽度的 36%**（`INSIDE = 0.36`，`:30`）：选级用 `ceil(log2(距离/(0.36·第一级宽))/log2(级间比))`（0048 `sunFirst`，`shaders-fmt/0048_light_light.js_gathers.wgsl:954-957`），再逐级检查点是否落在该图里（离图边 `w < 0.015` 就换粗一级，`:1314-1324`）。剩下的 14% 宽度留作相机挪动的余量（见下面“缓存”）。级间交接用 4% 宽的过渡带（`aY = 0.04`；`:1329`）。
- **滤波**：先对候选级做一次 `textureGather` 读 4 个深度，按双线性权重把挡光物分成“近处挡的”和“远处挡的”两组，估计挡光物到接收点的距离（PCSS 的 blocker search 用一次 gather 代替循环，源码注释直说“no search: a gather”）；全挡且影子窄于太阳视直径→0，全不挡→1，否则按影子半影宽度（`0.5·sunAngle·距离`，夹在 0.625–2.5 texel）做 8 点 Vogel 螺旋圆盘的硬件比较采样（`textureSampleCompareLevel` 配 `compare: greater-equal` 的线性比较采样器），近、远两组各算一遍再合成（`sunInDisc`，0048 `:1002-1040`；`sunMet` `:1099`；`sunStandsLaid_` `:1153`；Vogel 点 `light.js:632-635`）。存储的是 `1 − 线性深度`，所以参考值也翻转。
- **偏移**（0048 `:1310-1312`、`:1002-1007`、`:994-1001`）：
  - 法线方向抬升：`off = 0.6 + 1.6·(1 − saturate(n·L))` 个 texel，再乘 `clamp(n·L, 0.05, 1)`；
  - 圆盘读时沿法线再抬 `(0.6 + 1.6(1 − n))/n` 个 texel（`n = clamp(n·L, 0.05, 1)`）；
  - 深度常数偏差 `0.03 m`，接近影子边时减少抬升（`face` 项）；
  - 每个圆盘点按接收面在光空间的斜率做“随坡偏移”（`sunInRise`/`sunInGaps`），斜面不会自遮挡。
- **动体单独一套**：`sunMoving` 3 级（12/48/192 m，各 512²，`light.js:144-149`；0048 `:944-950`），只画会动的物件，读完与静态级联取 `min`（0048 `:1333-1335`）。本次录制里这套没跑（推断：录制窗口里没有需要它的动体，或它的相机没变）。
- **慢设备没有太阳图**：`lightNow.roofed`（设备基准分 `gpu.benchmark > 2.8` 时为真，`light.js:291`、`now.js:7-10`）时，太阳阴影直接用俯视的“头顶有什么”图（`skyAbove`）顶替（0048 `:1298-1300`）。这是给核显的降级路径。

**阴影图的缓存与失效**——录制里太阳阴影 230 帧只画了 4 帧，原因有四层：

1. **级联相机带滞回地锁在世界里**（`S9P`，`light.js:393-517`；`aA`，`:182-206`；`U$N`，`:176-181`）。每级相机位置对齐到“宽度 / 16”的网格（`aA(..., HOLD, 16, ...)`），只有焦点在光平面上偏离超过 `HOLD = 0.125` 倍宽度（24 m 的级约 3 m，1536 m 的级约 192 m）时才挪，而且要连续两次朝同一方向才挪（`U$N` 记住上次方向）。`0.36 + 0.125 < 0.5` 保证挪动之前焦点附近仍完全被覆盖。每帧还记录各级剩余余量（`by[18+s]`，`:410-414`），焦点位移没用完余量的级直接跳过。
2. **太阳转动有角度阈值**：只有太阳转过 `g = 2·宽/(1024·深度半径)`，即影子在图的深度范围内会偏 2 个 texel 时才重画（`:426-427`，`OLD = 2`）。
3. **太阳转动时预画、交叉淡入**：太阳在动但没快到失控时（`W && y && !w`，`:441-463`），引擎不重画现有的级，而是让第 5 个级联相机按外推的太阳角（往前多转一点，`:443-445`）画一张新图，4 帧后（`UXq = 4`，`:57`；`:400-408`）把新旧两张交换槽位，此后旧图按太阳继续转过的角度比例淡出（`_AA += Δ角/(g/4)`，`:399`；`sunLeft_` 0048 `:968-971`；圆盘读时对新旧两张各读一遍按比例混合，0048 `:1009-1035`）。也就是说**太阳的连续运动被摊成“每转一小格才画一张，中间按角度插值”**。
4. **内核按相机参数跳过**：内核为每个深度相机存了上一次渲染时的全部参数（space、fov、位置、旋转、尺寸、远近裁剪等），逐项比对，全相同就不画（`engine/pretty/kernel/draws.js:8124-8131` 的 `u9`/`pl`）。JS 侧把相机参数量化成上面的网格与阈值后，绝大多数帧参数逐位相同。推断：静态几何在视野里变化时内核也会让它重画（`H7` 还比对了 clip/cut 等，`:8133-8137`）；录制里 4 帧 `sun shadows` 都和 `culling what changed (Spawn)` 出现在同一帧（`ai-kit/data/FRAME.md` 的 “4 frames like this”），说明是世界几何变化触发的，不是相机移动。

此外：这个世界的太阳方向固定（`look.js` 的 `evening` 是定值傍晚，`engine/pretty/lib/look.js:21-35`），所以第 2、3 层基本没触发。

`a pass's lay`（0105/0106）是内核给每个 `moving: false` 深度通道自动加的第一个 draw：用 `textureLoad` 读一张保存的图并用 `frag_depth` 原样写回若干矩形（`depthCompare: always`）。推断：用于把没重画的区域从副本铺回图集（所以 `sunDepth`、`lampDepth` 带 `COPY_SRC|COPY_DST`），具体铺哪些矩形由内核决定，未确定。

### ② 源码路径、行号、关键符号

- 常量：`engine/pretty/lib/light/light.js:9-30`（`ac=4`、`SIDE`、`PX`、`x3R`、`N8P`、`Fm5`、`HOLD=0.125`、`INSIDE=0.36`、`aY=0.04`、`DBg=2`、`bq=1.25`）
- 级宽：`sCQ` `light.js:17-27`
- 太阳读取：`X34` `light.js:269-392`（`:383-385` 是“全部没动就直接返回”的快速路径）
- 级联相机：`S9P` `:393-517`，`MeP`（动体级联）`:518-565`，`FGU`（写 `ringNow` 的 3×4 矩阵）`:566-631`，`ZKz`（由俯仰/方位/宽/深直接写三根投影轴）`:99-122`
- 相机描述：`sunView`/`movingView`/`overView` `:133-162`
- WGSL：`sunIn` 0048 `:979-989`，`sunInDisc` `:1002-1040`，`sunMet` `:1099`，`sunStandsLaid_` `:1153`，`sunShadesLaid_` `:1297-1336`，`sunFirst`/`sunRatio`/`sunLeft_` `:954-971`
- 投射：`shaders-fmt/0101_geometry_e0.js_castShadow.wgsl:24-53`（按级联宽 48/192 m 选几何细节级）
- 内核跳过：`engine/pretty/kernel/draws.js:8124-8137`

### ③ 数据结构与调用链

```
ECS light/sun ──(changed)──> X34: lightNow[0..11]（toSun、flat、sun 色、sunAngle、roofed）
                              └─ S9P: 每级相机（滞回、网格对齐、太阳角阈值、第 5 相机预画）
                                 └─ FGU: ringNow 行 14–37（每级 3 行轴+原点、级宽、sunFirst 参数、淡出级）
内核: 比对相机参数 → 变了才画 `sun shadows`（castShadow 只写深度）
gathers(半幅): sunShadesLaid_ → sunFirst → sunIn 试级 → sunStandsLaid_(gather + 8 点圆盘) → min(sunMoves)
            → × cloudShadow × fogShadow → 写 gatheredLamps.a
lights(全幅): sunShade_() = gatheredB.a（经带键放大）→ sunlit_ → 世界 lit()
```

`ringNow` 是一块 2 KB uniform（`now.js:12-13`；WGSL 里 `array<vec4f,128>`，0048 `:755`）。太阳相关行：14–25 四级（每级 3 行：两根屏幕轴的分量＋原点放在 `.w`，第 1 行 `.y` 的整数部分编码图集槽位），26–34 动体三级，35 级宽，36 `sunFirst` 参数，37 正在淡出的级与比例（`light.js:566-604`；0048 `:962-976`）。

### ④ GPU 资源、通道、频率

| 资源 | 格式与尺寸 | 显存 | 频率 |
|---|---|---|---|
| `sunDepth` | depth16unorm 4096×1024（4 级×1024²） | 8 MiB | 230 帧里画 4 帧 |
| `sunMoving` | depth16unorm 1536×512（3 级×512²） | 1.5 MiB | 本次 0 帧 |
| `overDepth` | depth16unorm 768×256（3 张 256² 俯视图） | 0.375 MiB | 1 帧 |
| `overBlock`、`overStood` | rgba16float 512×128 | 各 0.5 MiB | 1 帧 / 0 帧 |
| `shadowSampler` | 比较采样器 `greater-equal`、线性 | — | — |

读取在 `light gathered`（半幅，每帧）里。

### ⑤ 实际性能依据与限制

- 录制没有逐通道 GPU 计时（`ai-kit/data/` 下没有时间戳数据），只能说：太阳阴影的**绘制**几乎为零摊销（4/230 帧）；**读取**在半幅 gather 里，每个半幅像素最多 4 次 gather（每个试探级一次，0048 里 `textureGather(sunDepth` 出现 4 次）＋8 次比较采样（交叉淡入期间 16 次）。
- 限制：缓存的前提是太阳几乎不动、相机挪动有余量、静态几何不常变。孤帆的太阳随时间和天气在动，且船每帧在动（见第 7 节）。

---

## 2. 天空光与天空遮蔽（“头顶有什么”）

### ① 核心算法与原理

**天空光是 8 个卦限方向的查找表**（`engine/pretty/lib/light/skies.js:3-21`）：
1. 斐波那契球上取 128 个方向（`skyWayOf`，黄金角 2.39996），通道 `sky light samples` 对每个方向求世界的 `environment(dir)`（这个世界是固定的傍晚天色、云量取均值），封顶 3，写进 128×1 的 `skyWay`；
2. JS 预先算好 8 个卦限（±x±y±z 的组合）各自的余弦权重（`skyWeights`），compute 通道 `sky light gathered` 把 128 个方向加权求和成 `skyCorners[8]`；
3. 着色时 `skyOn(normal)` 用 `saturate(0.5 + 0.866·n)` 在 8 个角之间三线性插值（0022 `:179-185`）。

两个通道在录制里都没跑：天空不变就不重算。注释说照亮世界的是“带云均值、静止的傍晚”，看到的天空则有云在飘（`look.js:21`）。

**天空遮蔽 `skyShare(at)`**（0048 `:847-899`；`light.js:750-772`）：在跟随点上方放 3 张俯视正交深度图（24/96/384 m，各 256²，`light.js:150-162`），通道 `sky shade of what stands smoothed`（`overStands`，0046 `:33`）把每个 texel 周围 36 个深度样本的均值、均方、最低值写进 `overBlock`。着色时：
- `under` = 点在平均顶面下多少米，`spread` = 顶面高度方差；
- `open = spread / (spread + under²)`：实心屋顶（方差小）→ 0，稀疏树冠（方差大）→ 接近 1；
- 第 4 块是更粗的 3 档汇总（17/48/136 m 间距，`stirred.js:3` 的 `WIDES`），给 `skyRound` 估计“很高很远的顶”；
- 动体的顶面另存在 `overMoved`，与静态部分 `overStood` 合并（`overBlocks`，0049；`overMoves`，0059），只在需要时跑。

`skyAbove(at)` 是简化版（只看最低顶面），慢设备的太阳阴影和 `sunReaches` 用它（0048 `:900-940`）。

所以**环境光 = SDF 间接光 + 天光(法线) × 天空份额**，其中天空份额在没有 SDF 数据时完全由这组俯视图决定（`irradiance` 末尾，0048 `:126-130`）。在本次录制里 SDF 间接光没有数据（`sdfShine` 推断为零），环境光实际上就是“8 角天光 × 俯视图天空份额 × G-buffer 里 5 位遮蔽”。

### ②–⑤

- 资源：`skyWay` rgba16float 128×1；`skyRows` 2 KB；`skyWeights` 2304 B；`skyCorners` 128 B；`overDepth`/`overBlock` 见上表（`ai-kit/data/TEXTURES.md`；`skies.js:19-21`）。
- 频率：天空光 0/230；俯视深度 1/230；`overBlock` 1/230。`times: inStill`/`inDepth` 门控（`light.js:52`、`stirred.js:9-10`）。
- 读取成本：每个半幅像素 3 次 `overBlock` 读＋可能的 `skyRound`。
- 限制：俯视图只覆盖跟随点附近 384 m；它假设“头顶”是竖直的（不考虑太阳方向），适合屋檐、树冠、桥下。

---

## 3. 局部灯与灯阴影

### ① 核心算法与原理

**灯表**：ECS `light/lamp` 有位置、颜色、强度/`steady`、`range`（缺省 `4·sqrt(强度)`）、聚光角、`castShadow`、盒状灯尺寸（`lamps.js:17`）。全世界上限 `Q = 32768` 盏（`lamps.js:16`），每盏 12 个 float（`ROW`，`:21`），存在 storage 缓冲 `lampRows`（会话里 327952 B）。

**筛选在 CPU 上建、在 GPU 上查**：
- CPU 维护 7 个嵌套环（`RINGS = 7`），每环 32×8×32 格（`GX/GY/GZ`），格宽 `4·2^k` m（4…256 m），环原点跟随焦点按格对齐（`lamps.js:8,662-679`）；
- 每盏灯从最细环开始，插入它的范围球所覆盖的每个格（球–盒距离测试，`lamps.js:145-160`），一直往粗环插，直到某一环完全包住它的范围（`aw`，`:212-230`）；
- 每格是一条单链表，头数组和节点池都放在 `lampRows` 后部，节点池上限 `am = 131072`（`:16,161-179`）；增删节点时只标记脏区间（`$fr`），按需上传；
- 灯离焦点超过 `1.25×` 环半径才删（`:682`）。

GPU 侧 `lampFirst(at)`（0048 `:140-163`）从最细环找包含该点的格，取链表头；`lampsAt`（0048 `:660-742`）遍历链表，每盏灯算衰减与遮挡，另有每像素迭代预算（`turns_ > win_.sizes_[14].z` 就停，`:669-671`）。没有屏幕空间分块或分簇，也没有 GPU 上的灯剔除；粒子“闪光灯”（`glowRows`，最多 8 个/格）另走一套（0048 `:487-659`）。

**衰减**：`window = 1 − d²/range²`，光 = `window² / (d² + 0.02 + 0.25·宽² + soft)`×聚光锥（平方反比加一个在 range 处平滑归零的窗），法线项用世界的 `facing_`（`lampLit_`，0048 `:269-296`）。高光用引擎的指数瓣 `glint`（0048 `:17-20`）。

**灯阴影有两种，按距离混合**：

1. **画出来的立方深度图 `lampDepth`**（`shadows.js`）：
   - **哪些灯有**：每帧给每盏 `worth` 的灯打分 `亮度·(range/max(距离, range/2))²`，亮度按 `0.75^(Δt/2 s)` 保持以免名单闪烁（`pGf`，`shadows.js:255-267`）；取前 `NEARS·detail` 名（`NEARS = 10`，`lamps.js:10`），已有槽位的灯分数除以保持系数占优（`keI`，`:269-302`）。资格是 `castShadow`、尺寸 ≤ 1 且 `亮度·range² ≥ 1`（`lamps.js:15`）。
   - **几张面**：全向灯 6 面（±x、±y、±z，`WTL`，`shadows.js:7`；视场 1.65 rad），角度 ≤ 2.2 rad 的聚光灯只画 1 面（视场 = 角度 + 0.3）（`:238`、`:331`）。
   - **分辨率**：按 `range/距离` 选 64/128/256，带滞回：已经是 256 时比值 ≥ 0.77 就保持，切到 256 要 ≥ 1，128 档在 0.38–1.3 保持，64 档低于 0.65 保持（`sBx`，`:304-306`）。
   - **逐帧只改一盏灯的一面**：全局标志保证每帧只有一盏灯推进一步（增加一张可见面，或完成一次分辨率切换的一面），6 面灯要 6 帧才全部出现；切分辨率时旧分辨率与新分辨率并存若干帧（`:312-321`、`:332`）。
   - **图集**：一张 depth16unorm 2D 图集，按需改尺寸（会话里出现 256²、1536×256、3072×256、5120×256、8192×256，`ai-kit/data/TEXTURES.md`）；每张面是图集里的一个 viewport。
   - **读取 `lampDrawn`**（0048 `:354-446`）：按方向的最大分量选面，先比一次灯自身物体，再用 4 个 gather 取 16 个 texel，每个 texel 按接收面在该 texel 处的斜率单独调参考深度（避免斜面自遮挡），没挡住的计数除以 9；最后 4 个斜向 1.5 texel 的读修正灯自身物体后面的漏光。
2. **SDF 步进的八面体图 `lampFar`**（`marched.js`）：给远处的灯（或画不过来的灯），从灯沿每个八面体方向在 SDF 里步进到第一个表面，存距离（r16float，32×32 个 tile 的图集，tile 32 或 64 像素）；每帧预算 `16384·detail` 个 texel（`shadows.js:5,588-593`）。读取时一次 gather 比较距离（`lampMarched`，0048 `:297-323`）；宽灯朝盒子边上 6 个方向再问 6 次平均出软影（`lampSoft`，`:337-350`）。
3. **淡入淡出**：每盏灯有 `near`（画出来的份额）与 `far`（步进图份额）两个 0…1 值，每帧向目标移动 `Δt/0.5 s`（`jnH = 0.5`，`shadows.js:8,514-526`），打包进阴影词（`:530`：低 12 位 tile、bit 12 大 tile、13–18 位 `far`、19–24 位 `near`、25–28 位槽号、29 位“灯自身物体在图里”）。读取时 `near` 满 63 就只用画的，否则在两者间按比例混合（`lampReach`，0048 `:455-486`）。灯走近时立方图淡入，走远时步进图接手。

### ② 源码

- `engine/pretty/lib/light/lamps.js:8-25`（常量）、`:145-230`（入格、环选择）、`:662-698`（环跟随与清理）
- `engine/pretty/lib/light/shadows.js:5-31`（通道、相机）、`:231-351`（评分、分辨率、逐面）、`:500-595`（每帧调度、淡入淡出、步进预算）
- `engine/pretty/lib/light/marched.js`（`lampTiles`、`lampWay`）
- WGSL：0048 `:132-486`（灯表、链表、灯光、阴影）、`:660-753`（`lampsAt`/`lamplight`）

### ③ 调用链

```
ECS light/lamp ─> lamps.js: 行写入 lampRows、入 7 环网格（CPU，增量脏区上传）
               ─> shadows.js: 评分 → 槽位（≤10·detail）→ 每面一个 light/shade 相机（px、fov、far）
                   └─ 内核：相机参数变了才画 `lamp shadows`
               ─> 阴影词（near/far/槽/tile）每帧写回 lampRows[7]
gathers: lamplight → lampsMatte_ → lampsAt(rough<0：只要漫射) → lampFirst → 链表 → lampFalls → lampReach → lampLit_
         → gatheredLamps.rgb
```

### ④⑤

- `lampRows` storage 327952 B（会话）；`lampDepth` 最大 8192×256 d16 = 4 MiB；`lampFar` 设计 1024² r16float = 2 MiB（会话里占位）。
- `lamp shadows` 60/230 帧运行，但其中物件 `castShadow` 只画了 12＋6 次，其余都只是 `a pass's lay`（`ai-kit/data/FRAME.md` Pass catalog）。推断：多数运行只是铺回，真正重画很少。
- 灯光只在半幅 gather 里算，全幅只读结果。**在 gather 里灯光是无方向的漫射量**（`lampsAt` 以 `rough < 0` 调用），世界 `lit` 的清漆高光拿到的也是这份漫射量（0022 `:298-300`），所以全幅画面里灯没有真正的镜面高光（见第 8 节）。

---

## 4. SDF：构建、增量更新、查询

### ① 核心算法与原理

**稀疏砖块 SDF，4 级**（`engine/pretty/lib/sdf/levels.js:1-3`）：格宽 `CELL = [0.25, 0.5, 1, 2]` m；一块砖 `B = 8` 格，存 9³ texel（多 1 格边，`SIDE = 9`）；每个 texel 是 rgba8：rgb = 指向最近表面的方向（量化到 `WAY = 2.5` 格内），a = 有符号距离（约 128/255 为表面，能表示 `REACH = 4` 格内）（`sdf.js:2646-2655`）。离表面超过 4 格的砖不存，页表里记成“空”（页值 1）。

**页表与窗口**：每级在相机所在 space 里有一个 4×4×4 个“区”的窗口，每区 4×4×4 块砖（`WIN = 4`、`RB = 4`，`sdf.js:10`；`RC = 32` 格/区），即**每级每轴 128 格**：0.25 m 级覆盖 32 m，0.5 m 级 64 m，1 m 级 128 m，2 m 级 256 m。页表 `sdfTable`（65536 个 u32 的 storage）里每块砖一个 16 位字：0 = 未持有，1 = 空，否则 `槽号 + 2`，bit 15 表示“颜色已画”（`sdf.js:2634-2643`）。窗口原点在 `sdfEye`（每级一个 `vec4i`）。砖的槽位池是 16×16×(16·k) 块的 3D 图集 `sdfBricks`（`sdf.js:11-20,50`）。

**构建在 CPU 的 Web Worker 里**（`sdf.js:78-85` 新建 `Worker("sdf/make.js")`）：`make.js` 收到物件的三角形与变换，按区、按级对每个格求到最近三角形的距离与方向（文件开头就是点到三角形最近点的完整分情况求解，`make.js:22-70` 一带），写成砖块字节后回传主线程上传。消息协议（`make.js` 末尾 `Bex`）：加入/删除形状、批量更新实例、按盒子标脏重算。**增量**：物件进出或移动时只对受影响的区标脏重建（`owes.laid`/`owes.next`，`sdf.js:22-46`），离开窗口的区释放槽位。

**动体不进砖块**：会动的物件作为“mover”，在查询时就近合并（`sdfMovers_`，`sdf.js:2704-2705`）；有自己形状的动体（`form`，space 为负）用自己局部空间的同一套页表走一遍（`sdfIn_`，`sdf.js:2689-2703`）。

**表面颜色在 GPU 上“画”进格子**（`engine/pretty/lib/sdf/paint.js`）：通道 `surface colors painted` 用一个覆盖目标区域的相机把几何画一遍，片元着色器不写颜色，而是把该片元所在 SDF 格的颜色（5/5/4 位、开方编码）`atomicMax` 进 `sdfDrawn`、自发光另存、并计数；随后 compute `surface colors laid`（`sdfLays`，`shaders-fmt/0115_sdf_paint.js_sdfLays.wgsl:8`）把结果打包进 `sdfTints`（每格一字）（`paint.js:7-12,107-144`）。这样 GI 有了“每个表面格反弹什么颜色、自己发多少光”。

**查询接口**（WGSL，`sdf.js` 的 `listed`，`:9`）：
- `sdfAt(at)`：最近表面的方向与距离（按最细的持有级），`sdf(at)` 只要距离；
- `sdfLevel`/`sdfRead`/`sdfWay`：按级读原始字；
- `raymarch(from, way, far)`、`sdfMarch(..., least)`：球步进，规则是“最近表面方向由前转后”即命中，空砖整块跳过（`sdf.js:2744-2747`）；
- `sdfMarchLight(...)`：给光用的步进，遇到“散射体”（叶、布）按透过率提前结束（`:2750-2752`；`sdfCover`/`sdfKeep_`）；
- `lampMarch`：灯的步进（从灯自身表面前开始）；
- `curvature(at, normal, m)`：沿法线两侧各取一次距离估计曲率（`:2671-2676`）；
- `sdfSent_`/`sdfHue_`/`sdfOwn_`：表面颜色与自发光；
- `sdfUnder`/`motionGround`/`motionWall`（`ground.js`）：给角色贴地与碰墙用的 GPU 查询。

### ②–⑤

- 资源：`sdfBricks` rgba8unorm 3D 图集（会话里 1×1×1 占位）；`sdfTable` 256 KB；`sdfEye`；`sdfTints`；`sdfOut`（动体盒子，最多 2047 个）（`sdf.js:46-50`）。
- 频率：构建在 Worker、按需；`surface colors *` 通道录制里没跑。
- 性能：没有数据。CPU 侧的三角形→距离场是 O(格×附近三角形)，放在 Worker 里不阻塞主线程。

---

## 5. SDF 间接光（一次弹射 GI）

### ① 核心算法与原理

在 SDF 之上的**稀疏探针＋光格**方案，世界空间、跨帧增量（`engine/pretty/lib/light/indirect.js`）：

- **光格盒子**：每级一个 64 形状格的盒子（`N = 64`），光格是 2 个形状格（`C = 32` 光格/轴），tile 是 4×4×4 光格（`F = 4`，每级 8³ = 512 个 tile，4 级共 2048 个）（`indirect.js:10-12`）。覆盖：0.25 m 级 16 m、0.5 m 级 32 m、1 m 级 64 m、2 m 级 128 m。
- **8 个 compute 通道**（`:30`），由 `sdfGiven` 唤醒、按帧预算分批：
  1. `bounce things`（`sdfFaces`，0067 `:54`）：最多 32 个动体，每个 6 个面上落了多少太阳（带太阳阴影）、灯（带灯阴影）、周围的光；
  2. `bounce places`（`sdfPlaces`，0068 `:378`）：每个 tile 找一个远离表面的探针立足点；
  3. `bounce far rays`：每个 tile 的远探针朝 16×16 = 256 个方向各走一条长线（最多 32 格，或到盒边）（`U = 16, SQ = 16, zAV = 32`，`:13`）；
  4. `bounce rays`：每个光格朝 16 个方向各走一条短线（8 格）；
  5. `bounce rays read`（`sdfBrings`，0069 `:218`）：把每条线的终点换成颜色——撞到表面就取该表面格“反送”的颜色，撞到天空取 `skyWay` 最近方向×天空份额，走出盒子就接到更粗一级同方向探针的结果（在 8 个探针间三线性插值）；路上被动体挡的部分换成动体反送的颜色；
  6. `bounce read`（`sdfReads`，0074 `:28`）：每个光格 16 条线求均值得 `e0`，颜色×方向之和得每通道一阶矩（`r1,g1,b1`）；**已有光的光格每帧向新值走 40%**（`:1553-1554` 注释），变化超过 8 位可读台阶的一半就在 `sdfSaid` 标出，让邻近 tile 下帧再算；
  7. `bounce smoothed`（`sdfPicture`，0073 `:28`）：光格与它“看得见”的 6 邻（中间没墙，`:1496`）求平均，写 `sdfLightA–D`（A = e0＋已知度，B/C/D = r/g/b 一阶矩）；
  8. `bounce laid`（`sdfLays`，0066 `:155`）：每个离表面 4 格内的形状格读光格图，写 `sdfShine`（层 0 = `sqrt(e0/(1+e0))`，层 1–3 = 三根轴的方向偏斜），同时算出它的**反送颜色** = 自发光 + 颜色×(落下的环境光 + 带阴影的太阳 + 带阴影的灯)（`:1580`、`:1626`、`:1656`）。下一轮第 5 步撞到这个格时取的就是它——**颜色反弹由此形成**，多轮迭代之后等效多次弹射。
- **读取 `irradiance(at, normal)`**（0048 `:80-131`）：从细到粗 4 级，在“面前方一格”的位置读 `sdfShine`（读不到再试 0.25 格），按方向层把 `e0` 投到法线方向，按已知度与级间淡出份额累加；没被任何级覆盖的份额乘 `skyShare` 作为“天空可见度”返回到 `.a`。`radiance(at, way, rough)` 读远探针的 256 条线给反射用（`:1663-1664`）。
- **AO 不单独算**：遮蔽来自三处——G-buffer 里材质给的 5 位遮蔽（`occlusion()`）、SDF 光格本身（墙角光格看到的天少、反送少）、俯视图的天空份额。没有 SSAO。
- **墙体泄漏的处理**：光格中心落在岩石里就不存光也不走线；薄于两格的墙不存光；读取位置在面前方一格；邻格平均只取“看得见”的（`indirect.js:1511-1516`、`:1607-1615`、`:1562`）。

### ②–⑤

| 资源 | 尺寸 | 显存 |
|---|---|---|
| `sdfShine` | rgba8unorm 64×64×1024（4 级×4 层×64） | 16 MiB |
| `sdfLightA–D` | rgba16float 32×32×128 各一 | 4 MiB |
| `sdfFar` | storage | 约 4.3 MB |
| `sdfKept`、`sdfHits`、`sdfSent`、`sdfPlace`、`sdfStand`、`sdfList`、`sdfSaid` 等 | storage | 合计约 1 MB |

（`indirect.js:24-27`；`ai-kit/data/TEXTURES.md`；`ai-kit/04_LIGHTING.md` §4.1 的缓冲表数值对得上 `BUFFERS.md`。）

频率：本次录制 0 帧（管线未绑定）。性能：**没有任何运行数据**。推断：在这个以室内小屋为主的世界里，GI 只在世界变化或灯变化后的若干帧里跑（`sdfGiven` 唤醒），平时静止。

---

## 6. “慢变光算到半幅”：gather 通道与带键放大

这是对孤帆最有价值的一块，下面把算法完整写清。

### ① 核心算法与原理

**思路**（`light.js:1177-1182` 的注释）：太阳阴影、灯光、间接光在画面上变得慢，每 2×2 像素方块只问一次；问在“方块里离眼睛最近的那个像素的表面上”；全幅合成时按深度与法线把四个方块的结果加权插值回每个像素。

**写端：`light gathered` 通道**（半幅全屏三角形，4 个颜色附件，无深度；`light.js:54`、0048 `:1462-1541`）

1. 每个半幅像素 `p` 对应全幅深度的 2×2 块；`storedNear_` 用一次 `textureGather(depth)` 取这 4 个深度，挑离眼睛最近的（反向 Z，取最大值）那个像素，解出它的世界坐标、法线、粗糙度（0048 `:1607-1619`）。若这一通道比深度的一半还小（降分辨率模式），先在 2×2 组共 16 个深度里找最近的再取（`:1466-1495`）。整块都是天空就写默认值（`gathered_` 首行）。
2. 在这个表面点上算：
   - 太阳阴影因子（第 1 节）×云影×雾影；
   - 无方向的灯光（第 3 节，只要漫射）；
   - `irradiance`（第 5 节）：间接光 rgb 和天空可见度。
3. 写 4 张半幅缓冲：

| 缓冲 | 格式 | 内容 |
|---|---|---|
| `gatheredRound` | rgba16float | rgb：SDF 间接光；a：天空可见份额（`kept`）。天空像素 `(0,0,0,1)` |
| `gatheredLamps` | rgba16float | rgb：无方向灯光（漫射）；a：太阳阴影因子 |
| `gatheredSent` | rgba16float | rgb：沿镜向送去的高光与间接光；a：其中间接光的比例。**本世界里恒为 0**（世界的 `lit` 不走引擎的高光，链接器把那段裁掉了；`lights` 程序也没绑它） |
| `gatheredBy` | r32uint | 这个方块的“键”：低 16 位是法线的八面体编码（每轴 1 字节，127 分之），高 16 位是视距的半精度浮点（正交相机用 16 位归一化深度）（`squareBy_`，0048 `:1441-1456`） |

所有输出经 `finite_(…, 65504)` 夹到半精度上限。

**读端：`lightsMixed_`**（全幅延迟光照 `lights` 程序里，0022 `:245-288`；源 `light.js:1244-1261`）

对每个全幅像素（已知本像素的视距 `z` 与法线 `n`）：

1. **位置**：把像素中心换算到半幅纹素坐标 `at = (px + 0.5)·0.5`，再按法线朝屏幕右/上的符号偏 ±0.25 个半幅纹素（0022 `:249`）。原因（`light.js:1228` 注释）：方块的光是问在“离眼睛最近的那个像素”上的，那个像素在方块的哪一角取决于表面朝哪边倾；不偏的话，地面上的影子边会整体错开半个像素。结果是偶数像素恰好落在自己方块的中心，奇数像素落在两方块之间。
2. **一次双线性**：用线性采样器在 `at` 处各读一次 `gatheredRound`、`gatheredLamps`（0022 `:221-233`）。这是“四邻键都一致”时的最终结果。
3. **一次 gather 取四邻的键**（仅当 `gpuBenchmark ≤ 2.8`，即较快的设备；0022 `:417` 的 override 在录制里是 0.13）：`textureGather(gatheredBy)` 取到 2×2 四个键，重排成左上、右上、左下、右下（0022 `:259`）。
4. **键权重 `squaresAre_`**（0022 `:191-217`）：
   - 深度：`near = 1 − |d − z|·20 / max(d, z)`，即相对深度差 5% 时权重降到 0；权重 `= 0.0001 + max(near, 0)`；
   - 法线：四个键法线完全相同就跳过；否则解八面体，`cos = max(n·n_i, 0)/|n_i|`，权重再乘 `0.01 + cos⁸`。
5. **判定**：`most` = 四权重最大值。若最小权重 > 一半最大权重，认为四邻同属一个表面，保留第 2 步的结果，结束（**一次 gather + 一次双线性**）。
6. **否则做加权插值，但仍只用两次硬件双线性**（0022 `:262-280`）：
   - `f` = 双线性小数（夹到 0.01–0.99），四个组合权重 `w_i = 键权重_i × 双线性权重_i`；
   - 上行和 `T = w_TL + w_TR`，下行和 `Bt = w_BL + w_BR`；
   - 上行取样点 x = 左上纹素中心 + `w_TR / T`，y 恰在上行纹素中心——硬件在 x 方向的线性插值正好给出 `(w_TL, w_TR)/T` 的权重，y 方向不混；下行同理，x = 左下中心 + `w_BR / Bt`，y 在下行中心；
   - 结果 = 上行读数 × `T/(T+Bt)` + 下行读数 × `Bt/(T+Bt)`。
   - 这样**任意 4 个权重的加权平均只花 2 次过滤采样**，而不是 4 次 `textureLoad` 再手工混合。
7. **四个都对不上**（降分辨率模式下 `most < 0.000102`）：把 `at` 在所属纹素内镜像到另一侧（换一条对角线的四邻），重新 gather 键再做第 6 步（0022 `:263-267`）。
8. 结果放进 private 变量 `gatheredA`（Round）、`gatheredB`（Lamps），供后面被链接器替换掉的引擎函数读取：`sunShade_ = gatheredB.a`、`keptOn_ = gatheredA`、`lampsAt = gatheredB.rgb`（0022 `:289-300`）。

成本（每个全幅像素、每张缓冲）：平坦区域 1 次双线性＋1 次 u32 gather；断边处另加 2 次双线性（第 2 步那次已经付过，没被复用），即最多 3 次双线性＋1 次 gather（降分辨率的退化情况再加 1 次 gather）。两张缓冲合计平坦区 2 次双线性，断边 6 次。慢设备（基准分 > 2.8）只做第 2 步的普通双线性，不 gather 键（`light.js:1248` 的注释说明了这一点：读带宽不够的设备直接用采样器给出的四邻混合）。

### ② 源码

- 写端：`engine/pretty/lib/light/light.js:1177-1218`；0048 `:1441-1541`、`:1598-1619`
- 读端：`light.js:1219-1277`；0022 `:186-300`、`:406-417`
- 通道与纹理声明：`light.js:46`（`size: 0.5, page: true`）、`:54`（`quicker: shortLine`）
- 无灯无 GI 世界的精简版 `gathersOpen` → `gatheredOpen`（rg16float）＋`gatheredNear`（rg16uint）：`light.js:1191-1193,1240-1246`

### ③ 调用链

```
surfaces 通道：G-buffer surfaceA(rgba32uint) + depth
light gathered（半幅）：gathersAt_ → storedNear_(gather 深度，取最近) → gathered_ → 4 张缓冲
scene 通道第一个 draw `lights`（全幅）：litAt_ → lightsBy_ = lightsMixed_ → gatheredA/B
   → 按材质种类构造 Lit → 世界 lit()（其中 sunlight/lamplight/ambient 被链接器换成 *_read_ 版本，读 gatheredA/B）
```

### ④⑤

- 4 张半幅缓冲 640×357：3×rgba16float + r32uint = 每像素 28 B，合计约 6.4 MB 写、全幅合成时读。
- 每帧都跑（230/230）。半幅像素数是全幅的 1/4，贵的阴影圆盘、灯链表遍历、3D 纹理读都只跑 1/4 次。
- 没有计时数据，无法给出节省比例。

---

## 7. 反射

### ① 核心算法与原理

**两张图**（`light.js:1295-1320`）：

- `seenSmall`（rgba16float，画面 1/4 幅，`reflections` 通道，`late: true` 在场景之后画）：rgb = 本帧 `scene` 的颜色（叠上空气/雾，NaN/Inf 归零），a = 沿视线方向的米数；天空写 60000；天空前有雾时写负数（雾的距离）（`seenSmalls`，0070 `:104`）。下一帧的反射读它，所以**颜色晚一帧**（注释：“a mirror reads the frame before's”）。
- `seenSoft`（1/16 幅）：每个 texel 在 `seenSmall` 上取 4 个点，各一次 alpha 的 gather 与一次颜色双线性，等于 16 个 texel 的平均；**只平均“站着东西”的 texel，不混天空**（注释：松树的光混上天空就成了“苍白的松树”）；a = 站着东西的比例（`seenSofts`，0071 `:11`）。

**屏幕空间步进，不追 SDF**：`mirrorMet`（走 `seenSmall` 的深度）与 `mirrorOver`（走**本帧**全幅深度，给在场景之后画的水面用）是同一个模板（`light.js:774-817,1095-1100`）：

1. 只在主相机、透视、反射方向朝前时做；
2. 在屏幕上沿反射线走 `count` 步，步长按平方递增（近处密、远处疏），起点按像素抖动成 16 种（`dots`），先 4 步一组粗查；
3. 利用“1/视距在屏幕上沿直线线性变化”，每步只需一次乘、一次除、一次读；
4. 第一次穿到“图片显示的深度”之后，二分细化 4 次（`mirrorMet`）或 6 次（`mirrorOver`）；
5. 厚度判定：被穿过的东西在视线方向有多厚按它沿路被看到的长度估计，太薄（桨、桅杆尖）的穿过去不算命中；命中点低于反射面平面的不算（`:798-806`）；
6. 命中后按粗糙度取颜色 `seenSoft_`：`wide = min(0.5·log2(粗糙度对应的 texel 跨度), 1)`，`wide < 1` 读清晰的 `seenSmall`，`wide > 0` 读 4 次 `seenSoft`（沿反射线拉开）按比例混（`:1082-1094`）；
7. 屏幕边缘 5% 淡出；
8. 没命中：`mirrorOpen`——粗糙度 < 0.2 且看得见天时用世界真实的 `sky(way)`，越粗越混向 8 角平均天光 `skyOn(way)`；天被遮住的部分用 SDF 的间接光（`mirrorRound_`）（`:1073-1076`）。
9. `mirrorOver` 额外处理：本帧深度里有、上一帧图片里没有的东西（近了超过 15%），且它够“宽”（周围 3 像素内深度相近），就直接读本帧画面补上（`n03`，`:818-828`）。未确定：水面在 `scene` 通道里画，它读的“本帧画面”是哪张拷贝，没查清。

**谁在用**：这个世界的 `lit` 不用引擎镜面；用的是水面（`water/look.js` 的 `waterMirror`）：反射方向用压平过的法线，只在“平静”（波纹量 < 0.1–0.35 平滑过渡）且菲涅尔 > 0.07 时调 `mirrorOver(..., count = 12)`，否则用 `sky(way)`×灯的遮挡＋灯色；天空前的雾另由 `mirrorAir_` 补；太阳高光单独加（`engine/pretty/lib/water/look.js` 中 `waterMirror`）。

所以按粗糙度的选择是：**光滑 → 1/4 幅清晰图；粗糙 → 1/16 幅软图（按 log2 混合）；没命中 → 粗糙度 < 0.2 用真实天空，往上混向 8 角天光；波纹大 → 不步进，只用天空**。全部是屏幕空间，不追 SDF；SDF 只在“天被挡住”时给兜底的环境色。

### ②–⑤

- 资源：`seenSmall` 320×178×8 B ≈ 0.46 MB，`seenSoft` 80×45 ≈ 29 KB；两通道每帧都跑（230/230）。
- 每个水面像素最多 12 步×1 读＋6 次二分＋最多 5 次颜色读。
- 限制：屏幕外、被遮挡、背向相机的东西反射不到（屏幕空间反射的通病）；颜色晚一帧；在平静水面上才用。

---

## 8. 时间复用：哪些量跨帧累积，怎么防拖影

| 量 | 复用方式 | 防拖影/防闪 | 出处 |
|---|---|---|---|
| 太阳级联 | 图保留到相机挪出余量或太阳转过阈值 | 太阳转动时预画新图，按转角比例交叉淡入；相机按 1/16 宽网格对齐、需两次同向才挪 | `light.js:176-206,393-517` |
| 天空遮蔽俯视图 | 只在静止/需要时重画；动体部分单独合并 | 动体顶面每帧并进，静态部分抄缓存 | `stirred.js:9-10`；0049 |
| 灯阴影立方图 | 相机参数不变就不画 | 每帧只推进一盏灯的一面；分辨率滞回；`near/far` 0.5 s 淡入淡出；名单亮度按 `0.75^(Δt/2s)` 保持 | `shadows.js:255-335,514-536` |
| SDF 灯阴影 | 按 tile 唤醒、每帧 texel 预算 | 与立方图份额混合 | `shadows.js:576-595` |
| SDF 间接光 | 世界空间光格保存，按 tile 增量重算 | 每帧向新值走 40%（指数平滑）；变化超过半个 8 位台阶才通知邻居；世界改了、终点失效的射线重走（`sdfStale_`）；新探针一轮只走 1/4 射线 | `indirect.js:1299,1409,1477,1553-1554` |
| 天空光 | 天空不变就不重算 | — | `skies.js` |
| 反射颜色 | 用上一帧的 1/4 幅画面 | 几何用本帧深度判定（`mirrorOver`），本帧新出现的东西读本帧画面补 | `light.js:1298,818-828` |
| 曝光 | GPU 上测光、按时间常数缓动 | — | `tone/tone.js` |

**没有屏幕空间的时间累积**：gather 缓冲每帧重算，不做重投影，没有 TAA；所以也没有屏幕空间拖影问题。所有“慢”都放在世界空间（阴影图、光格、天空表）里，靠“不变就不重算”和指数平滑，而不是屏幕历史。这一点对孤帆（船与海面每帧在动）很重要：可借鉴的是世界空间的按需重算，不是屏幕历史。

---

## 9. 光照与材质之间传什么

**G-buffer `surfaceA`（rgba32uint，全幅）**由 `surfaces` 通道写（0022 `:428` 的 `litAt_` 解码）：

| 字 | 内容 |
|---|---|
| x | 反照率开方 rgb 各 8 位 + 粗糙度 8 位 |
| y | 法线八面体 11+11 位、材质种类 3 位（1 = 直接构造 Lit，2 = 引擎 PBR 打包，0 = 丢弃）、遮蔽 5 位、金属度低位/“隔着空气”标志 |
| z | 细节法线 8+8 位、透光量、颜色指数（颜色可超 1）、金属度高位 |
| w | 自发光 |

位置不存，由深度重建（`storedHeld_`，0048 `:1598-1606`）。

**世界的光照模型** `look.js:11-20`：`struct Lit { color, at, normal, roughness, metalness, emissive }`；`lit(s)` = `color·(1 − 0.7·metal)·(sunlight + lamplight + ambient·室内加权) + sheen + emissive`，再 `fogged`。`sheen` 只给“清漆”（粗糙度恰好 0.2 或金属度 > 0.4）：Schlick 式菲涅尔×(灯 + 太阳 glint + 0.48×总光)，上限 1.4。

**引擎 ↔ 世界的约定**：世界调用 `sunlight/lamplight/ambient/lampsAt/glint/sunDirection/fogged`；在 `lights` 程序里，链接器把这些名字替换成读 gather 缓冲的版本（函数名带 `_read_` 后缀，0022 `:36-40,123-157,313-326`）。也就是说**材质代码完全不知道阴影和 GI 是在半幅算的**——光照提供“这一点的太阳份额、漫射灯光、环境光”，材质只管怎么组合。链接器按“哪些名字被世界用到”裁剪（`*_asked`/`*_said` 常量），世界没问高光，gather 就不算高光、不写 `gatheredSent`。

---

## 10. 对孤帆的适用性（⑥）

先列孤帆的现状（`release/next`，`src`）：

| 方面 | 孤帆现状 | 出处 |
|---|---|---|
| 主光 | 太阳/月亮（取高者），闪电是全局闪光（`Storm.light`），无局部灯网格 | `src/render/passes/vessels.js:223,279`；`src/render/frame.js:48` |
| 船影 | 每帧一张 512² 正交深度图（深度纹理数组层 0），罩住船长 ×1.2，`polygonOffset(1.5, 2)` | `src/render/passes/vessels.js:222-242`；`src/render/static-targets.js:284,304-317` |
| 港口日影 | 第二层 512²；**已经按需缓存**：只有光向变化（点积 < 1−2e-7）、货物数变化、世界原点变化、拟合半径变大或中心移出余量时才重画，拟合半径留 5% 余量 | `src/render/passes/vessels.js:275-330` |
| 松岛树影 | 192² 烘焙图，太阳转过约“远端 1 m”（点积 < 0.999994）才重画 | `src/render/passes/atmosphere.js:140-147` |
| 船灯 | 单个 `uLanternPos/uLanternCol` uniform | `src/shaders/vessels.js:470`；`src/shaders/ocean.js:688` |
| 营地、港口灯 | Three.js `PointLight`（前向） | `src/render/scene/camp.js:47`；`src/render/scene/harbour-cargo.js:70` |
| 倒影 | 把场景对水面镜像再画一遍到 `mirrorScale` 的目标（高档 0.5、最长边 ≤ 768），先画陆地深度；海面模糊达一整级 mip 时改画半幅目标 | `src/render/frame.js:85-102`；`src/render/mirror-target.js`；`src/render/targets.js:8-12,203-224` |
| 天空反射探针 | 512×128 一张，最多 12 Hz 更新，且太阳/云量/位置变化超过阈值才更新 | `src/render/passes/atmosphere.js:70-85`；`src/render/static-targets.js:279` |
| 海雾 | 低分辨率（高档 0.26 倍、最长边 ≤ 320）＋全幅**深度加权放大**（`FS_MIST_UP`：4 个低幅纹素，每个读一次全幅深度、一次雾，深度差指数权重，全不匹配时取深度最近的并修正光学厚度） | `src/render/passes/atmosphere.js:130-180`；`src/shaders/composite.js:345-367`；`src/render/targets.js:233` |

### 10.1 太阳级联阴影：没必要照搬；船影“已有”，港口日影“已有”

- 孤帆的阴影只覆盖船和近港两小块（各 512²），远处陆地与岛屿没有太阳投影阴影。Spawn 的 4 级级联是为了“可走动的大片陆地上每处都有阴影”，孤帆的画面主体是海和天，远岛的自投影在 1.5 px 一条的远海尺度上看不出来。**没必要做级联**。
- **船影**每帧在变（船在摇、在走），不能缓存，与 Spawn 的 `sunMoving`（动体单独一套、每帧画）是同一种处理，**已有**。可借的是滤波：Spawn 用一次 gather 估遮挡距离再定圆盘半径，做出近硬远软的接触阴影，船帆投在甲板上的影子会更真实。画质收益中等，成本是一次 gather＋8 次比较采样，只在船附近的像素上。排在 WebGPU 切换之后、确认船影边缘确实是观感短板再做。
- **港口日影的按需缓存已经实现**（任务说明里“港口日影按需缓存”这一项，在孤帆代码里已经存在）。和 Spawn 的差别：孤帆的光向阈值是固定的点积 1−2e-7（约 0.036°），Spawn 的阈值是“影子在图深度内偏 2 个 texel”，并且太阳在转时预画下一张、按转角交叉淡入，不会每过一个阈值就硬切。未量：孤帆在正常时间流速下 `worksShadow` 实际多久重画一次。如果量出来几乎每帧都在重画（太阳转得快），可以把阈值改成按 texel 算（`texel / 投射距离`），这是改一行的事；交叉淡入要两张图和一次额外读，收益只在“影子边缘一跳一跳”可见时才值得。

### 10.2 局部灯：现在没必要；港口夜景成规模后再做简单版

- 孤帆的局部光源少：船灯 1 盏、航行灯（画成光点）、灯塔光束（体积效果）、营火 1 处、港口灯笼若干。Spawn 的 7 环网格＋链表＋32768 盏上限是为成百上千盏灯设计的，**没必要**。
- 自研 WebGPU 管线需要统一处理港口夜景灯时，最简单可用的做法：每帧 CPU 按到相机距离挑最近的 ≤ 16 盏写进一个 uniform 数组，片元里直接循环（孤帆的像素着色瓶颈在海面，港口像素占比小）。灯多到 50 盏以上再考虑 Spawn 那种“CPU 建格、GPU 查链表”——它比 GPU 分簇简单，没有每帧的 compute。
- 灯阴影：**没必要**。船灯照到的甲板和营火周围的影子，在孤帆的镜头距离下收益很小，而 Spawn 为此付出的是立方图图集、调度、两种阴影的淡入淡出。可借鉴的只有一条规则：“每帧只改一盏灯的一面、分辨率带滞回”，以后真要做灯阴影时用它避免帧时间尖峰。
- 一个可借的小细节：Spawn 的灯衰减 `window² / (d² + 常数)` 在 range 处平滑归零，便于剔除；孤帆的 Three PointLight 用的是 `distance=9/11, decay=2`，迁出 Three 时可以统一成这种形式。

### 10.3 SDF 全局光照：没必要

- **画质收益**：孤帆白天的环境光主体是天空（海面上几乎没有遮挡），一次弹射的颜色反弹只在封闭或半封闭空间里明显：船舱内部、港口屋檐下、营地树下、夜里营火照亮周围。这些场景在孤帆画面里占比小、停留时间短。
- **成本**：Spawn 的方案要 CPU Worker 从三角形建 4 级稀疏 SDF（孤帆没有任何 SDF 基础设施）、GPU 上画表面颜色、8 个 compute 通道、约 25 MB 显存（`sdfShine` 16 MiB 是大头），以及一整套防漏光规则。**本次抓取里它连一帧都没跑，没有任何性能证据**。核显上 16 MiB 的 3D 纹理和 3D 采样是明确风险。
- **工程与维护**：数千行，且依赖 ECS 唤醒、内核调度；孤帆的陆地/港口还在迁移中。
- 结论：**没必要**。如果营地/港口确实出现“屋檐下、树下太亮”的问题，先考虑两种便宜得多的办法：
  1. Spawn 第 2 节的**俯视天空份额图**：在跟随点上方画一张 256² 的俯视深度图（只画港口建筑与树），预处理成“均值、均方”两通道，着色时 `open = 方差/(方差 + 下沉²)`。一张图、一次读，静态时不重画。适合港口屋檐、营地树冠，对海面没有影响。这是 Spawn 光照里对孤帆最实用的“GI 替代品”，但要先有问题再做。
  2. 营火、船灯各加一盏大半径、低强度、无阴影的“补光”点光源模拟反弹。

### 10.4 倒影：“已有但可能偏贵”，先量再定

- Spawn 的水面反射是**屏幕空间步进**（本帧深度＋上一帧 1/4 幅颜色），只在平静水面上做，其余用天空。它对 Spawn 的小湖合适。
- 孤帆的倒影是**完整的平面镜像重绘**（6–13% 帧时间）。换成屏幕空间，在孤帆的镜头下会丢东西：
  - 第三人称跟船时，桅杆和帆顶常在画面上沿之外，屏幕空间反射拿不到；
  - 平面镜像会显示物体朝下的面（船体外飘的下缘、帆的下沿、码头的底面），屏幕空间只能反射相机看得到的面；
  - 远处的岛和港口（底部在画面里、反射紧贴其下）屏幕空间可以做得很好。
- 所以可能的省法是**混合**：近处的船（以及也许近港）继续平面镜像、并缩小镜像目标或只画它们；远岛、远港改屏幕空间步进（读孤帆已有的“着色图”——`frame.js` 注释说它在 alpha 里存了到眼睛的距离，正是 Spawn `seenSmall` 那种“颜色＋米数”的图）。
- **先量**：`docs/performance.md:61` 已有 `no <程序>@mirror` 开关，可以分出倒影里陆地、港口、船、冰、云幕各占多少。只有当“远陆地＋港口”占倒影成本的大头时，混合方案才有意义。估计收益：倒影 6–13% 里能省掉陆地那部分（未量）；成本：步进着色器约 150 行、边缘与“晚一帧”的问题、需要按“看起来一样好”验收。暴雨/大浪时已经走半幅且模糊，屏幕空间方案在那里收益更小。

### 10.5 带键放大：最值得做，用在三处

Spawn 带键放大的要点不是“加权”（孤帆的海雾放大已经按深度加权），而是**两条省采样的技巧**：

1. 半幅端把“键”（深度＋法线）和结果一起存好，全幅端**一次 `textureGather` 取 4 个键**，而不是 4 次去读全幅深度；
2. 四个键一致时**一次双线性就结束**；不一致时把键权重折进取样坐标，**两次双线性完成任意四权重的加权平均**，而不是 4 次点采样再手工混合。

用在孤帆的三处：

**(a) 天空与云半幅**（天空占 12%）——**缺失且值得补**。
- 天空颜色只是视线方向的函数，在几何后面也有定义。所以半幅天空不需要深度/法线键，只需要一个“这个半幅纹素算过没有”的键：半幅通道对“四个全幅像素里至少有一个是天空”的纹素按纹素中心方向算天空（保留孤帆现在“深度挡住的不算”的省法），其余写“未算”。全幅合成只在天空像素上跑，权重 = 是否算过。
- 必须留在全幅的：日盘、月盘、星星、流星、闪电本体（锐利的高频项）。所以天空着色器要拆成“慢项”（大气散射、云）与“锐项”两段。
- 估计收益：渲染线程估过整帧约 ×0.92（[lonelysail-roadmap.md](lonelysail-roadmap.md) 第 6 节，估计值，未实测）。
- 风险：云的细丝在半幅下会软一点；4×MSAA 下天空合成要在多采样目标里按样本做深度测试（全屏三角形配深度测试即可，现在的天空本来就这样画）。

**(b) 海雾放大**——**已有但较差（较贵）**。
- 现在 `FS_MIST_UP` 每个全幅像素做 4 次全幅深度读＋4 次雾读（8 次取样），且雾图只有 0.26 倍，在 2K 下一个雾纹素盖约 15 个像素。
- 改法：雾通道多输出一张低幅的视距（r16float），全幅端一次 gather 取 4 个视距、按 Spawn 的两次双线性合成，取样从 8 次降到 1 次 gather＋1–2 次双线性（加上本像素自己的深度读）。保留孤帆现有的“全不匹配时按光学厚度修正”的兜底（那是 Spawn 没有、对细缆绳有效的处理）。
- 收益：只在有雾时有，量级小（未量）；成本小，半天。可作为带键放大代码的第一个落地点，因为它画面风险最低。

**(c) 海面慢变项半幅**——**缺失且值得补，但依赖海面延迟着色**。
- 前提是 [lonelysail-roadmap.md](lonelysail-roadmap.md) 里规划的“海面延迟着色”（几何通道只写 `vXZ` 与梯度）先落地。之后把海面里随屏幕缓慢变化的项（大气透视、云影、船影/港口影的阴影因子、天光与灯光到达量、近岸折射场权重）在半幅上算一次，写成 2 张 rgba16float，键 = 视距＋“静水平面法线”（不用波浪法线——波浪法线高频，会让键处处不一致而退化成全部断边）。高光、法线、菲涅尔、折射留在全幅。
- 收益取决于能挪走多少块（海面 45 块里慢变的部分），未量；成本中等，要逐块分辨“慢/快”。

### 10.6 半幅 gather 的“问在最近像素上”与核显

两条对核显有用的规则，不依赖上面任何一项：

- 半幅结果问在 2×2 里离眼睛最近的像素上，并在合成时按法线朝向偏 ±¼ 纹素取样，避免阴影边在地面上整体偏半像素（`light.js:1228`）。孤帆以后做任何半幅光照项都应照此写。
- Spawn 按设备基准分分档：慢设备（基准分 > 2.8）不做键权重、只做普通双线性，也不画太阳级联而用俯视图顶替。孤帆的自动画质也可以给带键放大一个“低档只做双线性”的开关，省掉 gather 与分支。

---

## 11. 原创伪代码与 WGSL 草稿（⑦）

以下都是为孤帆写的原创草稿，未编译、未运行。

### 11.1 带键放大（通用版，深度＋法线键）

半幅端每个纹素写：结果 `slowColor`（rgba16float）和键 `slowKey`（r32uint：高 16 位为视距的 f16，低 16 位为八面体法线 8+8 位）。

```wgsl
// ---- 半幅端：打包键 ----
fn octEncode8(n: vec3f) -> u32 {
  let s = abs(n.x) + abs(n.y) + abs(n.z);
  var o = n.xz / max(s, 1e-6);                 // 以 y 为“上”，水平面法线落在中心附近
  if (n.y < 0.0) {
    o = (vec2f(1.0) - abs(o.yx)) * sign(o + vec2f(1e-9));  // 下半球折回
  }
  let q = vec2u(clamp(o * 127.5 + 127.5, vec2f(0.0), vec2f(255.0)));
  return q.x | (q.y << 8u);
}
fn packKey(viewZ: f32, n: vec3f) -> u32 {
  return (pack2x16float(vec2f(viewZ, 0.0)) << 16u) | octEncode8(n);
}

// ---- 全幅端 ----
struct UpParams {
  lowSize: vec2f,        // 半幅尺寸（纹素）
  invLowSize: vec2f,
  depthTolerance: f32,   // 相对视距差到这个值时权重为 0，例如 0.05
  agree: f32,            // 最小/最大权重高于它就只做一次双线性，例如 0.5
  normalSharp: f32,      // 法线权重指数，例如 8.0；0 表示不用法线
  biasByNormal: f32,     // 1：按法线朝向偏 ±0.25 纹素；0：不偏
}
@group(0) @binding(0) var slowColor: texture_2d<f32>;
@group(0) @binding(1) var slowKey: texture_2d<u32>;
@group(0) @binding(2) var linearClamp: sampler;
@group(0) @binding(3) var pointClamp: sampler;           // 非过滤采样器，配 u32 gather
@group(0) @binding(4) var<uniform> up: UpParams;

fn octDecode8(k: u32) -> vec3f {
  var o = vec2f(f32(k & 255u), f32((k >> 8u) & 255u)) / 127.5 - 1.0;
  var y = 1.0 - abs(o.x) - abs(o.y);
  if (y < 0.0) { o = (vec2f(1.0) - abs(o.yx)) * sign(o + vec2f(1e-9));  // 下半球折回 }
  return normalize(vec3f(o.x, y, o.y));
}

fn keyWeight(k: u32, viewZ: f32, n: vec3f) -> f32 {
  let z = unpack2x16float(k >> 16u).x;
  let rel = abs(z - viewZ) / max(min(z, viewZ), 1e-3);
  var w = max(1.0 - rel / up.depthTolerance, 0.0) + 1e-4;
  if (up.normalSharp > 0.0) {
    w *= 0.02 + pow(max(dot(octDecode8(k), n), 0.0), up.normalSharp);
  }
  return w;
}

// 返回放大后的慢变量；camRight/camUp 用于按法线偏移
fn keyedUpsample(fullPx: vec2u, viewZ: f32, n: vec3f, camRight: vec3f, camUp: vec3f) -> vec4f {
  // 全幅像素中心在半幅纹素坐标中的位置（纹素中心在 k + 0.5）
  var p = (vec2f(fullPx) + 0.5) * 0.5;
  if (up.biasByNormal > 0.0) {
    // 半幅值问在 2x2 中最近的像素上；表面向哪边倾，那个像素就偏向哪边
    p += select(vec2f(-0.25), vec2f(0.25), vec2f(dot(n, camRight), -dot(n, camUp)) >= vec2f(0.0));
  }
  p = clamp(p, vec2f(0.5), up.lowSize - 0.5);
  let t = p - 0.5;
  let cell = floor(t);                       // 左上纹素的整数坐标
  let f = t - cell;

  // 一次 gather：四个纹素共享的角
  let g = textureGather(0, slowKey, pointClamp, (cell + 1.0) * up.invLowSize);
  // gather 分量顺序：x=(0,1) y=(1,1) z=(1,0) w=(0,0)；重排为 00,10,01,11
  let k = vec4u(g.w, g.z, g.x, g.y);
  let kw = vec4f(keyWeight(k.x, viewZ, n), keyWeight(k.y, viewZ, n),
                 keyWeight(k.z, viewZ, n), keyWeight(k.w, viewZ, n));
  let hi = max(max(kw.x, kw.y), max(kw.z, kw.w));
  let lo = min(min(kw.x, kw.y), min(kw.z, kw.w));

  // 情况一：同一表面，一次双线性
  if (lo > up.agree * hi) {
    return textureSampleLevel(slowColor, linearClamp, p * up.invLowSize, 0.0);
  }

  // 情况二：把键权重折进取样坐标，两次双线性
  let fx = clamp(f.x, 0.001, 0.999);
  let fy = clamp(f.y, 0.001, 0.999);
  let w = kw * vec4f((1.0 - fx) * (1.0 - fy), fx * (1.0 - fy), (1.0 - fx) * fy, fx * fy);
  let top = w.x + w.y;
  let bottom = w.z + w.w;
  let total = top + bottom;
  if (hi < 2e-4) {
    // 情况三：四个都不是这个表面（细物件、半幅漏采）。取视距最接近的一个
    let z = vec4f(unpack2x16float(k.x >> 16u).x, unpack2x16float(k.y >> 16u).x,
                  unpack2x16float(k.z >> 16u).x, unpack2x16float(k.w >> 16u).x);
    let d = abs(z - viewZ);
    var best = 0u;
    for (var i = 1u; i < 4u; i++) { if (d[i] < d[best]) { best = i; } }
    let off = vec2i(i32(best & 1u), i32(best >> 1u));
    return textureLoad(slowColor, vec2i(cell) + off, 0);
  }
  let xTop = cell.x + 0.5 + w.y / max(top, 1e-8);
  let xBottom = cell.x + 0.5 + w.w / max(bottom, 1e-8);
  let a = textureSampleLevel(slowColor, linearClamp, vec2f(xTop, cell.y + 0.5) * up.invLowSize, 0.0);
  let b = textureSampleLevel(slowColor, linearClamp, vec2f(xBottom, cell.y + 1.5) * up.invLowSize, 0.0);
  return mix(a, b, bottom / total);
}
```

要点：
- 情况二里 y 坐标恰好落在行中心，硬件只在 x 方向插值，所以两次读正好得到 `(w00·c00 + w10·c10)/top` 与 `(w01·c01 + w11·c11)/bottom`。
- 情况三的兜底与孤帆现有海雾的兜底同思路；海雾版本还要保留“按光学厚度修正”。
- 多张慢变缓冲共用一套权重时，第二张起每张只多 1 或 2 次双线性。

### 11.2 半幅天空（键 = “算过没有”）

```wgsl
// 半幅天空通道：每个半幅纹素对应全幅 2x2。fullDepth 为全幅深度（反向 Z 时天空为 0）
@fragment fn skyHalf(@builtin(position) pos: vec4f) -> @location(0) vec4f {
  let base = vec2u(pos.xy) * 2u;
  let d = textureGather(fullDepth, pointClamp, (vec2f(base) + 1.0) / fullSize); // 四个全幅深度
  let anySky = any(d == vec4f(SKY_DEPTH));
  if (!anySky) { return vec4f(0.0, 0.0, 0.0, -1.0); }      // a < 0：未算
  let dir = viewRay((vec2f(base) + 1.0) / fullSize);        // 纹素中心方向；在几何后面也有定义
  return vec4f(skySlow(dir), 1.0);                          // 只含大气散射与云，不含日月星与闪电
}

// 全幅天空合成（只在天空像素上运行：深度测试 equal 远平面，或 stencil）
fn skyUpsample(fullPx: vec2u) -> vec3f {
  let p = clamp((vec2f(fullPx) + 0.5) * 0.5, vec2f(0.5), halfSize - 0.5);
  let t = p - 0.5; let cell = floor(t); let f = t - cell;
  let a = textureGather(3, skyHalfTex, pointClamp, (cell + 1.0) / halfSize);   // 四个 alpha
  let ok = select(vec4f(0.0), vec4f(1.0), vec4f(a.w, a.z, a.x, a.y) >= vec4f(0.0)); // 00,10,01,11
  if (all(ok == vec4f(1.0))) {
    return textureSampleLevel(skyHalfTex, linearClamp, p / halfSize, 0.0).rgb;
  }
  // 与 11.1 情况二相同，kw = ok + 1e-4
  // ……
}
// 最后在全幅上加：skySharp(dir)（日盘、月盘、星、流星、闪电）
```

天空的“锐项”在全幅单独加，保证日月星的锐度不变。

### 11.3 港口日影阈值按 texel 算（若量出重画过频）

```js
// 孤帆 drawWorksShadow 里，替换固定的 1-2e-7：
// 影子在投射距离 range 处偏移不到 0.5 个 texel 就不重画
const texel = 2 * worksFit.radius / shadowSize;
const maxTurn = 0.5 * texel / Math.max(range, 1);      // 弧度
const sameLight = dot3(lightDir, worksFit.light) > Math.cos(maxTurn);
```

只在测出 `worksShadow` 每帧都在画时才改。

### 11.4 俯视天空份额（仅在港口/营地出现“遮蔽下太亮”时）

```
每当跟随点移出余量（例如 0.125 × 图宽）或港口几何变化：
  俯视正交相机，宽 96 m、256²，深度范围从跟随点上方 64 m 到下方 4 m，只画建筑与树
  预处理一遍：每个 texel 取周围 6×6 个深度 → 写 (均值高度, 均方高度)
着色（港口与营地材质的环境光里）：
  h = 该点高度；m, m2 = 读预处理图
  under = max(m - h, 0); spread = max(m2 - m*m, 0) + ε
  skyOpen = spread / (spread + under²)
  ambient *= mix(1, skyOpen, 图边淡出)
```

---

## 12. 实施成本与验证方法（⑧）

| 项 | 对孤帆 | 成本 | 收益 | 时机 | 验证 |
|---|---|---|---|---|---|
| 海雾放大改成“低幅视距键＋一次 gather＋两次双线性” | 已有但较贵 | 半天；雾通道多一个 r16float 输出 | 小（只在有雾时），未量；作为带键放大代码的第一个落地点 | WebGPU 切换后 | `tools/webgpu/ab.cjs` 逐值对照＋交替计时；重点看帆索、桅杆在雾前的轮廓（孤帆的兜底分支要保留） |
| 天空与云半幅＋带键合成 | 缺失且值得补 | 2–4 天：拆天空着色器为慢/锐两段、半幅通道、合成 | 整帧约 ×0.92（估计） | 切换后、海面延迟着色之前或并行 | `ab.cjs` 计时；画面按“看起来一样好”：日盘与星的锐度、云边、岛屿与桅杆轮廓处无光晕；核显档单独量 |
| 海面慢变项半幅 | 缺失且值得补 | 中等，依赖海面延迟着色 | 取决于能挪走的块数，未量 | 海面延迟着色之后 | `ab.cjs`；浪峰轮廓、船体水线、近岸；用 `--gpu-passes` 看海面行 |
| 倒影混合（近处平面镜像＋远处屏幕空间） | 已有，可能偏贵 | 先量半天；实现 3–5 天 | 倒影 6–13% 中陆地那部分（未量） | 量完再定 | 先跑 `docs/performance.md:61` 的 `no <程序>@mirror` 分项；实现后在平静、浓雾、暴雨、夜航四种天气对照；检查画面上沿外的桅杆倒影是否仍在 |
| 港口日影阈值按 texel | 已有 | 1 小时 | 只在重画过频时有 | 随时 | 给 `worksShadow` 计次，看正常时间流速下每分钟重画几次 |
| 船影 gather 估遮挡距离的软影 | 已有，可提升画质 | 1–2 天 | 画质（帆影近硬远软），性能略负 | 切换后，低优先 | 甲板特写对照；船影通道计时 |
| 局部灯统一（≤16 盏 uniform 循环） | 迁出 Three 时需要 | 1–2 天 | 架构统一，性能中性 | 港口与营地迁到自研管线时 | 港口夜景、营地截图对照 |
| 俯视天空份额 | 视问题而定 | 2 天 | 画质（屋檐、树下） | 出现问题再做 | 港口白天/黄昏截图对照 |
| 级联阴影、灯阴影图集、SDF 与 SDF GI | 没必要 | — | — | 不做 | — |

所有算法改动都排在 WebGPU 切换之后（迁移期间只迁 API、不改画面），并逐项用 `ab.cjs` 验收。

---

## 已读文件

- 本次研究的任务说明（全文）；[lonelysail-roadmap.md](lonelysail-roadmap.md) 第 6 节（第一轮提取结论）（全文）
- `ai-kit/04_LIGHTING.md`（全文，作为定位用初稿）
- `ai-kit/data/FRAME.md`（全文）；`ai-kit/data/PIPELINES.md`（光照相关行）；`ai-kit/data/TEXTURES.md`（全文）；`ai-kit/data/SHADERS.md`（表头与 0048、0077 行）；`ai-kit/data/device.json`（adapter）
- `engine/pretty/lib/light/light.js`：`:1-640`（常量、纹理、通道、太阳读取、级联相机全部逻辑）、`:774-836`（反射步进模板、`n03`、`nrT`、`Exn`）、`:1060-1135`（镜面接口）、`:1175-1262`（gather 写端与读端）、`:1295-1322`（`seenSmalls`/`seenSofts`）；其余部分按 `grep` 定位
- `engine/pretty/lib/light/now.js`（前 30 行）、`skies.js`（全文）、`ways.js`、`flats.js`、`glowsize.js`、`stirred.js`（前 12 行）、`marched.js`（前 12 行）、`oklab.mjs`（未细读，沿用初稿结论）
- `engine/pretty/lib/light/lamps.js`：`:1-60`、`:140-232`、`:655-700`
- `engine/pretty/lib/light/shadows.js`：`:1-40`、`:230-360`、`:500-599`
- `engine/pretty/lib/light/indirect.js`：`:1-80`、全部注释行（`grep '^ *//'`，`:1153-1689`）
- `engine/pretty/lib/sdf/levels.js`、`marched.js`、`ground.js`（全文）；`sdf.js`：`:1-135`、`:2615-2760`、注释行；`make.js`：开头约 3 KB、结尾消息处理；`paint.js`（`:1-14`、`:107-144`）
- `engine/pretty/lib/ray/` 7 个文件（全文）
- `engine/pretty/lib/look.js`：`:8-22`
- `engine/pretty/lib/water/look.js`：`waterMirror` 段落
- `engine/pretty/kernel/draws.js`：`:8120-8140`、`:9355-9380`、`:10780-10795`（相机参数比对、`frames` 字段）
- 最终 WGSL（`ai-kit/data/shaders-fmt/`）：0022 `:186-300`、`:403-417` 及函数表；0048 函数表、`:80-172`、`:455-486`、`:660-753`、`:941-1040`、`:1297-1336`、`:1441-1620`；0045–0047、0049、0059、0066–0071、0073、0074、0101、0115 的函数表与入口行
- 孤帆：`src/render/frame.js:35-165`；`src/render/passes/vessels.js:1-33,217-330`；`src/render/mirror-target.js`；`src/render/targets.js:8-12,195-235`；`src/render/static-targets.js:279-355`（grep）；`src/render/passes/atmosphere.js:70-180`；`src/shaders/composite.js:345-367`（`FS_MIST_UP`）；`src/render/scene/camp.js`、`harbour-cargo.js`（grep PointLight）；`docs/performance.md`（grep 倒影、阴影相关行）

## 未确认

1. `sunDepth` 图集 4096×1024 只放得下 4 个 1024² 槽，交叉淡入用的第 5 个级联相机画在哪里、图集何时扩张，没查清（内核按相机行分配 viewport）。
2. 级联相机描述里的 `frames = 4` 在内核里只看到被用于诊断提示（`draws.js:10788`），是否让内核把一张图分 4 帧画完，未确定。
3. `a pass's lay` 铺回哪些矩形、何时铺，未确定；`lamp shadows` 60 帧运行而物件投射只画了 18 次的原因是推断（多数运行只是铺回）。
4. 运行时级宽 `sides[]` 的实际数值（`ringNow` 行 35）录制里没有 uniform 内容，未确定。
5. 8 个 SDF 间接光通道、`lamp shadows marched`、`sun shadows of what moves` 在录制里都没跑，它们的实际耗时、显存占用的稳定值、以及本世界里 GI 的实际贡献都没有数据；`sdfShine` 为零是推断。
6. `mirrorOver` 的 `n03` 分支在 `scene` 通道内读“本帧画面”，读的是哪张纹理（拷贝或上一段的输出），未确定。
7. `quicker: shortLine` 让 `light gathered` 怎样变快（内核行为），未确定。
8. `gpu.benchmark` 的单位与 2.8 门槛的由来未确定（录制里 0.13，越小越快是由 `affords()` 的方向推断的）。
9. 孤帆侧：港口日影在正常时间流速下的实际重画频率、倒影成本里陆地/港口/船的分项、海雾放大的耗时，都未量。
10. `make.js` 的完整砖块构建流程（三角形到距离的求解之外的部分：符号判定、方向量化、区的调度）没有逐行读，只确认了“Worker、按区按级、增量消息”的结构。
