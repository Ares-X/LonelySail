# Spawn 引擎研究：GPU-driven 渲染与虚拟化几何

这一页讲 Spawn 自研 WebGPU 引擎怎样让 GPU 自己决定画什么：散布几何的几何簇（cluster）烘焙与压缩、按屏幕误差选簇的 LOD、视锥与像素剔除、用上一帧 1/8 分辨率深度做的遮挡（“面纱”）、可见单元的计数与压缩、间接绘制参数、只在变化时重切的增量路径、Render Bundle 的录制与失效、植被与地面覆盖物的像素预算、几何缓存的分配与流式加载、阴影用几何的选择，以及内核里给世界物件用的另一条剔除通路“the cut”。资料来自 2026-12-09 对一个真实 Spawn 世界的抓取（`spawn-engine-kit`：压缩发布的 JS 经格式化、浏览器实际执行的 WGSL、230 帧命令轨迹）。文中路径都相对 `spawn-engine-kit/`；“推断：”表示由数据或旁证推出、未在源码逐行确认；“未确定：”表示没查清。最后三部分评估对《孤帆》的适用性，给出一个适合孤帆规模的最小 GPU 剔除 + 间接绘制方案。

不贴 Spawn 原文代码。伪代码均为本文原创。

---

## 0. 结论速览

1. **Spawn 有两条互不相干的 GPU 剔除通路。** 世界物件（房子、码头、门窗、人物）走内核的 “the cut”：每个物件一行 3×4 矩阵，按种类 × 视图 × 细节级分成列表，GPU 写出“绘制记录”和 `drawIndexedIndirect` 参数（`engine/pretty/kernel/draws.js:4988–5040`，`ai-kit/data/shaders-fmt/0002_the_plain_cut.wgsl`、`0006_the_cut.wgsl`）。散布几何（树、灌木、草、石头）走 `lib/geometry`：形态先在工作线程里烘焙成几何簇 DAG，GPU 每次裁切按屏幕误差选簇，把簇切成 16 或 4 个三角形一组的“单元”写进 7 个列表（`engine/pretty/lib/geometry/cut.js:155–183`）。整帧几何只有约 10 个间接绘制（`ai-kit/data/FRAME.md:25–26`）。
2. **几何簇是真正的 Nanite 式 DAG，但带逐三角形形变。** 每簇至多 64 个三角形，8 簇（奇数层 4 簇）一组合并、锁住组边界顶点后用二次误差简化，产出上一层的簇和组误差（`bake.js:385–395`、`:649–671`、`:1045–1088`）。每个三角形记下它在上一层对应的三角形号（或“消失”），簇在过渡区最后五分之一里按 0–255 的“去向”把角点插向上一层三角形，颜色同步插值，所以换层不跳（`text.js:115–125`、`cut.js:165–166`）。每三角形 64 字节，坐标是包围立方里的 16 位量化（`bake.js:1143–1182`）。
3. **遮挡剔除很保守，且只在“值得”时开。** 用上一帧深度每 8×8 像素取一个样（每次裁切换一个偏移，8 次覆盖全块）得到 `geometryHides`（r32float，1/8 分辨率）；一个包围球连续 8 次裁切都判定在全部样点之后才真正丢掉；只在视图里有八分之一以上的 site 被遮时才启用；丢掉的 site 记入一张表，镜头静止时逐帧“再看一眼”（`cut.js:50–66`、`:116–130`、`:233`、`work.js:1710–1724`）。另有“被遮多少”的 16 点采样：后排的树按露出比例放大三角形粒度（`cut.js:131–147`）。
4. **预算是 GPU 内闭环的。** `geometryEnds` 单线程统计本次要画的三角形数，把下一次裁切的粒度乘数（crowd）缓动到让三角形数落在“0.4 × 细节² × 像素数”的 40%–90% 区间；地面覆盖物按层做公平分配。整个过程不回读 CPU（`cut.js:202–237`，注释明说回读一个字在手机上就是一帧等待）。
5. **只在变化时重切。** 散布几何的裁切在 230 帧里只跑了 161 帧，`geometry hiding` 也恰好 161 帧；其余帧直接复用上一次的单元列表和计数，Render Bundle 原样回放（`ai-kit/data/FRAME.md:19–22`、`:32`、`:123`、`:140`）。阴影列表更少：太阳阴影 230 帧只画了 4 帧（`FRAME.md:28`）。

对孤帆：孤帆 2K 帧卡在像素着色，CPU 底只有 0.87 ms / 13.3 ms，GPU 剔除与间接绘制在高档的收益是个位数百分比。值得做的是三件小事，且都排在 WebGPU 切换之后：**先把每物体数据放进持久存储缓冲、按网格种类实例化**（这是 Render Bundle 和 GPU 剔除的共同前提）；**再给港口物件、岛岸景物、野生动物做一遍计算着色器剔除 + 每种类一个原子计数的间接绘制**（第 7 节）；**植被侧借鉴 Spawn 的像素预算闭环和草叶“至少一像素宽、按比例随机丢弃”的做法**。完整的 meshlet DAG、可见性缓冲和排序路径对孤帆过度。

---

## 1. 总体数据流

### 1.1 两条通路

| | 世界物件：内核 “the cut” | 散布几何：`lib/geometry` |
|---|---|---|
| 输入 | 每个 thing 一行 `Row`（3×4 矩阵 + ECS 句柄 + 所在空间），在 `the frame` 缓冲 | 每个 site 32 字节 `GeometrySite`，按 64 个一页，在 `geometrySites` |
| 几何 | `the meshes`（1 MB，INDEX\|STORAGE）里的凸多边形“块”，共享一张三角化索引表 | `geometryGeo` 里的烘焙结果：头、簇、组、每三角形 4 个 vec4u |
| 剔除粒度 | 每物件（再按块） | 每 site，再每簇 |
| LOD | 每种类至多 8 级，按像素宽查阈值表 | 簇 DAG，按组误差的屏幕投影 |
| 输出 | 每 (种类, 视图, 级) 一段绘制记录 + 5 个间接参数 | 7 个单元列表 + `geometryDrawn` 计数 |
| 排序 | 需要时按距离排（透明、单体） | 不排 |
| 遮挡 | 增量路径里的 Hi-Z 金字塔钩子 `hides_` | 1/8 分辨率“面纱” + “被遮多少” |
| 证据 | `draws.js:4988–5040`、`:11140–11233`；`0002`、`0006`、`0008`、`0104` | `cut.js`、`text.js`、`now.js`、`held.js`；`0085`、`0086`、`0102` |

两条通路共用的东西：内核把它们的计算派发都塞进同一个计算通道（录制里标签为 `culling (Spawn)`，所以 `geometryCut` 有时出现在 `culling (Spawn)` 或 `particles step` 通道名下，`FRAME.md:123`、`:134`）；绘制都是间接绘制，参数缓冲都是 `the cut's lists`（`draws.js:8355–8364`），都进 Render Bundle。

### 1.2 一帧里的位置（典型帧，`FRAME.md:93–107`）

```
copyBufferToBuffer                         上一帧列表头回读备份
compute culling: the cut: plain (40)        世界物件全量裁切第一步
clearBuffer
compute culling: … geometryCut (463) / geometryCutBare (64) / geometryEnds (1) …
                 the cut: offsets (2,79) / plain (4) / sorts (1) / offsets (2,79)
copyBufferToBuffer ×26                      推断：把 geometryDrawn 等计数搬进间接参数槽
compute culling: the cut: offsets (1)       迟到的 thing
render geometry  → geometryIds + depth      bundle：3 个 drawIndirect
render surfaces  → surfaceA + depth         bundle：7 个 drawIndirect
… light gathered / scene ×2 …
render geometry hiding → geometryHides      1/8 分辨率深度样
```

每帧上传只有三个小 uniform（`geometryView` 624 B、`geometryBeat` 16 B、`geometryPast` 64 B）、`the cut's lists` 头 28 B、`the programs' blocks` 130048 B（`FRAME.md:107`）。

---

## 2. 散布：层、环、瓦片、页与流式加载

### ① 原理

世界作者在 `scatter.js` 里写若干“层”，每层给一组网格、间距 `spacing` 和一个 `where(x, y, z)` 函数，返回该点放什么、多大、色相偏移和密度（示例世界：森林 6.4 m、灌木 2.1 m、草甸 0.62 m，`engine/pretty/lib/geometry/scatter.js:61–66`；层字段见 `layers.js:28`）。

引擎按**同心环 clipmap** 散布：每层有 `RINGS = 6` 个环，环 k 的格距是 `spacing × 2^k`，每环是 8×8 个瓦片（`TILES = N/SIDE = 128/16`），一个瓦片边长 `SIDE = 16` 格（`now.js:2`）。环 k 的一个 site 代表 4^k 个原始位置：它画得宽 `2^k × sqrt(块内填充率)` 倍、高按 0.35 次方加高（只对接近人高的东西），从环半径 0.6 处开始交接：下一环保留的 site 逐渐长到下一环要画的大小，不保留的缩到零（`text.js:22–42` 的 `geometryStood`/`geometryWide`）。于是远处 site 数按环几何级数减少，而屏幕上的覆盖与近处一致。地面覆盖物（草）另用每块一个骰子决定在两环之间“沉下去”的时机，使两环之间的数量平滑过渡（`text.js:29–34`）。

另有 `YONDER = 4` 个环用于“开口另一侧”（门、传送口里看到的另一个空间），site 带 `ASIDE` 标记，裁切时用开口的四个侧面平面（`now.js:2–3`，`text.js:106–110`，`cut.js:152–154`）。

### ② 源码

