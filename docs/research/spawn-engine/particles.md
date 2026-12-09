# Spawn 引擎研究：GPU 粒子、火焰、烟、噪声与粒子灯光

本页讲 Spawn 的粒子系统（`fx/`）、火焰（`flame.js`）、鬼火网格（`wisp.js`）和噪声库（`noise/`）：数据模型、七步计算链、笔画绘制、粒子灯光，以及对孤帆的取舍。依据是套件 2026-12-09 的一次真实世界抓取（`ai-kit/data/` 的 230 帧、400 次提交）、浏览器实际执行的最终 WGSL（`ai-kit/data/shaders-fmt/`）和 `engine/pretty/lib/` 源码。路径相对 `spawn-engine-kit/`，WGSL 文件简写为编号。不贴 Spawn 代码，伪代码与 WGSL 草稿为原创。标记：无标记＝对着源码或最终 WGSL 确认；“推断：”＝由数据推断；“未确定：”＝没查清。

**先更正一个流传的说法**：`05_SCENE_AND_GEOMETRY.md` 第 8.2 节和任务说明里都有“粒子步进 157/230 帧、其余六步 63/230 帧，其余帧只跑 fxStep”。对着 `frame_trace.json` 逐帧统计，这是**标签假象**：230 帧里每一帧都含 `fxNoughts` 的 (17,1,1) 派发和另外五个后续派发（统计 230/230）。只是引擎把这些派发装进计算 pass 的方式不同：前 72 帧装在 `culling (Spawn)` 里（14 个派发一个 pass），63 帧每个派发单独成 pass（标签分别是 particles step/counted/…），其余 95 帧装成一个 `particles step` pass（7～10 个派发）。所以“157”是“带 particles step 标签的 pass 数”，“63”是“拆开标签的帧数”，都不是“跳过”。跳过发生在内核内部（见 §2.4 的 `fxWake` 块唤醒位和 `fxNoughts` 的疏化系数），不在帧级。

---

## ① 核心算法与原理

### 1.1 总体结构：效果语言 → 生成 WGSL → 持久池 + 每帧压缩

Spawn 的粒子不是“一个粒子 shader”，而是一门小语言（`fx/lang.js`，73 KB）加编译器（`fx/laid.js`），把世界里写的效果文本编成 `fxStep`、`fxShowRows` 等内核里的 `switch` 分支。效果源文本在包里：`lib/fx/effects.js:1-170` 有 9 个效果（fireside 炭火星、chimney 烟、smoulder 暗烟、doused 蒸汽、embered 余烬烟、swept 灰尘+火星、archsparks 慢火星、wispfire 鬼火碎块），每个由几段构成：`rate`/`burst`（出生速率或一次爆发）、`birth`（出生时位置、速度、寿命）、`step`（每步速度更新）、`look`（颜色、大小、拖尾、不透明度）、`pixel`（片元里再改明暗）。语言还有 `air`（向流体空气格子注入烟、热、燃料等，`fx/airs.js`）、`ribbon/rope/cloth/liquid`（带状、绳、布、液体，`lang.js:3`），这个世界只用到点状 `pieces`，最终 WGSL 里只有 `form 0`（点）一种（`0075:` `switch form` 只有 case 0）。

一帧内的流程（`FRAME.md:2-8`，派发规模见 §4）：

1. `fxStep`：对池里每一行（粒子）做一次积分，必要时在这一行“出生”新粒子。
2. `fxNoughts`：把上一帧的计数清零，并根据溢出程度调疏化系数。
3. `fxShowRows`：对活着的行，逐视图判断可见、算屏幕大小、做随机疏化，写一条 `FxDrawn` 笔画，原子累加深度直方图，同时把发光量累加到灯的累加器。
4. `fxBegins`：对 1024 个深度桶做两级前缀和，得到每桶起点。
5. `fxOrders`：计数排序，把笔画下标按深度桶写入 `fxOrder`。
6. `fxLamps`：把累加器和线段灯变成“粒子灯”，写入灯表，并按三轴切片位图登记到格子。
7. `fxLampCells`：对每个灯格，取离格子最亮的 8 盏灯，写格子表。

随后 `scene` 第二段用 `fx/strokes.js` 把 `fxOrder` 指向的笔画按从远到近画出来。

### 1.2 粒子数据模型（每粒子存什么）

一行 `FxP` = 4 个 vec4 = 64 字节（`0065:` `struct FxP`，存储缓冲声明为 `FxR`）：位置 `at`+年龄 `age`；速度 `v`+寿命 `life`；`k` 效果自用的 vec4（本世界未用）；`seed`（符号位兼作双缓冲“边”标记）、`hit`（碰撞/死亡标记，死亡时写 −1−速度）、`n`、`turn`（累计转角，片元里旋转用）。`seed` 的符号位用于区分“这一行本帧是否新出生”（`fxSideOf/fxSided`，`0065:` 附近）：新生时翻转符号，让持有逐粒子保存值（如 wispfire 的 tint，存在 `fxMore.m`）的两个槽位（`fxKeptIn + side`）交替读写，避免读写同一槽。这点是我对代码的读法，原作者没有注释：推断。

位置和速度是世界空间 float32（`mainCamera.at` 相机附近的相对坐标由 `win_`/`origin` 另行处理，见 `exact_`）。没有每粒子的颜色、大小存储：颜色、大小、不透明度每帧由 `look` 按年龄比例 `f = age/life` 现算（`0075:` 的 `case` 分支）。这是关键的省存储设计：粒子状态只有运动学，外观是年龄的纯函数。

### 1.3 池怎么分、发射与回收（没有空闲链表，也没有原子分配）

- 全局：最多 2048 个效果“槽”（`EMIT=2048`，每槽 `R=24` 个 float，`lib/fx/sets.js:5`），4096 个“share”（一个效果实例里的一个 `pieces` 段，每个 `SHARE=20` 个 float），最多 `MOST=65536` 行粒子，按 `BLOCK=32` 行成块（`rows.js:4`）。这些描述数据都放在一张 `fxLists` 纹理里（`rgba32uint`，宽 256，本抓取 256×202，约 0.8 MB，`TEXTURES.md:34`），CPU 用脏矩形 `writeTexture` 局部更新（`sets.js:17-58`，合并相邻脏行的阈值 100 个 texel）。GPU 用 `textureLoad` 读。
- 每个 share 占一段连续行 `[first, first+n)`（`sh.a.z`、`sh.a.w`），每 32 行块的归属存在 `fxHomes`（`fxHomeOf`）。这一段就是一个**环形缓冲**。
- 出生是**确定性分配**：速率 `rate` 的 share，本步应出生的序号区间 `[k0,k1)` 由 `ceil(now*rate)` 算出（`fxBears`，`0065:` `fn fxBears`）；第 j 行判断“我是不是环上位置 `(offset+k0..)` 落在我这行”，是就出生。没有任何原子操作或空闲表，每行独立算出“我这一步生不生”，因此全并行、无竞争。代价：池满时环上最老的行被覆盖，不会“拒绝出生”。一次爆发（`burst`）走另一条路：CPU 在 `fxBorn` 区写下 (首行, 数量, 时刻, 帧长) 列表，行们逐条比对（`sh.c.y` 循环，受 `turns_` 预算限制）。
- 出生时的亚帧补偿：出生粒子带 `lived = dt*(1−u)`（u 是它在本步出生序列里的位置），所以一帧里的多个出生分布在这一步内部，而不是同一时刻挤成一团（`0065:` `made = FxP(... + v_*lived, lived, ...)`）。步长 `dt` 被钳到 0.05 s（`0065:` `min(mainCamera.dt, 0.05f)`）。
- 回收：`age >= life` 的行就是死行，什么都不用写（`0075:` 入口 `if !(age<life) return`）。死行年龄继续 +dt 无害。

