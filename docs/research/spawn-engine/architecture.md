# Spawn 引擎：内核架构、帧结构、GPU 资源管理与调度

这一页讲 Spawn 自研 WebGPU 引擎的“内核”一层：GPU 设备由谁持有、管线怎么建怎么缓存、bind group / buffer / texture 怎么分配复用与释放、一帧的命令怎么编码与切成几次 `queue.submit`、场景数据怎么从 CPU 同步到 GPU、GPU 计时与按设备能力调画质的机制。材料是 Spawn 学习包 `spawn-engine-kit/`（2026-12-09 从一个真实世界 `@roundflower63cfc/game-1` 抓取，并用真实 Chrome / Apple metal-3 录下 400 次提交的 GPU 调用轨迹）。下文所有出处路径都相对 `spawn-engine-kit/`；内核是压缩代码，局部变量名无意义，文中提到的 `NF`、`Ou` 等是格式化后文件里的压缩名，只用于定位。Render Bundle 与 GPU 剔除的细节见同目录的 `gpu-driven.md`，这里只写到调度层面。

可信度标记：不加标记的结论是对着源码读到的；“推断：”是由代码结构或录制数据推出来的；“未确定：”是没查清的。

---

## 0. 一页总览

| 层面 | Spawn 的做法（一句话） | 主要出处 |
| --- | --- | --- |
| 运行拓扑 | GPU 设备、所有 GPU 对象、命令编码与提交都在沙箱 iframe “wall” 里；`draws`、`~realm` 的一部分、`~`、`makes`、`pictured` 的内嵌代码都在 wall 里执行 | `engine/live-index.json` 的 `wall` 列表 |
| 设备 | 适配器开 `timestamp-query`、`indirect-first-instance`、`rg11b10ufloat-renderable`、三族压缩纹理；HDR 显示器上画布用 `rgba16float` + `toneMapping: extended` | `ai-kit/data/device.json`；`engine/pretty/kernel/~realm.js:2158-2170` |
| 管线 | 按“描述符去掉标签后的哈希 + 代码哈希”缓存（WeakRef）；全部异步编译，有优先级与按帧时间自适应的并发上限；Safari 上用 Worker 里另开的设备预编译并用 bundle 探针校验 | `~realm.js:741-760`、`:789-1281` |
| 着色器模块 | 按代码哈希去重；建模块前裁掉入口用不到的 WGSL 顶层声明 | `~realm.js:846-871`、`:1455-1515` |
| Bind group | group 0 是全帧共享的一组资源（相机块、每程序块、实例表…），只在这些资源换了对象时重建；每个程序按位掩码取自己用到的子集，结果缓存在 WeakMap | `engine/pretty/kernel/draws.js:5094-5127` |
| Buffer | 内核缓冲按 2 倍扩容、拖延收缩；库缓冲按 1.5 倍扩容；扩容时复制旧内容、销毁旧缓冲、递增“代”号让 bind group 重建；上传按脏区间合并成一次 `writeBuffer` | `draws.js:4934-4942`、`:9076-9124`、`:9043-9056` |
| Texture | 跟屏幕比例走的纹理在尺寸变化时重建（数据纹理用拷贝保留内容）；深度目标按尺寸入池复用；1 MB 以上的分配包 out-of-memory 错误作用域；有显存预算控制器在超预算时降纹理精度和渲染分辨率 | `draws.js:8626-8672`；`~realm.js:1338-1453`、`:1914-1919` |
| 释放 | `destroy()` 被包装成“排队 + 微任务里先提交挂起的拷贝编码器再统一销毁” | `~realm.js:1584-1603`、`:1896-1902` |
| 编码与提交 | 编码完的命令缓冲排队；按时间切分（攒够 ≥1 ms 编码就先交一批）、取画布纹理前先交、帧末再交；录到每帧 1–3 次提交 | `draws.js:7337-7365`、`:11238`、`:11479-11510`；`~realm.js:1816-1820` |
| 间接绘制 | 绘制记录写进类型数组；超过 10 条就录成 bundle，列表逐字相同时回放；参数缓冲 `the cut's lists` 由剔除计算写 | `draws.js:8351-8423`（细节见 `gpu-driven.md`） |
| CPU→GPU 场景数据 | ECS 的共享内存整块镜像到一个 GPU 缓冲 `memory`；ECS 写入监听器只给“着色器会读的字段”记脏位（每个 u32 一位），每帧把脏的连续段各发一次 `writeBuffer` | `engine/pretty/kernel/pictured.js:1521`（内嵌在 wall 里执行的字符串） |
| 回读 | `what comes home`：MAP_READ 暂存缓冲池，帧末拷入、提交后统一 `mapAsync`，回调取值，从不等 GPU | `draws.js:7003-7090` |
| 计时与画质 | 257 格的时间戳查询集 “the clock”；启动时用一个合成的 ALU 负载测 `gpuBenchmark` 分数，写进所有 WGSL 的 `override` 默认值，库里按阈值 2.8 选便宜分支 | `~realm.js:1944-1946`、`:2133-2157`、`:2240-2247`、`:786`；`engine/pretty/lib/light/now.js:6-11` |

---

## 1. 运行拓扑与 GPUDevice 的持有

### ① 原理

Spawn 是一个托管别人游戏的平台，所以 GPU 被关在一个跨源沙箱 iframe（“wall”）里：页面与世界逻辑拿不到 GPU 对象，只能经 MessagePort 发指令。学习包记录了实跑时在 wall 里执行的代码：`~realm` 的一部分（198 004 字符）、整个 `draws`（436 324）、`~`、`makes` 的内嵌字符串、`pictured` 的内嵌字符串、`readback`、`slots`、`settle` 等 24 个内核 hand（`engine/live-index.json` 的 `wall` 项）。所以“主帧 vs wall”的分工是：

- 主帧（页面）：加载器、会话、界面；把 ECS 状态与输入通过共享内存 / 消息交给 wall。
- wall：持有 `GPUAdapter`/`GPUDevice`、画布上下文；跑 ECS 的一份（`~`、`makes`）、场景到绘制数据（`pictured`）、命令编码与提交（`draws`）、GPU realm（`~realm`：管线、模块、显存账）。
- Worker：物理等系统（运行时单元，`engine/runtime/`），以及 Safari 上的“预编译 Worker”（第 2 节）和“内存压力探针 Worker”（第 5 节）。

推断：GPU 相关的一切（对象创建、编码、提交、回读）都在 wall 同一个线程上，没有跨线程共享 GPU 对象。wall 页面自己的脚本（`engine/kernel/wall/wall-page.js`，“GPU adapter, message channel”）不在包里，所以 `requestAdapter`/`requestDevice` 的参数包内没有（`~realm.js:12497` 只有一处 `requestAdapter`，属于别的上下文，未细读）。

### ② 源码位置

