# 参考引擎：内核架构、帧结构、GPU 资源管理与调度

这一页讲参考引擎的“内核”一层：GPU 设备由谁持有、管线怎么建怎么缓存、bind group / buffer / texture 怎么分配复用与释放、一帧的命令怎么编码与切成几次 `queue.submit`、场景数据怎么从 CPU 同步到 GPU、GPU 计时与按设备能力调画质的机制。依据是参考引擎一次运行的 GPU 命令录制（Chrome，Apple GPU，400 次提交）和参考资料。本页只记做法，草稿都是为孤帆写的。

可信度标记：不加标记的结论是直接确认的；“推断：”是由结构或录制数据推出来的；“未确定：”是没查清的。

---

## 0. 一页总览

| 层面 | 参考引擎的做法（一句话） |
| --- | --- |
| 运行拓扑 | GPU 设备、所有 GPU 对象、命令编码与提交都在沙箱 iframe 里；绘制内核、GPU 域内核的一部分、ECS 副本、场景同步模块的内嵌代码都在沙箱里执行 |
| 设备 | 适配器开 `timestamp-query`、`indirect-first-instance`、`rg11b10ufloat-renderable`、三族压缩纹理；HDR 显示器上画布用 `rgba16float` + `toneMapping: extended` |
| 管线 | 按“描述符去掉标签后的哈希 + 代码哈希”缓存（WeakRef）；全部异步编译，有优先级与按帧时间自适应的并发上限；Safari 上用 Worker 里另开的设备预编译并用 bundle 探针校验 |
| 着色器模块 | 按代码哈希去重；建模块前裁掉入口用不到的 WGSL 顶层声明 |
| Bind group | group 0 是全帧共享的一组资源（相机块、每程序块、实例表…），只在这些资源换了对象时重建；每个程序按位掩码取自己用到的子集，结果缓存在 WeakMap |
| Buffer | 内核缓冲按 2 倍扩容、拖延收缩；库缓冲按 1.5 倍扩容；扩容时复制旧内容、销毁旧缓冲、递增“代”号让 bind group 重建；上传按脏区间合并成一次 `writeBuffer` |
| Texture | 跟屏幕比例走的纹理在尺寸变化时重建（数据纹理用拷贝保留内容）；深度目标按尺寸入池复用；1 MB 以上的分配包 out-of-memory 错误作用域；有显存预算控制器在超预算时降纹理精度和渲染分辨率 |
| 释放 | `destroy()` 被包装成“排队 + 微任务里先提交挂起的拷贝编码器再统一销毁” |
| 编码与提交 | 编码完的命令缓冲排队；按时间切分（攒够 ≥1 ms 编码就先交一批）、取画布纹理前先交、帧末再交；录到每帧 1–3 次提交 |
| 间接绘制 | 绘制记录写进类型数组；超过 10 条就录成 bundle，列表逐字相同时回放；参数缓冲由剔除计算写 |
| CPU→GPU 场景数据 | ECS 的共享内存整块镜像到一个 GPU 缓冲；ECS 写入监听器只给“着色器会读的字段”记脏位（每个 u32 一位），每帧把脏的连续段各发一次 `writeBuffer` |
| 回读 | MAP_READ 暂存缓冲池，帧末拷入、提交后统一 `mapAsync`，回调取值，从不等 GPU |
| 计时与画质 | 257 格的时间戳查询集；启动时用一个合成的 ALU 负载测出能力分数，写进所有 WGSL 的 `override` 默认值，库里按阈值 2.8 选便宜分支 |

---

## 1. 运行拓扑与 GPUDevice 的持有

### ① 原理

参考引擎是一个托管别人游戏的平台，所以 GPU 被关在一个跨源沙箱 iframe 里：页面与世界逻辑拿不到 GPU 对象，只能经 MessagePort 发指令。参考资料记录了实跑时在沙箱里执行的代码：GPU 域内核的一部分（198 004 字符）、整个绘制内核（436 324 字符）、ECS 副本、场景同步模块的内嵌字符串，以及回读、槽位、结算等共 24 个内核模块。所以“主帧 vs 沙箱”的分工是：

- 主帧（页面）：加载器、会话、界面；把 ECS 状态与输入通过共享内存 / 消息交给沙箱。
- 沙箱：持有 `GPUAdapter`/`GPUDevice`、画布上下文；跑 ECS 的一份、场景到绘制数据的转换、命令编码与提交（绘制内核）、GPU 域内核（管线、模块、显存账）。
- Worker：物理等系统，以及 Safari 上的“预编译 Worker”（第 2 节）和“内存压力探针 Worker”（第 5 节）。

推断：GPU 相关的一切（对象创建、编码、提交、回读）都在沙箱同一个线程上，没有跨线程共享 GPU 对象。沙箱页面自己的启动脚本（建适配器、消息通道）参考资料里没有，所以 `requestAdapter`/`requestDevice` 的参数不得而知。

### ② 设备、画布与错误处理