### 1.4 步进算法（以炭火星为例）

每个效果的 `step` 都是同一种形式：`v += (目标速度 + curl噪声*强度 − v*阻尼)*dt`，然后 `at += v*dt`（显式欧拉，`0065:` 的 `case 0..8`）。目标速度一般是向上的浮力（0.4～1.0 m/s），curl 噪声提供湍流，阻尼 0.6～1.6。噪声坐标 `p*频率 + (0, −速度*t, 0)`：噪声场整体向下漂移，等于粒子在“上升的湍流气团”里走。出生值（位置盘 `disc`、方向锥 `cone`、寿命区间）全用 `fxDraws(seed,n)` 这类无状态哈希随机，`seed` 在出生时由行号和时间哈希得到（`hash_x_(row, time*977)`），一生不变。

编译器做了三个值得学的优化（从生成的最终 WGSL 看出来的）：
- `draws` 位掩码：只计算该 section 用到的随机抽取（`drew1Disc`、`drew3Rnd`…），其余不算。
- `want` 位掩码：只从 `fxLists` 读该阶段用到的 `FxSet` 字段（每 6 位一组，出生/步进各一组）。
- curl 噪声调用点提升到 `switch` 之外、只调用一次（`curls`/`curlAt0`/`curl0`）。`lang.js:1489` 的注释给出原因：同一程序里出现 29 处 curl 调用，Adreno 830 编译后没跑出一步。这是移动 GPU 对“大量内联噪声”脆弱的实证（原文是作者自述，没有独立验证：推断为可信）。

---

## ② 源码路径、行号、关键符号

| 内容 | 位置 |
|---|---|
| 效果源文本（9 个效果） | `engine/pretty/lib/fx/effects.js:1-170` |
| 效果语言：保留字、DIALS、AIR | `lib/fx/lang.js:2-6`；段与子段 `lang.js:3`（`pieces/ribbon/rope/cloth/liquid`；`birth/step/lands/form/look/pixel/sound/path`） |
| 语言内置函数（噪声、curl、blackbody、overWhite、puffed、调色板、SDF 查询） | `lang.js:1456-1530` |
| 生成器（`LAID`、`FIELDS`、`FACES`） | `lib/fx/laid.js:1-60,308-322` |
| 池与槽常量；`fxLists` 脏矩形上传 | `lib/fx/sets.js:5-58` |
| 缓冲布局常量（`HEADS`、`SAID`、`GATHER`、`DEPTHS=512`、`CLUMP=32`、`WORDS`）、`FxDrawn`、`FxRuns` | `lib/fx/rows.js:4-9` |
| 出生函数 `fxBears` 源、`fxBirths`、`fxSetsOff` | `rows.js:43-123` |
| 容量常量（16384 槽的“人群砖”，与粒子无关） | `lib/fx/crowdsize.js:1`（本专题不用，别误读） |
| 空气注入 `fxGiven`/`fxAirs` | `lib/fx/airs.js:19-` |
| 步进 `fxStep` | 最终 WGSL `0065_fx_fx.js_fxStep.wgsl`（17 KB），入口 `@compute` 在文件尾 |
| 显示行 `fxShowRows`、`fxPoint`、`fxGives`、`fxInks` | `0075` |
| 清零/调疏化 `fxNoughts`；前缀和 `fxBegins`；计数排序 `fxOrders` | `0080`、`0081`、`0082` |
| 粒子灯 `fxLamps`/`fxLampLaid`；灯格 `fxLampCells`；灯余量 `fxLampRest` | `0079`、`0078`、`0087` |
| 烟团烘焙 `fxPuffThicks`/`fxPuffLights` | `0061`、`0060` |
| 笔画绘制（顶点+片元） | `0054`（41 KB，含完整光照库）、`0055`（9 KB） |
| 火焰 | `lib/flame.js:1-30`，最终 `0038`/`0039` |
| 鬼火网格 | `lib/wisp.js`，最终 `0056`/`0057` |
| CPU 噪声 | `lib/noise/noise.js:1-45`（`noise2`/`noise3`），`noise/tiled.js:1-20`（可平铺 3D 值噪声与 Worley） |

**包内没有**：`fx/fx.js`、`fx/show.js`、`fx/lit.js`、`fx/strokes.js`、`fx/puffs.js` 的 JS 源（`SHADERS.md` 里的标签指向它们，但 `lib/fx/` 只有 `airs/crowdsize/effects/laid/lang/rows/sets` 七个文件；`05_SCENE_AND_GEOMETRY.md` 提到的 `original/fx/*.js` 也不在套件里）。因此派发规模如何由 CPU 算出、笔画绘制的实例数怎样得到，只能从最终 WGSL 和录制反推。

---

## ③ 数据结构与关键调用链

**缓冲与纹理**（`BUFFERS.md`、`TEXTURES.md`、`BINDGROUPS.md:51-52,72-76`）：

| 资源 | 大小（本抓取） | 内容 |
|---|---|---|
| `fxRows` ×2 | 8192 B ×2 | 粒子池，乒乓；64 B/行 → 128 行（先前是 256 B×2，4 行，按倍数长大） |
| `fxWake` / `fxWake_was_` | 16 B | 每 32 行块 1 个 u32，本步醒着与否（步进读） |
| `fxAwake` | 256 B | 显示读：醒着块的列表（每块 32 行） |
| `fxDrawn` | 28672 B | 笔画，112 B/条 → 256 条（两个 run 各 128） |
| `fxCount` | 4288 B | `[0..15]` 各 run 计数；`[16..1039]` 2×512 深度桶直方图；`[1040..1071]` 每 32 桶一个簇和；其余另用 |
| `fxStarts` | 4096 B | 每桶起点（前缀和结果，排序时被原子累加当游标） |
| `fxOrder` | 1024 B | 排序后的笔画下标，256 个 u32 |
| `fxRuns` | 1296 B（uniform） | `r[16]`：每个 run 的基址与容量；`ways`；`v[64]`：每视图（最多 15 个门洞视图+主视图）的相机偏移与屏幕框 |
| `fxMore` | 187104 B | 45752 个原子字（累加器、灯位图、计数、疏化系数）+ 256 个 vec4（逐粒子保存值） |
| `fxLists` | 256×202 rgba32uint | 效果槽、share、出生表、块归属 |
| `fxEyes` | 32800 B（uniform） | 每槽相机相关值（2048 个 vec4 + 头） |
| `glowRows` | 65536 B | 粒子灯表（见 ⑤ 的灯光一节），被光照读取 |
| `fxPuff` | 48×48×13 rgba8unorm | 烘焙烟团，13 帧动画 |
| `fxPuffThick` | 131072 B | 32³ float 烟团密度 |