- 常量：`engine/pretty/lib/geometry/now.js:2–3`（`N=128, SIDE=16, TILES=8, RINGS=6, YONDER=4, PAGE=64, LAYERS=16`，标志位 `KEPT/AWAY/UNDER/THING/WALL`）。
- site 写出：`place.js:490–511`（`tiled`）；尺寸编码 `place.js:479`（`sized`：log2(size)+8 乘 1024，14 位）；朝向 `place.js:480–489`（`standing`：10 位偏航 + 两个 11 位八面体“上”方向）。
- 瓦片环的移动与请求：`work.js:931–951`（`Bnv`：每环中心按 1/4 格滞回跟随眼睛）、`:992–1037`（`Ilz`：每次最多 4 个瓦片、最多 2 个请求在途，最近的瓦片先，先请求视锥内的 `isSeen`）、`:1039–1057`（`iJs` 排程：内环先、再按环由近到远）。
- 工作线程：`thread.js:502–531`（消息 0：瓦片散布；以层、环、坐标与地形行哈希为键缓存最近 2048 个结果）、`:588–600`（消息 3：地面覆盖“补丁”网格烘焙）、`:601–642`（其它：建网格后 `bake`，网格内容哈希不变就不重烘）。
- 页：`held.js:21–22`（`ALL = 2^20/64` 页上限，`sites` 每页 64×8 字）、`work.js:893–899`（`unpages` 释放页）、`:914–919`（`frees` 释放瓦片）。
- 被物件压住的 site：`work.js:1281–1323`（`hides`：CPU 在建筑等的包围盒里按时间片扫描 site，置或清 `UNDER` 位，逐字 `writeBuffer`）。

### ③ 数据结构

`GeometrySite`（32 B，`text.js:11`）：
- `at: vec3f`；
- `what`：低 14 位尺寸指数、`[14..23]` 种类号（1024 种）、`[24..25]` 形态（每种 4 个形态 FORMS）、`KEPT`(26)/`AWAY`(27)/`UNDER`(28)/`THING`(29)/`WALL`(30) 标志（`now.js:3`、`place.js:503`）；
- `ring`：`[0..3]` 层、`[4..7]` 环号、`[8..11]` 两个 2 位填充率、`[16..23]` 色相、`[24..31]` 亮度（`place.js:504`）；
- `turn`：偏航 + 八面体上方向（`place.js:505`）；
- `head`、`stood`：GPU 裁切时现算，不由 CPU 写（`cut.js:26`、`:30`）。

页表 `geometryPages`：每页 2 个 u32（起始 site 号，是否 `ASIDE`），裁切线程 `i` 用 `pages[i/64]` 找到 site（`cut.js:24`）。

### ④ 资源与频率

- `geometrySites` 录制最大 1769472 B = 55296 个 site 容量（`ai-kit/data/BUFFERS.md:23`）；`geometryCut` 派发 463 组 × 64 = 29632 个线程（`FRAME.md:19`），推断本帧约 2.96 万个活 site。
- 瓦片生成在工作线程，主线程只搬结果；`work.js` 在 `draw` 事件里每帧最多发 2 个请求、每请求至多 4 瓦片（`work.js:992–1037`）。

### ⑤ 性能依据与限制

录制世界里有三层散布、约 3 万 site；`geometryCut` 每次 463 组。没有每通道 GPU 时间（套件只有命令轨迹），裁切本身的耗时未确定。限制：层数上限 16，种类上限 1024，site 上限约 2^20（`held.js:21`）。

---

## 3. 烘焙：几何簇 DAG、压缩与几何缓存

### ① 原理

`bake()` 吃三角形汤（每三角形 9 个浮点）和逐三角形颜色、表面号、UV、柔软度等，在工作线程里：

1. 求包围立方（最长边 × 1.25），角点量化成 16 位（`bake.js:126–151`）。
2. 按每个三角形质心的 30 位 Morton 码排序（`bake.js:45–51`、`:176–180`、`:396–402`）。
3. 用并查集找“岛”（连通分量），小而可整体丢弃的岛（叶片、细枝）标成 `open`（`bake.js:471–528`，结合 `lined.js`/`limbed.js` 判断是否线状或枝状）。
4. 把同类三角形按 Morton 序均分成每簇至多 `hLf = 64` 个三角形的簇（`bake.js:385–395`，`fd`）。
5. **逐层建 DAG**（`bake.js:1045–1088`，`lr`）：簇按 Morton 码排序，每 `yjW = 8` 个（奇数层 4 个，让组边界错开）成一组；标记组与组之间共享的顶点为锁定（`bake.js:649–671`，`m3`）；合并组内三角形，按类别选简化法——硬表面用带锁定边界的二次误差边折叠（`bake.js:672–`，`ct`），叶丛用“两两合并、按面积保持覆盖”的聚合（`bake.js:605–648`，`hw`），可丢的岛按面积从小到大丢一半（`bake.js:531–604`，`ob`）；简化后的三角形重新切簇，组误差记入组表，原三角形记下“我在上一层是哪个三角形”（或 `DIES`：缩到自己的第一个角点消失）。直到总三角形 ≤ `cLS = 12`（叶丛 ≤ `FEWEST = 4`）停止。
6. 对整体是小型低矮植物（高 < 1.5 且无硬表面）另做“草叶变宽”：三角形数减少时把留下的叶片按比例加宽，宽度倍数的 log2 存进三角形（`bake.js:445–468`、`:1150`）。
7. 可选的远景代理：在 34³ 的格子里沿 13 个方向射线采样，生成 16/8/4/2/1 个面的极简代理层，若误差足够小就接到 DAG 顶上（`bake.js:10–43`、`:891–1018`、`:1019`、`:1094–1100`）。推断：这是给远处整棵树的“卡片式”剪影，未逐行确认。
8. 输出：簇按“上一级组的误差”从粗到细排序（`bake.js:1119`）；同时统计 49 个粒度级（`GRAINED[t] = 2^((t−21)/2)` 米）下“画到这一级需要多少簇、多少三角形”和每级的最大伸展（`bake.js:1121–1139`）。**因为簇是从粗到细排的，截掉表尾就等于丢掉最细的若干层**——这是后面几何缓存“按预算变粗”的基础。

### ② 源码

`engine/pretty/lib/geometry/bake.js`（1246 行，没有注释，局部名无意义）：常量 `:5–10`（`TRI=16` 字/三角形，`hLf=64`，`yjW=8`，`cLS=12`，`VeI=[16,8,4,2,1]`），入口 `:126`，三角形打包 `:1143–1182`（`lc`），簇表 `:1186–1193`，组表 `:1194–1202`，头 `:1208–1240`，返回 `:1244`（`{head, tris, clusters, groups, had, counts, fars}`）。

### ③ 数据结构（全部是本文对源码的解读）

**每三角形 16 个 u32 = 4 行 vec4u = 64 B**（`bake.js:1143–1182`，读法见 `text.js:82–85`、`:130–141`、`:211–225`）：

| 行 | 内容 |
|---|---|
| r0 + r1.x 低半 | 三个角点 × xyz 的 16 位量化坐标（9 个 u16 共 4.5 个字） |
| r1.x 高半、r1.y | 三个角点的 16 位八面体法线（角点 0 一个，角点 1、2 共一个字） |
| r1.z | 低 24 位：上一层对应三角形号，或 `DIES = 0xFFFFFE`（消失）、`NONE = 0xFFFFFF`（不形变）；高 8 位：柔软度（0 石头到 1 叶片） |
| r1.w | sRGB 平方根编码的 RGB 各 8 位；bit 24 “整体大多是软的”；bit 25 “用物体自身颜色”；bit 26 叶尖标记；bit 27–31 叶片加宽倍数（log2×4） |
| r2.x | 角点 0 的遮蔽量（8 位）+ 光照偏向（3 个 snorm8） |
| r2.y–r2.w | 表面号 12 位、14 位精度的三组 UV |
| r3.x | 粗糙度、金属度、浮雕层、自发光层各 8 位 |
| r3.y | 自发光颜色 |
| r3.z | 角点 1、2 的遮蔽量 |

**每簇 4 个 u32**（`bake.js:1186–1193`，解码 `cut.js:160–168`）：首三角形号 22 位 | (三角形数 − 1) 6 位（至多 64）| open 位 | worn 位（有贴图表面）；中心 xy 各 16 位；中心 z 16 位 | 半径 16 位；本簇所属组号 16 位 | 上一级组号 16 位。

**每组 4 个字**（`bake.js:1194–1202`）：中心 xyz 与半径（16 位量化）、组误差（f32，米）、一个空字。

**头 24 个浮点**（`bake.js:1208–1240`）：`[0..3]` 立方原点与边长，`[4..6]` 中心，`[7]` 平均面尺寸，`[8]` 硬表面占比（大于 0.9 再加 2 表示“全是地面覆盖、可走 bare 路径”），`[12..15]` 包围球，`[16..18]` 加权平均色，`[20]` 树冠半宽，`[21]` 顶高，`[22]` 最大伸展。上传时内核在头后补 2 行，写入三角形区偏移、簇表偏移、簇数、组表偏移和“已截到的最细误差 ends”（`work.js:297–306`，`Uxi`）。GPU 端 `head+2` 一行即 `h2`：`.y` 三角形区基址（×4）、`.z` 簇表行号、`.w` 簇数；`head+4` 的 `.w` 是组表行号；`head+5` 的 `.w` 是 ends（`cut.js:37`、`:49`、`:81`）。

**几何缓存 `geometryGeo`**：一个大 `array<vec4u>`。前 `KINDS = 1024` 行是种类表，每行 4 个形态的头行号（`cut.js:149` 的 `geometryHead`：形态缺失时退回形态 0）；其后是各形态的连续“段”。