- 设备就绪后的设置：先在 OffscreenCanvas 上试 `rgba16float` + `toneMapping: { mode: "extended" }`（非 WebKit 且 HDR 媒体查询命中时），试成功画布就用 `rgba16float`，否则用 `getPreferredCanvasFormat()`；同时挂 `device.lost`：标记 GPU 域已失、通知各单元、`device.destroy()`。
- 画布配置：只有尺寸或 alpha 模式变化时才 `unconfigure` + `configure`；`usage` 是 23（渲染附件、纹理绑定、拷入、拷出）；HDR 时带 `toneMapping`。`getCurrentTexture()` 在这里取。
- 中间画面：渲染尺寸与画布不同或需要回读时，最后一个通道画到这张中间纹理，帧末 `copyTextureToTexture` 到画布。录制里两张中间画面纹理被创建过，但稳态帧的上屏通道直接画到画布（见录制的阶段表）。
- 错误：挂 `uncapturederror`，记录并在 `GPUOutOfMemoryError` 时触发一次显存报告；“设备丢失 / 画布失败”的上报附带“当时显存里站着多少 MB”、渲染尺寸、拒绝次数等。
- 按通道归因的校验错误：每个编码器开一个 `validation` 错误作用域，`popErrorScope` 的结果回到对应通道：出错的通道标记为被拒绝、之后不再画、上报“通道被拒绝”及其标签；连续干净后全局关掉这些作用域以省开销。编码时抛 JS 异常的通道由一个异常处理接住，用一个兜底出图通道代替，帧继续。
- Safari GPU 进程断连：遇到 `XPC_ERROR|interrupted connection` 时排队重试建管线。

### ③ 数据结构与调用链

- GPU 域对外暴露一个包装过的设备门面：`createBuffer`/`createTexture` 走显存记账与 OOM 作用域；`createBindGroupLayout`/`createPipelineLayout`/`createShaderModule` 换成会记录描述符的版本（为了 Worker 预编译能把布局序列化过去）；编码、渲染通道、计算通道、拷贝、提交是编码与提交的入口（第 6 节）。绘制内核只通过这个门面和原生设备接触 GPU。
- 每个 GPU 对象创建时挂一条记账记录：种类、估算字节、双向链表；`destroy` 时摘掉。估算字节 = 各级 mip 尺寸 × 每像素字节 × 采样数。

### ④ 频率

设备与画布配置一次；画布只在尺寸 / HDR 状态变化时重配。校验作用域只在“还不确定干净”的阶段每通道一开。

### ⑤ 依据

- 录制的设备信息：apple / metal-3；特性 `core-features-and-limits`、`rg11b10ufloat-renderable`、`texture-compression-astc/etc2/bc`、`indirect-first-instance`、`timestamp-query`；`maxBufferSize` 4 GB、`maxStorageBuffersPerShaderStage` 8。
- 录制会话整体：110 个 shader module、84 个管线、81 张纹理、1345 个视图、240 个缓冲、1118 个 bind group、12 172 个渲染通道、11 856 个计算通道、6096 次提交、4555 次回读。
- 限制：录制只看到跨过 WebGPU API 的东西；沙箱页面的启动脚本、`requestDevice` 参数参考资料里没有。

---

## 2. 管线：创建、缓存、异步编译、校验

### ① 原理

参考引擎的管线来自两处：内核自带的少数程序（GPU 剔除、上屏画面等），以及引擎库 / 世界模块声明的通道。共同点：

1. **全部异步**：`createRenderPipelineAsync` / `createComputePipelineAsync`；同步创建只作为失败后的诊断重试。
2. **两级缓存**：着色器模块按代码哈希去重；管线按“描述符 JSON 去掉 label 后的哈希 + 各模块代码的哈希”缓存。缓存值是 `WeakRef`，配 `FinalizationRegistry` 在对象被回收时清键——管线没人用就让浏览器回收，不常驻。
3. **编译调度**：有一个调度器决定“现在可以开几个编译”。它读每帧的帧时长，若最近编译造成的卡顿超过帧预算的一半就把并发减半，空闲时再慢慢加回。并发上限来自 `navigator.hardwareConcurrency`（取一半核数、至少 1、不超过核数减 3）。请求带优先级数值（以 65536 为单位分档；后台、看不见的东西用 9e11 这一档），调度器每次挑最紧急、估算成本可承受的一个。
4. **成本上限**：每个描述符有一个估算的“重量”（与代码长度相关，其作者的说明里以“千分之一部手机的余量”为单位）。超过设备上限的程序直接拒绝，报“这台设备做不出这么重的程序”；编译以 `internal` 错误失败时，会把这台设备的上限调低，并通过回调告诉页面。
5. **失败处理**：失败后查 `getCompilationInfo()`，有 WGSL 错误就放弃；否则重试一次；仍失败就用同步创建 + 三个错误作用域（`out-of-memory`、`internal`、`validation`）再试，以拿到准确的错误类别。
6. **Safari 特殊路径**（按 WebKit 识别触发）：开一个 Worker 池，每个 Worker 自己 `requestDevice`，主线程把 WGSL 和序列化的描述符发过去，Worker 里建管线、计时，再用一个“render bundle 探针”校验：开一个与管线目标格式一致的 bundle 编码器、`setPipeline`、`finish`，看校验作用域有没有报错。推断：目的是借浏览器的共享着色器缓存，在 Worker 里把编译开销转嫁出去，并提前知道哪些管线在这台设备上能用；编得快的键记进一张“已编译键表”（慢于 100 ms 的加 `!` 后缀），下次会话据此调度。另外 WebKit 上管线缓存键会把 `cullMode: back` 当作 `none`。未确定：这是规避 WebKit 的剔除问题还是只为合并缓存键。
7. **浏览器内部管线预热**：一个预热函数建最小的渲染管线和计算管线，各做一次 `drawIndirect`、`drawIndexedIndirect`、`dispatchWorkgroupsIndirect`、带时间戳的通道、`resolveQuerySet`，提交后再对 `rgba8unorm` 和 `rgba8unorm-srgb` 各做一次 `copyExternalImageToTexture`。推断：这些操作在浏览器里会触发内部的校验 / 拷贝管线编译，提前做一次，避免游戏第一次用到时卡一帧。