- 设备就绪后的设置：`engine/pretty/kernel/~realm.js:2158-2170`（函数 `lc`）。先在 OffscreenCanvas 上试 `rgba16float` + `toneMapping: { mode: "extended" }`（非 WebKit 且 HDR 媒体查询命中时），试成功画布就用 `rgba16float`，否则用 `getPreferredCanvasFormat()`；同时挂 `device.lost`：标记 realm 已失、通知各单元、`device.destroy()`。
- 画布配置：`~realm.js:1810-1815`（`oo2`）。只有尺寸或 alpha 模式变化时才 `unconfigure` + `configure`；`usage` 是 23（渲染附件、纹理绑定、拷入、拷出）；HDR 时带 `toneMapping`。`getCurrentTexture()` 在这里取。
- 中间画面 “the glass (Spawn)”：`~realm.js:1737-1740`（`de`）。渲染尺寸与画布不同或需要回读时，最后一个通道画到这张中间纹理，帧末 `copyTextureToTexture` 到画布（`~realm.js:1821-1830`，`rx`）。录制里两张 `the glass (Spawn)` 被创建过（`ai-kit/data/textures.json`），但稳态帧的 `onto the screen` 直接画到画布（`ai-kit/data/FRAME.md` 第 27 行阶段表）。
- 错误：`~realm.js:1903-1913` 挂 `uncapturederror`，记录并在 `GPUOutOfMemoryError` 时触发一次显存报告；`~realm.js:1781-1800`（`ge`）是“设备丢失/画布失败”的上报，附带“当时显存里站着多少 MB”、渲染尺寸、拒绝次数等。
- 按通道归因的校验错误：`draws.js:7337-7365`。每个编码器开一个 `validation` 错误作用域（`lX`），`popErrorScope` 的结果回到对应通道（`FV`）：出错的通道标记 `refused`、之后不再画、上报 “refused <通道标签>”；连续干净后全局关掉这些作用域（变量 `pt`）以省开销。编码时抛 JS 异常的通道由 `kF`（`draws.js:11260-11278`）接住，用一个兜底的 “the picture alone (Spawn)” 通道代替，帧继续。
- Safari GPU 进程断连：`~realm.js:1167-1174`（`km`）遇到 `XPC_ERROR|interrupted connection` 时排队重试建管线。

### ③ 数据结构与调用链

- realm 对外暴露一个包装过的设备门面（`~realm.js:1914-1966` 里的 `I2`）：`createBuffer`/`createTexture` 走显存记账与 OOM 作用域；`createBindGroupLayout`/`createPipelineLayout`/`createShaderModule` 换成会记录描述符的版本（为了 Worker 预编译能把布局序列化过去，`~realm.js:1270-1277`）；`encodes`/`renders`/`computes`/`copies`/`hands` 是编码与提交的入口（第 6 节）。`draws` 只通过这个门面（压缩名 `tf`）和 `o2.device` 接触 GPU。
- 每个 GPU 对象创建时挂一条记账记录（`~realm.js:1724-1736` 的 `oc`）：种类、估算字节、双向链表；`destroy` 时摘掉（`:1712-1716`）。估算字节 = 各级 mip 尺寸 × 每像素字节 × 采样数（`~realm.js:1333-1338`，`th`/`dr`/`nt`）。

### ④ 频率

设备与画布配置一次；画布只在尺寸 / HDR 状态变化时重配。校验作用域只在“还不确定干净”的阶段每通道一开。

### ⑤ 依据

- `ai-kit/data/device.json`：apple / metal-3；特性 `core-features-and-limits`、`rg11b10ufloat-renderable`、`texture-compression-astc/etc2/bc`、`indirect-first-instance`、`timestamp-query`；`maxBufferSize` 4 GB、`maxStorageBuffersPerShaderStage` 8。
- 录制会话整体：110 个 shader module、84 个管线、81 张纹理、1345 个视图、240 个缓冲、1118 个 bind group、12 172 个渲染通道、11 856 个计算通道、6096 次提交、4555 次回读（同文件 `totals`）。
- 限制：录制只看到跨过 WebGPU API 的东西；wall 页面脚本、`requestDevice` 参数不在包里。

---

## 2. 管线：创建、缓存、异步编译、校验

### ① 原理

Spawn 的管线来自两处：内核自带的少数程序（GPU 剔除、“到场画面”等），以及引擎库/世界模块声明的通道（`passes`）。共同点：

1. **全部异步**：`createRenderPipelineAsync` / `createComputePipelineAsync`；同步创建只作为失败后的诊断重试。
2. **两级缓存**：着色器模块按代码哈希去重；管线按“描述符 JSON 去掉 label 后的哈希 + 各模块代码的哈希”缓存。缓存值是 `WeakRef`，配 `FinalizationRegistry` 在对象被回收时清键——管线没人用就让浏览器回收，不常驻。
3. **编译调度**：有一个调度器决定“现在可以开几个编译”。它读每帧的帧时长，若最近编译造成的卡顿超过帧预算的一半就把并发减半，空闲时再慢慢加回（`ri2`，`~realm.js:929-937`）。并发上限来自 `navigator.hardwareConcurrency`（`~realm.js:789` 起：取一半核数、至少 1、不超过核数减 3）。请求带优先级数值（以 65536 为单位分档；`ASIDE = 9e11` 是“后台、看不见的东西”），调度器每次挑最紧急、估算成本可承受的一个（`cl`，`~realm.js:960-1020`）。
4. **成本上限**：每个描述符有一个估算的“重量”（代码长度相关，单位注释里叫“千分之一部手机的余量”）。超过设备上限的程序直接拒绝，报 “this device makes no program as heavy …”（`~realm.js:1081`）；编译以 `internal` 错误失败时，会把这台设备的上限调低（`v0`，`~realm.js:1063-1066`），并通过 `heavy` 回调告诉页面。
5. **失败处理**（`~realm.js:1196-1206`）：失败后查 `getCompilationInfo()`，有 WGSL 错误就放弃；否则重试一次；仍失败就用同步创建 + 三个错误作用域（`out-of-memory`、`internal`、`validation`）再试，以拿到准确的错误类别（`o1`，`~realm.js:1161-1166`）。
6. **Safari 特殊路径**（`l3` = WebKit 识别，`~realm.js:789`）：开一个 Worker 池，每个 Worker 自己 `requestDevice`，主线程把 WGSL 和序列化的描述符发过去，Worker 里建管线、计时，再用一个“render bundle 探针”校验：开一个与管线目标格式一致的 bundle 编码器、`setPipeline`、`finish`，看校验作用域有没有报错（`hk`/`oo`，`~realm.js:741-760`；池子 `hr`，`:815-828`；分派 `pk`，`:916-928`）。推断：目的是借浏览器的共享着色器缓存，在 Worker 里把编译开销转嫁出去，并提前知道哪些管线在这台设备上能用；编得快的键记进 `__made`（`~realm.js:833`，慢于 100 ms 的加 `!` 后缀），下次会话据此调度。另外 WebKit 上管线缓存键会把 `cullMode: back` 当作 `none`（`~realm.js:1209`）。未确定：这是规避 WebKit 的剔除问题还是只为合并缓存键。
7. **浏览器内部管线预热**：`nr`（`~realm.js:1286-1293`，标签 “the browser's own (Spawn)”）建一个最小的渲染管线和计算管线，各做一次 `drawIndirect`、`drawIndexedIndirect`、`dispatchWorkgroupsIndirect`、带时间戳的通道、`resolveQuerySet`，提交后再对 `rgba8unorm` 和 `rgba8unorm-srgb` 各做一次 `copyExternalImageToTexture`。推断：这些操作在浏览器里会触发内部的校验 / 拷贝管线编译，提前做一次，避免游戏第一次用到时卡一帧。

### ② 源码位置

| 内容 | 位置 |
| --- | --- |
| 内核自带程序的数据表：`layouts`（bind group 布局）、`pipes`（管线布局 = 布局名列表）、`texts`（WGSL 文本与标签）、`programs`（`[创建方法名, 描述符, 优先档]`） | `~realm.js:568`（一行 73 KB，大部分是 WGSL 字符串） |
| 把数据表变成布局与管线；`asks(name)` 惰性建并记忆；优先档 0 的立即建 | `~realm.js:1646-1667`（`sc`） |
| WGSL 顶层声明裁剪（只留入口可达的 `fn/struct/alias/const/override/var`，并按 `win_.c_[i]` 的最大下标收缩数组长度） | `~realm.js:1455-1515`（`N`）；数组收缩是推断，由正则 `S`、`A` 的用途推出 |
| 着色器模块去重（`_2` 表，键 = 代码哈希，WebKit 上再加入口与常量） | `~realm.js:839-871`（`fs`、`gp`、`da2`） |
| 管线缓存与请求合并（同一键的并发请求挂在同一个 `fars` 列表上） | `~realm.js:1175-1218`（`ie2`、`lo2`） |
| 实际调用 `createXPipelineAsync`（包 `out-of-memory` 作用域、计时） | `~realm.js:897-915`（`an`） |
| 调度器的帧时间输入 `slows`、对外接口 `ours`/`makes`/`finds`/`layout`/`pipes`/`shader` | `~realm.js:1219-1278` |
| 编译统计环（每个标签的请求时刻、开始、结束、次数） | `~realm.js:765-785`（`J`），`programs: J(32)`、`meshes: J(64)` |
| `gpuBenchmark` 常量注入 | `~realm.js:786`（`eo`、`nf`、`nc`），`:839`（`er2` 对每段 WGSL 调 `nf`） |