### ④ 分配、流式加载与压缩比

- **分配**（`work.js:563–576`，`zl_`）：先在空闲表里首次适配，否则从顶上长；上限是 `4 × roomOf()` 字节，`roomOf = clamp(gpu.most / 4, 32 MiB, 128 MiB)`（`held.js:11`），即 128–512 MiB；推断 `gpu.most` 是设备的存储缓冲上限。缓冲本身按 1.5 倍增长（录制里 2.0 → 4.0 → 6.0 → 9.0 → 13.4 → 20.2 → 30.2 MB，`BUFFERS.md:7–19`）。
- **超预算时整体变粗**（`work.js:283–295`，`VQ$`）：全局乘数 `held.wider` 每次 ×√2，直到所有形态“截到对应粒度级”所需行数（`MsF`，`work.js:265`，用烘焙时的 `counts` 表算）装得下；有余量时再 ÷2。超了会在控制台报“最近的东西只能用 N 厘米的三角形画”（`work.js:540–543`）。
- **截短**（`work.js:314–325`，`Hh9`）：把一个形态截到某粒度级，释放表尾，并改写头里的 ends，裁切据此知道“这个形态最细到哪”。
- **搬运与紧凑化**（`takes.js:8–82`、`work.js:382–393`）：CPU 把新数据写进暂存 `geometryIn`（单批最多 2^18 字 = 1 MiB，`takes.js:2`），再写一张 `(目标行, 源行, 模式)` 区间表 `geometryInto`；计算着色器 `geometryTakes` 每线程搬一行，用二分在区间表里找自己属于哪段；模式 1 表示从 `geometryGeo` 内部搬（用于把段往低处挪、合并空洞）。完成标记 `geometryTaken[0]` 回读后才执行回调（`takes.js:28–35`、`:72`）。录制期间这个管线未绑定（`ai-kit/data/PIPELINES.md` pid 19），说明加载已完成。
- **压缩比**：推断：标准 32 B 顶点 + 索引的网格约 3×(顶点/三角形 ≈ 0.5) × 32 + 6 ≈ 54 B/三角形，Spawn 每三角形 64 B 但不共享顶点、自带法线/UV/材质/形变目标，且无需索引缓冲；省在“不用顶点缓冲、可以任意截断、单个缓冲寻址”，不在字节数。

### ⑤ 性能与限制

录制时 `geometryGeo` 30.2 MB（`BUFFERS.md:7`）。烘焙全在工作线程，主线程只做分配和 `writeBuffer`。限制：每簇至多 64 三角形、簇首三角形号 22 位（每形态至多 4M 三角形）、单元里三角形号 23 位（`text.js:171`，全缓存至多 8M 三角形 ≈ 512 MB，与上限一致）。

---

## 4. GPU 裁切：`geometryCut`（每 site 一线程）

### ① 原理（`cut.js:22–82` 生成的 `geometryCut`，最终 WGSL `ai-kit/data/shaders-fmt/0102_geometry_cut.js_geometryCut.wgsl`）

对每个 site 按顺序：

1. **页内越界、无种类、`AWAY`/`UNDER` 的 site 直接返回**（`cut.js:24–26`）。
2. **thing 交接**（`cut.js:29–34`）：带 `THING` 的 site 是“世界物件在远处的替身”。按“裁切粒度 × 距离”与该形态平均面尺寸比较：粒度粗于平均面就在 `geometryHid` 位图里置位，告诉物件那条通路“这里由散布几何画”；粒度细于 0.8 倍平均面就不画（由物件自己画）。0.8–1.0 之间两边都画，保证没有一帧缺失。
3. **环交接与地面覆盖淡出**（`cut.js:35–42`）：非 thing 用 `geometryStood` 算宽高缩放（第 2 节）；地面覆盖物在“几个 CSS 像素高”时按粒度淡出，淡出的颜色由地面纹理接手（`wear.js`）。
4. **视锥**（`cut.js:43–46`）：包围球（含风摆幅度）对 4 个侧平面；开口另一侧的 site 用开口的 4 个平面加开口平面。
5. **像素剔除**（`cut.js:47–48`）：直径不到 1/20 像素的不画。
6. **遮挡**（`cut.js:50–66`，第 5 节）。
7. **粒度**（`cut.js:67–68`）：`grain = 视图粒度 × crowd × behind`（地面覆盖再乘本层 crowd 与距离项）；`least = (距离 − 形态伸展) × grain` 是这个 site 上任何簇需要的最粗误差下限。
8. **写一条 `GeometryPosed`**（80 B，`text.js:13`；`cut.js:69–70`）：抬高后的位置、头、x/y 轴（x 带宽度）、标志、高、包围立方、环、色相（cos/sin 的 snorm16 对）、高度、粒度（bare 用负号）。`pose = atomicAdd(seen[7])`，上限 `POSES = 65536`。
9. **大形态拆步**（`cut.js:71–80`）：簇数超过 `WALK = 32` 时，先在簇表上做 7 分点的粗二分，找出“误差仍大于 least 的最后一簇”，把 [32, n) 按 32 簇一步写进 `geometryWalked`（全局上限 `WALKS = 4096` 步），由下一个派发 `geometryWalks`（4096 线程）并行处理；表满则当场串行处理。前 32 簇当场处理。这是给“一个线程扫几百个簇”的负载做均衡。
10. **选簇**（`cut.js:155–183`，`geometryListed`）：对 [from, to) 的每个簇：
    - 先看它的上一级组：组误差 × 宽度 ≤ least 时停止（后面的簇都更细，用不上）；否则算该组在屏幕上的“误差/粒度”比 `above`。`above ≤ 1` 表示上一级已经够细，跳过本簇（上一级的簇会被选）。
    - 再看本簇自己的组（`made`）：若该组误差大于 ends（缓存截短后的最细级）之外、且投影后仍 > 1，说明本簇还不够细，跳过（它的子簇会被选）。即标准的“自身误差 ≤ 阈值 < 父误差”切割。
    - 簇包围球对视锥再测一次。
    - **过渡**：`gone = smoothstep(0.8, 1.0, 1/above) × 255`，簇在其有效区间的最后五分之一里逐渐形变到上一级。
    - 切成单元：每 16 个三角形一个“整”单元，余数 ≤ 8 且非 open 时按 4 个一组成“四”单元，否则再补一个不满的整单元（空角点也画，但退化）。每簇对每个列表只做一次 `atomicAdd` 领一段槽位。
    - 列表选择：普通/worn/bare/open × 整/四，共 7 个（`cut.js:7` 的两个选择式；`now.js:13` 的 `CAPS`、`FIRSTS`）。
    - 近处（10 m 内）的地面覆盖整单元先进一个“近处优先区”，满了再进普通区（`cut.js:158`、`:170–173`；收尾时 `geometryEnds` 把近处的往前挪，`cut.js:219–221`）——保证容量不够时丢的是远处的草。
    - 单元写 `vec2u(pose | gone<<20 | (n−1)<<28, 首三角形号)`（`cut.js:177`）。

### ② 源码

`engine/pretty/lib/geometry/cut.js:12–16`（通道表与触发条件）、`:22–82`（`geometryCut`/`geometryCutBare` 的模板）、`:148–154`、`:155–183`、`:195–201`（`geometryWalks`）；`text.js:22–61`（站立、姿态、抬高）；最终 WGSL `0102_geometry_cut.js_geometryCut.wgsl`（入口 `compute_`，资源 `geometryAside, geometryBeyond, geometryGeo, geometryHid, geometryPages, geometryPast, geometryPeek, geometryPoses, geometrySeen, geometrySites`，`ai-kit/data/SHADERS.md:20`）、`0086_geometry_cut.js_geometryCutBare.wgsl`。

### ③ 调用链

`work.js` 在 `draw` 事件里设 `due[1] = PAGE × 页数`（`work.js:1989`）→ 通道表 `CUT` 的 `count` 读 `due[1]`（`cut.js:12`）→ 内核派发 `ceil(count/64)` 组（`draws.js:4988–4990` 的 `Mp`：超过每维上限时折成二维）→ `geometryCut(row, 0)` → `geometryListed` → `geometryUnits`/`geometrySeen` → `geometryWalks`（`due[1] && hides` 时派 4096 线程）→ `geometryEnds(0)` 收尾。

### ④ 资源

| 缓冲 | 大小 | 内容 | 证据 |
|---|---|---|---|
| `geometryPoses` | 每条 80 B，容量 `min(64 × 页数, 65536)`；录制最大 2211840 B（27648 条） | 本次通过的 site | `held.js:31`；`BUFFERS.md:18` |
| `geometryUnits` | 884736 × 8 B = 7077888 B（+8），录制 7077896 B | 7 个列表段 | `now.js:13`；`held.js:30`；`BUFFERS.md:11` |
| `geometryWalked` | 8 × (4096 + 65536 + site 数/8) B；录制最大 1032192 B | 拆步表、面纱踢出表、每 site 的面纱/被遮记录 | `cut.js:11`；`BUFFERS.md` |
| `geometrySeen` | 96 × 4 B | 原子计数与跨帧状态字 | `held.js:13` |
| `geometryDrawn` | 48 B | 7 个列表实例数 + 4 个“拷贝” + 1 | `held.js:31`；`cut.js:190–194` |
| `geometryHid` | 每 site 1 位 | thing 交接位图 | `held.js:23`、`:41` |

列表容量（`now.js:13`）：普通·整 65536、普通·四 262144、open·整 32768、bare·整 65536、bare·四 131072、worn·整 65536、worn·四 262144。