### ② 内核自带程序、模块与缓存的组织

- 内核自带程序以一张数据表的形式写死：bind group 布局表、管线布局表（布局名列表）、WGSL 文本与标签表、程序表（创建方法名、描述符、优先档）；优先档 0 的立即建，其余惰性建并记忆。
- WGSL 顶层声明裁剪：只留入口可达的 `fn/struct/alias/const/override/var`，并按着色器里对程序块数组的最大下标收缩数组长度（数组收缩是推断，由用到的正则推出）。
- 着色器模块去重表的键是代码哈希，WebKit 上再加入口与常量。
- 管线缓存与请求合并：同一键的并发请求挂在同一个等待列表上。
- 编译统计环：记录每个标签的请求时刻、开始、结束、次数，程序环 32 项、网格环 64 项。

### ③ 数据结构与调用链

```
库模块声明通道 → 绘制内核里每个通道对象有对应程序
  → GPU 域的创建入口(方法名, 描述符, 优先级)
     → 描述符 JSON（去 label）+ 模块代码 → 哈希
        → 命中缓存且代码逐字相同 → 直接返回已建管线
        → 否则再按 (代码哈希 + 优先级 + cull 改写) 查缓存；没有则排队
           → 调度器在微任务里挑一个 → 为每个阶段建/取模块（按代码哈希去重）
              → pushErrorScope(OOM) → device.createXPipelineAsync → 记耗时
           → 失败: getCompilationInfo → 重试 → 同步 + 三作用域
  → 绘制内核里程序的管线被填上；没填上的通道这一帧跳过（并记下欠画的数量）
```

### ④ 频率

管线在“第一次需要时”请求；稳态下不建新管线（录制窗口 230 帧里管线总数不变：会话 84 个）。模块与管线都可能在没人引用后被回收，再需要时重新走缓存（浏览器自己的磁盘缓存会让重建很快）。

### ⑤ 依据与限制

- 录制的管线清单：96 个管线描述符里 88 个显式布局、8 个 `auto`。
- 其作者在一个几何覆盖着色器旁记录的实测（2026-12-09）：Pixel 5a 上一个通道无覆盖时 9.4 ms、有覆盖 12.9 ms；在调用处按能力分数分支只降到 12.1–12.5 ms；iPhone 12 编译含分支的版本整张画面用了 54 s、不含时 8 s。所以他们改成“孪生管线、不加分支”。这是参考资料里关于管线成本最硬的一条实测。
- 限制：调度器的阈值（帧预算的 1/2、1/12 两个判据）是从代码读的，没有实测数据说明收益。

### 能力分数（按设备能力调画质）

- 测量：一个 256×256 `r8unorm` 目标，片元里做 n 次 `fract` 迭代的纯 ALU 循环；两个通道（第二个先读一次纹理，制造依赖），用时间戳查询测两者之间的 GPU 时间，循环次数在 16–4096 之间自动加倍或减半让单次落在 1–4 ms，测 8 次取“每单位耗时”的最小值。只在页面可见、设备有 `timestamp-query`、非 WebKit 时测。
- 结果保留两位有效数字作为分数；页面侧还有一个跨会话保存的值，两者取小。
- 注入：所有 WGSL 文本里的 `override` 能力常量（默认 `0.0`）在建模块前被字面替换成实测分数。所以分数变了，模块代码哈希就变了，管线会按新文本重建。录制里实际运行的着色器 里这个值是 `0.13`（4 个模块含它）。
- 使用：光照库定义阈值 2.8（分数是耗时，越大越慢），并提供一个“是否负担得起”的判断；WGSL 里在地表、光照、几何覆盖等库的 6 处按它走便宜路径（地表扭曲、远处植被覆盖等）。上面的实测说明他们后来把最贵的一处改成了独立管线。

---

## 3. Bind group 与布局

### ① 原理

- group 0 是“全帧共享”的一组资源：两个相机块（uniform + 动态偏移，每块 512 字节）、每程序块（uniform + 动态偏移，每块 512 字节 = 128 个 u32，WGSL 里作为数组访问）、本帧的布局表、场地缓冲、本帧实例表（剔除后）、相机行纹理。内核把这组资源列成一个数组；只有其中某个资源换了对象（缓冲扩容会换对象）才重建条目。
- 每个程序的布局只用其中一部分：程序对象上有一个位掩码，内核按掩码过滤条目再 `createBindGroup`，并把结果缓存在程序自己的 `WeakMap` 里，键是“当前这套额外资源”的对象，那组共享资源变了就整张表作废。
- 每次绘制换的只是动态偏移：绘制记录里存 3 个偏移（两个相机块、一个程序块），回放时只有偏移变了才 `setBindGroup(0, 同一个组, 偏移)`。
- 每通道 / 每程序私有资源放 group 1（剔除通道的布局等）。
- 布局本身：内核程序的布局在数据表里写死，库程序是显式布局为主（88/96）。WebKit 上给 `GPUTexture.createView` 和 `createBindGroup` 打了补丁，标记“被绑进过 bind group 的纹理”，用于销毁时的显存记账。