### ③ 数据结构与调用链

```
库模块声明 passes → draws 里每个通道对象有 prog
  → realm.makes/ours(方法名, 描述符, 优先级)
     → lo2: 描述符 JSON（去 label）+ 模块代码 → 哈希 p4
        → 命中 m2[p4] 且代码逐字相同 → 直接返回已建管线
        → 否则 ie2: 再按 (代码哈希 + 优先级 + cull 改写) 查 m2；没有则排队
           → 调度器 cl/cf2 在微任务里挑一个 → no2 为每个阶段建/取模块 (da2)
              → an: pushErrorScope(OOM) → device.createXPipelineAsync → 记耗时
           → 失败: getCompilationInfo → 重试 → o1 同步 + 三作用域
  → draws 里 prog.pipeline 被填上；没填上的通道这一帧跳过（e9 里 prog.owed 记下欠画的数量）
```

### ④ 频率

管线在“第一次需要时”请求；稳态下不建新管线（录制窗口 230 帧里管线总数不变：会话 84 个）。模块与管线都可能在没人引用后被回收，再需要时重新走缓存（浏览器自己的磁盘缓存会让重建很快）。

### ⑤ 依据与限制

- `ai-kit/data/pipelines.json`：96 个管线描述符里 88 个显式布局、8 个 `auto`。
- `engine/pretty/lib/geometry/wear.js:90-92` 的作者注释（2026-12-09 实测）：Pixel 5a 上一个通道无覆盖时 9.4 ms、有覆盖 12.9 ms；在调用处按 `gpuBenchmark` 分支只降到 12.1–12.5 ms；iPhone 12 编译含分支的版本整张画面用了 54 s、不含时 8 s。所以他们改成“孪生管线、不加分支”。这是本包里关于管线成本最硬的一条实测。
- 限制：调度器的阈值（帧预算的 1/2、1/12 两个判据，`tt2`/`E2`/`bh`）是从代码读的，没有实测数据说明收益。

### gpuBenchmark（按设备能力调画质）

- 测量（`~realm.js:2133-2157`，`ep`/`xb`）：一个 256×256 `r8unorm` 目标，片元里做 n 次 `fract` 迭代的纯 ALU 循环；两个通道（第二个先读一次纹理，制造依赖），用时间戳查询测两者之间的 GPU 时间，循环次数在 16–4096 之间自动加倍或减半让单次落在 1–4 ms，测 8 次取“每单位耗时”的最小值。只在页面可见、设备有 `timestamp-query`、非 WebKit 时测（`~realm.js:2240-2247`）。
- 结果保留两位有效数字作为分数；页面侧还有一个跨会话保存的值（`yard`），两者取小（`~realm.js:2242-2246`、`:13306`）。
- 注入：所有 WGSL 文本里的 `override gpuBenchmark: f32 = 0.0;` 在建模块前被字面替换成实测分数（`~realm.js:786`、`:839`）。所以分数变了，模块代码哈希就变了，管线会按新文本重建。录制里最终 WGSL 里这个值是 `0.13`（4 个模块含它，`ai-kit/data/shaders-fmt/` 里 `grep`）。
- 使用：`engine/pretty/lib/light/now.js:6-11` 定义阈值 `dear.benchmark = 2.8`（分数是耗时，越大越慢），`affords()` 返回是否高于门槛；WGSL 里在 `engine/pretty/lib/land/land.js:2578`、`:2618`、`:2656`、`:2664`、`engine/pretty/lib/light/light.js:1249`、`engine/pretty/lib/geometry/wear.js:27` 按它走便宜路径（地表扭曲、远处植被覆盖等）。上面 wear.js 的注释说明他们后来把最贵的一处改成了独立管线。

---

## 3. Bind group 与布局

### ① 原理

- group 0 是“全帧共享”的一组资源：两个相机块（`the cameras`，uniform + 动态偏移，每块 512 字节）、每程序块（`the programs' blocks`，uniform + 动态偏移，每块 512 字节 = 128 个 u32，WGSL 里叫 `win_`）、本帧的布局表、`the arena`、`the frame`（剔除后的实例表）、相机行纹理 `the cameras' rows`。`draws.js:5101-5108`（`tJ`）把这组资源列成一个数组 `NX`；只有其中某个资源换了对象（缓冲扩容会换对象）才重建条目。
- 每个程序的布局只用其中一部分：程序对象上有一个位掩码（`e7.g`），`q6`（`draws.js:5109`）按掩码过滤条目再 `createBindGroup`；`v5`（`draws.js:5110-5115`）把结果缓存在程序自己的 `WeakMap` 里，键是“当前这套额外资源”的对象，`NX` 变了就整张表作废。
- 每次绘制换的只是动态偏移：绘制记录里存 3 个偏移（两个相机块、一个程序块），回放时只有偏移变了才 `setBindGroup(0, 同一个组, 偏移)`（`draws.js:8355-8363`）。
- 每通道 / 每程序私有资源放 group 1（剔除的 `turn` 布局等）。
- 布局本身：内核程序的布局在数据表里写死（`~realm.js:568`），库程序是显式布局为主（88/96）。WebKit 上给 `GPUTexture.createView` 和 `createBindGroup` 打了补丁，标记“被绑进过 bind group 的纹理”，用于销毁时的显存记账（`~realm.js:1604-1617`，`fc`）。

### ② 依据

- `ai-kit/data/LAYOUTS.md`：布局 #9/#92/#95/#102/#115 的 binding 0、1、2 都是 `uniform, hasDynamicOffset, minBindingSize 512/512/0`，正是上面那组。
- `ai-kit/data/BINDGROUPS.md`：会话 1118 个 bind group，6096 次提交——平均 5 次提交才新建一个。同一布局的多个 bind group 只差在 `geometryGeo`、`geometryPoses` 的大小（1 377 344 / 1 436 096 / 1 624 320 / 1 704 192），即“缓冲扩容 → 换对象 → 重建 bind group”。

### ③ 频率

稳态每帧新建 bind group 接近 0；扩容或尺寸变化时成批重建。

---

## 4. Buffer：分配、扩容、上传、释放

### ① 原理

**内核缓冲**（名字固定、内核自己用：`the things of now`、`the lods asked for`、`what is hidden`、`the programs' blocks`、`the cameras`、`the cut's lists`、`the frame`、`the arena`…）：

- 统一入口 `Fp(名字, 标签, 需要的字节, usage, 保留内容?)`（`draws.js:4940-4942`）：最少 1024 字节、4 字节对齐、上限是 `min(maxStorageBufferBindingSize, maxBufferSize)`（`draws.js:5032`）。
- 尺寸策略 `z22`（`draws.js:4934-4939`）：需要变大时从当前容量起翻倍直到够；需要变小时不立刻缩，先累计“闲置量”，闲置量达到需要量的一半且持续时间不短于上一段，才缩到正好够。推断：这是为了避免在临界尺寸附近来回重建。
- 扩容时可选保留内容：新缓冲建好后用一个单独的编码器 `copyBufferToBuffer` 旧→新并立即提交，再销毁旧的（`Nk`，`draws.js:2808`）；然后计数器 `al++`，下一次 `tJ` 发现代号变了就重建 bind group。