关键调用链：CPU 每帧改 `fxLists`（效果槽、share、出生）→ `fxStep`（读 `fxRows`、写 `fxRows_next_`）→ `fxNoughts` → `fxShowRows`（读新 `fxRows`，写 `fxDrawn`、`fxCount`、`fxMore` 累加器）→ `fxBegins`（读 `fxCount` 写 `fxStarts`）→ `fxOrders`（读 `fxDrawn`、`fxCount`，写 `fxOrder`，原子递增 `fxStarts`）→ `fxLamps` → `fxLampCells` → `scene` 渲染 `fx/strokes.js`（读 `fxDrawn`+`fxOrder`+`fxRows`）。`lightGather` 等其它 pass 读 `glowRows`。

### 3.1 计算链七步逐步说明

**`fxStep`（`0065`，工作组 64）**：线程 i 对应行 i。先看这一行所在块的 `fxWake[i/32]`：为 0 就整块跳过——若上一帧也不是 0，把旧行原样拷到 `fxRows_next_`（乒乓必须保证输出完整），否则不动。醒着就查本行的 share（`fxHomeOf` → `fxSh`，读 `fxLists`），确定它属于哪一种 section（`sh.a.x` 是 24 位哈希，`switch` 九个值）；已死且无出生就只加年龄；否则要么出生、要么积分。唯一的跨线程副作用是 `fxSays`（写 `fxMore.head`，让下一帧的 CPU/其它内核知道“这块醒着”）。池不够大时 `win_.sizes_[14].x/.z` 提供线程偏移和“循环预算”（`turns_`，限制循环总迭代防超时）。

**`fxNoughts`（`0080`，线程数 ≥ 1072）**：`atomicExchange(&fxCount[i], 0)`，边读边清；前两个线程（两条 run）读到上一帧本 run 请求的笔画数 `asked`，与容量 `fxRuns.r[i].y` 比：`full=asked/容量`。`full>1`（溢出）：疏化系数 `to = max(was,0.1)*min(full/0.9, 2)`；`full<0.9`：`to = was*max(full/0.9, 0.8)`；系数小于 0.02 则置 0。系数存在 `fxMore.head[41987+run]`，下一步 `fxPoint` 读它做“尺寸疏化”。这是一个**反馈控制的自动 LOD**：最多每帧翻倍、最少每帧降 20%，滞后一帧。同时清灯位图头和灯计数（`head[45127+i]` 前 624 个、`head[41986]`）。

**`fxShowRows`（`0075`，线程数＝池容量）**：见 1.3 的显示部分。每行：死则退出；查 share，`switch` 按 section 算 `look`（rgb、不透明度、大小、拖尾）；对每个视图 k（最多 `ways` 个）：`fxSeenBy` 判断此 share 的 place 是否对应该视图并取视图偏移；`fxPoint` 里依次做：
1. 过滤：`size<=0` 或既不发光又不遮挡（且非 run1）直接丢弃。
2. 发光量累加：若本 share 参与发光（`fxGiving`，仅第一个视图），把 `rgb*(0.4*size² + 0.16*size*|拖尾|)` 作为光能量（粒子发光量与投影面积成正比）调用 `fxGives`（见 §5.4）。
3. 视锥测试 `fxOn`：用相机基向量和半径做 4 个侧面的松弛测试（透视）或投影后比框（正交）。
4. 自动疏化：`least>0` 时，若粒子屏幕直径 `px` 小于 `least`，以概率 `share=px/least` 保留（用行号哈希 `hash_x_(row,5)`，每行固定，所以不闪），保留者放大 `share^-0.375`（面积放大略少于存活率补偿）。
5. 抢位：`slot = atomicAdd(&fxCount[part], 1)`；`slot >= 容量` 的被 `fxInks` 丢弃（但已经计入 `asked`，反馈上调疏化）。
6. 亚像素处理：`px<2` 时亮度乘 `px/2`、尺寸拉到 2 像素，避免火星这类 0.005 m 的东西在远处闪烁成噪点。
7. 形状：有速度（拖尾 `streak*v` 长度 `ml>1e-4`）→ 沿速度方向的“胶囊”：头尾各一个半宽向量（尾 `0.45*half`，头 `half`），侧向 `side = normalize(cross(速度方向, 指向相机))`（`flags=3`，若效果指定了 `side` 则用其投影，`flags=7`）；无速度 → 水平侧向 `(to.z,0,−to.x)` 再按 `turn` 绕视线旋转（`flags=11`）。
8. 写笔画：`at`（尾）、`q`（头 xyz + `−ml/half`）、`shape/plane`（尾/头半宽向量）、`c/d`（尾/头颜色，各用 4×`pack2x16float` 打包 rgb、不透明度和 body 颜色）、`e`（section 哈希、转角、flags|像素数<<8、行号）。深度桶 `far = round(max(1 − log2(20*d)/12, 0)*511)`，d＝笔画中点到相机的沿视线距离（`fxInks`）。`far=511` 最近，`far=0` 约 205 m 以外。桶宽约 1.6% 距离。写完 `atomicAdd(fxCount[16+桶])` 和簇和 `fxCount[1040+桶/32]`。

**`fxBegins`（`0081`，1024 线程＝2 run×512 桶）**：线程 i 的起点＝同 run 内前面所有簇和（至多 15 个，`fxCount[1040+k]`，`k` 从本 run 的簇起点到本簇前）＋本簇内前面桶的计数（至多 31 个）。每线程至多 46 次读，不需要线程间通信。这是“两级前缀和的朴素写法”：因为总桶数只有 1024，简单。

**`fxOrders`（`0082`，线程数＝2×run 容量）**：线程 i：`b=i&1`（run），`k=i>>1`；`k >= min(计数, 容量)` 退出；读第 k 条笔画的 `far`，`pos = atomicAdd(&fxStarts[b*512+far], 1)`，`fxOrder[run.x + pos] = k`。结果：`fxOrder` 按桶号升序＝**从远到近**排好（`far` 小＝远）。同一桶内次序由原子竞争决定、帧间不稳定：只会在深度差小于约 1.6% 的粒子之间换层。

**`fxLamps`/`fxLampCells`/`fxLampRest`**：见 ⑤。

---

## ④ GPU 资源、通道、执行频率

**每帧都跑全部七步**（更正见开头）。证据：230 帧每帧都有 `fxNoughts` 派发；`culling (Spawn)` pass 第一帧的派发列表含 fx 的七个工作组大小（`frame_trace.json` 第 0 个 submit）。

**派发规模（工作组数，64 线程/组）**，本抓取：