### ② 依据

- 录制的布局清单：五个布局的 binding 0、1、2 都是 `uniform, hasDynamicOffset, minBindingSize 512/512/0`，正是上面那组。
- 录制的 bind group 清单：会话 1118 个 bind group，6096 次提交——平均 5 次提交才新建一个。同一布局的多个 bind group 只差在几何缓冲与姿态缓冲的大小（1 377 344 / 1 436 096 / 1 624 320 / 1 704 192），即“缓冲扩容 → 换对象 → 重建 bind group”。

### ③ 频率

稳态每帧新建 bind group 接近 0；扩容或尺寸变化时成批重建。

---

## 4. Buffer：分配、扩容、上传、释放

### ① 原理

**内核缓冲**（名字固定、内核自己用：当前实例表、LOD 请求缓冲、隐藏标记缓冲、程序块、相机块、剔除参数缓冲、本帧实例表、场地缓冲…）：

- 统一入口（名字, 标签, 需要的字节, usage, 是否保留内容）：最少 1024 字节、4 字节对齐、上限是 `min(maxStorageBufferBindingSize, maxBufferSize)`。
- 尺寸策略：需要变大时从当前容量起翻倍直到够；需要变小时不立刻缩，先累计“闲置量”，闲置量达到需要量的一半且持续时间不短于上一段，才缩到正好够。推断：这是为了避免在临界尺寸附近来回重建。
- 扩容时可选保留内容：新缓冲建好后用一个单独的编码器 `copyBufferToBuffer` 旧→新并立即提交，再销毁旧的；然后“代”号加一，下一次内核检查那组共享资源时发现代号变了就重建 bind group。

**库缓冲**（模块在缓冲声明里写的：几何缓冲、姿态缓冲、灯行缓冲…）：

- 全部用同一组 usage：`UNIFORM | STORAGE | COPY_DST | COPY_SRC | INDIRECT`。推断：为了任何模块都能以任何方式绑定，不必为 usage 组合建多份。
- 容量 = max(需要, 1.5 × 近期峰值)，近期峰值久不出现再收缩（收缩等待是 10 秒量级）。实际数字：录制的缓冲清单里几何缓冲的 5 974 464 → 8 961 696 → 13 442 544 → 20 163 816 → 30 245 724，每步正好 ×1.5；程序块 51 200 → 102 400，×2（内核缓冲的翻倍）。
- 容量够但数据变短时，用 `clearBuffer` 清掉尾部（单独提交）。
- 带“双份”标记的缓冲有前后两份（ping-pong），计算通道读上一帧、写这一帧。

**上传**：

- 统一写口（缓冲, u32 偏移, 源数组, 源起点, 个数）是对 `queue.writeBuffer` 的薄包装，同时累计次数和字节。
- 脏区间合并器：登记一个脏区间，flush 时把最小到最大的整段交出去写一次。程序块用它，而且**在每次提交之前**才 flush。原因：`writeBuffer` 在整个提交的命令之前生效，所以同一次提交里的每个程序块必须各占自己的槽，不能复用。
- 每程序块的写法：程序有一个模板块，绘制前把模板拷进自己的槽，只有内容真的变了才登记脏区间。
- 库缓冲的上传：按脏区间走；可选的“内容相同”钩子判断区间内容与上次相同就跳过（未确定：钩子实现参考资料里没有）；源数据 ≥ 1 MB 或是可变长 `ArrayBuffer` 时，经一块 64 KB 的暂存数组分块写。
- 一个小技巧“绘制编号技巧”：一个内容是 0,1,2,…,n−1 的 u32 顶点缓冲（容量取 2 的幂）。顶点槽 0、1 分别按顶点、按实例步进读它（得到顶点号、实例号）；槽 2 是 `arrayStride: 0` 的按实例属性，绑定时给一个字节偏移 → 整个绘制读到同一个常数，就是这条绘制的编号。管线描述符里能看到这三个槽。效果：每条绘制换一个常数只要一次 `setVertexBuffer` 偏移，不用写 uniform、不用 `firstInstance`。

**释放**：

- `destroy()` 被改写成“入队”：同一微任务里先把挂起的拷贝编码器提交掉，再对队列里的对象逐个调用原生 `destroy`。推断：保证“刚编码进拷贝编码器、还没提交的命令”引用的缓冲不会先被销毁（那会是校验错误）。
- 显存账：每个对象建时登记字节数，销毁时扣除；WebKit 上纹理是否真释放还要看它有没有被绑过，用 `FinalizationRegistry` 跟踪。

### ② CPU → GPU 场景数据

场景同步模块有一段在沙箱里执行的内嵌代码，管 ECS 内存到 GPU 的同步：

- ECS 的全部组件数据在一块共享内存里。GPU 上有一个同样布局的缓冲（ECS 内存镜像，usage 140 = STORAGE | COPY_SRC | COPY_DST），容量不够就翻倍、拷旧内容、销毁旧缓冲。
- 不是整块上传。着色器会读哪些组件字段，由字段登记事先登记成一张“GPU 可见”位图；ECS 每次写入都触发写入监听器，只有落在 GPU 可见字段上的写才在脏位图里置位——**每个 u32 一位**。
- 每帧在编码前 flush：扫描脏位图（整 32 字全干净时一次跳 32 个），每一段连续的脏字发一次 `writeBuffer`，然后清位图。时钟字段单独由计时模块写。
- 之后 GPU 上的计算通道（当前实例表计算通道）从镜像缓冲算出本帧实例表，剔除再从那里取（见 `gpu-driven.md`）。