`geometrySeen` 字的用途（由 `cut.js` 注释与用法整理）：0–6 本次各列表计数，7 pose 数，8 拆步数，9 “最粗级的四单元数”，10/11 面纱踢出数与被遮数，12 与 48–63 “不加 crowd 时的三角形需求”历史最大值，14 与 64–79 crowd 乘数（f32 位），16–27 上一次的计数副本与近处区状态，24 面纱踢出上限，25 面纱是否启用，26/27 近处区计数，32–47 各地面层三角形需求，80–95 各地面层最粗级三角形数。

### ⑤ 性能依据

`geometryCut` 每次 463 组、`geometryWalks` 64 组、`geometryEnds` 1 组（`FRAME.md:19–22`）。无 GPU 计时。

---

## 5. 遮挡：“面纱”与“被遮多少”

### ① 原理

**深度样图**（`cut.js:110–115`，`geometryHiding`；通道 `geometry hiding` → `geometryHides`，r32float，尺寸系数 0.125，`cut.js:9`）：不是逐级取最小/最大的 Hi-Z 金字塔，而是每个 1/8 像素只读一个全分辨率深度。读哪个由“裁切序号 mod 8”与像素奇偶决定，8 次裁切后每 8×8 块里的每一行每一列都被读过；位置挑在深度内存 4×4 块的交点附近，一次读取命中缓存。录制里 1280×713 → 160×89（`FRAME.md:32`）。

**面纱判定**（`cut.js:116–130`，`geometryVeils`）：
- 只用上一帧的眼位与轴（`geometryPast`：眼、右/上轴除以镜头斜率、视线方向、“静止”标志与裁切序号）。球太近、在眼后、上一帧不是有效帧时直接判“没遮”。
- 镜头移动时先读球心所在样点，把球心沿视线拉到那个深度，再投回上一帧屏幕，取原位置与拉回位置的包络——考虑视差。
- 若包络越出屏幕边缘、且镜头正朝那边转或已移动，判“没遮”（新露出的区域上一帧没有数据）。
- 包络内按每边至多 `VEIL = 6` 个、步长约 2 格的样点，每点用 `textureGather` 读 4 个格；任何格为空（≤ 0）或不比球的最近距离更近，就“没遮”。每轮 4 次读取，第 1 和第 4 次后提前退出。

**丢弃策略**（`cut.js:50–59`）：每个 site 在 `geometryWalked` 里有一条记录（位置哈希 | 连续被遮次数 4 位 | 一个浮点字）。被判遮挡时次数加 1，**连续 `VEILED = 8` 次才真正丢**；丢的同时计数，若 `geometrySeen[25]` 允许（上一次被遮的 site 超过总数 1/8，从启用后放宽到 1/12，`cut.js:233`），把它记入踢出表（上限 `VEILS = 65536`）。镜头静止时 `work.js:1710–1724` 连续几帧派 `geometryPeeks`（`geometryCut` 的 turn 1，只跑踢出表里的 site）重新判定，没被遮的就补画——**一个看起来很少被遮的视图完全不付遮挡开销**。

**被遮多少**（`cut.js:131–147`，`geometryBehind`）：对多簇形态（簇数 ≥ `HIDES = 8`），在上一帧屏幕上它的投影框里取 4×4 = 16 个样点，数出露出的比例 `open`；粒度乘以 `1/sqrt(clamp(1.5 × open, 1/16, 1))`，即露出越少三角形越粗（三角形数大约按露出比例下降，“一排树后面还有十排，整片林子的三角形主要花在前排”）。结果随眼睛移动的距离按指数平滑（`cut.js:60–65`），静止时不再变；只在形态还没到最粗一级、或最近一级仍有收益时才做（`cut.js:62–64`）。

### ② 源码与资源

`cut.js:9`、`:50–66`、`:110–147`；`FRAME.md:32`（`geometry hiding` 161 帧）；最终 WGSL `0098_geometry_cut.js_geometryHiding.wgsl`（片元入口，资源 `camera, depth_camera, geometryPast`，`SHADERS.md:95`）。

世界物件那条通路另有一个真正的 Hi-Z 金字塔：`the cut's path` 里的钩子 `hides_` 读缓冲 `what is hidden`：头部是开关、宽、级数、尺寸与 4×4 视图投影矩阵，`[24+级]` 是各级偏移；把物件的有向包围盒 8 个角投到屏幕，取外接框，选一级使框不超过 4×4 个基础格（基础格 4 像素），读至多 16 个值取最远深度，与盒子最近深度比较（`ai-kit/data/shaders-fmt/0104_the_cut_s_path.wgsl:7–74`）。它由内核按需加载的 `behind` 模块提供（`draws.js:10353` 的 `o2.behind(…)`，`draws.js:8467`），那个模块的源码在 `engine/runtime/`（本研究按约定不读）。未确定：金字塔由谁生成、何时生成。

### ⑤ 限制

面纱对动得快的镜头基本不起作用（需要连续 8 次判定）；对开口另一侧和 thing 不做。好处是不会因一帧深度错误让东西闪没。

---

## 6. 单元、计数、间接参数与绘制

### ① 计数的收尾（`cut.js:190–194`、`:214–237`）

`geometryEnds(turn 0)`：
1. 近处区整理（见第 4 节）。
2. 计算 crowd（第 7 节）。
3. **把本次计数搬到 16–23 字、清零 0–11 字**——“下一次裁切的计数从这里开始，没有单独的清零通道”（`cut.js:232–235`）。
4. `geometryCounts`：`geometryDrawn[l] = min(计数[l], 容量[l])`；再为地面覆盖算“拷贝”：c0/c1 每个实例打包 `PACK = 768` 个顶点（= 16 个整单元或 64 个四单元），实例数 = ceil(单元数 / 16) 或 ceil(/64)（`cut.js:193`；`now.js:13`）。

**不做前缀和**：7 个列表各占 `geometryUnits` 里一段固定起点 `FIRSTS`、固定容量 `CAPS` 的窗口，写入时 `atomicAdd` 领号、越界丢弃（`cut.js:173–177`）。所以只要一个计数器，没有“计数 → 前缀偏移 → 写入”的三步。

### ② 绘制

每个列表一个“绘制模块”（`d0.js`–`d4.js`、`c0.js`、`c1.js`）：`vertexCount` 48（16 三角形）或 12（4 三角形）或 768（地面覆盖），`instances = ["geometryDrawn", 列表号]`（`d0.js:3–5` 等）。内核把这个计数接到 `the cut's lists` 的间接参数里；推断：典型帧里紧跟裁切的 `copyBufferToBuffer ×26`（`FRAME.md:101`）就是这一步，未在 `draws.js` 里逐行确认。

**没有顶点缓冲。** 顶点着色器（`text.js:202–206`）：
- 实例号 i → 单元号 `unit = 列表起点 + i`（最终 WGSL 里起点来自每个程序的 uniform 块 `win_.c_[0][1]`，`0090_geometry_d0.js_geometry_d1.js_fragment.wgsl:19`）；
- 顶点号 v → 三角形号 `tri = v/3`（用乘 43691 右移 17 位代替除法）、角点号 `j`；
- `tri` 超过该单元的三角形数时把顶点放到相机后 1000 m（退化，不产生片元）；
- 读单元 → pose → 三角形 4 行 → 解 16 位角点 → 按 `gone` 向上一级三角形插值 → 姿态矩阵 → 风摆（`look.js`）。

**两种着色路径**：
- `d0/d1`（普通）在 `surfaces` 通道直接写 G-buffer（`text.js:211–225`）。
- `d2`（可丢的叶片，带叶形裁剪与贴图 alpha）、`d3/d4`（有贴图表面的 worn）只在 `geometry` 通道写 `geometryIds`（r32uint）：`id = 1 + (unit << 4 | tri)`（`text.js:226–246`）；之后全屏三角形 `seen.js` 在 `surfaces` 通道每像素读 id，反查单元、pose、三角形，自己重建三个角点、求视线与三角形的重心坐标，再做三平面贴图、浮雕、透光等贵的事（`text.js:257–337`）。这是可见性缓冲：贵的着色每像素只做一次，与过绘无关。
- `c0/c1`（地面覆盖 bare）：一个实例画 256 个三角形；每片草叶若屏幕上不到一像素宽，就**按比例随机丢弃**（低于 0.25 像素一定丢），留下的加宽到恰好一像素，所以远处的草不是闪烁的点而是稀疏但稳定的细线；远处“代表多棵”的叶片宽度也有上限（`text.js:165–192`）。片元只输出 `Lit`（不进 G-buffer 的两类光），注释说 iPhone 12 上两类光 7.6 ms 对一类 6.1 ms（`text.js:251–253`）。

### ③ 资源与频率

`geometry` 通道 bundle 3 个间接绘制（d3/d4 ×2、d2 ×1），`surfaces` 通道 bundle 7 个（seen、世界物件、c0/c1 ×2、d0/d1 ×2、人物），每帧都画（`FRAME.md:25–26`）。`geometryIds` 1280×713 r32uint。

### ⑤ 限制

列表满了直接丢（容量是常量）；单元里有空角点（4 三角形单元最多浪费 3 个，16 三角形单元最多 15 个）。

---

## 7. 预算：按像素调密度（crowd）

### ① 原理（`cut.js:202–231`，注释是英文散文）

