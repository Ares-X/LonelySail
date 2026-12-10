# 风暴海面、雨、闪电与云：开源参考项目对照

研究日期 2026-12-11，孤帆基准 `release/next` `f04316f`（#546 合入后，含 #545 船内海面压到舷边以下）。

这份笔记把 Issue 里引用过的开源 three.js/WebGL/WebGPU 项目按专题读了一遍，对照孤帆现在的实现，挑出真实感收益相对成本最高的几项，供渲染线程逐项开小 PR。原生 WebGPU 参考引擎的研究见 [webgpu-reference/](webgpu-reference/README.md)，这里不重复，只在结论冲突时引用。

阅读方式：只读源码，没有运行任何参考项目。文中的成本都是估计，没有在孤帆上测过；标“实测”的数字来自孤帆已有的测量或 PR 记录。

## 1. 参考项目与许可

| 项目 | 固定版本 | 许可 | 能否借鉴代码 | 出现在 |
| --- | --- | --- | --- | --- |
| [natural-disasters](https://github.com/Token-Gremlin/natural-disasters/tree/d2bae38301ff43bc1d43bfdfd9477a552ca5420b)（Davi / Token-Gremlin） | `d2bae38` | MIT | 可以，保留版权声明 | #88 #113 #265 #270 |
| [Ultra-Water](https://github.com/Humpalumps/Ultra-Water/tree/30ea65ecb0a66b137aa200d099965634bdd84d51)（Humpalumps） | `30ea65e` | MIT | 可以；`THIRD_PARTY_NOTICES.md` 里的 Hoskins 哈希、three.js Sky/AgX、Hillaire 片段要一并保留通知 | #109 #110 #111 #114 |
| [open-water](https://github.com/Leonxlnx/open-water/tree/3d1adaa1154f98e639a6c6e0f7c514bbeb0496b8)（Leonxlnx） | `3d1adaa` | 代码 MIT，`assets/audio` 不在授权内 | 代码可以，录音不用 | #88 #111–#114 |
| [SeedOcean](https://github.com/reed-soul/SeedOcean/tree/115e0ba0d79c46fcb1a0fe27df2046651aa2c103) | `115e0ba` | MIT（FFT 部分注明改自另一 MIT 项目） | 可以 | #114 |
| [three-geospatial](https://github.com/takram-design-engineering/three-geospatial/tree/b012ad06d858fc035d88aacfd73f092f93c994e4)（Takram，`packages/clouds`、`packages/atmosphere`） | `b012ad0` | MIT；Bruneton 着色器为 BSD-3，`webgpu/ShadowLengthNode*` 源自 Intel 的 Apache-2.0 代码 | 可以，按文件保留各自许可；Apache 部分要带 NOTICE | #88 |
| [codevember-2026 / 21-bolt](https://github.com/akella/codevember-2026/tree/16f83bfd4dc091b48f6b673a8023852d35d588f4/21-bolt) | `16f83bf` | 仓库没有 LICENSE | 只借思路，不复制代码 | #254 |
| [WebGL-Fluid-Simulation](https://github.com/PavelDoGreat/WebGL-Fluid-Simulation/tree/a2d292931f19d9b3b9f564e23e6c32729d2121c3) | `a2d2929` | MIT | 可以（#259 已摘录双缓冲） | #259 |
| [Crest](https://github.com/wave-harmonic/crest) | — | Unity 项目 | 只借思路 | #111 #259 |

几项共性先说清楚：

- 这些项目都没有船体与海面的接触处理。没有船内海面裁剪、舷边上浪、船首波或 Kelvin 尾波（Ultra-Water 只有漂浮物的浮力和落水波纹，SeedOcean 只有一张 CPU 写的尾迹贴图）。孤帆的 #258/#259/#262 只能自己设计，第 3 节第 4 项给的是这类思路。
- 三个海面项目（natural-disasters、Ultra-Water、open-water）都用 FFT，孤帆用 CPU/GPU 共用的解析波。FFT 的取舍见第 4 节。
- 闪电、雨幕、雾在 open-water 和 natural-disasters 里写得最完整，云在 three-geospatial 和 natural-disasters 里最完整。

## 2. 我们现在的做法（摘要）

| 方面 | 孤帆现状 | 位置 |
| --- | --- | --- |
| 波浪 | 3 道涌浪 + 13 道风浪 + 1 道涌潮的 Gerstner 类解析波，CPU 与 GPU 共用；CPU 用 5 次牛顿迭代反解水平位移给浮力 | `src/world/waves.js`、`ocean.vert.wgsl:390-409` |
| 细节法线 | 1024² 静态谱细节烘焙 + 每帧 512²/32 m 平铺细浪 | `ocean-spectral-detail.frag.wgsl`、`ripple-bake.frag.wgsl`（#542） |
| 白浪 | 水平 Jacobian 阈值；大风时加浪唇、溢流、残沫、风撕沫；“残沫”只是在顶点里回看同一水团 0.85 s 和 2.4 s 前的挤压，上限 0.61，没有历史缓冲 | `ocean.frag.wgsl:4702-4812`、`ocean.vert.wgsl:396-399` |
| 浪唇与飞沫 | 每 40 m 格一个破浪事件，最多 12 个，低档和窄屏关闭；碎浪水滴 32 粒/事件；风吹浪花；船首水片与 2400 粒飞沫 | `src/world/breaker-events.js`、`src/render/passes/breakers.js` |
| 近船 | 顶点船首波与艉部隆起；#545 把甲板投影内高于舷边的海面顶点压到舷边以下；片元挖掉船内海水；尾迹是 39 个点的折线，海面片元逐像素扫描 | `ocean.vert.wgsl:425-449`、`ocean.frag.wgsl:3822-3880`、`src/world/trail-and-storm.js:23-95` |
| 雨 | 最多约 1.4 万条实例雨丝，随真风与阵风偏斜；相机 9 m 内 24×24 格的落水溅点；远处雨幕是 56 步行进烘进 1536×384 条带图集，16 条轮流刷新 | `rain.vert.wgsl`、`offshore-air.frag.wgsl`、`src/world/weather.js` |
| 闪电 | 24 段主干 + 2 条 6 段分支；点光源 `uStrike`，按 400 m 尺度平方衰减照亮云内行进样本、海面、船、雨、雾；曝光窗口内积分闪光；雷声按 343 m/s 延迟定位 | `src/world/trail-and-storm.js:96-230`、`lightning-channel.*.wgsl`、`sky.frag.wgsl:450` |
| 云 | 逐像素解析的分层云（雨云层 8 步、积云 12 步等），半幅绘制后直接双线性放大，没有时间累积；倒影探针 512×128，按 1/12 s 或天气变化刷新 | `sky.frag.wgsl`、`sky-upsample.frag.wgsl`、`src/render/passes/atmosphere.js:66-111` |
| 雾与大气 | 8 组按太阳高度插值的天空颜色表；海面远处按 1.5–14 km 混向地平线色，再叠一层指数雾；低空海雾 320 px 宽、28 步行进，无时间累积 | `src/world/sky.js`、`ocean.frag.wgsl:5871-5880`、`low-sea-mist.frag.wgsl` |

## 3. 建议，按“真实感收益 ÷ 成本”排序

每项写明参考出处、对方做法、我们的做法、改法、预计成本和许可结论。“小 PR”指一个 PR 可完成、改动集中在一两个文件。

### 第 1 项　闪电照进倒影和雨雾（小 PR，2 个）

- 参考：open-water [`src/sky/atmosphere.js` `fogRadiance` L379-388](https://github.com/Leonxlnx/open-water/blob/3d1adaa1154f98e639a6c6e0f7c514bbeb0496b8/src/sky/atmosphere.js#L379-L388)，雾里的闪电散射是有方向的：`0.2 + 2.2·pow(dot(dir, flashDir), 8)`，朝闪电方向的雨雾亮得多；[`src/main.js` L220-228](https://github.com/Leonxlnx/open-water/blob/3d1adaa1154f98e639a6c6e0f7c514bbeb0496b8/src/main.js#L220-L228) 用 `1e8 cd / (d² + 300²)` 除以当时的太阳或月亮照度，白天的闪电几乎照不亮场景，夜里压过月光。海面在 [`water.js` L226/L339/L349](https://github.com/Leonxlnx/open-water/blob/3d1adaa1154f98e639a6c6e0f7c514bbeb0496b8/src/ocean/water.js#L339) 让菲涅耳反射也跟着闪。
- 我们：`voyage-uniforms.js:52,55` 给倒影探针强制 `uFlash = 0`、`uStrike` 失效，所以云被照亮时海面倒影里的天空不闪，只有海面直接受光的一项在闪。低空海雾和远处雨幕接收 `uStrike`，但按点光源各向同性衰减，没有朝向闪电的前向散射峰。
- 改法：
  1. 闪光期间（`Storm.flash > 0.001`）倒影探针照常接收 `uFlash`/`uStrike`，并在闪光开始和结束各强制刷新一次，避免 1/12 s 的刷新节拍把闪光截掉一半。只动 `voyage-uniforms.js` 和 `updateSkyReflection` 的刷新条件。
  2. 在 `low-sea-mist` 与 `offshore-air` 的雨雾散射里加上述方向项（只用 `uStrike.xyz` 与视线夹角，一个 `pow`）。同时核对闪光强度与环境照度的比例：白天风暴里闪电应弱，夜里应强，现在两者共用一个 `flash` 标量。
- 成本：探针只在闪光的约 0.2–0.5 s 内多刷几次，每次一个 512×128 天空绘制；方向项每像素几条 ALU。估计整帧开销可忽略（未测）。
- 收益：夜间风暴里最显眼的一处不一致（云亮而海面倒影不亮）消失，雨幕朝闪电方向发白，空间感更强。对应 #113。
- 许可：思路与公式来自 MIT 代码，按孤帆的单位重写，不需复制代码。

### 第 2 项　闪电通道：概率分叉与云内横走（小 PR）

- 参考：natural-disasters [`src/weather/Lightning.js` `strike` L148-182、`_grow` L185-214](https://github.com/Token-Gremlin/natural-disasters/blob/d2bae38301ff43bc1d43bfdfd9477a552ca5420b/src/weather/Lightning.js#L148-L214)：递归中点位移，初始抖动 0.42·高度、每层 ×0.55，深度 <3 时以 0.42 的概率长分叉（长 0.35–0.8 倍，亮度减半），另加 2–4 条沿云底横走的“云内爬行”分支；最多 2048 段，实例化朝向相机的条带，核心 `exp(-26r²)` 加光晕 `exp(-2.4r²)`。open-water [`src/fx/lightning.js` L96-137](https://github.com/Leonxlnx/open-water/blob/3d1adaa1154f98e639a6c6e0f7c514bbeb0496b8/src/fx/lightning.js#L96-L137) 类似，8 层、分叉概率随高度递减，条带宽度不小于 1.6 px 并按覆盖率补偿亮度；同文件 L139-167 的每次回击亮度是 `0.028·e^(-a/0.028) + 0.0375·e^(-a/0.15)` 两段指数，回击之前还有梯级先导的闪烁。21-bolt（无许可，只借思路）用介电击穿式的格点生长，分支亮度按子树大小 `(n/12)^0.8` 缩放，并把通道当成线光源照亮云块。
- 我们：固定 36 段（24 段主干 + 2 条 6 段分支），`roll` 类是 420 m 的横向片状通道；照明是放在通道上一点的点光源。
- 改法：在 `Storm` 生成通道时改为递归中点位移加概率分叉与云内横走分支，段数上限放到约 256，分支亮度按子树大小缩放；照明从一个点改为沿通道取 2–3 个点（云底入口、中段、触海点）作为光源，`uStrike` 扩成小数组。回击时间与雷声已共用 `lightningStrokes`，不需要改。
- 成本：几百段实例化条带，CPU 生成只在落雷时做一次；光源从 1 个变 3 个，受光的着色器多两次平方衰减。估计整帧 <1%（未测）。
- 收益：通道形状从“折线”变成真实的树状放电，云底被横走分支照出一片；多点光源让云塔从侧面被照亮，而不是只亮一团。对应 #113。
- 许可：natural-disasters 与 open-water 为 MIT，可以直接改写；21-bolt 只引用思路。

### 第 3 项　世界空间泡沫场：累积、衰减、随风漂移（中等 PR，可拆 2 个）

- 参考：open-water [`src/ocean/ocean.js` L226-247](https://github.com/Leonxlnx/open-water/blob/3d1adaa1154f98e639a6c6e0f7c514bbeb0496b8/src/ocean/ocean.js#L226-L247)：`foam = prev·exp(-decay·dt) + max(thresh − J, 0)·gain·dt`，上限 3；上一帧泡沫按风漂移速度（0.035·U）做半拉格朗日回溯，用 Catmull-Rom 而不是双线性重采样，条纹不会被抹糊；另有一个 0.4 s 寿命的“正在破碎”通道给飞沫用。阈值按风速查表（[`src/weather.js` L99-109](https://github.com/Leonxlnx/open-water/blob/3d1adaa1154f98e639a6c6e0f7c514bbeb0496b8/src/weather.js#L99-L109)），用 Monahan 白冠覆盖率 `W = 3.84e-6·U^3.41` 校准。natural-disasters [`src/ocean/OceanFFT.js` L312-343](https://github.com/Token-Gremlin/natural-disasters/blob/d2bae38301ff43bc1d43bfdfd9477a552ca5420b/src/ocean/OceanFFT.js#L312-L343) 的源项是 `max(折叠, 陡度 × 背风 × 峰顶门)`，气泡单独一个衰减更慢的通道。Ultra-Water [`OceanSim.js` L186-193](https://github.com/Humpalumps/Ultra-Water/blob/30ea65ecb0a66b137aa200d099965634bdd84d51/src/water/OceanSim.js#L186-L193) 更简单：泡沫随 Jacobian 立刻下降、按固定速率恢复。
- 我们：没有泡沫历史，残沫是顶点里回看 0.85 s 和 2.4 s 前的挤压，上限 0.61，片元再用一张静态 1024² 膜纹理侵蚀。泡沫不会在辐合带积成长条，也不会随风漂走。
- 改法：
  1. 新增一张跟船走的环形寻址世界空间泡沫场（建议 512²、0.5 m 格、256 m 见方，R16F 两通道：残沫、气泡），每帧一个全屏小通道：在格点上用现有解析波算 Jacobian（同 `ocean.vert` 的项，不读海面网格），注入 + 指数衰减 + 风漂移回溯（Catmull-Rom）。海面片元在场内读它替代 `pastBreak/residual`，场外沿用现有解析残沫。参数按 open-water 的风速表和 Monahan 覆盖率核对。
  2. 第二步再把尾迹泡沫、船首破浪、`breaker-events` 的浪唇落点写进同一张场（#111 的“共享发射源”），删掉尾迹的逐像素折线扫描里画泡沫的部分。这一步与 #259 的局部扰动场共用环形寻址和重基逻辑，应在 #259 的接口确定后做。
- 成本：512² 场每帧一次，每格十几个波的 Jacobian，估计 M 系列 <0.1 ms、核显 0.2–0.4 ms（未测）；显存约 1 MiB（双缓冲 2 MiB）。第 2 步若能删掉尾迹扫描里的泡沫部分，可能净省（#327 记录过扫描的成本）。
- 收益：风暴海面出现成片的残沫、沿风的长条纹和随浪起伏的大理石纹，这是现在风暴海面与参考项目差距最大的一项。对应 #111、#265、#259。
- 许可：均为 MIT，可直接改写公式与参数表。

### 第 4 项　舷边上浪：把 #545 压下去的水变成可见的上浪（中等 PR，物理线程先确认数据）

- 参考：没有参考项目处理船体上浪。可借的零件：Ultra-Water [`Spray.js` L46-85](https://github.com/Humpalumps/Ultra-Water/blob/30ea65ecb0a66b137aa200d099965634bdd84d51/src/water/Spray.js#L46-L85) 的无状态弹道飞沫（带阻力 `ex = (1 − e^(−KD·age))/KD`，KD = 1.7，每帧由发射源重算位置，不存粒子状态）；[`OceanSurface.js` L184-199](https://github.com/Humpalumps/Ultra-Water/blob/30ea65ecb0a66b137aa200d099965634bdd84d51/src/water/OceanSurface.js#L184-L199) 的 Cauchy-Poisson 落水环（`k = g·t²/(4r²)`，8 个槽），可用于船首拍浪；Ultra-Water [`floaters.js` L149-202](https://github.com/Humpalumps/Ultra-Water/blob/30ea65ecb0a66b137aa200d099965634bdd84d51/src/scene/floaters.js#L149-L202) 的分格浮力与水速（位移差分，水平限 3 m/s、垂直 0.8 m/s）。
- 我们：#545 实测风暴（Hs ≈ 7.1 m）中白鹭舯部舷边 39% 的时间在海面以下，漫过高度中位 0.16–0.21 m、95 分位 1.0–1.5 m。#545 只是把船内海面压到舷边以下，舱内积水由 `deck-water` 的甲板冲刷表现。现在浪高过舷边时，画面上是外侧水面从舷边斜落，没有水越过舷墙落进船里的过程。
- 改法：
  1. 先由物理线程确认 39% 是否合理：一条小木船在 7 m 浪里舯部舷边四成时间在水下，可能说明升沉响应偏硬或吃水偏深。如果是浮力参数的问题，应先修那里（AGENTS.md：修根因）。
  2. 若上浪确实应该发生：用 CPU 已有的 `Waves.height` 沿两舷取 8–12 个点，算每段的越舷高度和相对水速，得到每段上浪流量；流量直接作为 `deck-water` 六个甲板格的进水（质量守恒已有单元测试，#432），并作为发射源驱动一层无状态弹道水片与水滴（按 Ultra-Water 的阻力弹道公式，沿舷墙内侧落下）。船首拍浪时触发一个 Cauchy-Poisson 环写进第 3 项的场或 #259 的扰动场。
- 成本：CPU 每帧十几次波高采样（已有同类采样）；水片用现有 `bow-sheets`/飞沫的实例化管线，几百个实例。估计可忽略（未测）。
- 收益：风暴里最刺眼的“浪从船身中间切过”在 #545 后变成“浪在舷外突然断掉”，这一项把它变成“绿水翻过舷墙落进船里”，而且与甲板积水、排水同源。对应 #258、#265、#262。
- 许可：Ultra-Water MIT，公式可直接用。

### 第 5 项　雨量决定能见度和雨雾亮度（小 PR）

- 参考：open-water [`src/main.js` L223](https://github.com/Leonxlnx/open-water/blob/3d1adaa1154f98e639a6c6e0f7c514bbeb0496b8/src/main.js#L223) 雨的消光系数 `β = 0.336e-3·(R·50)^0.63`（R 为 0–1 的雨量，乘 50 得 mm/h，能见度约 3.9/β）；`fogRadiance`（L379-388）里雨雾的反照率随光学厚度上升 `a = 0.46 + 0.45·(1 − e^(−τ))`，厚雨层多次散射后趋于平均辐亮度 E/π，雨把画面压灰而不是压黑；`applyFog`（L469-549）沿视线取 8 个平方间隔的样本积分雨胞光学厚度，相机自己所在的雨胞单独归一化，风暴幕前的薄雾才加大气透视。
- 我们：海面远处是固定 1.5–14 km 的地平线混合加一层 `1 − exp(−dist·uFogDen)` 指数雾，`uFogDen` 由天气给，和雨量没有物理换算；雨幕图集与雾分开。
- 改法：在 `src/world/weather.js` 里由雨量算出 β，作为 `uFogDen` 的雨分量（与海雾分量相加），并把雾色改为按 τ 混向天空平均亮度（用倒影探针最粗一级 mip 的均值，已有）。不改雨幕图集。
- 成本：几个标量和一次 mip 采样，可忽略。
- 收益：大雨时能见度按物理落到 1–3 km 量级，远处海面、岛屿和雨幕的灰度一致；也是第 1 项方向散射的底座。对应 #112、#270。
- 许可：MIT，公式直接用。

### 第 6 项　雨落海面：远处变粗糙，近处出环（小 PR）

- 参考：open-water [`src/fx/ripples.js` L9-79](https://github.com/Leonxlnx/open-water/blob/3d1adaa1154f98e639a6c6e0f7c514bbeb0496b8/src/fx/ripples.js#L9-L79)：五层抖动格点的环形波（半径 `0.012 + 0.24t` m，毛细波长 1.6–2.6 cm）加两层落点坑；像素足迹大于约 1 cm 时不画环，改成把能量折算为粗糙度 `rain·0.006`；`water.js` L248-262 另有泊松分布的落点闪光。natural-disasters [`OceanMesh.js` L526-543](https://github.com/Token-Gremlin/natural-disasters/blob/d2bae38301ff43bc1d43bfdfd9477a552ca5420b/src/ocean/OceanMesh.js#L526-L543) 是一层哈希格点高斯环，按 `exp(−0.012·dist)` 淡出。
- 我们：相机 9 m 内有实例化的溅点和回弹水珠，海面片元有 `rainSheen` 与落点事件；9 m 外的海面在大雨里没有变化。
- 改法：在海面片元的粗糙度里加一项按足迹过渡的雨粗糙度（近处画环，远处转为粗糙度并压低太阳和月亮的高光），环用一层哈希格点即可。
- 成本：每像素一次哈希格点查找，只在 `uRain > 0` 时执行，估计 <0.1 ms@2K（未测）。
- 收益：大雨时整片海面由亮变哑，这是雨天海面最主要的视觉线索。对应 #270。
- 许可：MIT。

### 第 7 项　云的时间累积（中到大 PR，先做天空层）

- 参考：natural-disasters [`src/sky/Clouds.js` L530-785、L875-1058](https://github.com/Token-Gremlin/natural-disasters/blob/d2bae38301ff43bc1d43bfdfd9477a552ca5420b/src/sky/Clouds.js#L530-L785)：云在 0.32–0.62 倍内部尺寸上画，每帧只行进每个 4×4 块里的一个像素（Bayer 顺序 + 黄金比旋转抖动），历史按存下的命中距离重投影，3×3 邻域夹取，新样本权重 0.4，Catmull-Rom 放大，相机运动时渐进低通。three-geospatial [`cloudsResolve.frag` L93-168](https://github.com/takram-design-engineering/three-geospatial/blob/b012ad06d858fc035d88aacfd73f092f93c994e4/packages/clouds/src/shaders/cloudsResolve.frag#L93-L168) 做法相同，速度取 9 邻域中最近的。open-water [`src/sky/clouds.js` L609-677](https://github.com/Leonxlnx/open-water/blob/3d1adaa1154f98e639a6c6e0f7c514bbeb0496b8/src/sky/clouds.js#L609-L677) 更简单：半幅上 2×2 棋盘格，每帧画一半，按方向重投影，再用平均云距离补风的平移，混合系数 0.08–0.14。
- 我们：云在半幅画完后直接双线性放大，没有历史；雨云层 8 步、积云 12 步，步数受限于每帧都要画满。#527 实测半幅后高档整帧 ×0.85–0.93。
- 改法：先照 open-water 的做法，对半幅天空的云层做 2×2 棋盘格行进 + 按方向重投影 + 风平移补偿（船速相对云距离很小，方向重投影对天空足够），省下的预算用来把风暴云层步数翻倍；需要命中距离的完整 4×4 方案留给以后。日月星、流星和闪电通道仍在全幅，不进历史。
- 成本：一张半幅历史纹理（2K 下约 1280×720 RGBA16F，约 7 MiB），一个重投影通道；行进像素减半。估计净省或持平，实际取决于步数提多少（未测）。风险是转镜和天气切换时的拖影，需要按 #88 的固定机位交错 A/B 验收。
- 收益：同样的成本下风暴云底的翻滚、云塔边缘和砧状云顶细节明显更多。对应 #88、#254，与 [webgpu-reference/environment.md](webgpu-reference/environment.md) 第 5 节第 1 项是同一件事。
- 许可：三个项目均为 MIT（three-geospatial 的 Apache 部分不涉及）。

### 第 8 项　晴天阳光碎光：泊松刻面（小 PR）

- 参考：Ultra-Water [`OceanSurface.js` L621-637](https://github.com/Humpalumps/Ultra-Water/blob/30ea65ecb0a66b137aa200d099965634bdd84d51/src/water/OceanSurface.js#L621-L637)：按像素足迹估计可见刻面数 λ（每平方米 2e4 个刻面），对每个格子做一次泊松抽样，再除以 λ 去调制平滑的高光波瓣，能量守恒；两级格子按 log₂ 足迹交叉淡化，3 Hz 闪烁。open-water [`water.js` L267-291](https://github.com/Leonxlnx/open-water/blob/3d1adaa1154f98e639a6c6e0f7c514bbeb0496b8/src/ocean/water.js#L267-L291) 相同思路，12 Hz，掠射时沿视线拉长。
- 我们：`ocean.frag.wgsl:5632-5640` 用两个 GGX 波瓣混合（宽波瓣 + 光滑刻面波瓣），是确定性的，没有逐格随机闪烁。
- 改法：在现有 `Dglint` 上乘 Ultra-Water 的泊松调制项。
- 成本：每像素两次哈希和一次泊松反演，只在高光显著处执行，估计 <0.1 ms@2K（未测）。
- 收益：晴天和雨后放晴时的太阳光路由一条亮带变成闪烁的碎光。不属于风暴，但成本最低，放在最后。
- 许可：MIT。

## 4. 评估过但现在不建议做的

- 整片海换成 FFT（#114）。三个参考项目都用 FFT，形状和泡沫源项更自然，但孤帆的浮力、#545 的船内裁剪、破浪事件和尾迹都依赖 CPU 与 GPU 同源的解析波。Ultra-Water 的 [`WaterQuery.js`](https://github.com/Humpalumps/Ultra-Water/blob/30ea65ecb0a66b137aa200d099965634bdd84d51/src/water/WaterQuery.js) 用异步回读，有 1–3 帧滞后；SeedOcean 只回读最粗一级且不反解水平位移。换 FFT 等于重做浮力和接触，收益不抵风险。第 3 项的泡沫场先把“看起来最像 FFT 海”的那部分补上。若以后仍要做，按 #114 的双级 128² 只做法线和泡沫、不碰几何。
- 完整体积云（three-geospatial 的 Beer 阴影图、Bruneton 预计算大气）。效果最好，但我们的云是分层解析的，换体积云等于重写天空；先做第 7 项的时间累积。
- 参考项目的雨滴粒子系统（open-water 12 万条、natural-disasters 最多 18 万条）。我们已有按真风偏斜的实例化雨丝和近处溅点，粒子数量不是真实感瓶颈。
- 镜头雨滴、湿镜头：natural-disasters 里只有未接线的 uniform，没有可借的实现。

## 5. 拆分建议

| 顺序 | PR | 依赖 | 主要文件 |
| --- | --- | --- | --- |
| 1 | 倒影探针接收闪电 | 无 | `src/render/voyage-uniforms.js`、`src/render/passes/atmosphere.js` |
| 2 | 雨雾的闪电方向散射 + 雨量换算能见度（第 1 项第 2 步与第 5 项可合并） | 无 | `src/world/weather.js`、`low-sea-mist.frag.wgsl`、`offshore-air.frag.wgsl`、`ocean.frag.wgsl` 雾段 |
| 3 | 闪电通道分叉与多点光源 | 无 | `src/world/trail-and-storm.js`、`lightning-channel.*.wgsl`、受光着色器的 `uStrike` |
| 4 | 雨落海面的粗糙度 | 无 | `ocean.frag.wgsl` |
| 5 | 泡沫场第 1 步 | 无，但环形寻址应写成 #259 可复用的模块 | 新通道、`ocean.frag.wgsl` |
| 6 | 舷边上浪 | 物理线程先确认 39% 是否合理 | `src/vessels/`、`deck-water`、飞沫管线 |
| 7 | 云的棋盘格时间累积 | 宜在 2 之后，便于一起验收风暴画面 | `src/render/passes/atmosphere.js`、`sky.frag.wgsl`、`sky-upsample.frag.wgsl` |
| 8 | 泊松碎光 | 无 | `ocean.frag.wgsl` |

每个 PR 的验收沿用 #85/#86 的做法：固定种子、天气、船型、机位和曝光，夜间暴雨（`docs/performance.md` 的灯岬暴雨 04）和白天风暴各一组，交错 A/B 计时，附连续视频而不是只附静帧。

## 6. 未确认

1. 所有成本都是按通道规模估算，没有在孤帆上测。
2. 第 1 项里“白天闪电应弱”的结论来自 open-water 的照度比，孤帆现在 `Storm.flash` 是否已经按环境亮度缩放没有逐个着色器核对。
3. 第 4 项的 39% 来自 #545 的 60 秒风暴实测，只测了白鹭和夜鸦；是浮力问题还是真实上浪，需要物理线程判断。
4. Ultra-Water 的 `shoreMap.js`、SeedOcean 的 `flow-map.js`、21-bolt 的 `drift.wgsl` 云行进部分没有通读。
5. 孤帆的 `water-column.frag.wgsl` 和 `deck-water` 是否已经接收雨水没有核对。