**库缓冲**（模块在 `buffers` 里声明的：`geometryGeo`、`geometryPoses`、`lampRows`…）：

- 全部用同一组 usage：`UNIFORM | STORAGE | COPY_DST | COPY_SRC | INDIRECT`（`draws.js:9122-9124`，`px`）。推断：为了任何模块都能以任何方式绑定，不必为 usage 组合建多份。
- 容量 `cap = max(需要, 1.5 × 近期峰值)`，近期峰值久不出现再收缩（`draws.js:9076-9100`，`12 * ceil(x/8)` 即 1.5 倍；收缩等待 `ebb`/`wait` 是 10 秒量级）。实际数字：`ai-kit/data/BUFFERS.md` 里 `geometryGeo` 的 5 974 464 → 8 961 696 → 13 442 544 → 20 163 816 → 30 245 724，每步正好 ×1.5；`the programs' blocks` 51 200 → 102 400，×2（内核缓冲的翻倍）。
- 容量够但数据变短时，用 `clearBuffer` 清掉尾部（单独提交，`draws.js:9091-9094`）。
- `two` 标记的缓冲有前后两份（ping-pong），计算通道读上一帧、写这一帧。

**上传**：

- 统一写口 `puts(缓冲, u32 偏移, 源数组, 源起点, 个数)` 是对 `queue.writeBuffer` 的薄包装，同时累计次数和字节（`pictured.js:1521` 内嵌代码里的 `tt` 函数）。
- 脏区间合并器 `owing()`：`tells(lo, hi)` 记下一个脏区间，`gives(flush)` 把最小到最大的整段交给 flush 写一次（同一处）。`the programs' blocks` 用它（`draws.js:4943`，`xp`），而且**在每次提交之前**才 flush（`draws.js:7357`，`tj` 里先 `xp.gives(L_)` 再 `hands`）。原因：`writeBuffer` 在整个提交的命令之前生效，所以同一次提交里的每个程序块必须各占自己的槽，不能复用。
- 每程序块的写法：程序有一个模板块，绘制前把模板拷进自己的槽，只有内容真的变了才登记脏区间（`draws.js:8344-8350`，`ZC`）。
- 库缓冲的上传（`draws.js:9047-9056`，`uh`）：按脏区间走；可选的 `same` 钩子判断区间内容与上次相同就跳过（未确定：钩子实现不在包里）；源数据 ≥ 1 MB 或是可变长 `ArrayBuffer` 时，经一块 64 KB 的暂存数组分块写（`draws.js:9043`，`bU`）。
- 一个小技巧 “a draw's numbers”（`draws.js:5128-5146`）：一个内容是 0,1,2,…,n−1 的 u32 顶点缓冲（容量取 2 的幂）。顶点槽 0、1 分别按顶点、按实例步进读它（得到顶点号、实例号）；槽 2 是 `arrayStride: 0` 的按实例属性，绑定时给一个字节偏移 → 整个绘制读到同一个常数，就是这条绘制的编号。管线描述符里能看到这三个槽（`~realm.js:568` 的 `turning`/`boxed`/`named`）。效果：每条绘制换一个常数只要一次 `setVertexBuffer` 偏移，不用写 uniform、不用 `firstInstance`。

**释放**：

- `destroy()` 被改写成“入队”：同一微任务里先把挂起的拷贝编码器提交掉，再对队列里的对象逐个调用原生 `destroy`（`~realm.js:1584-1603`，`te`/`ar`/`Z`/`et`；`destroy` 的替换在 `:1896-1902`、`:1919`）。推断：保证“刚编码进拷贝编码器、还没提交的命令”引用的缓冲不会先被销毁（那会是校验错误）。
- 显存账：每个对象建时登记字节数，销毁时扣除；WebKit 上纹理是否真释放还要看它有没有被绑过（`fc`），用 `FinalizationRegistry` 跟踪（`~realm.js:1338-1343`，对象 `t` 的 `owed`/`unsaid`/`met`）。

### ② CPU → GPU 场景数据（`pictured`）

`pictured.js:1521` 是一段在 wall 里执行的内嵌代码，其中函数 `tt` 管 ECS 内存到 GPU 的同步：

- ECS 的全部组件数据在一块共享内存里（`t.u32`）。GPU 上有一个同样布局的缓冲 `memory`（usage 140 = STORAGE | COPY_SRC | COPY_DST），容量不够就翻倍、拷旧内容、销毁旧缓冲（同一函数里的 `Y`/`m`）。
- 不是整块上传。着色器会读哪些组件字段，由 `reads(...)` 事先登记成一张“GPU 可见”位图；ECS 每次写入都触发监听器（`t.hears(...)`），只有落在 GPU 可见字段上的写才在脏位图里置位——**每个 u32 一位**。
- 每帧在编码前 flush（`copies` → `gives(N)`）：扫描脏位图（整 32 字全干净时一次跳 32 个），每一段连续的脏字发一次 `writeBuffer`，然后清位图。时钟字段单独由 `clocks` 写。
- 之后 GPU 上的计算通道（`Spawn's pass of now` / `now_things`，`~realm.js:568` 的数据表）从 `memory` 算出本帧实例表 `the things of now`/`the frame`，剔除再从那里取（见 `gpu-driven.md`）。

### ③ 依据

`ai-kit/data/frame_trace.json` 的 400 次提交（230 帧、1.37 s）里按缓冲统计的 `writeBuffer`：

| 缓冲 | 次数 | 字节 | 每帧约 |
| --- | --- | --- | --- |
| `the programs' blocks` | 232 | 30 171 136 | 131 KB，一次 |
| `the cut's asking` | 66 | 8 650 752 | 只在部分帧 |
| `the cut's plan` | 20 | 1 967 520 | 只在部分帧 |
| `the cameras` | 5 | 220 160 | 几乎不写 |
| `a pass's lays` | 65 | 133 120 | — |
| `geometryView` | 160 | 99 840 | 624 B |
| `memory`（ECS 同步） | 231 | 8 316 | 36 B |
| 合计 | 平均每次提交 3.75 次写 | 41.3 MB | 约 180 KB/帧 |

说明两件事：① ECS 同步非常省（稳态每帧几十字节）；② 每程序块的“最小到最大合并成一段”在这里退化成了每帧整段 130 KB——因为两端的块每帧都会变。对 M3 这种机器无所谓，但它说明“脏区间合并”不一定省带宽。

### ④ 频率

每帧：程序块一次、ECS 脏段若干次、少量视图常量。扩容：按需，录制里 `the frame` 出现了 1 048 576 → 1 203 600 → 1 588 944 → 2 258 752 → 3 257 248 的几次增长（`ai-kit/data/BUFFERS.md`）。

### 回读（“what comes home”）

- 暂存缓冲 `what comes home`（MAP_READ | COPY_DST）成池（`draws.js:7003-7034`，`We`；池按最大见过的尺寸 `wb` 保留，太小的销毁）。
- 编码时用 `t12(字节数, 回调)` 在当前暂存缓冲里预约一段，命令里 `copyBufferToBuffer` 进去（`draws.js:7035` 起；帧末的剔除计数、LOD 请求、遮挡查询结果都走这里，`draws.js:11479-11505`）。
- 提交后 `Ys()` 对本帧用过的每个暂存缓冲调用 `mapAsync`，完成时逐个回调、缓冲回池（`draws.js:7083-7091`）。从不在帧里等 GPU。
- 依据：轨迹里 `copyBufferToBuffer` 共 3971 次（每帧约 17 次）；会话 `bufferReadbacks` 4555 次（`ai-kit/data/device.json`）。

---

## 5. Texture：分配、复用、释放、尺寸变化、显存预算

### ① 原理