| 步 | 工作组 | 线程数 | 线程数对应什么 |
|---|---|---|---|
| step | 2 | 128 | 池行数（`fxRows` 8192 B/64 B＝128） |
| noughts | 17 | 1088 | ≥ 清零范围 1072（16+1024+32） |
| shown | 2 | 128 | 池行数 |
| begun | 16 | 1024 | 2 run × 512 桶 |
| ordered | 4 | 256 | 2 run × 128 笔画容量 |
| lit | 3 | 192 | 128 线段灯槽 + 64 个 share 累加器 |
| light laid | 64 | 4096 | 2 环 × 2048（每环 14×8×14＝1568 格，向上取整） |

所以**规模跟池容量，而不是活粒子数**：池只会按倍数长大（4→128 行），线程数就是池容量，由 CPU 决定（`win_.id`）。死行的线程在内核入口很快退出。满载规模：65536 行 → step/shown 各 1024 个工作组；排序桶数固定 1024，所以 noughts/begins 恒为 17/16 组；灯环固定 4096 线程。笔画容量在本抓取是每 run 128；满载值包内没有：未确定。

**渲染通道**：画在第二个 `scene` pass（`FRAME.md:31`；管线 #63，`PIPELINES.md:69`）：颜色目标 `rg11b10ufloat`，深度 `depth32float` 比较 `greater-equal`（反向 Z）、**不写深度**、混合颜色与 alpha 都是 `one / one-minus-src-alpha`（预乘 alpha）、`triangle-strip`，管线深度偏移斜率 0.03125（`pipelines.json` pid 63）。同一 pass 内顺序：`frame/frame.js in_` → `water/sheet.js` → `flame.js` → `fx/strokes.js`（`FRAME.md:100`），即粒子在水、火焰之后画。一次 `drawIndirect`，实例属性是一个 u32（`stepMode: instance, arrayStride 0`）。

**第二个 scene pass 与深度**：录制里两个 scene pass 的颜色纹理 id 为 366/775、深度 id 为 427/354（不同纹理），第二个 pass 的深度 `load: clear, store: discard`。推断：第二段开头的 `frame/frame.js in_`（变体 1，深度总是通过并写入；片元里在标志位下直接 `textureLoad` 复制场景颜色和深度，`0088`）把第一段的颜色和深度拷进第二段的新附件，所以第二段里可以把第一段深度当普通纹理采样（软粒子）而无需只读深度附件。这样粒子片元读的深度纹理与自己深度测试的附件不是同一张。

**CPU 编码开销**（`cpuMicros`，不是 GPU 耗时）：七个单独 pass 各约 3～5 µs，一个 `particles step` 合并 pass 约 29 µs（含 7～10 个派发）。包里**没有 GPU 时间戳**，所以粒子的 GPU 耗时没有实测：未确定。

**CPU 侧**：效果槽只在相机附近（`within = 120 m × max(1, reach/FIRE)`，`sets.js:116`，`MxL` 在 `sets.js` 判断）才被激活；激活/失活、出生表写入由 CPU 完成（`fx.js` 不在包里）。

---

## ⑤ 实际性能依据与限制

本抓取的世界粒子很少：池 128 行，笔画 ≤256，灯数很小，七个派发总共几千个线程，GPU 上是微秒量级（推断，无时间戳）。所以**抓取不能说明满载性能**。满载的设计边界来自常量：池 65536 行，笔画容量未知，灯 255 盏，灯格 2×1568，每格 8 盏。已知的预算机制：

- 每个循环用 `turns_` 预算（`win_.sizes_[14].z`）限制总迭代，防止恶意效果卡死 GPU（`fxBears`、`fxBegins`、灯位图写入都有）。
- 自动疏化（`fxNoughts` 反馈 + `fxPoint` 概率剔除，见上）使笔画数不超过容量。
- 亚像素提升到 2 像素并调暗（防闪）。
- 排序桶宽 1.6%，桶内不稳定。

### 5.1 粒子灯光

**目的**：让发光粒子（火星、鬼火碎块）照亮周围场景；这是“粒子 → 光源 → 灯格 → 场景受光”。

**第一步，累加（在 `fxShowRows` 里，`fxGives`，`0075:` `fn fxGives`）**：每个 share 最多取 64 个“代表行”（间隔 `every=ceil(n/64)` 的行，不是代表的跳过），能量乘 `every` 补偿（上限 16000）。把世界位置减去 16 m 对齐的相机锚点 `fxAnchor`（`floor(相机/16)*16`），超出 ±125 m 丢弃。对该 share 的 10 个原子字累加：RGB 能量（定点×1024，加 `hash` 抖动防定点截断偏差）、权重 `w=clamp(lum*16,1,127)`、位置×权重（定点×64）、沿 (1,1,1) 方向的最大与最小延伸（用两个 `atomicMax`，一个存 `d+e`、一个存 `65536−d+e`，`e` 是粒子半宽×111，`d` 是位置沿对角线的投影）。思路：每个 share 把成百上千粒子压成**一盏灯**：位置＝发光加权质心，亮度＝能量总和，半径＝延伸的 0.15 倍。

**第二步，成灯（`fxLamps`，`0079`）**：线程 0–127 处理线段灯槽（`fxCount[15]` 个，来自带状形态，本抓取没有），线程 ≥128 处理 share 累加器：`atomicExchange` 取走并清零，质心＝锚点＋Σ位置/(64·Σw)，亮度＝Σ能量/1024，宽度＝0.15×延伸/64。`fxLampLaid`：
- 灯半径 `range = 4*sqrt(最大分量)`（亮度/r² 降到 1/16 的距离），小于 0.15 m 丢弃。
- 价值 `worth = 最大分量/(1+0.02*距相机²)`；阈值 `bar` 从 `glowRows[1].w` 读（自适应，见下），`share = smoothstep(bar, 2bar, worth)` 软淘汰，0 则丢弃。
- 灯计数 `atomicAdd(head[41986])`，≥255 丢弃；写 `glowRows[2+3n..]`：(端点 a, 半径)、(端点 b, 宽度)、(颜色×share)。
- **三轴切片位图登记**：每个环（内环格宽 3 m，外环 15 m，各 14×8×14 格）有 3 个轴向的位图：x 切片、z 切片、y 切片，每片是 255 位的位集（8 个 u32）。一盏灯覆盖的包围盒只做 `dx+dy+dz` 次 `atomicOr`（而不是 `dx·dy·dz` 次）。查询格子时三轴位图按位与＝这格的候选灯集合。内环若灯盒完全在内部则不再写外环。

**第三步，每格取前 8（`fxLampCells`，`0078`）**：线程对应格子；`t>>11` 是环；三个位图 AND 得候选集（≤255 盏，最多循环 264 次，用 `countOneBits` 逐位取）；对每盏算格子盒到灯线段的距离 `near`，价值 `v = 亮度/(near²+1)`（超出半径记 −1）；保留价值最高的 8 盏（满 8 后每次找最小的替换），被挤出的最大价值记为 `ninth`。输出：`glowRows[767+i]` 的前两个 u32 把 8 个灯号按 8 位打包。`glowRows[0..1]` 头里存两环原点和自适应 `bar`：灯数超 229 时 `bar×1.2` 升阈值，否则每帧 ×0.97 衰减（`0078` 的 `t==0` 分支）。若 `ninth>0`（有灯没进前 8），置位图标志 `head[41986] |= 65536`，并为 `fxLampRest` 登记格子。