### ③ 依据

录制的 400 次提交（230 帧、1.37 s）里按缓冲统计的 `writeBuffer`：

| 缓冲 | 次数 | 字节 | 每帧约 |
| --- | --- | --- | --- |
| 程序块 | 232 | 30 171 136 | 131 KB，一次 |
| 剔除请求缓冲 | 66 | 8 650 752 | 只在部分帧 |
| 剔除计划缓冲 | 20 | 1 967 520 | 只在部分帧 |
| 相机块 | 5 | 220 160 | 几乎不写 |
| 通道布置缓冲 | 65 | 133 120 | — |
| 几何视图缓冲 | 160 | 99 840 | 624 B |
| ECS 内存镜像（ECS 同步） | 231 | 8 316 | 36 B |
| 合计 | 平均每次提交 3.75 次写 | 41.3 MB | 约 180 KB/帧 |

说明两件事：① ECS 同步非常省（稳态每帧几十字节）；② 每程序块的“最小到最大合并成一段”在这里退化成了每帧整段 130 KB——因为两端的块每帧都会变。对 M3 这种机器无所谓，但它说明“脏区间合并”不一定省带宽。

### ④ 频率

每帧：程序块一次、ECS 脏段若干次、少量视图常量。扩容：按需，录制里本帧实例表出现了 1 048 576 → 1 203 600 → 1 588 944 → 2 258 752 → 3 257 248 的几次增长。

### 回读

- 回读暂存缓冲（MAP_READ | COPY_DST）成池；池按最大见过的尺寸保留，太小的销毁。
- 编码时在当前暂存缓冲里按（字节数, 回调）预约一段，命令里 `copyBufferToBuffer` 进去（帧末的剔除计数、LOD 请求、遮挡查询结果都走这里）。
- 提交后对本帧用过的每个暂存缓冲调用 `mapAsync`，完成时逐个回调、缓冲回池。从不在帧里等 GPU。
- 依据：轨迹里 `copyBufferToBuffer` 共 3971 次（每帧约 17 次）；会话回读 4555 次。

---

## 5. Texture：分配、复用、释放、尺寸变化、显存预算

### ① 原理

- **声明式尺寸**：模块在纹理声明里写格式与尺寸（相对屏幕的比例，或绝对 `[宽, 高]`）。内核每帧算出实际像素尺寸，变了才处理。
- **创建**：压缩格式按块对齐尺寸；要 mip 的给满级；声明了单元格的拼成纹理数组（层数不超设备上限）；可 3D。
- **尺寸变化**：
  - 普通的屏幕比例纹理：销毁旧的、清掉视图与 MSAA 伴随纹理、下次用到时重建。
  - 带数据的纹理：建新纹理后 `copyTextureToTexture` 保留重叠部分，单独提交（改深度层数的纹理同理）。
  - 推断：“保留大纹理”标记表示“已有纹理比要求的大，就先不缩”，配合“要求的像素尺寸”在原纹理里用子区域，避免缩放窗口时反复重建。没逐句确认采样坐标怎么跟着改。
- **深度目标池**：标签为通道深度，`depth32float`，按 `(宽, 高, 采样数)` 编号放在表里；释放的进空闲表，下次同尺寸先从空闲表拿。
- **多重采样伴随纹理**：“<名字>的采样纹理”，第一次需要时才建。
- **相机行纹理**：`rgba32uint`，把相机数据按行写进纹理供着色器 `textureLoad`。会话里 `writeTexture` 总数是 0，说明录制会话没走这条路。
- **OOM**：门面的 `createBuffer`/`createTexture` 对 ≥ 1 MB 的分配包 `out-of-memory` 错误作用域，异步检查；出错就从账上摘掉并触发显存报告。纹理创建前先问一个可替换的池，默认实现不接。

### ② 显存预算控制器

- 账面占用 = 所有活着的缓冲与纹理的估算字节之和。
- 预算：默认约 1.087 GB；当 `maxBufferSize > 1 GiB` 且另一个判据成立时放宽到约 2.68 GB；还有一个按某参数线性缩放的分支（预算 × 参数 / 4）。推断：该参数是 `navigator.deviceMemory`（GB），即“4 GB 内存给满额”。
- 两个降级档：第一档降纹理细节（按 2 的幂降级可选 mip 的上限尺寸），第二档降渲染分辨率（像素数乘 `2^-档位`，边长乘 `2^-(档位/2)`，在 ARM 上台阶更粗）。超预算时先降，回升有滞后（每次被打回就把等待时间加倍）。
- Safari 上账面数不可靠（纹理靠 GC 才真释放），所以另开一个 Worker 做“内存压力探针”：在 Worker 里按 16 MB 一块分配并用 `WeakRef` 观察，若弱引用被提前回收就判定系统有内存压力，回报给预算器。
- 显存报告输出预算、账面占用、两个档位的当前值等，随“设备丢失”一起上报。

### ③ 依据