- **声明式尺寸**：模块在 `textures` 里写格式与 `size`（相对屏幕的比例，或绝对 `[宽, 高]`）。内核每帧算出实际像素尺寸，变了才处理（`draws.js:8657-8659`，`nU`）。
- **创建**（`draws.js:8638-8656`，`qL`）：压缩格式按块对齐尺寸；要 mip 的给满级；声明了 `cell` 的拼成纹理数组（层数不超设备上限）；可 3D。
- **尺寸变化**：
  - 普通的屏幕比例纹理：销毁旧的、清掉视图与 MSAA 伴随纹理、下次用到时重建。
  - 带数据的纹理（`texel`/`kb`）：建新纹理后 `copyTextureToTexture` 保留重叠部分，单独提交（`draws.js:8660-8665`，`FW`；改深度层数的 `Q_` 同理）。
  - 推断：`stands` 标记表示“已有纹理比要求的大，就先不缩”，配合 `px`（要求的像素尺寸，`draws.js:8666-8672`，`wN`）在原纹理里用子区域，避免缩放窗口时反复重建。没逐句确认采样坐标怎么跟着改。
- **深度目标池**（`draws.js:8626-8635`，`A4`）：标签 “a pass's depth”，`depth32float`，按 `(宽, 高, 采样数)` 编号放在表里；释放的进空闲表，下次同尺寸先从空闲表拿。
- **多重采样伴随纹理**（`draws.js:8636-8637`，`S4`）：“<名字>, its samples”，第一次需要时才建。
- **相机行纹理**：`the cameras' rows`，`rgba32uint`，把相机数据按行写进纹理供着色器 `textureLoad`（`draws.js:9828-9835`）。会话里 `writeTexture` 总数是 0（`ai-kit/data/device.json`），说明录制会话没走这条路。
- **OOM**：门面的 `createBuffer`/`createTexture` 对 ≥ 1 MB 的分配包 `out-of-memory` 错误作用域，异步检查；出错就从账上摘掉并触发显存报告（`~realm.js:1909-1919`）。纹理创建前先问一个可替换的池（`xm.takes`），默认实现不接（`~realm.js:2086` 的 `frees: () => false`）。

### ② 显存预算控制器（`~realm.js:1338-1453`，`ni`）

- 账面占用 = 所有活着的缓冲与纹理的估算字节之和（`d`）。
- 预算：默认约 1.087 GB（`v = 10867e5`）；当 `maxBufferSize > 1 GiB` 且另一个判据成立时放宽到约 2.68 GB（`G`）；还有一个按参数线性缩放的分支（`v * l3 / 4`）。推断：`l3` 是 `navigator.deviceMemory`（GB），即“4 GB 内存给满额”。
- 两个降级档：`o2[0]`“pictures”（降纹理细节：按 2 的幂降级可选 mip 的上限尺寸，`B2`）、`o2[1]`“pixels”（降渲染分辨率：像素数乘 `2^-o2[1]`，边长乘 `2^-(o2[1]/2)`，在 ARM 上台阶更粗）。超预算时先降，回升有滞后（每次被打回就把等待时间加倍，`oi`）。
- Safari 上账面数不可靠（纹理靠 GC 才真释放），所以另开一个 Worker 做“内存压力探针”（`~realm.js:1296-1331`，`au`/`_0`）：在 Worker 里按 16 MB 一块分配并用 `WeakRef` 观察，若弱引用被提前回收就判定系统有内存压力，回报给预算器。
- 报告 `said()` 输出 `room`（预算）、`stands`（账面）、`pictures`/`pixels`（当前档）等，随“设备丢失”一起上报。

### ③ 依据

- `ai-kit/data/textures.json`：81 张纹理；`gatheredRound`、`gatheredLamps`、`gatheredSent`、`gatheredBy`、`geometryIds`、`scene`、`depth` 等屏幕比例纹理各出现 2–3 次。推断：会话中发生过一次尺寸变化或档位变化，全部重建了一遍。`lampDepth` 7 次（灯阴影图集扩张）。
- 录制机器没有触发降级（`gpuBenchmark = 0.13`，预算宽裕），所以降级路径没有运行时证据。

---

## 6. 命令编码、通道排程、提交切分

### ① 原理

**通道排程**：一帧的通道来自各模块的 `passes` 声明，内核按依赖排序；每个通道每帧先算“这帧要画几次/派发多少”（`e9`，`draws.js:8813-8828`）：为 0 就跳过（`nought`），依赖它的通道也可跳过；没准备好的管线记“欠画”。这是 `sun shadows` 230 帧只画 4 帧、`geometry hiding` 161 帧的原因（`ai-kit/data/FRAME.md` 阶段表）。

**编码器门面**（`~realm.js:1618-1645` 的 `fh` 类、`:1952-1966`）：

- `encodes()` 给一个新的 `GPUCommandEncoder`，外面包一层：遇到拷贝/清空/解析查询这类“通道外命令”时自动结束当前打开的计算通道。
- `computes(编码器, 标签)` 复用当前打开的计算通道；只有在“计时打开、且标签换了”时才开新通道。所以不计时的帧里，连续的派发全挤在一个计算通道里——录制里一个 “culling (Spawn)” 计算通道装了 13 个管线的 14 次派发（`ai-kit/data/FRAME.md` 的典型帧）；而 63 帧里粒子各阶段是分开的 `particles step`/`particles counted`/… 通道。推断：这 63 帧就是开了计时的帧。
- `renders()` 开渲染通道时顺带按计时状态填 `timestampWrites`；画到画布或中间画面时设置视口。
- `copies()` 是一个跨帧共享的“拷贝编码器”，上传类的拷贝命令写这里，下一次提交时排在最前（`hands`，`~realm.js:1963-1965`）。

**提交**（`draws.js`）：

- 结束一段编码：`mo`（`draws.js:7359-7365`）把当前编码器 `finish()` 进队列 `y3`；若要求“现在提交”则调 `tj`。
- 真正提交：`tj`（`draws.js:7356-7358`）先 flush 程序块的脏区间（第 4 节），再 `hands(y3)` → `queue.submit`。
- 切分点：
  1. **按时间切**：每编完一个通道检查（`gy`，`draws.js:11238`）：距上次提交已攒够至少 1 ms 编码、且不短于上一段，仍在本帧时间窗内、且越过了一个由主帧给的时刻 `lined`（未确定含义），就把已编的交出去，让 GPU 先开工。时间基准是 `performance.now()` 的微秒整数（`draws.js:2782`，`sh2`/`gb`）。
  2. **取画布纹理前先交**：`tc`（`~realm.js:1816-1820`）在 `getCurrentTexture()` 之前，若自上次提交以来编码过通道，就先提交一次。推断：这样画布纹理拿在手里的时间最短，也解释了录制里 72 帧的形状“前面全部一批 + `onto the screen` 单独一批”。
  3. **帧末**：`IX`（`draws.js:11479-11510`）做完回读拷贝、上屏、计时解析后，最后一次 `mo(…, true)`。
  4. **资源重建的即时提交**：扩容拷贝、纹理换尺寸拷贝、清尾部，各自用独立编码器立即 `submit`（`Nk`、`FW`、`draws.js:9091-9094`）。推断：录制里唯一的“3 次提交”帧（`culling what changed` / `geometryVeilWakes` / 其余）就是这一类。
  5. **校验模式**：还没确认干净的阶段，每个通道独立一个编码器和错误作用域（`gy` 的 `h6` 分支），以便把错误归到通道。
- 提交完成时刻：`xJ`（`draws.js:7350-7355`）对 “the frame's passes” 等提交挂 `onSubmittedWorkDone`，记下 [标签, 提交时刻, 完成时刻]，保留最近 8 条（`o2.alone`），用于 CPU 侧观测 GPU 延迟。

### ② 依据