**第四步，余量（`fxLampRest`，`0087`）**：只在上面标志置位时才有意义（`made < 65536` 提前退出）。对登记的格子，把前 8 之外的所有灯的贡献（`fxLampLeft` 软衰减：`gives * w²`，`w=(1−d²/r²)·soft`，并按 `bar` 压暗）求和，打包成一个 RGB+指数（`pack4x8unorm`，指数在 w 通道）和一个 3×7 位方向，写进 `glowRows[767+i].zw`。本抓取该管线“未绑定”（`PIPELINES.md:13`），说明没有格子灯数超过 8，**这条路径在录制里没被验证**：未确定。

**消费端**：`glowsAt`/`glowLeft`（`0054` 的 592–700 行附近，光照库）读 `glowRows`，对 3 m 环和 15 m 环做三线性混合，先取每格的 8 盏灯精确计算（线段灯积分衰减，`glowFalls`），再加余量环境光（`o.rest`、`o.way`）。延迟光照 `light gathered` 和笔画顶点着色器的 `lampsRound`、前向物体都共用它。这些灯**不投影**（没有阴影图），与带阴影的真灯（`lampRows`，327952 B）是两套。结果：一堆火星能把木桌、地面照出会闪的暖光，且成本与粒子数无关，只与灯数（≤255）和格数（3136）有关。

**限制**：只有第一个视图发光（`fxGiving=false` 对后续视图）；门洞视图里的粒子不发光（`fxElse`）；灯质心估计对多团分散的 share 不准（一个 share 只成一盏灯）；位置定点 1/64 m、±125 m 范围；灯最多 255。

### 5.2 烟团的烘焙（`fx/puffs.js`）

烟、蒸汽用的不是纯圆盘：`fxPuff`（48×48×13 的 3D 纹理）是**一次性烘焙**的烟团外观，13 帧动画。`fxPuffThicks`（`0061`，一维 32768 线程）每次执行一层“相位”s（`fxPuffFar[0]` 从 0 数到 12，所以 13 次后就“烘完”）：在 32³ 的格子里用 3 层 Worley（`1−最近点距离`，3×3×3 邻域哈希；系数 0.62/0.26/0.12，频率 ×1、×2、×4）减去球形包络得到密度，随相位 `turn=s/12` 沿 y 平移 4 倍。`fxPuffLights`（`0060`，48×48 线程）对每个像素沿 z 前到后 32 步累加透明度，每步沿 ±x、±y、±z 六个方向各走 6 步（步长 2 格）算透射 `0.62e^{-3.4t}+0.38e^{-0.9t}`，（正向−反向）得到 6 方向光照梯度，写 `rgb=(plus−less)*0.5/覆盖+0.5`、`a=厚度`。绘制时 `fxPuffFrom(a, 光方向)=saturate(0.8−0.4a+dot(rgb−0.5, dir))`：用一张预烘焙的“向各方向的受光梯度”给每个烟粒子做**伪体积光照**（太阳、天光、灯各一个方向）。包 `fxPuff` 的烘焙管线在本抓取“未绑定”，因为纹理早已烘好：说明只在启动时运行 13 帧。

### 5.3 笔画绘制（顶点）：几何怎么由顶点编号生成

`0054` 的 `vertex_in_` → `vertex`（行 44–148）：
- 实例 `i`（`instance_index` 经 `drawnC_/drawnO_` 取到 `i` 在本 run 内的序号，`now_[camera.drawn_ + …]` 是引擎通用的“绘制记录”），`o = fxDrawn[run.x + fxOrder[run.x + i]]`；`i >= run.y`、非主视图或属于别的视图（`fxFront`）则输出退化（`c.at=camera.at`，四点重合）。
- 四个顶点编号 `nth=vertexIndex`；`e = (nth&1, nth>>1)`：`e.x` 选左右，`e.y` 选尾/头；`end = e.y>0.5`；`mid = end ? 头 : 尾`，`half = end ? plane : shape`（头尾各自的半宽向量，**尾端更窄，所以是梯形/锥形笔画**）；`corner = half*(2e.x−1)`；沿 `way`（尾→头的单位方向）向外各延长一个 `cap=wide`（圆角用）；法线方向 `across=out*wide`。所以 4 个顶点＝一个沿速度拉长的、两端带圆角余量的条带，片元里用 `r²=x²+over²`（`over` 是超出两端的部分）把四边形裁成圆角胶囊，`soft=(1−r²)` 作为边缘软化。
- **小笔画变三角形**：屏幕像素数 `pixels<8` 且长度不足半宽两倍时，`small=true`：只用顶点 0..2（`min(vertexIndex,2)`，顶点 3 退化重复），用三个顶点构成一个**足以包住圆盘的大三角形**（顶点偏移 `√3·(±…)` 乘 `(wide+0.5·long)`），省一个顶点，且避免四边形对角线接缝。
- 光照放在**顶点**：每粒子只有 4（或 3）次，算 `lampsRound`（灯）、`sunReach`（太阳阴影）、`skyShare`（天空遮蔽）、`fogSeen/airBehind`（雾），把结果经插值传给片元（`lit`、`lamps`、`side`、`add` 等 7 个 vec4 varying）。雾补偿：`c.add = air.rgb − behind.rgb`，`c.rgb.a=(1−air.a)/behind.a`：粒子自己的发光按粒子前面的透射衰减，并补上“粒子前雾 − 粒子后雾”的差，使得叠在已含雾的背景上颜色正确（推断：由变量名与用法看出，作者没注释）。
- 烟类（像素数 >10 的拖尾胶囊）：采样 `fxPuff` 的 13 帧用的帧号 `fract(age*0.28/√wide + hash)`，旋转角由行 `seed` 决定（`0054` 约 121–140 行）。

### 5.4 笔画绘制（片元，`0055`）

- 圆角胶囊裁剪与软边 `soft=1−r²`；`r2>=1` 直接丢。
- **软粒子**：读深度纹理换算成线性距离 `stands`（`depth_at_`，含相机 fov、反向 Z `front_`），`fades = smoothstep(0,1,(stands − 粒子距离)/(0.5*半宽))`：粒子穿过几何体时按半宽的一半渐隐，同时保留硬件深度测试（粒子在几何体后面的部分被测试丢掉）。
- 伪球面法线：`ball=(x0, along, √soft)`，用于方向光（太阳、灯）与“上方”天光的明暗。
- 效果各自 `pixel` 段：烟用 `shade = sat(shade*3.2−0.9−0.9*noise(uv*2, seed*40))` 用梯度噪声“蚀刻”边缘；wispfire 碎块是方形，`shade=ramp(1,0.85,max(|u|,|v|))`。
- 输出：`overWhite(rgb*shade)*雾透射 + max(body*受光 + 雾差,0)*hides*…`，alpha＝`hides`，`<0` 表示自发光，`hides = 亮度/(1+亮度)`（亮度越高越不透明）。**预乘 alpha**，所以火星这类自发光粒子能得到“加法般”的叠亮，而烟是遮挡。最后 `finite_` 把 NaN/Inf 清零、夹到 ±64512（`0055` 尾）。第二个输出 `id` 在单目标管线中被忽略（拾取变体用）。
- `overWhite`：超过 1 的亮度做保色相的软压缩（`k=0.7−0.7/m`），避免火星过曝成白点。