- 录制的纹理清单：81 张纹理；光照收集系列、几何编号、场景颜色、深度等屏幕比例纹理各出现 2–3 次。推断：会话中发生过一次尺寸变化或档位变化，全部重建了一遍。灯阴影深度图 7 次（灯阴影图集扩张）。
- 录制机器没有触发降级（能力分数 0.13，预算宽裕），所以降级路径没有运行时证据。

---

## 6. 命令编码、通道排程、提交切分

### ① 原理

**通道排程**：一帧的通道来自各模块的通道声明，内核按依赖排序；每个通道每帧先算“这帧要画几次 / 派发多少”：为 0 就跳过，依赖它的通道也可跳过；没准备好的管线记“欠画”。这是太阳阴影通道 230 帧只画 4 帧、几何隐藏通道 161 帧的原因（见录制的阶段表）。

**编码器门面**：

- 编码入口给一个新的 `GPUCommandEncoder`，外面包一层：遇到拷贝 / 清空 / 解析查询这类“通道外命令”时自动结束当前打开的计算通道。
- 计算通道入口（编码器, 标签）复用当前打开的计算通道；只有在“计时打开、且标签换了”时才开新通道。所以不计时的帧里，连续的派发全挤在一个计算通道里——录制里一个剔除计算通道装了 13 个管线的 14 次派发（见录制的典型帧）；而 63 帧里粒子各阶段是分开的通道。推断：这 63 帧就是开了计时的帧。
- 渲染通道入口开渲染通道时顺带按计时状态填 `timestampWrites`；画到画布或中间画面时设置视口。
- 拷贝入口是一个跨帧共享的“拷贝编码器”，上传类的拷贝命令写这里，下一次提交时排在最前。

**提交**：

- 结束一段编码：把当前编码器 `finish()` 进队列；若要求“现在提交”则立即提交。
- 真正提交：先 flush 程序块的脏区间（第 4 节），再把队列交给 `queue.submit`。
- 切分点：
  1. **按时间切**：每编完一个通道检查：距上次提交已攒够至少 1 ms 编码、且不短于上一段，仍在本帧时间窗内、且越过了一个由主帧给的时刻（未确定含义），就把已编的交出去，让 GPU 先开工。时间基准是 `performance.now()` 的微秒整数。
  2. **取画布纹理前先交**：在 `getCurrentTexture()` 之前，若自上次提交以来编码过通道，就先提交一次。推断：这样画布纹理拿在手里的时间最短，也解释了录制里 72 帧的形状“前面全部一批 + 上屏通道单独一批”。
  3. **帧末**：做完回读拷贝、上屏、计时解析后，最后一次提交。
  4. **资源重建的即时提交**：扩容拷贝、纹理换尺寸拷贝、清尾部，各自用独立编码器立即 `submit`。推断：录制里唯一的“3 次提交”帧（变更剔除通道 / 几何尾迹通道 / 其余）就是这一类。
  5. **校验模式**：还没确认干净的阶段，每个通道独立一个编码器和错误作用域，以便把错误归到通道。
- 提交完成时刻：对整帧通道等提交挂 `onSubmittedWorkDone`，记下 [标签, 提交时刻, 完成时刻]，保留最近 8 条，用于 CPU 侧观测 GPU 延迟。

### ② 依据

- 录制的帧结构说明“一帧如何切成几次提交”：1 次提交 62 帧、2 次 167 帧、3 次 1 帧；2 次提交的三种形状分别是“画布单独”（72 帧）、“表面通道之后切”（67 帧）、“表面通道之后切 + 剔除在前”（26 帧）。
- 录制里的每通道编码 CPU 时间（含录制本身的开销）：每帧合计平均 0.24 ms、中位 0.21 ms、最大 1.18 ms；单通道多在 8–36 µs。即参考引擎的编码本身很轻，按时间切分在这台机器上主要发生在“有粒子 / 剔除重算”的重帧上。
- 每帧约 21 次绘制、14 次派发，平均 5.9 ms 一帧，1280×713（录制概况）。

---

## 7. 间接绘制与 Render Bundle（调度层面）

只写和内核调度相关的部分，算法与数据格式见 `gpu-driven.md`。

- **绘制记录**：每条记录 = 5 个对象槽（管线、group 1、group 0、所属通道、另一个附属对象）+ 6 个 u32（group 0 的三个动态偏移、绘制编号技巧的偏移、标志与间接条数、保留）+ N 个间接参数偏移，追加进两个可增长数组。
- **回放**：逐条比较状态，只在变化时 `setPipeline`/`setBindGroup`/`setVertexBuffer`/`setIndexBuffer`；每个偏移一次 `drawIndirect` 或 `drawIndexedIndirect`，参数都在剔除参数缓冲里，由剔除计算通道写。
- **直接画还是录 bundle**：记录 ≤ 10 条、或这个槽不适合缓存，直接在通道上画；否则每个通道槽保有两个缓存对象，逐字比较记录数组——相同就回放已录的 bundle；都不同且两个都在“上次使用时刚重录过”，说明列表连续在变，就直接画不录；否则覆盖较旧的那个并录新 bundle（`createRenderBundleEncoder`）。同一帧里同一个 bundle 被第二次用到时，另录一个“孪生” bundle，未确定原因。
- **不用 bundle 的情况**：WebKit、开了剔除诊断、通道有模板、画布直画等。
- **缓存回收**：长时间没用的 bundle 缓存对象清空回池。
- 依据：几何与表面两个通道 230 帧都只回放同一个 bundle；会话录了 428 个 bundle。