- **总预算** `free = max(MOST × detail² × 像素数, LEAST)`，`MOST = 0.4` 个三角形/像素，`LEAST = 160000`，`detail ∈ [1, FINEST=2]` 是设备细节档（`now.js:13`、`:31`；`cut.js:225`）。1280×713 下约 36.5 万三角形。
- **需求**：整单元 ×16 + 四单元 ×4（最粗一级的四单元最多计一半预算，因为“没有粒度能让它们更少”），再乘以“当前 crowd²”还原成“不加 crowd 时的需求”，取历史最大值（随 `sways[0].w` 衰减）。按“场所”而不是“视向”记：转头看别处不会立刻变细，再转回来不会变粗；等眼睛走出最近一层的第一环，再还回三分之二。
- **调节**：若 `需求 / (free × crowd²)` 超出 `BAND = [0.4, 0.9]`，把 crowd 设为让它落到区间几何中点（√0.36 = 0.6）的值；三角形数按 crowd 的平方反比变化。以 `EASE = 0.25` 的份额每次裁切缓动过去，列表溢出时立即跳到位（`cut.js:208–213`）。
- **地面覆盖按层分配**（`cut.js:226–231`）：地面草叶预算 `left = share × max(THIN × 像素数 / css² − BLADES, min(BLADES, THIN/2 × 像素数))`（`THIN = 0.0912`、`BLADES = 56000`，css 是 CSS 像素对应的粒度）；对 16 层做“注水”：需求小于平均份额的层全额满足，剩下的在其余层间均分，这样“花坛不会因为它所在的草坪而变粗”。
- 不回读：所有状态在 `geometrySeen` 的字里，由下一次裁切直接读（`cut.js:207` 注释）。

### ⑤ 依据

录制没有给出 crowd 的值。注释里引用了 Pixel 5a 与 iPhone 12 的实测（`wear.js:26`、`:90–92`；`text.js:251–252`），套件里没有对应原始数据。

---

## 8. 只在变化时重切（增量路径）

### 散布几何

- `work.js` 在 `draw` 事件里只有“有变化”时才设 `due[1]`（`work.js:1975–2000`）：变化包括眼睛移动、视图/粒度变化、site 增删、形态到达、`UNDER` 改变（`W5X` 标志）；变化停止后再继续 `REST = 2 × EASE = 0.5`（推断单位为秒）让 crowd 的缓动走完（`now.js:14`；`work.js:1975–1977`）。
- 不裁切的帧：`geometryUnits`、`geometryPoses`、`geometryDrawn` 原样保留，bundle 原样回放；`geometry hiding` 也不画（它的 `awake` 与裁切相同，`cut.js:16`）。录制中二者都是 161/230 帧（`FRAME.md:32`、`:123`、`:134`、`:140`）。
- 静止时的“再看一眼”见第 5 节。

### 世界物件（内核）

- 全量：`~` 模块返回 2 时，`cut_sites` turn 1（每 site × 每 30 个视图一线程）→ 清空 → `cut_offsets`（每 (种类, 视图) 一线程分配窗口、写间接参数）→ `cut_sites` turn 2（持久线程消费作业队列，`min(作业数, max(256, 4096 × 1.25))` 个线程，`draws.js:4998–5000`）→ `cut_sorts`（`(35 − clz(n)) >> 2` 轮，`draws.js:5006–5011`）→ `cut_offsets` turn 3 求前缀和（`draws.js:11229–11233` 一带）。
- 增量：通道 `culling what changed (Spawn)` 只走“动过的” thing，对每个 thing 用一个滚动哈希把“这次会写出的列表内容”与上次比较，变了才把受影响的 (种类, 视图) 标成待重排（`0104_the_cut_s_path.wgsl:1395–1400`、`:1786`）；录制里 14 帧（`FRAME.md:11`）。
- `the cut: plain` 230 帧里 146 次派发、`sorts` 73 次（`FRAME.md:123`）：推断世界物件也不是每帧全量重切，未确定触发条件（`draws.js` 的 `Uf` 未展开）。
- 列表缓冲 `the cut's lists` 只在容量不够时按 2 倍长、10 秒内用量不到四分之一时缩，并把旧内容拷过去（`draws.js:11140–11148`）。

---

## 9. 阴影用几何的选择

### ① 原理（`cut.js:238–282`；`e0.js`；`work.js:868–891`、`:1477–1497`、`:1861`）

- **级**：`LEVEL` = 光照模块的若干级（主眼的级联）+ 第二只眼（开口）的两级（`now.js:15`）。每级有中心、覆盖半径、粒度和“最矮多高的东西才进来”（`CAST_TALL = [0.7, 1.5, 4, 10, 1.5, 4]` 米，`now.js:15`）。
- **CPU 先按瓦片粗选**（`work.js:876–891`）：瓦片包围球到级中心的水平距离 ≤ 级半径 + 影长，影长 = (层高 × 瓦片尺寸放大 + 瓦片高出处) × 太阳水平分量 / 垂直分量；矮于该级门槛的层整层跳过。
- **GPU 再逐 site**（`geometryCasts`）：沿太阳方向看，site 离级中心轴的距离 ≤ 半径 + 粗细；水平距离 ≤ 半径 + 影长；高度达到门槛。通过的 site 写一个 3×4 矩阵（48 B，`geometryCastCubes`），每级至多 `CAST_SITES = 8192` 个。
- **阴影的簇选择用正交粒度**：误差 × 宽度 / 级粒度，与距离无关（`cut.js:17–20`），所以一级里同一棵树的细节一致；簇离级覆盖范围太远（沿太阳方向投影后）也跳过。只出 4 三角形单元，每级至多 `CAST_CAP = 32768` 个（`cut.js:260–270`）。
- **变化检测**：每个簇写入时把（位姿哈希 ⊕ 首三角形号 ⊕ 三角形数）乘一个常数累加进 `geometryCastSeen[14]`；收尾时连同各级计数写进 `geometryCastTold`（`cut.js:268`、`:273–282`）。CPU 在重建后第 5 帧回读这 16 个字（`work.js:1861`），哈希与上次相同就不标“该级要重画”，溢出时把该级粒度 ×1.5，用量低于三分之一时 ÷1.5（`work.js:1477–1497`）。这是 Spawn 能让太阳阴影 230 帧只画 4 帧的一个原因（`FRAME.md:28`）；推断另一部分来自光照模块按级中心移动距离决定重画，未读 `lib/light`。
- **绘制**：`e0.js` 每实例 12 个顶点（4 三角形），实例数来自 `geometryCastDrawn`；顶点着色器根据当前阴影相机的正交宽度判断自己在画哪一级，读该级的单元列表；可选按贴图 alpha 做随机保留（`e0.js:4–45`）。

### ④ 资源

`geometryCastCubes` 每级 393216 B、`geometryCastUnits` 每级 262144 B，按持有的级数分配（`held.js:26–31`），录制最大 1769472 / 1179648 B（`BUFFERS.md:22`、`:27`）。`geometryCasts` 管线在录制中未绑定（`PIPELINES.md` pid 15），说明这段时间阴影列表没重建。

---

## 10. 内核 “the cut”：世界物件的剔除、LOD、排序与间接参数

### ① 原理

- **输入**：`the frame` 里每个 site 4 个 vec4u 的 `Row`（3×4 矩阵、ECS 句柄、存活与空间），`the cut's plan`（CPU 每次整块上传：视图平面、种类表、各区基址与上限），`the arena`（每个凸块 10 字：id、顶点基址、角点数等）（`ai-kit/05_SCENE_AND_GEOMETRY.md` §1.2，已对 `0002` 的 `rowOf`/`drawn` 核对）。
- **LOD**（`0002_the_plain_cut.wgsl:104–206`）：`wide_` 由距离、半径和每视图的“像素/弧度”算出屏幕像素宽，并在透视与正交之间按视图参数插值；`lodAt` 拿像素宽逐级比较 `arena_` 里的阈值表（阈值符号区分两种度量）；`lodOf` 对**与该视图联动的其它视图**（例如同一物体在阴影相机里）也算一遍，取最细的一级，保证主视图和阴影里的形状一致。所选级若没有可画的表就逐级退。
- **计数 → 窗口 → 写记录**：turn 1 只 `atomicAdd` 计数并把 site 压进作业队列；`cut_offsets` 按计数从记录池 bump 分配窗口（`list[8]`，超过 `plan[30]` 就不分）、写 5 个间接参数（`indexCount = 3 × max(角点数, 2) − 6`，凸多边形扇形化；`firstIndex = baseVertex = 列表号 << 12`）（`0006_the_cut.wgsl:112–262`，关键行 `:164`、`:182`、`:225–228`）；turn 2 每线程领一个作业写 3 个 vec4u 的绘制记录（`0002_the_plain_cut.wgsl:208–234`）。
- **共享索引表**：`a window's corners`（32776 B，uint16）是一张通用三角化表：前 12288 项给扇/带的通用三角化，其后是 0–1023 恒等段，末尾 4 个 0（`draws.js:8330`、`:8341–8344`）。顶点着色器从 `vertex_index >> 12` 得列表号、`& 0xfff` 得角点号。
- **排序**（`0008_the_cut_s_order.wgsl:45–126`）：需要排序的列表把 (site, 块, 距离, 窗口) 写进排序池，`cut_sorts` 多轮分块排序后重写记录。推断：每轮把有序块扩大约 16 倍，未逐行确认算法细节。
- **“这是哪一类”不用 uniform**：内核建一个内容为 0,1,2,… 的 `a draw's numbers` 顶点缓冲，槽 2 的布局是步长 0、按实例步进的 uint32，每个绘制把它绑在字节偏移 `4 × (512 + 段号)` 处，于是这个绘制的所有实例读到同一个常数（`draws.js:5136–5143`、`:8336`；`ai-kit/data/PIPELINES.md:50`）。这避开了 WebGPU 间接绘制里非零 `firstInstance` 需要的 `indirect-first-instance` 特性。

### ④ 资源