### 5.5 噪声与成本

| 噪声 | 构造 | 估计成本 |
|---|---|---|
| `fxNoised`（`0065`/`lang.js:1468`） | 3D 梯度噪声：8 个角点各用一个 32 位整数哈希（三个大质数乘各轴再异或，`fxLot` 取三个 10 位分量，范围 [−1,1]³，非单位向量），五次多项式 `6t⁵−15t⁴+10t³` 插值，同时解析输出**梯度**（4 通道：值＋∂x∂y∂z），乘 1.4 归一 | 约 8 次整数哈希＋约 100–150 次浮点运算（推断，未实测） |
| `fxCurl`（`0065`） | 两次 `fxNoised`（第二次偏移 (17.3,−9.1,5.7)），取各自梯度，`cross(梯度A, 梯度B)`：两个标量场梯度的叉积是**无散度**的（等价于旋度 ∇×(A∇B)），不需要有限差分 | 2×`fxNoised`，每个粒子每步一次 |
| `fxNoise`（`0055`、`lang.js`） | 只要值的版本，8 角点循环，权重乘积求和 | 约 `fxNoised` 的 70% |
| `fxFbm` | 4 个八度，频率 ×2.03/4.11/8.27 | 4×`fxNoise` |
| `tiledNoise`/`tiledWorley`（`noise/tiled.js`） | 可平铺：格号对周期 `round` 取模再哈希，3D 值噪声 8 角点平滑插值（返回 4 个 0..1 数）；Worley 取 27 个邻格的最近点，返回 `1−距离` | 8 与 27 次哈希，仅用于烘焙到 3D 纹理（`lib/fog/near.js:84-86` 的雾粒度），不在逐帧像素路径 |
| CPU `noise2/noise3`（`noise/noise.js`） | Perlin：2D 用 16 个单位圆方向、3D 用 12 个立方体边方向，整数哈希 `imul` | 地形、云遮、植被散布使用（`land/ground.js`、`geometry/scatter.js`、`look.js`），不是粒子 |

噪声被注册为 `noise/fbm/curl` 内置函数供效果语言使用（`lang.js:1480`）。另有一个粒子外的用途：`fxGiven`（`airs.js`）里用 `fxNoise` 驱动火的燃料团块与湍流；那属于流体空气（`lib/fog/flow.js`），归环境专题。

---

## ⑥ 对孤帆的适用性

### 6.0 孤帆粒子现状（CodeGraph 查证：`src/render/passes/atmosphere.js`、`camp-fire.js`、`breakers.js`、`src/vessels/sailing.js`）

| 孤帆项 | 更新方式 | 绘制 | 位置 |
|---|---|---|---|
| 飞沫 `spindrift`（风吹海浪飞沫）与浪尖水滴（`breakerLips.spray`、`FS_SPINDRIFT`） | **全在着色器里按时间解析求位置**，CPU 只传 `uT`、风、浪、强度等 uniform；点数上限 `aerosol 30/48` + `drops 72/132`，每点 `21×21×2` 实例 | `gl.drawArraysInstanced(POINTS, 0, aerosol+drops, 21*21*2)`，预乘 `ONE, ONE_MINUS_SRC_ALPHA`，不写深度 | `atmosphere.js:101-127` |
| 雨线 | 着色器里按实例号解析，`count = 13200·rain^0.82·profile` | `TRIANGLE_STRIP`，4 顶点 × (576+count) 实例 | `atmosphere.js:184-207` |
| 船首水片 `bowSheets`、过船首飞沫 `Spray.drawOverBow` | CPU 更新 `Spray.sheets`，每帧 `updateBuffer` 上传 | 三角形实例化 | `atmosphere.js:214-221` |
| `pts` 点精灵（飞溅、`Spray.p/sz/v`） | **CPU 更新**，最多 `SPRAY_N=2400` 个槽，`pointsDirty` 时 `updateBuffer` 三个小缓冲（位置、大小、速度） | `drawArrays(POINTS)`，环形缓冲按顶点号升序分两段画，“保留原有透明混合顺序” | `sailing.js:451-650`，`atmosphere.js:223-247` |
| 鲸喷气 `Whales.drawBreaths`、海洋雪 `marine snow`、`glow` | 各自模块，同样是点精灵 | 点精灵 | 未逐个展开（`rg` 可定位，非本专题重点） |
| 营火 `CampFirePass` | 着色器里解析的体积（小分辨率体积 FBO + 颜色合成，含烟色，`campVolumeFS` 步进深度） | 全屏小 FBO＋上采样合成 | `camp-fire.js:15-` |
| 碎浪 `breakerLips` | 网格 `BREAKER_RIBS×BREAKER_ROWS` 事件驱动，CPU `BreakerEvents.collect`，档位 `sectors<192` 或窄屏则关 | 索引网格，两档共用顶点缓冲 | `breakers.js:17-71` |
| 航行灯光晕 | 未在本次范围查到独立粒子；推断为屏幕空间光晕 | — | 未确定 |

结论：孤帆的粒子**大部分已经是“着色器里按时间解析”**（飞沫、雨、浪尖水滴），这是比 Spawn 的有状态积分更省的方案：无状态、无缓冲、无同步、无池管理。只有 `pts`（2400 个槽）和少量水片由 CPU 更新。

### 6.1 GPU 计算着色器更新粒子：值不值得

- **画质收益：小**。Spawn 的积分器带来的是 curl 噪声湍流、粒子间持续的有记忆运动（烟团上升后被风卷）。孤帆的粒子主体是海面飞沫和雨：它们的运动是风、浪的解析函数，不需要记忆；无状态解析反而在暂停/回放/时间跳变时更稳。烟与火（营火）已用体积着色器。唯一的受益者是**有生命周期的离散事件**（船首破浪飞溅、鲸喷气、碰撞溅水）：它们现在在 CPU 上更新 ≤2400 点，也就每帧 ~28 KB（2400×(4+1+3)×4 B）的上传，在 2K 帧 ≤2–3% 里更是小头。
- **性能收益：几乎为零，甚至为负**。CPU 更新 2400 点是微秒级；GPU 方案要加 7 个派发（Spawn 约 20 µs CPU 编码、微秒级 GPU）和 4 个大缓冲，核显上这是净增加。孤帆的瓶颈是像素着色（海面 48%），粒子 ≤2–3%，上限收益 ≤2–3%。
- **工程与维护成本：高**。要引入池、乒乓、WGSL 内核、CPU 同步、唤醒位；Spawn 为此写了一门语言和编译器。孤帆没有数万粒子的需求。
- **显存与核显风险**：小（几百 KB），但**Spawn 自己的注释表明大量内联噪声的程序在 Adreno 830 上编不出来**（`lang.js:1489`），说明在移动 GPU 上要谨慎。
- **建议：没必要**。保持“解析优先、CPU 少量有状态”的混合；除非将来出现需要成千上万个有碰撞、有记忆的粒子（比如岛上的大规模烟火），否则不迁移成 GPU 积分。