---

## 8. GPU 计时与统计

- **每帧计时**：设备有 `timestamp-query` 且非 WebKit 时建一个 257 格的计时查询集。最后一格（256）给“本帧第一个通道的开头”；其余格由计时模块分给各通道，超过 256 个通道的帧下一帧扩容。解析与读回由另一个模块完成（通过注入的计时接口接入），**该模块参考资料里没有**。轨迹里 400 次提交有 155 次 `resolveQuerySet`。推断：不是每帧都计时，计时帧会把计算派发拆成按标签的独立通道（第 6 节）。
- **编译统计**：程序与网格两个环形表记录每个标签请求、开始、结束的时刻与次数；另有一个状态报告输出“正在编译什么、等了多久”。
- **帧记录**：新建对象数、缓冲 / 纹理字节、渲染尺寸、HDR 峰值、拒绝次数、编译统计、预热结果等，与显存预算器的报告一起上报。
- **能力分数**见第 2 节末。

---

## 9. 对孤帆的适用性

孤帆现状（WebGPU 迁移分支的设备层，`migrate/webgpu` 分支的 `src/render/`，提交 `d2261a3`）：

- `gpu.js`（431 行）：一帧一个编码器、帧末一次 `submit`（`beginCommands`/`submitCommands`，`gpu.js:54-67`）；每次绘制把整块 uniform 拷进 1 MB 暂存区，提交前一次 `writeBuffer`，绑定用动态偏移（`gpu.js:45-52`、`:197-205`）；实例数据同理（`:49-52`、`:327-334`）；bind group 按程序的每个组缓存，换纹理或块才作废（`:174-195`）；管线缓存键是“目标格式|网格布局|渲染状态”三段字符串，每次 `draw` 现拼现查，查不到就**同步** `createRenderPipeline`（`:284`、`:311-316`）；启动时 `preparePipelines` 并行异步编译（`:298-308`，`startup.js:55-68`）；工具管线（mip、深度解析）首次使用时同步创建，且每次调用新建视图和 bind group（`:397-425`）；计时帧每次新建并销毁一块回读缓冲（`:99-112`）。
- `targets.js`（230 行）：分辨率变化时全部释放、全部重建（`targets.js:160-228`）；自动分辨率控制器 `RenderResolution` 按帧节奏与 GPU 计时升降 1–6 级（`:41-148`）；注释写明“显存不足时降分辨率重试”未移植（`:214`）。
- `context.js`：只有 `uncapturederror` → 停航提示（`context.js:11-14`）；孤帆代码中没有 `device.lost` 处理（`grep '\.lost'` 无结果；设备在 `src/startup/cover.js:24` 申请）。
- 瓶颈在像素着色（2K 高档 13.3 ms 里海面片元约 48%），CPU 底 0.87 ms。迁移期“只迁 API、不改画面”。

逐项判断：