`the cut's lists` 录制最大 1104672 B（STORAGE|INDIRECT，`BUFFERS.md:35`），`the cut's plan` 210368 B，`the arena` 131072 B，`the frame` 3257248 B，`the meshes` 1048572 B（INDEX|STORAGE）。派发规模：`plain` 40 组、`offsets` (2,79,1)（2×64 种类 × 79 视图）、`plain` turn 2 4 组、`sorts` 1 组 × 若干轮（`FRAME.md:24`）。

---

## 11. Render Bundle：录制、缓存、失效、放弃

### ① 原理（`draws.js:8351–8431`、`:7884–7888`）

- **录制到数组而不是编码器**：每个绘制记两段——对象数组每绘制 5 项（管线、组 1、组 0、专用组、可见性状态），数字数组每绘制 6 字（3 个动态偏移、顶点槽 2 的偏移、标志、间接参数个数）后接若干间接参数的字节偏移（`draws.js:8351–8354`，`A8`/`AF`）。一个世界物件种类的几个细节级就是几个间接偏移，挂在同一个绘制条目下。
- **回放函数**同时用于直接编码与录 bundle：只在变化时设管线、组 1、带 3 个动态偏移的组 0、槽 2 顶点缓冲；标志位 16 时绑共享索引表；然后逐个 `drawIndexedIndirect` 或 `drawIndirect`（`draws.js:8355–8364`）。
- **缓存**：每个通道 × 状态组合（`Ba` 用目标格式、深度、采样数等编码出键）有两个槽（`class mP`，`draws.js:8365–8381`）。本帧的两个数组与槽里的快照逐字相同（长度、帧内序号、目标格式、两个缓冲身份、逐字比较）就用该槽的 bundle（`draws.js:8385–8389`）；同一帧同一列表第二次用时再录一个副本（`twins`）。
- **失效**：都不匹配时覆盖较旧的一槽、清掉其 bundle（`draws.js:8390–8397`）；`the cut's lists` 缓冲换新（扩容）时，因为缓冲身份不同，所有快照自然失效。每隔 ≥ 1000 ms 扫一次，上次扫描以来没用过的槽回收（`draws.js:7884–7888`、`:8424–8431`）。
- **放弃录制直接画**：绘制数 ≤ 10；或两槽都是本帧刚录的（说明列表每帧都在变，录了也白录）；或在 WebKit 上、开了调试/计时/模板/多视口等（`draws.js:8405–8423`，`Ba` 在 `c2.webkit()` 时返回 null，即 Safari 上**完全不用 bundle**）。录好的 bundle 攒在一个数组里，下一次真正编码前 `executeBundles` 一次性提交（`draws.js:8401`）。

### ⑤ 依据

录制 428 个 bundle（`ai-kit/data/BUNDLES.md:1`），每帧回放 `geometry` 与 `surfaces` 两个通道的 bundle（#2600、#2606），阴影通道也是 bundle。关键前提：**间接参数和每物体数据都在持久 GPU 缓冲里，绘制命令只引用固定偏移**，所以可见集合变化不需要重录。

---

## 12. 缓冲与执行频率总表

| 资源 | 大小 / 上限 | 每帧写入 | 证据 |
|---|---|---|---|
| `geometryGeo` | ≤ 4×roomOf（128–512 MiB）；录制 30.2 MB，1.5 倍增长 | 只在形态到达/截短/紧凑化时 | `held.js:11`、`:31`；`work.js:563–576`；`BUFFERS.md:7` |
| `geometrySites` | 32 B/site；录制 1.77 MB | 瓦片到达、UNDER 改变时逐段 | `held.js:22`；`work.js:1281–1323` |
| `geometryPoses` | 80 B × ≤ 65536 | GPU | `now.js:13`；`held.js:31` |
| `geometryUnits` | 7.08 MB 固定 | GPU | `now.js:13` |
| `geometryWalked` | ≤ 8 × (4096 + 65536 + site/8) B | GPU | `cut.js:11` |
| `geometryHides` | 1/8 分辨率 r32float | 每次裁切画一次 | `cut.js:9`；`FRAME.md:32` |
| `geometryIds` | 全分辨率 r32uint | 每帧 | `FRAME.md:25` |
| `geometryView` / `Past` / `Beat` | 624 / 64 / 16 B uniform | 每帧 | `FRAME.md:107` |
| `geometryCastCubes` / `Units` | 每级 384 KiB / 256 KiB | 阴影列表重建时 | `held.js:26–31` |
| `the cut's lists` | 2 倍增长，录制 1.1 MB | 头 28 B/帧 | `draws.js:11140–11148` |

| 通道 | 录制中运行帧数 / 230 | 派发 |
|---|---|---|
| `geometryCut` | 161（63 单独 + 72 + 26 合并在别的通道名下） | 463 组 |
| `geometryWalks` | 同上 | 64 组（4096 线程） |
| `geometryEnds` | 同上 + `geometryVeilWakes` 1 | 1 组 |
| `geometry hiding` | 161 | 全屏，160×89 |
| `geometry` / `surfaces` | 230 | 3 + 7 个间接绘制（bundle） |
| `the cut: plain` | 146 次派发 | 40 组 / 4 组 |
| `culling what changed` | 14 | (98)(2,79)(4)(1)(2,79) |
| `sun shadows` | 4 | bundle |

（`FRAME.md:11–32`、`:121–146`）

---

## 13. 对孤帆的适用性（第 ⑥ 部分）

### 13.1 孤帆现在怎么画（`release/next`）

- **岛屿地形**：`drawSurfaceObjects` 对 `Islands.active` 逐岛做视锥测试（`inView`），按岛的屏幕半径选三档网格（`islHi`/`islLo`/`islHorizon`），每岛设十几个 uniform 后一次 `drawElements`；测绘过的海岸改走“地形补丁”，每个晶格级一个 `drawElementsInstanced`，补丁摆放每帧 `bufferData(STREAM_DRAW)` 上传（`src/render/passes/surface-objects.js:162–205`；`src/render/scene-resources.js:120–134`）。海岸高度瓦片在空闲回调里逐行生成（`src/world/coastlines.js:359–387`，`pendingCoastalTiles`，每片 ≤ 2 ms）。
- **景物（树、灌木、礁石）**：不是实例，而是**每岛或每扇区一个合并网格**。岛的 `I.scenery`、红树林的 `groveWood`、小岛灌木 `scrub`、大陆每 270 m 弧长一个扇区的林带 `bank`，都由生成器函数在空闲时间分步构建（`pendingScenery`/`pendingGroves`，`coastlines.js:1348–1365`、`:1546–1556`），超出保留半径后释放（`coastlines.js:1366–`）。大陆林带按扇区做距离 + 视锥剔除（`coastlines.js:1449–1473`，`collectMainlandBanks`）——这本身就是一种 CPU 侧的“簇剔除”。绘制时每个合并网格一次 `drawArrays`（`surface-objects.js:287–295`）。
- **港口物件**：`collectHarbourObjects` 收集可见港口、陈列物和灯塔，交给 Three.js `WebGLRenderer` 按稳定键复用节点逐个提交（`src/render/harbour-pass.js:100–175`；`docs/architecture.md:63–71`）。
- **实例化已经在用的地方**：鱼群、飞鱼、冰与礁、浪花、雨雾粒子（`src/wildlife/schools.js:205`、`flying-fish.js:239–247`、`ice-and-reef.js:196–199`、`src/render/passes/breakers.js:113`、`atmosphere.js:126–265`），实例数据每帧从 CPU 上传。
- **规模**：海上诊断帧 626 次绘制，岸上 778 次（中档 1280×720，`docs/performance.md:147`）；绘制提交 CPU p95 1.0–2.0 ms（`docs/performance.md:141–145`）。2K 高档 CPU 底 0.87 ms / 13.3 ms；低档 720p 时 CPU 提交占两成以上（研究说明给出的实测）。
- **WebGPU 设备层**（另一会话工作树，只读）：每次 `draw()` 用三段字符串拼管线键查表、逐组 `setBindGroup`（uniform 块用动态偏移指向本次提交的暂存区）、逐槽 `setVertexBuffer`；每帧把整个 uniform 暂存区（1 MiB）和实例暂存区（1 MiB）`writeBuffer` 一次（`（`migrate/webgpu` 分支）src/render/gpu.js:45–66`、`:284`、`:311–334`）。偏移每帧都变，Render Bundle 录不下来。

### 13.2 逐项判断