### 6.2 点精灵改实例化四边形（Issue #152 第 2 节）：**缺失且必须做**

WebGPU 没有 `POINTS` 的大小（`gl_PointSize`）。孤帆的 6 个点精灵程序（glow、marine snow、pts、浪尖水滴、鲸喷气、飞沫）都要改成实例化四边形。Spawn 的做法给出了可抄的要点：
1. 顶点着色器里用**顶点编号**生成角点，绘制 `draw(4, N)`、`triangle-strip`，不需要顶点缓冲（孤帆现有的 `emptyVAO + drawArraysInstanced` 的雨线已是这个形态）。
2. 小粒子（<2 px）：亮度乘 `px/2`、尺寸拉到 2 px，避免闪烁（Spawn `fxPoint`）。孤帆的点精灵在 WebGL 里有大小钳位（驱动相关），这样做在 WebGPU 中行为一致。
3. 小笔画用一个大三角形替换四边形（省一个顶点、无对角线接缝），收益很小，可选。
4. 软粒子：片元里用线性深度比较渐隐；孤帆已有 `RT.sceneDepth` 纹理（雾 pass 里已采样，`atmosphere.js:152`），可以直接复用。

### 6.3 透明排序：是否需要

- Spawn：因为烟、蒸汽是**遮挡型**半透明，必须从远到近；用了 1024 桶计数排序（三步内核，约 3 个小派发）。
- 孤帆：飞沫、雨、雪、水滴、光晕几乎都是**预乘、自发光/近加法**（`ONE, ONE_MINUS_SRC_ALPHA` 但亮度叠加），顺序对结果影响小。`pts` 里的代码注释已经把“保持确定性形状和原有透明混合顺序”写成约束，说明现有的是**槽位号序**而不是深度序；这是可接受的。营火烟是体积着色器内部排序（沿射线），不需要。**结论：不需要透明排序**。只有未来出现大量大块、低亮度、遮挡型烟（比如烟囱烟、火山灰）才考虑，那时用 Spawn 的“对数深度桶＋计数排序”（约 60 行 WGSL）最合适，不要用位图排序。
- 反例提醒：Spawn 桶内不稳定（原子竞争），如果粒子有明显层次差异会闪；桶宽 1.6% 在 100 m 处约 1.6 m，对烟团够用。

### 6.4 粒子灯光是否值得

- 孤帆的发光粒子：营火火星（营地）、航行灯光晕。这些已经由**真灯**（营火有体积和 uniform 点光；航行灯有光晕）覆盖，粒子数少，没有“数千个小光源”的场景。
- Spawn 的做法对“多个小光源”很有价值（把成百上千个火星压成几盏灯、再放进格子），但孤帆没有这种内容。**没必要**。
- 若将来要在夜间航行加“水面磷光（bio）发光粒子照亮船体”，更简单的做法是把磷光总量作为一个环境光 uniform（孤帆已有 `BIO` 颜色项参与 `diffuse`，`atmosphere.js:209-211`），不需要灯格。

### 6.5 火焰、烟

- Spawn 的 `flame.js`（11 个垂直圆柱广告牌，每个由两层 2D 值噪声做上升流动，4 段色带，预乘亮度超 1）的思路与孤帆营火已有的体积着色器重叠，孤帆更精细；**没必要**换。可借鉴的细节：广告牌只绕竖轴转向（用相机 `right` 的水平分量），火苗的宽度剖面 `0.8*(1−y)^0.72*smoothstep(−0.12,0.2,y)`，以及噪声沿 y 反向滚动（`y−t*速度`）这套便宜的火舌形状。
- `wisp.js` 是体素化鬼火小生物（0.075 m 的盒堆叠、逐顶点摆动，不透明），与孤帆无关。
- 烟团烘焙到 3D 纹理再用 6 方向梯度光照，是**低成本伪体积烟**的好办法，适合未来的烟囱烟或船炊烟；本阶段不迁移（迁移期只迁 API）。

---

## ⑦ 可独立实现的原创伪代码与方案

### 7.1 顶点编号生成的实例化四边形（替换 `gl.POINTS`）

```wgsl
// 每个粒子一个实例，4 个顶点，triangle-strip。无顶点缓冲。
struct Sprite { pos: vec3f, size: f32, color: vec4f }       // 预乘颜色
@group(1) @binding(0) var<storage, read> sprites: array<Sprite>;
struct U { viewProj: mat4x4f, right: vec3f, up: vec3f, focalPx: f32, viewport: vec2f }
@group(0) @binding(0) var<uniform> u: U;

struct VOut {
  @builtin(position) clip: vec4f,
  @location(0) uv: vec2f,          // -1..1，片元里画圆
  @location(1) color: vec4f,
  @location(2) viewDist: f32,
}

@vertex fn vs(@builtin(vertex_index) vi: u32, @builtin(instance_index) ii: u32) -> VOut {
  let s = sprites[ii];
  let corner = vec2f(f32(vi & 1u), f32(vi >> 1u)) * 2.0 - 1.0;   // (-1,-1) (1,-1) (-1,1) (1,1)
  let clip0 = u.viewProj * vec4f(s.pos, 1.0);
  // 像素直径：世界尺寸 * 焦距 / 深度；小于 2 px 时放大到 2 px 并按面积比调暗
  let px = s.size * u.focalPx / max(clip0.w, 0.01);
  let grow = max(2.0 / max(px, 0.01), 1.0);
  let dim = min(px * 0.5, 1.0);
  let half = 0.5 * s.size * grow;
  let world = s.pos + (u.right * corner.x + u.up * corner.y) * half;
  var o: VOut;
  o.clip = u.viewProj * vec4f(world, 1.0);
  o.uv = corner;
  o.color = s.color * select(1.0, dim, px < 2.0);
  o.viewDist = clip0.w;
  return o;
}

@fragment fn fs(in: VOut) -> @location(0) vec4f {
  let r2 = dot(in.uv, in.uv);
  if (r2 >= 1.0) { discard; }
  let soft = 1.0 - r2;
  return in.color * (soft * soft);          // 预乘，blend: one / one-minus-src-alpha
}
```

实现要点：预乘混合 `src=one, dst=one-minus-src-alpha`（颜色与 alpha 同）；深度只测试不写（`depthWriteEnabled=false`, `depthCompare` 按孤帆的 Z 约定）；点大小由 uniform 的 `focalPx` 控制，保证与原 `uPixH`/`uFocal` 语义一致；CPU 更新的 `pts` 把三个缓冲合成一个结构体缓冲，用 `writeBuffer` 一次上传；环形槽位按“升序分两段画”改成 `draw(4, count, 0, firstInstance)` 分两次，混合顺序不变。