- `ai-kit/data/FRAME.md` “How a frame is split into submits”：1 次提交 62 帧、2 次 167 帧、3 次 1 帧；2 次提交的三种形状分别是“画布单独”（72 帧）、“`surfaces` 之后切”（67 帧）、“`surfaces` 之后切 + 剔除在前”（26 帧）。
- 录制钩子记下的每通道编码 CPU 时间（`frame_trace.json` 的 `cpuMicros`，含钩子本身的开销）：每帧合计平均 0.24 ms、中位 0.21 ms、最大 1.18 ms；单通道多在 8–36 µs。即 Spawn 的编码本身很轻，按时间切分在这台机器上主要发生在“有粒子 / 剔除重算”的重帧上。
- 每帧约 21 次绘制、14 次派发，平均 5.9 ms 一帧，1280×713（`ai-kit/data/FRAME.md` 开头）。

---

## 7. 间接绘制与 Render Bundle（调度层面）

只写和内核调度相关的部分，算法与数据格式见 `gpu-driven.md`。

- **绘制记录**：每条记录 = 5 个对象槽（管线、group 1、group 0、所属通道、另一个附属对象）+ 6 个 u32（group 0 的三个动态偏移、“a draw's numbers” 的偏移、标志与间接条数、保留）+ N 个间接参数偏移，追加进两个可增长数组（`draws.js:8351-8354`，`A8`/`AF`）。
- **回放**：`NF`（`draws.js:8355-8363`）逐条比较状态，只在变化时 `setPipeline`/`setBindGroup`/`setVertexBuffer`/`setIndexBuffer`；每个偏移一次 `drawIndirect` 或 `drawIndexedIndirect`，参数都在 `the cut's lists`（`U2.list`）里，由剔除计算通道写。
- **直接画还是录 bundle**（`Ou`，`draws.js:8405-8419`）：记录 ≤ 10 条、或这个槽不适合缓存，直接在通道上画；否则每个通道槽保有两个缓存对象，逐字比较记录数组（`q_`）——相同就回放已录的 bundle；都不同且两个都在“上次使用时刚重录过”，说明列表连续在变，就直接画不录；否则覆盖较旧的那个并录新 bundle（`S8`，`createRenderBundleEncoder`）。同一帧里同一个 bundle 被第二次用到时，另录一个“孪生” bundle（`twins`），未确定原因。
- **不用 bundle 的情况**（`Ba`，`draws.js:8420-8423`）：WebKit、开了剔除诊断、通道有模板、画布直画等。
- **缓存回收**：长时间没用的 bundle 缓存对象清空回池（`cN`，`draws.js:8424-8432`）。
- 依据：`geometry` 与 `surfaces` 两个通道 230 帧都只回放 bundle #2600 / #2606（`ai-kit/data/FRAME.md`）；会话录了 428 个 bundle（`ai-kit/data/device.json`）。

---

## 8. GPU 计时与统计

- **每帧计时**：设备有 `timestamp-query` 且非 WebKit 时建一个 257 格的查询集 “the clock”（`~realm.js:1944-1946`）。最后一格（256）给“本帧第一个通道的开头”；其余格由计时模块分给各通道（`y2.passes`、`takes()`，`~realm.js:1673-1700`），超过 256 个通道的帧下一帧扩容（`rooms`）。解析与读回由另一个模块完成（通过 `clocks()` 注入，`~realm.js:1992`），**该模块包内没有**。轨迹里 400 次提交有 155 次 `resolveQuerySet`。推断：不是每帧都计时，计时帧会把计算派发拆成按标签的独立通道（第 6 节）。
- **编译统计**：`programs`/`meshes` 两个环形表（`~realm.js:765-785`）记录每个标签请求、开始、结束的时刻与次数；`fate()` 输出“正在编译什么、等了多久”。
- **帧记录 `W2`**（`~realm.js:1709`）：新建对象数、缓冲/纹理字节、渲染尺寸、HDR 峰值、拒绝次数、编译统计、预热结果等，与显存预算器的 `said()` 一起上报。
- **gpuBenchmark** 见第 2 节末。

---

## 9. 对孤帆的适用性

孤帆现状（WebGPU 迁移分支的设备层，`（`migrate/webgpu` 分支）src/render/`，提交 `d2261a3`）：

- `gpu.js`（431 行）：一帧一个编码器、帧末一次 `submit`（`beginCommands`/`submitCommands`，`gpu.js:54-67`）；每次绘制把整块 uniform 拷进 1 MB 暂存区，提交前一次 `writeBuffer`，绑定用动态偏移（`gpu.js:45-52`、`:197-205`）；实例数据同理（`:49-52`、`:327-334`）；bind group 按程序的每个组缓存，换纹理或块才作废（`:174-195`）；管线缓存键是“目标格式|网格布局|渲染状态”三段字符串，每次 `draw` 现拼现查，查不到就**同步** `createRenderPipeline`（`:284`、`:311-316`）；启动时 `preparePipelines` 并行异步编译（`:298-308`，`startup.js:55-68`）；工具管线（mip、深度解析）首次使用时同步创建，且每次调用新建视图和 bind group（`:397-425`）；计时帧每次新建并销毁一块回读缓冲（`:99-112`）。
- `targets.js`（230 行）：分辨率变化时全部释放、全部重建（`targets.js:160-228`）；自动分辨率控制器 `RenderResolution` 按帧节奏与 GPU 计时升降 1–6 级（`:41-148`）；注释写明“显存不足时降分辨率重试”未移植（`:214`）。
- `context.js`：只有 `uncapturederror` → 停航提示（`context.js:11-14`）；源码里没有 `device.lost` 处理（`grep '\.lost'` 无结果；设备在 `src/startup/cover.js:24` 申请）。
- 瓶颈在像素着色（2K 高档 13.3 ms 里海面片元约 48%），CPU 底 0.87 ms。迁移期“只迁 API、不改画面”。

逐项判断：