| Spawn 机制 | 孤帆对应 | 判断 | 画质收益 | 性能收益 | 成本与风险 |
|---|---|---|---|---|---|
| 持久的每物体存储缓冲 + 实例号取数据 | 每次绘制拷一整个 uniform 块进每帧暂存区 | **缺失且值得补**（WebGPU 切换后第一件） | 无 | 减少每绘制的 CPU 拷贝与绑定；是 bundle 和 GPU 剔除的前提 | 中：港口、景物、船、动物的着色器改成从存储缓冲读模型矩阵和每物体参数 |
| 间接绘制 + GPU 计数 | 无 | **缺失，等量过 CPU 再做** | 无 | 低档 720p 提交占两成时可能省一半以上（推断，见 §14.3） | 中：网格要进共享顶点/索引区 |
| Render Bundle 缓存绘制列表 | 无 | 前提具备后**值得补**；Safari 上 Spawn 自己都关了 | 无 | 同上，叠加 | 低（前提满足后） |
| 视锥剔除 | CPU 逐岛、逐扇区、逐港口 | **已有**，粒度够用 | — | GPU 版收益极小 | — |
| 屏幕像素 LOD | 岛地形三档按屏幕半径，海岸晶格按像素 | **已有** | — | — | — |
| 几何簇 DAG（meshlet） + 逐三角形形变 | 合并网格、按距离整体换档 | **没必要** | 近景换档不跳；但孤帆的岛景主要是远中景剪影 | 孤帆瓶颈在像素；三角形量不大 | 很高：Spawn 的烘焙 1100 行压缩代码 + 2100 行管理；需要可见性缓冲配套 |
| 可见性缓冲（`geometryIds` + 全屏 `seen`） | 前向着色 + 4×MSAA | **没必要**（与孤帆的 MSAA 前向管线冲突） | — | — | 高 |
| 1/8 深度“面纱”遮挡 | 无 | **没必要**（海上视野开阔，遮挡少；Spawn 自己也只在遮挡多于 1/8 时才开） | — | 小 | 中 |
| “被遮多少”放大后排粒度 | 无 | 将来林地密了再考虑 | — | 林地三角形 | 中 |
| 像素预算闭环 crowd | 自动画质按整帧 GPU 时间调渲染比例 | **值得借鉴到植被**（不回读、按场所记最大需求、缓动） | 防止密林把预算吃光而整体降分辨率 | 稳定植被三角形数 | 低到中 |
| 同心环散布 + 远环 site 变宽保持覆盖 | 每岛合并网格 | 植被扩展时**值得借鉴** | 远处林地密度连续，无“一圈一圈”的边界 | 远处实例数按环几何级数降 | 中：要改成实例化植被 |
| 草叶：不足 1 像素就按比例随机丢、留下的加宽到 1 像素 | 无地面草 | 营地与登岸地面做草时**值得直接用** | 远处草不闪烁、不成点 | 远处顶点数按像素宽下降 | 低 |
| 阴影列表 + 内容哈希，不变不重画 | 港口阴影层只套最近一组物件 | 值得核对孤帆是否每帧重画阴影 | — | 视情况 | 低 |
| 几何缓存按预算整体变粗 | 景物按距离释放 | 没必要（孤帆景物量远小于显存） | — | — | — |
| 工作线程烘焙 + 内容哈希跳过 | 主线程空闲回调分步生成 | 景物生成若成为卡顿来源再考虑搬到 Worker | 消除生成卡顿 | 主线程时间 | 中 |

### 13.3 显存与核显风险

- 第 14 节的方案：4096 个物体 × 80 B = 320 KiB；可见索引 4096 × 视图数 × 4 B；间接参数几 KiB。可以忽略。
- Spawn 的散布几何：`geometryGeo` 30 MB、`geometryUnits` 7 MB、`geometryIds` 全分辨率 r32uint（1080p 8 MB），加 G-buffer `surfaceA` rgba32uint（1080p 33 MB）。照搬对核显不友好。
- 间接绘制在部分移动 GPU 上有驱动开销；WebGPU 的 `indirect-first-instance` 不是所有设备都有，方案里用 Spawn 的“步长 0 实例属性”传槽号，不依赖该特性。

---

## 14. 原创方案：孤帆规模的最小 GPU 剔除 + 间接绘制（第 ⑦ 部分）

### 14.1 前提（按顺序）

1. **WebGPU 切换完成**，`draw()` 不再每次拼字符串查管线（缓存在网格 × 状态对象上）。
2. **共享网格区**：同一着色程序族（港口物件、岛岸景物、动物）的网格放进一个大顶点缓冲 + 一个大索引缓冲，每个网格只是 `(firstIndex, indexCount, baseVertex)`。
3. **每物体数据进持久存储缓冲**：模型矩阵、包围球、网格种类、每物体参数（湿度、灯色、灯强、第二盏灯）放进 `objects`，只在物体移动或参数变化时写对应的几行；着色器用实例号取。仅做到这一步，再按种类做 CPU 剔除 + `drawIndexed(…, instanceCount)`，就能把绘制数降到“种类数”，并且命令列表稳定、可进 bundle。
4. 量过：WebGPU 版低档 720p 的绘制提交 CPU 仍占帧时间 15% 以上，或可实例化的物体每视图超过约 300 个。否则停在第 3 步。

### 14.2 缓冲布局

```
objects   : storage, read          每物体 80 B（持久）
  m0, m1, m2 : vec4f               3×4 模型矩阵（行主序，w 为平移）
  ball       : vec4f               世界包围球 xyz + 半径
  kind       : u32                 网格种类号
  flags      : u32                 bit0..3 可见于哪些视图（主、倒影、阴影…），bit8 投影，其余给着色
  param      : u32                 打包的每物体参数索引（灯、湿度…放另一张表）
  pad        : u32

kinds     : storage, read          每种类：至多 3 级 LOD
  lod[3]     : {indexCount u32, firstIndex u32, baseVertex i32, minPixels f32}
  levels     : u32                 实际级数
  slot0      : u32                 第 0 级在 slots 里的号（其余级顺延）

slots     : storage, read          每 (视图, 种类, 级) 一个：{base u32, cap u32}
                                   base 是它在 visible 里的窗口起点，CPU 注册种类时一次分好

args      : storage | indirect     每 slot 5 个 u32：indexCount, instanceCount, firstIndex, baseVertex, firstInstance(=0)
argsReset : copy_src               同布局，instanceCount = 0；种类变化时由 CPU 重写

visible   : storage, read_write    u32 物体号；按 slots 的窗口分段
slotIds   : vertex                 0,1,2,…（步长 0 的实例属性，用偏移传 slot 号）
view[v]   : uniform                6 个平面、眼位、焦距像素、视图位、物体数
```

窗口容量 `cap` 取该种类登记的物体数（每视图、每级各一份）：一个物体在一个视图里只会进一级，所以最坏 `Σ种类数量 × 级数 × 视图数`，孤帆这种规模（几千个物体、3 个视图、3 级）不到 200 KiB。好处是**不需要前缀和**：一遍计算、每 slot 一个原子计数（同 Spawn 散布几何的做法）。

### 14.3 一遍计算着色器（原创 WGSL 草稿）

```wgsl
struct Obj { m0: vec4f, m1: vec4f, m2: vec4f, ball: vec4f, kind: u32, flags: u32, param: u32, pad: u32 }
struct Lod { indexCount: u32, firstIndex: u32, baseVertex: i32, minPixels: f32 }
struct Kind { lod: array<Lod, 3>, levels: u32, slot0: u32, pad0: u32, pad1: u32 }
struct Slot { base: u32, cap: u32 }
struct View { planes: array<vec4f, 6>, eye: vec3f, focalPx: f32, bit: u32, count: u32, slotBase: u32, ortho: u32 }

@group(0) @binding(0) var<storage, read> objs: array<Obj>;
@group(0) @binding(1) var<storage, read> kinds: array<Kind>;
@group(0) @binding(2) var<storage, read> slots: array<Slot>;
@group(0) @binding(3) var<storage, read_write> args: array<atomic<u32>>;
@group(0) @binding(4) var<storage, read_write> visible: array<u32>;
@group(1) @binding(0) var<uniform> view: View;      // 每视图一个动态偏移

@compute @workgroup_size(64)
fn cull(@builtin(global_invocation_id) id: vec3u) {
  let i = id.x;
  if (i >= view.count) { return; }
  let o = objs[i];
  if ((o.flags & view.bit) == 0u) { return; }
  let c = o.ball.xyz;
  let r = o.ball.w;
  for (var p = 0u; p < 6u; p++) {
    if (dot(view.planes[p].xyz, c) + view.planes[p].w < -r) { return; }
  }
  // 屏幕直径（像素）。正交视图（阴影）不随距离变。
  let d = select(max(distance(view.eye, c) - r, 0.01), 1.0, view.ortho != 0u);
  let px = 2.0 * r * view.focalPx / d;
  let k = kinds[o.kind];
  var l = 0u;
  while (l < k.levels && px < k.lod[l].minPixels) { l++; }
  if (l == k.levels) { return; }                     // 比最粗一级的门槛还小：不画
  let slot = view.slotBase + k.slot0 + l;             // slotBase = 视图序号 × 每视图槽数
  let n = atomicAdd(&args[slot * 5u + 1u], 1u);
  if (n < slots[slot].cap) {
    visible[slots[slot].base + n] = i;
  } else {
    atomicSub(&args[slot * 5u + 1u], 1u);             // 不让实例数超过窗口
  }
}
```

多个视图也可以一次派发：`dispatchWorkgroups(ceil(N/64), 视图数)`，用 `id.y` 选视图（把 View 改成数组）。

**LOD 防抖**：孤帆的岛地形已有 380 ms 淡入的做法；物件可以在 `minPixels` 上加 ±10% 的滞回，用上一帧的级（存在 `objs` 旁的一个 u32 数组里）决定用哪一侧门槛。

### 14.4 每帧命令

```js
// 原创草稿：一帧里的顺序
encoder.copyBufferToBuffer(argsReset, 0, args, 0, slotCount * 20);     // 清零实例数，保留其余参数
const pass = encoder.beginComputePass({label: 'cull'});
pass.setPipeline(cullPipeline);
pass.setBindGroup(0, cullGroup);
for (const v of views) {                                               // 主视图、倒影、港口阴影
  pass.setBindGroup(1, viewGroup, [v.uniformOffset]);
  pass.dispatchWorkgroups(Math.ceil(objectCount / 64));
}
pass.end();
// 渲染通道里：每个 (种类, 级) 一个间接绘制。列表只取决于“有哪些种类”，不取决于谁可见，
// 所以整段录成 Render Bundle，种类或管线变化时才重录。
renderPass.executeBundles([bundleFor(view)]);
```

Bundle 里每个 slot 的命令：`setVertexBuffer(1, slotIds, 4 × slot)`（步长 0 的实例属性，整次绘制读到同一个 slot 号）→ `drawIndexedIndirect(args, 20 × slot)`。