### 7.2 沿速度拉长的胶囊（雨线、浪尖水滴的拖尾）

```wgsl
// tail/head 为世界坐标，halfW 为头部半宽；尾端半宽 0.45*halfW（锥形）
let end = f32(vi >> 1u);                   // 0 尾，1 头
let side = f32(vi & 1u) * 2.0 - 1.0;
let way = normalize(head - tail);
let eye = normalize(camPos - mix(tail, head, end));
let across = normalize(cross(way, eye));
let w = mix(0.45 * halfW, halfW, end);
let cap = halfW;                           // 两端各延长一个半宽，片元里裁成圆角
let along = select(-cap, cap, end > 0.5);
let world = mix(tail, head, end) + across * side * w + way * along;
// 片元用 over = max(max(-s, s - len), 0)/halfW，r2 = x*x + over*over 裁圆角
```

### 7.3 软粒子渐隐（用已有场景深度）

```wgsl
let sceneDist = linearDistance(textureLoad(sceneDepth, pixel, 0));  // 与粒子同一单位
let fade = smoothstep(0.0, 1.0, (sceneDist - in.viewDist) / max(0.5 * radius, 1e-4));
```

### 7.4 透明排序（若将来需要）：对数深度桶计数排序，三个小内核

```
bucket = round(clamp(1 - log2(20 * dist) / 12, 0, 1) * 511)       // 511 最近
1) 绘制笔画时 atomicAdd(hist[bucket])            // 与写笔画同一内核
2) 前缀和：1024 线程，每线程累加至多 15 个簇和 + 31 个桶计数
3) 排序：每笔画 pos = atomicAdd(starts[bucket], 1); order[pos] = i
绘制实例 i 读 order[i]，order 升序即从远到近
```

### 7.5 若一定要 GPU 积分（不建议当前做）：最小环形池

池分段，每段一个效果，行 j 判断本步是否出生：`k` 区间由 `ceil(now*rate)` 得到，`c=(offset+k0) mod n`，`d=(j+n−c) mod n`，`k=k0+d`，`k<k1` 则在这一行出生，出生粒子 `age = dt*(1−(k−k0+0.5)/(k1−k0))`。无原子、无空闲表，死行不处理。

---

## ⑧ 实施成本与验证方法

| 事项 | 成本 | 验证 |
|---|---|---|
| 点精灵 → 实例化四边形（6 个程序） | 每个程序顶点着色器改写＋管线声明，约 0.5 人日/个；迁移期只迁 API，画面要与 WebGL 版本逐像素接近 | 同一时刻同一相机截图对比（飞沫、雨、水滴）；小点（<2 px）闪烁检查；旋转相机看边缘；`ONE, ONE_MINUS_SRC_ALPHA` 与现有一致；核显（M3 之外的 Intel/Adreno）看填充率 |
| 软粒子（可选，迁移之后） | 小：复用 `sceneDepth` | 船首飞沫穿过海面时是否仍有硬边 |
| 透明排序 | 暂不做 | 若做：先看是否有遮挡型大粒子，排序抖动用 1% 深度桶观察 |
| GPU 积分/粒子灯 | 不做 | — |

**验证 Spawn 结论本身的建议**：抓取里没有 GPU 时间戳，要核实“粒子在满载下的成本”，需要重新抓一个有数千粒子的世界；本页所有性能数字均为推断或 CPU 编码时间。

---

## 已读文件

- `engine/pretty/lib/fx/`：`airs.js`（全读）、`crowdsize.js`（全读）、`effects.js`（全读）、`rows.js`（1–130 行）、`sets.js`（1–200 行，其余仅按函数名查看）、`laid.js`（1–60 行与结尾导出，生成器主体 60–307 行未细读）、`lang.js`（1–30 行、1456–1530 行内置函数库；语言文法与编译器主体 30–1455 行未逐行读，只按关键字检索）。
- `lib/noise/noise.js`、`lib/noise/tiled.js`、`lib/flame.js`、`lib/wisp.js`（全读）；`lib/fog/near.js:76-92`、`lib/land/loose.js:23-32` 仅为确认噪声与火焰引用。
- 最终 WGSL：`0038`、`0039`（仅查 quad）、`0054`（44–148、592–762、1149–1300 行）、`0055`（全读）、`0056`/`0057`（未读 WGSL，只读 JS 源）、`0060`、`0061`、`0065`、`0075`、`0078`、`0079`、`0080`、`0081`、`0082`、`0087`（全读）、`0088`（尾部）。
- 数据：`FRAME.md:1-80`、`SHADERS.md`/`PIPELINES.md` 中 fx 相关条目、`BUFFERS.md`、`TEXTURES.md`、`BINDGROUPS.md` 相关行、`frame_trace.json`（脚本统计：每帧 fx 派发、工作组、cpuMicros、写缓冲）、`buffers.json`（脚本过滤）、`pipelines.json`（脚本取 fx/flame/wisp 条目）、`device.json`。
- `ai-kit/05_SCENE_AND_GEOMETRY.md` 第 8 节（用作定位，并已更正其中“63/230 帧”的说法）。
- 孤帆：CodeGraph 查 `drawSpindrift`、`drawRainAndSpray`、`CampFirePass`、`breakerLips` 的 `atmosphere.js:84-268`、`breakers.js:1-71`、`camp-fire.js:12-20`；`sailing.js` 的 `SPRAY_N` 与 `pointsDirty` 行号。

## 未确认

1. 笔画绘制的**实例数**从哪里来：`fxCount` 没有被任何着色器写成间接绘制参数；顶点着色器只用 `i >= run.y` 兜底。若实例数＝run 容量，则 `fxOrder` 超出本帧计数的槽位会读到上一帧残留（会画出旧笔画），这与观察不符，所以实例数大概率由引擎的“绘制记录/the cut”按计数设置。`fx.js`/`show.js`/`strokes.js` 的 JS 不在包内：未确定。
2. 笔画与池的**满载容量**：本抓取池 128 行、笔画每 run 128；上限（池 65536 行）已知，笔画容量上限不知道。
3. **GPU 时间**：没有时间戳，没有任何粒子管线的 GPU 耗时。
4. `fxLampRest`、`fxPuffLights/Thicks` 在抓取里未绑定，行为按代码阅读推断，没有运行证据。
5. `flame.js` 的 `vertexCount=6` 与 `quad_h_` 只取 4 点的关系（最终 WGSL `0038` 的 `quad_h_` 为 `(i&1, i>>1)`，若顶点 4、5 参与绘制则 y 会到 2）：未确定实际每个实例画几个顶点。
6. 第二个 scene pass 复制深度的细节（`frame/frame.js in_` 的世界钩子默认行为）按 `0088` 与资源 id 推断，未对着 JS 源确认。
7. `wisp.js` 的最终 WGSL（`0056/0057`）未读，对其行为的描述来自 `wisp.js` JS 源；该管线本抓取未绑定。
8. 孤帆的鲸喷气、marine snow、glow、航行灯光晕的具体更新方式没有逐个读（它们不影响结论，但迁移时需逐个检查点大小钳位行为）。