| # | Spawn 的做法 | 孤帆现状 | 判断 | 画质 / 性能收益 | 工程成本与风险 |
| --- | --- | --- | --- | --- | --- |
| 1 | 管线在描述符层面一次定好，绘制记录直接持有管线对象；全部异步，没就绪就跳过 | 每次 `draw` 拼三段字符串查 `Map`；缺了就同步编译 | **已有但较差，值得改** | 画质无；CPU 每次绘制省一次字符串拼接与哈希；更重要的是消除“漏进预编译清单的组合在航行中同步编译卡几十到几百毫秒”的风险 | 约 40 行，只动 `gpu.js`；不影响画面，可在迁移期做 |
| 2 | 工具/内部管线提前预热（`nr`） | mip、深度解析管线首次使用时同步建 | **缺失且值得补** | 首次用到时的卡顿（倒影 mip、MSAA 深度解析） | 把两个工具管线加进 `preparePipelines` 清单，约 15 行 |
| 3 | bind group 只在资源换对象时重建，按资源身份缓存 | 程序组已缓存；但 `generateMips`/`resolveDepth` 每次调用都新建视图和 bind group | **已有但较差** | CPU 小幅、减少 GC；倒影每帧生成 mip 时最明显 | 每张纹理第一次生成 mip 时把各级视图与 bind group 存在纹理对象上，尺寸重建时随纹理一起丢；约 20 行 |
| 4 | uniform：每程序固定槽 + 脏区间，提交前一次写 | 每帧把每次绘制的块整块拷进暂存区，一次写 | **已有，没必要改** | Spawn 的合并在录制里每帧仍写 130 KB；孤帆的做法等价且更简单。只有以后要录 Render Bundle 时才需要“固定槽”（Bundle 里偏移不能每帧变） | — |
| 5 | 按时间切分提交、取画布纹理前先交 | 一帧一次提交 | **没必要（现阶段）** | 2K 下 CPU 编码远小于 GPU 时间，提前交收益很小；低档 720p、慢 CPU 上 CPU 占比到两成以上时可能有个位数收益 | 若做，只做“画布通道前先 `submit` 一次”这一种切法，约 10 行；需先在核显上量 |
| 6 | 显存账 + OOM 错误作用域 + 超预算降分辨率 | 无 OOM 处理（`targets.js:214` 的“未移植”） | **缺失且值得补（简化版）** | 核显 / 小内存设备上从“驱动崩溃或白屏”变成“降一档继续” | 只在 `allocateSceneTargets` 外包 `out-of-memory` 作用域，失败就把 `RT.pixelLimit` 降一档重试；约 30 行。不要搬 Spawn 的预算器与 GC 探针 |
| 7 | 设备丢失上报（带当时显存 MB、渲染尺寸） | 没有 `device.lost` 处理 | **缺失且值得补** | 用户看到明确提示而不是冻结画面；日志能区分“显存爆了”和“驱动重置” | 约 15 行；可顺带估算目标纹理字节数 |
| 8 | 校验错误按通道归因 | 第一个错误就停航，消息里没有通道名 | **可选** | 迁移调试时能直接知道哪个通道出错 | 诊断构建里给每个 `beginPass` 包 `validation` 作用域、把标签带进消息；正式构建不开（Spawn 也在确认干净后关掉）。约 20 行 |
| 9 | 尺寸变化：深度按尺寸入池、数据纹理拷贝保留、大纹理暂不缩 | 全部释放全部重建；自动分辨率升级失败时会反复重建几百 MB（代码注释已提到） | **已有但较差，低优先** | 减少升降档时的分配抖动与卡顿；显存峰值更低（先释放后分配已经做到） | 按 `(宽,高,格式,采样)` 做一个只保留最近一档的小池：降档后再升回原档时直接复用；约 40 行。不建议做“大纹理用子区域”，那会改采样坐标、违反迁移约束 |
| 10 | 回读暂存缓冲成池、提交后统一 `mapAsync` | 计时帧每次新建/销毁回读缓冲 | **已有但较差，低优先** | 几乎无性能收益（每 0.5 s 一次） | 保留一块常驻回读缓冲、`mapState` 空闲时复用；约 10 行 |
| 11 | `gpuBenchmark`：启动测分、写进 WGSL 常量、按阈值走便宜分支 | 自动分辨率从第 6 级开始，2 s 一个窗口往下试；档位按 `RenderResolution.level` 选 | **思路可借，做法不搬** | 核显首屏几秒的卡顿可以避免：把上次会话收敛到的档位按适配器信息存到 `localStorage`，下次直接从那里起步。比合成 ALU 测分更贴合孤帆的负载（像素着色 + 带宽） | 约 30 行。Spawn 的教训也要记住：在着色器里按能力常量分支，移动端的开销和编译时间都没省下来（`wear.js:90-92`），孤帆应继续用“按档位选不同目标与不同管线”而不是分支 |
| 12 | 可增长缓冲（2 倍 / 1.5 倍、复制旧内容、代号让 bind group 重建） | 暂存区固定 1 MB、溢出就抛错；网格缓冲固定 | **暂时没必要，到时再补** | 等港口 / 植被改成存储缓冲实例化、或上 GPU 剔除时需要 | 那时按 Spawn 的“代号”办法做，约 50 行 |
| 13 | “a draw's numbers”：stride 0 的实例属性 + 偏移给每条绘制一个常数 | 无 | **到 GPU-driven 时再看** | 直接绘制时用 `firstInstance` + `instance_index` 就够；只有间接绘制且不想依赖 `indirect-first-instance` 时这个技巧才有用 | — |
| 14 | 沙箱 wall、Worker 单元、Worker 预编译池、模块链接与 WGSL 裁剪、编译调度器、显存 GC 探针、ECS 内存镜像、计算通道合并、Render Bundle 缓存 | — | **没必要** | 都是“托管任意第三方世界”的平台需求，或解决孤帆不存在的问题（CPU 提交、未知着色器集合）。与 #152 一致，不建通用引擎 | — |

结论：值得做的都是 `gpu.js`/`targets.js`/`context.js` 里的小改动（#1、#2、#3、#6、#7），不改画面、可以在迁移期内做；其余要么等 GPU-driven 阶段、要么不做。

---

## 10. 原创方案草稿

以下是为孤帆写的草稿，不是 Spawn 代码的翻译。

### 10.1 管线按对象身份缓存、缺失时异步补（#1）

思路：网格布局、渲染状态、目标格式本来就是长期存在的对象（`State.*` 是冻结对象，`mesh` 与 `target` 也是），用它们的身份做三级 `WeakMap`，不拼字符串；查不到时开始异步编译并跳过这次绘制，开发构建里打一条警告，提示把这个组合加进 `startupPipelines`。

```js
// P.pipelines: WeakMap<targetFormat, WeakMap<meshLayout, Map<state, GPURenderPipeline | Promise>>>
function pipelineFor(P, to, mesh, state) {
  const byTarget = P.pipelines.get(to.formatObject) ?? newMap(P.pipelines, to.formatObject, WeakMap);
  const byMesh = byTarget.get(mesh.layoutObject) ?? newMap(byTarget, mesh.layoutObject, Map);
  const hit = byMesh.get(state);
  if (hit instanceof GPURenderPipeline) return hit;
  if (!hit) {
    if (DEV) console.warn(`${P.name}: pipeline compiled late; add it to startupPipelines`);
    byMesh.set(state, device.createRenderPipelineAsync(pipelineDescriptor(P, to, mesh, state))
      .then(p => (byMesh.set(state, p), p), e => pipelineFailure(P, describe(to, mesh, state), e).then(haltWith)));
  }
  return null;                       // draw() skips this frame
}
```

要点：`targetFormat()` 对同一组格式返回同一个对象（用现有的字符串键在创建时去重一次，而不是每次绘制）；`mesh.layoutObject` 在 `makeMesh` 时按 `layouts` 的 JSON 去重一次。这样每次绘制只剩三次 `WeakMap`/`Map` 查找。

### 10.2 mip 视图与 bind group 跟着纹理走（#3）

```js
function mipChain(texture) {
  if (texture.mipChain) return texture.mipChain;
  const levels = [];
  for (let level = 1; level < texture.levels; level++) for (let layer = 0; layer < layers(texture); layer++) {
    const view = (l) => texture.texture.createView({dimension:'2d', baseMipLevel:l, mipLevelCount:1, baseArrayLayer:layer, arrayLayerCount:1});
    levels.push({to:view(level), group:device.createBindGroup({layout:mipLayout(texture.format),
      entries:[{binding:0, resource:view(level - 1)}, {binding:1, resource:sampler(linear)}]})});
  }
  return texture.mipChain = levels;   // dropped with the texture object when targets are rebuilt
}
```

### 10.3 目标分配的 OOM 降档（#6）与设备丢失（#7）

```js
async function allocateWithFallback(w, h, profile) {
  for (;;) {
    device.pushErrorScope('out-of-memory');
    allocateSceneTargets(w, h, profile);
    const error = await device.popErrorScope();
    if (!error) return;
    releaseSceneTargets();
    if (RT.pixelLimit <= 640 * 360) throw error;              // nothing smaller to try
    RT.pixelLimit = Math.floor(Math.min(RT.pixelLimit, w * h) / 2);
    ({w, h} = fitToLimit(RenderResolution, RT.pixelLimit));
  }
}
device.lost.then(info => {
  if (info.reason === 'destroyed') return;
  haltVoyage('显卡连接中断。请刷新页面。', `${info.reason}: ${info.message}; targets ≈ ${Math.round(targetBytes() / 1e6)} MB at ${RT.w}×${RT.h}`);
});
```