### 14.5 顶点着色器取实例

```wgsl
@group(0) @binding(5) var<storage, read> visibleR: array<u32>;
@group(0) @binding(6) var<storage, read> slotsR: array<Slot>;
@group(0) @binding(7) var<storage, read> objsR: array<Obj>;

@vertex
fn vs(@location(0) pos: vec3f, @location(1) nrm: vec3f,
      @location(4) slot: u32,                                  // 步长 0 的实例属性
      @builtin(instance_index) inst: u32) -> Out {
  let o = objsR[visibleR[slotsR[slot].base + inst]];
  let world = vec3f(dot(o.m0, vec4f(pos, 1.0)), dot(o.m1, vec4f(pos, 1.0)), dot(o.m2, vec4f(pos, 1.0)));
  // 法线用同一矩阵的 3×3 部分（物件不做非均匀缩放时）
  ...
}
```

### 14.6 什么时候才值得做

- 现在不值得：2K 高档 CPU 底 0.87 ms / 13.3 ms，即使提交降到零也只省 6.5%，而海面片元着色占 48%。
- WebGPU 切换后先测：低档 720p、核显、海上与港口两个场景的“绘制提交 CPU p95”与绘制次数。若第 14.1 节第 3 步（持久数据 + 按种类实例化 + CPU 剔除 + bundle）后提交仍占 15% 以上，再做 GPU 剔除。
- 植被要大幅加密（例如岛上散布到上万棵树、营地地面草）时，GPU 剔除才真正有收益：CPU 每帧遍历上万个物体做视锥与 LOD 在 JS 里约 0.3–1 ms（推断，按每物体几十纳秒到 100 ns 估计），GPU 上 1 万个线程在 M3 上是几十微秒量级（推断）。
- 完整 meshlet 管线（簇 DAG、单元列表、可见性缓冲、遮挡面纱）对孤帆过度：孤帆没有近距离大量高模的场景，岛景主要是中远景剪影，像素着色才是瓶颈，而这套管线还要求 G-buffer/可见性缓冲，与孤帆的前向 + MSAA 管线冲突。

---

## 15. 实施成本与验证（第 ⑧ 部分）

| 步骤 | 估计工作量 | 预期收益 | 验证 |
|---|---|---|---|
| A. 管线查找缓存（去掉每次绘制的字符串拼接） | 0.5 天 | 每绘制少一次字符串分配；626 次绘制约 0.05–0.15 ms（推断） | `tools/performance-baseline.cjs` 低档 720p，对比“绘制提交 CPU p95” |
| B. 共享网格区 + 持久每物体缓冲 + 按种类实例化（港口物件、岛岸景物、动物） | 3–5 天（港口目前走 Three.js，要先迁出） | 绘制数从数百降到几十；可进 bundle | 截图逐像素对比（允许 MSAA 边缘差）；`--harbour-profile` 对比批次与三角形数；绘制次数统计 |
| C. Render Bundle（命令列表只随种类变化） | 1 天 | 提交 CPU 再降；Safari 上无效 | 同上；确认 bundle 每秒重录次数接近 0 |
| D. GPU 剔除 + 间接参数（第 14 节） | 2–3 天 | 物体数上万时显著；几千个时与 CPU 剔除持平 | 主视图、倒影、港口阴影三视图的可见物体数与 CPU 参考实现逐帧一致（调试构建回读 `args` 比较）；物体跨视锥边缘、倒影视图、阴影投射者在视锥外这三种情况专门截图 |
| E. 植被：草叶最小一像素 + 按比例随机丢弃、像素预算闭环 | 各 1–2 天，做植被时一起 | 远处草不闪；植被三角形数受控 | 固定机位远景截图看闪烁（多帧差分）；记录预算乘数随镜头的变化曲线 |

验收命令沿用孤帆现有工具：

```sh
set -o pipefail
node tools/performance-baseline.cjs --scenario=pine-approach --width=1280 --height=720 --dpr=1 --quality=0.5 --warmup=30 --seconds=30 --gpu-passes --raw --output=output/perf-cull.json
node tools/performance-baseline.cjs --scenario=pine-camp     --width=1280 --height=720 --dpr=1 --quality=0.5 --warmup=30 --seconds=30 --gpu-passes --raw --output=output/perf-cull-camp.json
```

对比项：平均 FPS、rAF p95、绘制提交 CPU p95、绘制次数、GPU 整帧 p95；GPU 侧另看新增计算通道的时间戳（WebGPU 设备层已有逐通道时间戳，`gpu.js` 的 GPU timing 段）。

---

## 已读文件

套件（路径相对 `spawn-engine-kit/`）：

- `ai-kit/05_SCENE_AND_GEOMETRY.md` 全文（283 行）；`ai-kit/data/FRAME.md` 全文；`ai-kit/data/BUFFERS.md` 全文；`ai-kit/data/PIPELINES.md` 前 60 行（计算管线与部分渲染管线）；`ai-kit/data/SHADERS.md` 中 geometry/cut/cast 相关行；`ai-kit/data/BUNDLES.md` 前 30 行。
- `engine/pretty/lib/geometry/` 36 个文件：
  - 逐行读：`now.js`、`held.js`、`cut.js`、`text.js`、`takes.js`、`d0–d4.js`、`c0.js`、`c1.js`、`e0.js`、`seen.js`、`cover.js`、`shares.js`、`geometry.js`、`named.js`、`steep.js`、`freed.js`、`layers.js`、`scatter.js`、`worn.js`。
  - 定段读：`bake.js:1–250`、`:346–470`、`:470–545`、`:605–700`、`:1016–1246`（中间的简化器内部、`a1` 代理生成只读了入口）；`work.js:1–30`、`:265–415`、`:530–577`、`:868–1060`、`:1281–1325`、`:1477–1498`、`:1700–1760`、`:1820–1850`、`:1855–1863`、`:1975–2000`；`thread.js:1–20`、`:480–642`；`place.js:217–240`、`:322–335`、`:479–511`；`covering.js:1–60`；`plants.js:1–12`、`:400–440`；`solid.js:1–30`；`wear.js`、`wearing.js`、`under.js`、`faces.js`、`lined.js`、`look.js` 只读导出与注释行。
- `engine/pretty/kernel/draws.js:4988–5040`、`:7880–7890`、`:8326–8432`、`:11140–11240`，以及 `the cut`/`webkit`/`behind`/`U2.hz` 的 grep 结果。
- 最终 WGSL：`0002_the_plain_cut.wgsl:1–235`（函数表全部）、`0006_the_cut.wgsl` 函数表与 `windows_` 的原子操作行、`0008_the_cut_s_order.wgsl:45–126`、`0104_the_cut_s_path.wgsl:1–74` 与函数表、`0090_geometry_d0.js_geometry_d1.js_fragment.wgsl:15–20`、`:291–300`、`:343–350`。`0040`、`0083–0086`、`0091–0095`、`0098–0103`、`0107` 未逐行读：它们由 `takes.js`、`text.js`、`cut.js`、`e0.js` 的模板生成，模板已逐行读过；资源与常量差异取自 `SHADERS.md`。

孤帆：

- CodeGraph：`drawSurfaceObjects`、`pendingGroves`、`pendingCoastalTiles`、`pendingScenery`、`stepSceneryWork`、`requestScenery`、`prepareGroveWood`、`drawHarbourObjects`（`src/render/passes/surface-objects.js:85–300`、`src/world/coastlines.js:145–175`、`:348–425`、`:1347–1370`、`:1545–1560`、`src/render/harbour-pass.js:53–178`）。
- `src/world/coastlines.js:1113–1135`、`:1440–1475`；`src/render/scene-resources.js:120–140`；实例化调用的 grep。
- `docs/performance.md:133–160` 与 grep；`docs/architecture.md:63–75`。
- WebGPU 工作树：`src/render/gpu.js:40–75`、`:284–335`；`passes/surface-objects.js` 的 `draw(` 调用。
- 第一轮提取结论（已并入 [lonelysail-roadmap.md](lonelysail-roadmap.md)）与本次研究的任务说明。

## 未确认

- 典型帧裁切后的 `copyBufferToBuffer ×26` 是否就是把 `geometryDrawn` 搬进间接参数槽；内核接 `instances = ["geometryDrawn", n]` 的代码位置没找到。
- 世界物件 “the cut” 全量重切的触发条件（`draws.js` 的 `Uf`）；录制里 `plain` 146 次派发对 230 帧的分布原因。
- `what is hidden`（世界物件的 Hi-Z 金字塔）由谁生成、多大、多久更新：实现在按需加载的 `behind` 模块（`engine/runtime/`，按约定未读）。
- `bake.js` 的 `a1` 远景代理（34³ 格、13 个方向、16/8/4/2/1 个面）具体生成什么几何；`ct` 二次误差简化的代价函数细节（是否含法线/UV 属性项）。
- `cut_sorts` 的确切排序算法（多轮分块，轮数 `(35 − clz(n)) >> 2`）。
- `REST`、`EASE` 的时间单位（推断为秒）；`sways[0].w` 衰减速率。
- 太阳阴影只画 4/230 帧，有多少来自 `geometryCastTold` 的哈希比较、多少来自 `lib/light` 自己的缓存策略。
- 所有 GPU 耗时：套件只有命令轨迹，没有逐通道时间，Spawn 裁切与绘制的实际开销未知。
- 孤帆：港口阴影层与船影是否每帧重画；景物合并网格的总三角形数与每视图绘制次数的拆分（626 次绘制里景物、港口、动物各占多少）——实施第 14 节前应先用 `render-ablation.cjs` 的逐程序绘制统计确认。