| # | 参考引擎的做法 | 孤帆现状 | 判断 | 画质 / 性能收益 | 工程成本与风险 |
| --- | --- | --- | --- | --- | --- |
| 1 | 管线在描述符层面一次定好，绘制记录直接持有管线对象；全部异步，没就绪就跳过 | 每次 `draw` 拼三段字符串查 `Map`；缺了就同步编译 | **已有但较差，值得改** | 画质无；CPU 每次绘制省一次字符串拼接与哈希；更重要的是消除“漏进预编译清单的组合在航行中同步编译卡几十到几百毫秒”的风险 | 约 40 行，只动 `gpu.js`；不影响画面，可在迁移期做 |
| 2 | 工具/内部管线提前预热（浏览器内部管线预热） | mip、深度解析管线首次使用时同步建 | **缺失且值得补** | 首次用到时的卡顿（倒影 mip、MSAA 深度解析） | 把两个工具管线加进 `preparePipelines` 清单，约 15 行 |
| 3 | bind group 只在资源换对象时重建，按资源身份缓存 | 程序组已缓存；但 `generateMips`/`resolveDepth` 每次调用都新建视图和 bind group | **已有但较差** | CPU 小幅、减少 GC；倒影每帧生成 mip 时最明显 | 每张纹理第一次生成 mip 时把各级视图与 bind group 存在纹理对象上，尺寸重建时随纹理一起丢；约 20 行 |
| 4 | uniform：每程序固定槽 + 脏区间，提交前一次写 | 每帧把每次绘制的块整块拷进暂存区，一次写 | **已有，没必要改** | 参考引擎的合并在录制里每帧仍写 130 KB；孤帆的做法等价且更简单。只有以后要录 Render Bundle 时才需要“固定槽”（Bundle 里偏移不能每帧变） | — |
| 5 | 按时间切分提交、取画布纹理前先交 | 一帧一次提交 | **没必要（现阶段）** | 2K 下 CPU 编码远小于 GPU 时间，提前交收益很小；低档 720p、慢 CPU 上 CPU 占比到两成以上时可能有个位数收益 | 若做，只做“画布通道前先 `submit` 一次”这一种切法，约 10 行；需先在核显上量 |
| 6 | 显存账 + OOM 错误作用域 + 超预算降分辨率 | 无 OOM 处理（`targets.js:214` 的“未移植”） | **缺失且值得补（简化版）** | 核显 / 小内存设备上从“驱动崩溃或白屏”变成“降一档继续” | 只在 `allocateSceneTargets` 外包 `out-of-memory` 作用域，失败就把 `RT.pixelLimit` 降一档重试；约 30 行。不要搬参考引擎的预算器与 GC 探针 |
| 7 | 设备丢失上报（带当时显存 MB、渲染尺寸） | 没有 `device.lost` 处理 | **缺失且值得补** | 用户看到明确提示而不是冻结画面；日志能区分“显存爆了”和“驱动重置” | 约 15 行；可顺带估算目标纹理字节数 |
| 8 | 校验错误按通道归因 | 第一个错误就停航，消息里没有通道名 | **可选** | 迁移调试时能直接知道哪个通道出错 | 诊断构建里给每个 `beginPass` 包 `validation` 作用域、把标签带进消息；正式构建不开（参考引擎也在确认干净后关掉）。约 20 行 |
| 9 | 尺寸变化：深度按尺寸入池、数据纹理拷贝保留、大纹理暂不缩 | 全部释放全部重建；自动分辨率升级失败时会反复重建几百 MB（代码注释已提到） | **已有但较差，低优先** | 减少升降档时的分配抖动与卡顿；显存峰值更低（先释放后分配已经做到） | 按 `(宽,高,格式,采样)` 做一个只保留最近一档的小池：降档后再升回原档时直接复用；约 40 行。不建议做“大纹理用子区域”，那会改采样坐标、违反迁移约束 |
| 10 | 回读暂存缓冲成池、提交后统一 `mapAsync` | 计时帧每次新建/销毁回读缓冲 | **已有但较差，低优先** | 几乎无性能收益（每 0.5 s 一次） | 保留一块常驻回读缓冲、`mapState` 空闲时复用；约 10 行 |
| 11 | 能力分数：启动测分、写进 WGSL 常量、按阈值走便宜分支 | 自动分辨率从第 6 级开始，2 s 一个窗口往下试；档位按 `RenderResolution.level` 选 | **思路可借，做法不搬** | 核显首屏几秒的卡顿可以避免：把上次会话收敛到的档位按适配器信息存到 `localStorage`，下次直接从那里起步。比合成 ALU 测分更贴合孤帆的负载（像素着色 + 带宽） | 约 30 行。参考引擎作者的实测教训也要记住：在着色器里按能力常量分支，移动端的开销和编译时间都没省下来（见第 2 节末），孤帆应继续用“按档位选不同目标与不同管线”而不是分支 |
| 12 | 可增长缓冲（2 倍 / 1.5 倍、复制旧内容、代号让 bind group 重建） | 暂存区固定 1 MB、溢出就抛错；网格缓冲固定 | **暂时没必要，到时再补** | 等港口 / 植被改成存储缓冲实例化、或上 GPU 剔除时需要 | 那时按参考引擎的“代号”办法做，约 50 行 |
| 13 | 绘制编号技巧：stride 0 的实例属性 + 偏移给每条绘制一个常数 | 无 | **到 GPU-driven 时再看** | 直接绘制时用 `firstInstance` + `instance_index` 就够；只有间接绘制且不想依赖 `indirect-first-instance` 时这个技巧才有用 | — |
| 14 | 沙箱、Worker 单元、Worker 预编译池、模块链接与 WGSL 裁剪、编译调度器、显存 GC 探针、ECS 内存镜像、计算通道合并、Render Bundle 缓存 | — | **没必要** | 都是“托管任意第三方世界”的平台需求，或解决孤帆不存在的问题（CPU 提交、未知着色器集合）。与 #152 一致，不建通用引擎 | — |

结论：值得做的都是 `gpu.js`/`targets.js`/`context.js` 里的小改动（#1、#2、#3、#6、#7），不改画面、可以在迁移期内做；其余要么等 GPU-driven 阶段、要么不做。

---
## 10. 原创方案草稿

以下是为孤帆写的草稿，不是参考引擎代码的翻译。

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

`retire` 把对象放进一个列表，在 `submitCommands()` 之后统一 `destroy()`，对应参考引擎 “先交挂起的拷贝、再销毁”的顺序。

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

## 未确认

1. 沙箱页面脚本与 `requestDevice` 的参数（`requiredLimits`）参考资料里没有；参考引擎是否申请了提高的限制不知道。
2. 每通道 GPU 计时的解析与读回模块（经注入的计时接口接入）参考资料里没有；“哪些帧计时、计时帧是否就是那 63 帧”是推断。
3. 按时间切分提交的条件里，主帧给的时刻的含义没查清。
4. 显存预算器里那个按参数缩放的量是否就是 `navigator.deviceMemory`、放宽到 2.68 GB 所需的另一个判据是什么，没查清；降级路径在录制里没有运行时证据。
5. “保留大纹理”标记（尺寸变小时保留大纹理）之后采样坐标怎么改，没逐句确认。
6. 库缓冲上传的“内容相同”钩子（跳过内容相同的区间）实现参考资料里没有。
7. 同一帧二次使用 bundle 要另录“孪生” bundle 的原因不明。
8. WebKit 上把 `cullMode: back` 改成 `none` 是规避缺陷还是只为合并缓存键，不确定。
9. 录制里的每通道 CPU 时间包含录制本身的开销，只能作数量级参考。
10. 孤帆部分的收益估计（#1、#9、#11）都没有量过；按第 11 节的方法量完再决定是否合入。