注意：异步作用域意味着 `resize()` 要变成“开始分配 → 下一帧才确认”，这一帧可以继续用旧目标或跳过绘制；`targetBytes()` 按“宽×高×每像素字节×采样数（mip 链乘 4/3）”估算。

### 10.4 从上次收敛的档位起步（#11，替代合成测分）

```js
const key = 'render-level:' + [adapter.info?.vendor, adapter.info?.architecture, devicePixelRatio, screen.width, screen.height].join('|');
RenderResolution.level = clamp(+localStorage.getItem(key) || 6, 4, 6);
// 在 observe() 里每次 level 稳定 30 s 以上时写回；升到 6 就删键。
```

### 10.5 可增长缓冲（#12，GPU-driven 阶段再用）

```js
function growable(label, usage) {
  return {label, usage, buffer:null, size:0, generation:0,
    ensure(bytes, keep) {
      if (bytes <= this.size) return false;
      const size = Math.max(1024, 2 ** Math.ceil(Math.log2(bytes)));
      const next = device.createBuffer({label, size, usage:usage | GPUBufferUsage.COPY_DST | GPUBufferUsage.COPY_SRC});
      if (keep && this.buffer) pendingCopies.push([this.buffer, next, this.size]);   // done at the head of the frame's encoder
      if (this.buffer) retire(this.buffer);                                          // destroyed after this frame's submit
      Object.assign(this, {buffer:next, size, generation:this.generation + 1});
      return true;                                                                   // callers rebuild bind groups that hold it
    }};
}
```

`retire` 把对象放进一个列表，在 `submitCommands()` 之后统一 `destroy()`，对应 Spawn “先交挂起的拷贝、再销毁”的顺序。

---

## 11. 实施成本与验证

| 项 | 改动范围 | 估计行数 | 验证方法 |
| --- | --- | --- | --- |
| #1 管线按身份缓存 + 异步补 | `gpu.js` | +40 / −15 | `tools/webgpu/ab.cjs` 对比改前改后：画布逐值相同；在诊断构建里打印“航行中编译”的次数（应为 0）；用 `performance.measure` 包住一帧的编码，2K 高档对比 CPU 时间（预期在 0.87 ms 的底上降几十微秒，噪声内也可接受，目标是去掉卡顿） |
| #2 工具管线预热 | `gpu.js`、`startup.js` | +15 | 冷启动后第一次进入有倒影 / MSAA 的场景，看 `performance` 长任务记录里没有 >50 ms 的帧 |
| #3 mip 链缓存 | `gpu.js` | +20 / −6 | `ab.cjs` 逐值相同；Chrome 性能面板里每帧 `createBindGroup`/`createView` 次数下降 |
| #6 OOM 降档 | `targets.js` | +30 | 诊断构建里人为把 `allocateSceneTargets` 的尺寸放大到超出显存（或用 Chrome 的 `--force-gpu-mem-available-mb` 之类的开关，未验证可用性），确认降档继续航行而不是停航 |
| #7 设备丢失 | `context.js` | +15 | `device.destroy()` 触发的丢失原因是 `destroyed`，草稿会忽略它，所以要用 Chrome 的 `chrome://gpucrash` 让 GPU 进程崩溃，确认出现提示与日志 |
| #8 通道归因（诊断构建） | `gpu.js` | +20 | 故意在一个通道里绑错布局，消息里应出现该通道标签 |
| #9 目标小池 | `targets.js` | +40 | 让自动分辨率在两档之间来回，确认第二次升档不新建纹理（计数），并用 `ab.cjs` 确认画面不变 |
| #11 档位记忆 | `targets.js` | +30 | 核显机器上冷启动两次，第二次首屏 5 s 内的慢帧数应明显减少 |

这些都不改着色器、不改画面，符合“迁移期只迁 API”的约束。#5（提交切分）、#12、#13 等到量出 CPU 成为瓶颈或进入 GPU-driven 阶段再说。

---

## 已读文件

学习包（路径相对 `spawn-engine-kit/`）：

- `README.md`、`engine/README.md` 全文；`engine/live-index.json`（用脚本列出 `wall` 项）。
- `ai-kit/00_START_HERE.md`、`01_ENGINE_OVERVIEW.md`、`07_GLOSSARY.md`、`08_EVIDENCE.md` 全文。
- `ai-kit/data/FRAME.md`、`device.json` 全文；`LAYOUTS.md` 前 6000 字符；`BINDGROUPS.md` 前 7000 字符；`PIPELINES.md` 前 5000 字符；`BUFFERS.md` 全文。
- `ai-kit/data/frame_trace.json`、`pipelines.json`、`textures.json`：只用脚本统计（写入、命令计数、`cpuMicros`、布局种类、纹理标签）。
- `ai-kit/data/shaders-fmt/*.wgsl`：只 `grep` 了 `override gpuBenchmark`。
- `engine/pretty/kernel/~realm.js`：`:568`（数据表，去掉长字符串后读）、`:569-1300`（Promise/事件钩子、wall 入口 `l2`、哈希、校验 Worker、编译调度器、预热）、`:1296-1453`（内存探针、显存账与预算器）、`:1455-1515`（WGSL 裁剪，只读结构）、`:1561-1700`（“到场画面”管线、销毁队列、编码器门面、`sc`、`da` 开头）、`:1700-1870`、`:1896-1999`（记账、画布、glass、门面的创建与提交方法）、`:2128-2170`、`:2240-2247`（gpuBenchmark、设备设置）；其余只按名字搜过。
- `engine/pretty/kernel/draws.js`：`:1-100`、`:2782`、`:2808`、`:4930-5146`、`:7003-7091`、`:7325-7365`、`:8338-8432`、`:8615-8672`、`:8813-8831`、`:9043-9124`、`:9828-9840`、`:10490-10500`、`:11175-11290`、`:11470-11512`；其余按 API 名搜过。
- `engine/pretty/kernel/pictured.js`：`:1521` 内嵌字符串中的 `tt` 函数（约 4.5 KB）与 `createBuffer`/`createComputePipeline` 附近；前 1520 行只按名字搜过。
- `engine/pretty/lib/light/now.js:1-30`、`light/light.js:228-240`、`geometry/wear.js:85-95`；`land/land.js` 只 `grep` 了 `gpuBenchmark`。

孤帆：

- `（`migrate/webgpu` 分支）src/render/gpu.js`、`frame.js`、`targets.js`、`context.js` 全文；`startup.js:30-71`；`docs/webgpu/porting.md` 的标题与相关段落；`src/startup/cover.js:24`（`grep`）。
- [lonelysail-roadmap.md](lonelysail-roadmap.md) 第 6 节（第一轮提取结论）、本次研究的任务说明 全文。

---

## 未确认

1. wall 页面脚本与 `requestDevice` 的参数（`requiredLimits`）包内没有；Spawn 是否申请了提高的限制不知道。
2. 每通道 GPU 计时的解析与读回模块（经 `clocks()` 注入）包内没有；“哪些帧计时、计时帧是否就是那 63 帧”是推断。
3. 按时间切分提交的条件里，主帧给的时刻 `lined` 的含义没查清。
4. 显存预算器里 `l3` 是否就是 `navigator.deviceMemory`、放宽到 2.68 GB 的另一个判据 `u0` 是什么，没查清；降级路径在录制里没有运行时证据。
5. `stands`（尺寸变小时保留大纹理）之后采样坐标怎么改，没逐句确认。
6. 库缓冲上传的 `same` 钩子（跳过内容相同的区间）实现不在包里。
7. 同一帧二次使用 bundle 要另录“孪生” bundle 的原因不明。
8. WebKit 上把 `cullMode: back` 改成 `none` 是规避缺陷还是只为合并缓存键，不确定。
9. 录制钩子的 `cpuMicros` 包含钩子自身开销，只能作数量级参考。
10. 孤帆部分的收益估计（#1、#9、#11）都没有量过；按第 11 节的方法量完再决定是否合入。
