# 移植手册：把一个绘制通道从 WebGL2 搬到 WebGPU

给没有前情的人（或代理）用。读完这一页，加上 [README](README.md) 里的文件表，应当能独立移植一个通道并自己判断是否合格。规格是 Issue #152；第一批（海面、天空、辉光、合成）是照这个流程做的，可以当样板读：`src/render/passes/ocean.js`、`src/render/passes/composite.js`、`src/render/startup.js`。


### 手写天空源码

下文关于生成或不手改 WGSL 的规则只适用于仍由脚本写入的模块。天空这两份直接在 WGSL 中维护，不回改冻结 GLSL：

- `sky.frag.wgsl`：主视天空，从相机反投影得到视线，保留流星、太阳圆盘及不透明 alpha。
- `sky-reflection.frag.wgsl`：天空倒影探针，沿经纬方向取样，alpha 是海面读取的太阳透过率。两者共用的 `sea-surface-film.vert.wgsl` 还供另外 13 个程序使用，仍由脚本生成。

构建只压缩临时副本，翻译器更新索引时保留这两份源码。保留各自的绑定、uniform 字段和 `uShowerBlend` 的 16 字节包装。验收对比改动前同一迁移分支在相同冻结帧的 **WebGPU 原始读回**，不是 WebGL 画面；场景、分辨率和高低画质分别配对。

## 0. 不能破的规矩

- **只迁移 API。** 不改公式、不改美术参数、不加效果。画面要和冻结基线（`release/next` 的 `5d56a38`）逐像素对得上。
- **区分手写 WGSL 和冻结的翻译产物。** 海面 `ocean.vert.wgsl`（也供 `ocean-resolve` 使用）和 `ocean.frag.wgsl` 已转为手写源码：只在这两个文件里维护海面，不回改 GLSL。其余模块仍由 `tools/webgpu/translate.cjs` 生成。脚本对翻译结果做的每一处改写都叫“接线补丁”，只许动坐标约定、接口位置、内存布局这类接线，并写进文件头和 README 的补丁清单。
- **没有 WebGL 回退。** 不为了过检查留 WebGL 路径。
- **先推进里程碑，小差异记账。**（作者 2026-12-09 的决定。）一个通道接上后画面看起来对、不崩、没有设备校验错误，就提交并做下一个。小差异不当场追，在 [`known-issues.md`](known-issues.md) 记一行，全部通道完成后统一清。大问题当场停（第 4 节）。无论哪种，**公式不手改**，也不为了让数字好看去调阈值或参数。
- **修根因。** 不加兜底、可选链、钳位来盖症状（见仓库根的 `AGENTS.md`）。
- 提交信息用中文，写清做了什么、删了什么。分支 `migrate/webgpu`，不向 `release/next` 提 PR。

**海面源码的维护与验收。** 正常构建只在临时副本里压缩 WGSL；离线版与网页端用同一份源码。翻译脚本用翻译结果识别共用阶段，再按文件名跳过手写模块的写入。不要移动绑定声明、重命名 uniform 字段或解开 `Padded_*` 的 16 字节包装，渲染器从文本反射这些布局。

核对纯源码整理时，基准是同一迁移提交上的**未整理 WebGPU 文件**。在同一设备、浏览器的独立工作树内对相同场景、分辨率和画质分别运行 `compare.cjs --no-timing --dump`。取两边的 `.webgpu.` 原始目标文件，核对目标集合、尺寸、格式、冻结帧与 RGBA 字节。每次运行自带的 WebGL2 左侧及其差异图不是这项测试的参考结果。每一档要分别保存，工具会覆盖同场景、尺寸的上轮输出。

## 1. 现在的结构

- 游戏脚本只在页面外壳拿到 `GPUDevice` 之后才执行（`src/startup/cover.js` 的 `startGraphics`），所以模块可以在加载时建 GPU 资源。
- `src/render/gpu.js` 是设备之上唯一的一层：
  - `program(wgsl, name, options)`：两段 WGSL 加上从 WGSL 文本反射出的布局。`P.u[name]` 存在即表示着色器里有这个 uniform。
  - `setU(P, name, value)`：按名字写 uniform。数组传平铺的元素列表。
  - `bindTexture(P, 'uName', texture)`：纹理按 GLSL 里的采样器名绑定，采样器跟着纹理走（`makeTexture` 的 `filter`）。
  - `bindBlock(P, 'BlockType', buffer)`：命名 uniform 块（如 `WindPatches`）。
  - `makeTexture` / `writeTexture` / `generateMips`、`makeTarget`、`makeMesh` / `makeBuffer` / `updateBuffer`。
  - `beginCommands()` … `beginPass(target, {clear, depth, resolve, keepColor, keepDepth, label})` … `draw(P, mesh, state, first, count, instances)` … `endPass()` … `submitCommands()`。
  - `State`：`overlay`（不测深度）、`opaque`（测并写）、`behind`（测不写）、`additive`。需要新的状态组合就在 `gpu.js` 里用 `renderState` 加一个具名的。
  - 管线按（程序、目标格式与采样数、顶点布局、状态）缓存；`preparePipelines` 在启动时异步编译。
- `src/render/programs.js` 的 `PR` 表：已移植的用 `wgslProgram(WGSL[id], name)`，未移植的还是 `sceneProgram(VS, FS, name)`。
- 没有 WebGL 上下文，也没有空的 `gl` 对象：所有通道都经 `gpu.js` 绘制。
- `src/render/frame.js` 的 `drawVoyageFrame` 是帧图。标着 `未移植` 的行就是待办。

## 2. 准备

```bash
brew install glslang spirv-tools naga-cli   # 版本记在生成的 WGSL 文件头里；换版本要全部重新对照
node tools/webgpu/inventory.cjs             # 只在 output/webgpu/glsl 不存在时需要，约 12 分钟
```

- `output/webgpu/glsl/`：基线实际链接的最终 GLSL，翻译脚本的输入。`output/webgpu/baseline/`：基线的工作树，对照工具用，缺了会自动重建。两者都不入库。
- `docs/webgpu/shader-inventory.json`：每个程序的 id、名字、uniform、采样器、顶点属性及位置、uniform 块、在哪些场景画过、画到什么目标、用什么混合与深度状态、是不是点精灵。**移植一个通道前先在这里查它用到的程序。**
- 占 GPU 的命令（`run.cjs`、`compare.cjs`、`checkpoint.cjs`）一次只跑一个，不要和别的重活并行；`compare.cjs` 自己会拿 `tools/gpu-lock.cjs` 的锁。

## 3. 一个通道的步骤

以“把 `PR.xxx` 这个程序和画它的通道搬过去”为单位。一个通道通常 1–3 个程序。

1. **查清单。** 在 `shader-inventory.json` 里找到程序（按 `name`），记下 `id`、属性位置、采样器名、目标与状态、出现的场景。
2. **翻译。** 在 `translate.cjs` 的 `ported` 表里加上 `id`，运行 `node tools/webgpu/translate.cjs`。脚本写入非手写的模块和 `index.js`，不会覆盖手写文件的内容；已有文件不应该变（`git diff --stat` 只该多出新文件和 `index.js`）。翻译失败见第 6 节。
3. **程序表。** `programs.js` 里把 `sceneProgram(VS_X, FS_X, 'name')` 换成 `wgslProgram(WGSL['id'], 'name')`，删掉不再用到的 GLSL 导入。读深度纹理但不做比较的采样器要在 `options.unfilterable` 里列出（见 `comp`）。
4. **资源。**
   - 顶点数组：`makeVAO` → `makeMesh([{loc, size, data}, …], index)`，`loc` 用清单里的属性位置。每帧更新的缓冲用 `updateBuffer`。
   - 纹理：`makeTex` / `gl.texImage*` → `makeTexture({label, size, format, mips, filter, target})` 加 `writeTexture`。格式照基线的内部格式一一对应（`RGBA16F` → `rgba16float`，`RGBA8` → `rgba8unorm`，`R8` → `r8unorm`，深度 → `depth24plus`）。过滤与环绕照基线的 `texParameter`：`linear`、`trilinear`、`repeat` 是现成的采样器描述，别的用对象字面量。
   - 目标：`makeFBO` → `makeTarget({color:[texture], depth})`。要被对照工具读回的纹理必须是单采样（`makeTexture` 会给单采样目标加 `COPY_SRC`）。
5. **通道代码。** 逐句替换：
   - `gl.useProgram` 加 `gl.uniform*` → `setU(P, 'uName', value)`。
   - `gl.activeTexture` + `gl.bindTexture` + `uniform1i` → `bindTexture(P, 'uName', texture)`。程序声明的每个采样器在绘制前都必须绑过，否则 `draw` 抛错——这是好事，别绕过去。
   - `gl.enable/disable(DEPTH_TEST | BLEND | CULL_FACE)`、`depthMask`、`blendFunc`、`cullFace` → 一个 `State`。**照清单里记录的状态抄，不照代码推断**，因为 WebGL 的状态是上一个通道留下来的。
   - `gl.bindFramebuffer` + `viewport` + `clear` → `beginPass(target, {clear, depth})` … `endPass()`。
   - `gl.drawArrays/drawElements(Instanced)` → `draw(P, mesh, state, first, count, instances)`。
   - `gl.generateMipmap` → `generateMips(texture)`，要在通道之外、`beginCommands` 与 `submitCommands` 之间调用。
6. **帧图。** 在 `frame.js` 里去掉对应的 `未移植` 标记，检查它落在哪个通道里（第 5 节）。
7. **预编译。** 把这个程序在高、中档正常一帧里用到的每个（程序、目标、顶点布局、状态）组合加进 `startup.js` 的 `startupPipelines()`。漏了不会错，但第一次画到时会同步编译卡一帧。
8. **对照工具。** 把 `PR` 的键名加进 `compare.cjs` 的 `PORTED`。通道有自己的中间目标（阴影图、倒影图、雾图）就加进读回列表，基线那边要在 `tools/qa-bindings.cjs` 和 `tools/webgpu/baseline.cjs` 里把对应的纹理暴露出来。
9. **跑起来。** `node tools/webgpu/run.cjs --scene=<能看到这个通道的场景>`：必须零条设备校验错误、零条页面错误，看一眼截图。
10. **对照**（第 4 节），合格后提交。一个通道一个提交。

### 手写陆地源码

`island.vert.wgsl` 是普通陆地、深度与覆盖解析三个程序共同使用的顶点模块，`island.frag.wgsl` 负责岩面、潮间带与光照。两个专用片元分别为 `island-depth.frag.wgsl`（按水线裁浅床）和 `island-resolve.frag.wgsl`（按着色纹理的带符号距离寻找覆盖样本）。这四份直接维护 WGSL，不适用原始译稿“改脚本后重新生成”的规则。修改共享顶点要验收三条管线，确认链接位置、裁剪空间和 uniform 文本布局未变。

解析时按中心、轴向、对角的既定顺序找像素；误差相同时保留先看见的样本。验收需对照同分支原生 WebGPU 帧，不能拿冻结 WebGL 的边缘差异当作允许误差。

## 4. 验收门槛

```bash
node tools/webgpu/compare.cjs --no-timing --scenes=calm,storm,<通道可见的场景> --sizes=1280x720,2560x1440
```

结果总是写在 `output/webgpu/comparison.json`；只有不带任何场景、尺寸、诊断参数的完整运行才同时重写入库的 `docs/webgpu/comparison.json`。每个通道跑一次，把数字写进提交说明。测试平台是这台 Mac 上的 Chrome。

**能提交的条件**（全部满足）：

- WebGPU 一侧没有设备校验错误，两页都没有页面错误，不崩。
- 这个通道在所选场景里确实画了东西，截图看起来对：没有整块缺失，颜色、位置、朝向没有明显不对，不闪。全黑对全黑不算。
- `node tools/webgpu/translate.cjs` 通过（含 uniform 数组步长检查和 naga 校验），`npx eslint src tools/webgpu` 通过，`node tools/build-game.cjs --check` 通过。

**对照数字的目标**（达不到不拦提交，但要记账）：`sameFrame: true`；画布超过 1 级（1/255）的像素为 0；半浮点中间目标最大差 < 1 级；8 位中间目标 ≤ 1 级。第一批的实际水平是画布最大 1、场景 ≤ 0.4、辉光 ≤ 0.03。没达到就在 `known-issues.md` 加一行：通道、场景与尺寸、现象、对照数字（最大差、平均差、超过 1 级的比例）。

**必须当场停下定位的**：

- 画面明显错：整块缺失、颜色或位置明显不对、闪烁；画布超过 1 级的像素成片出现（比如超过 1%）而不是零星边缘。
- 崩溃、启动失败、设备校验错误。
- 会被后面所有通道继承的底层问题：uniform 布局、坐标或绕向约定、目标格式、翻译脚本的补丁。
- `sameFrame: false`：这是对照条件的问题，先修它，否则数字没有意义。

定位顺序：先看是哪个中间目标最先出现差异（`output/webgpu/compare/` 里有差异图）；再用 `--dump` 导出原始值；怀疑某个输入就用 `--eval` / `--webgpu-eval` 在两边各改一个 uniform 或换一张纹理做对分。**同一个着色器变体两次运行结果不同，问题在对照条件，不在着色器。**

计时只在机器安静时测（`uptime` 的 load average 低于 3），测不了就写“未测”，不为它等。

入库的 `docs/webgpu/comparison.json` 只在一批结束、提交干净时由不带参数的 `compare.cjs` 重写。

## 5. 帧图里的通道结构（已定）

WebGPU 的两条硬约束决定了结构：一个通道不能采样自己的附件；多重采样的解析发生在通道结束时。按顺序：

1. **预备通道**（各自独立、单采样、画完即用）：雨幕图集（已移植：每层一个两颜色目标 `showerFBO[layer]`，补条带时用 `beginPass` 的 `scissor`）、天空倒影探针（已移植）、船影（`shadowTex`，只有深度）、港口物体影（`worksFBO`，只有深度）。松林日影不在这里：基线只在海雾里烘焙它，所以它在第 5 步。只有深度的目标用 `makeTarget({depth})`，对应程序的片元阶段是空函数，照常翻译，管线的颜色目标为空数组。
2. **倒影通道**（已做）：颜色是倒影纹理的第 0 级（`makeTarget` 收 `{format, view}`，视图只含第 0 级，整条 mip 链的视图不能当附件），深度是一张 `depth24plus` 纹理。通道内顺序与现在相同（陆地深度、陆地、船与岛上物体、浮冰、闪电、幻象，后三项未移植时落在空 `gl` 上）。通道结束后 `generateMips`。倒影有两种尺寸（`RT.mirrorTex` 和半幅的 `RT.mirrorHalf.tex`），两张图的目标、深度和 mip 都要建；海面采样的是这一帧画过的那张（`MirrorView.tex`），不是固定的 `RT.mirrorTex`。倒影里不剔除背面（清单上没有 `cull`），所以浮雕面片用平的状态。
3. **着色图通道**（仅 4×MSAA 档，`RT.shadedFBO`：颜色 `RT.shadedTex`、深度借用 `RT.sceneDepth`，单采样）：陆地深度 → 海面 → 陆地着色。它不用 `RT.sceneTex`，因为场景通道结束时要把多重采样颜色解析进 `RT.sceneTex`，而这张图在场景通道里被采样，同一通道里不能既采样又当解析目标。
4. **场景通道**（`scenePass`，`composite.js`：有多重采样时画到 `RT.ms`，结束时 `resolveTarget` 就地解析进 `RT.sceneTex`，×4 颜色 `storeOp:'discard'`，从不写回显存，也没有单独的“颜色解析”通道；没有多重采样时是 `RT.sceneFBO`）：陆地与海面的覆盖率拷贝 → 浮冰、水母、船、岛上物体（含原来由 three 画的道具，第 8 节）→ 天空 → 闪电、幻象（沉睡者已移植，礁石幻象 `PR.deepOne` 未移植，`drawVeils` 跳过它）、帆索、碎浪唇（`breakerLips.draw`，实例化网格，在中途解析之前）。
5. **海雾与营火（需要时）**：它们要读已解析的场景深度，所以在这里**结束场景通道**（`frame.js` 在 `breakerLips.draw` 之后，由 `seaMistWeather(W)` 与 `CampFirePass.plan()` 决定，两者在决定时只算参数、不画），颜色已随通道解析，`resolveSceneDepth()` 再解析深度，然后：松林日影烘焙（`pineShadowFBO`，只在太阳动了时）→ 雾图通道（`RT.mistFBO`，低分辨率）→ 合到 `RT.sceneTex` 的通道（`RT.mistComposite`，只有颜色，`State.blended`，采样 `RT.sceneDepth`）→ 营火体积（`CampFirePass` 自己的方形目标，`beginPass` 的 `viewport` 取左下角的 `[0,0,宽,高]`）→ 营火合成（同样写 `RT.mistComposite`，`viewport:[x,y,w,h]` 是屏幕矩形）。离屏目标的 Y 与 GL 同向（第 6 节），所以 GL 的视口数字原样可用。 深度没有 `resolveTarget`，×4 深度只有在这一帧有人读它时才存：海雾、营火，或合成的 `uAir`（`sceneAir(W)` > 0）读 `RT.sceneDepth`（与基线 `blitFramebuffer` 的条件相同）；`frame.js` 在开场景通道之前就算出 `readsDepth`，不读时 `keepDepth:false`（`depthStoreOp:'discard'`），读时 `resolveDepth` 通道从存下的 ×4 深度取第 0 个样本。
6. **后段通道**：海雾或营火解析过之后，剩下的粒子（风吹浪沫、碎浪水滴、飞沫、航行灯、雨）按基线的顺序画在 `RT.sceneFBO` 上：颜色 `RT.sceneTex` 加解析后的深度 `RT.sceneDepth`，`beginPass` 不带 `clear`（颜色与深度都保留），同基线在这一刻绑的帧缓冲。这些程序不采样深度，只做深度测试，所以深度同时当附件没有冲突；真正采样深度的（雾、营火、合成）都在各自没有深度附件的通道里。没解析过就仍在第 4 步的场景通道里画完。因此这些程序各有“4× 目标”和“单采样目标”两条管线，都在 `startup.js` 的预编译表里（低画质档本来就只用单采样那条）。两档的表：先编译当前档，首帧可画之后 `startRenderer` 立刻在后台编译另一档（约 10 条差额，高→低；低档起步时则是整张 ×4 表），所以换档时 `tierPipelines.ready` 已经齐了，换档本身不再触发编译。
7. **收尾**（`finishScene(W)`）：辉光链 → 合成到画布。颜色已在场景通道（或第 5 步之前的那个）结束时解析，深度已按需解析，这里不再解析任何东西。

通道的开合只写在 `frame.js` 和 `finishScene` 里。各通道函数只管画，不自己 `beginPass`，除非它画的是自己私有的目标（阴影图、雾图）。

### 手写筛滤索具

`filtered-rigging.vert.wgsl` 与 `filtered-rigging.frag.wgsl` 是独立于船体/船影的索具绘制程序，直接维护，不由翻译器覆盖。顶点沿真实绳索端点与桅杆形变定位；端点可能越过相机，须在透视除法前裁剪中心线，再按像素半径展开为六个顶点。平面插值的屏幕端点、半径、方向、原色和另外两组平滑插值都不能互换。

片元按方像素朝绳索法线的投影，同时积分覆盖率和一阶矩。后者决定亮面在细索两侧的加权，不可改作只看像素中心。四点阴影、灯和雾、三股捻纹的导数门槛、预乘覆盖率输出沿用原版。注意专门覆盖相机后方端点、极细索和斜向绳索。

## 6. 已知的坑

- **点精灵**（清单里 `pointSprite: true` 的 6 个程序）翻译会失败，按第 7 节做（`{points:true}`）；`pts` 已移植，另外两个本来就是实例化点的程序（波峰水滴、风吹浪沫）用同一节的 `drawPointInstances`。
- **uniform 数组步长**：`float`、`int`、`vec2` 的 uniform 数组脚本会自动把元素换成 `Padded_<类型>`（内含一个 vec4）。`setU` 的用法不变。遇到脚本不认识的数组元素类型（结构体数组、`mat2`）它会报错停下——加规则，别绕过。Safari 没有 `uniform_buffer_standard_layout`，Chrome 有，所以**只在 Chrome 里跑通不说明布局合规**，以脚本里的 naga 校验为准。
- **阶段间 varying**：glslang 按阶段各自编号，脚本按名字对齐。片元输入在顶点阶段找不到同名输出时脚本会报错。
- **Y 与绕向**：离屏目标保留 naga 的裁剪空间 Y 取反，所以正面是顺时针（`gpu.js` 已处理）；只有画到画布的程序（`present`）不取反。要剔除背面的通道照基线的 `cullFace` 写 `cull:'back'` 或 `'front'`，不要自己再翻一次。
- **深度范围**：脚本已把 Z 从 −w…w 改到 0…w。CPU 端的投影矩阵不要动。
- **不带比较地读深度纹理**：布局要 `unfilterable`（`program` 的选项）加不过滤的采样器（`makeTexture` 的 `filter:{}`）。带比较的阴影采样不需要。
- **多重采样纹理不能读回、不能直接采样**；深度解析用 `resolveDepth`。
- **半浮点数据上传**要自己转成 `Float16Array`。
- **采样器名不在 `P.u` 里。** 判断着色器变体用某个 uniform 成员。
- **`gl_VertexID` / `gl_InstanceID`** 在 WebGPU 里包含 `first` / `firstInstance`，与 WebGL 一致，不用补偿。
- **mip 链**一律用 `generateMips`（一次双线性采样，与 WebGL 在 Metal 上逐位一致）。不要自己写四点平均。采样点取本级自己的归一化坐标：边长为奇数时下一级向下取整，基线把上一级整个拉伸到本级（不是 2×2 平均，最后一行会被丢掉）；2 的幂尺寸两种写法结果相同，所以天空探针等原有纹理看不出来，倒影图（640×360 这类尺寸）会在第一个奇数边长之后的各级出现大面积差异。
- **对照前要等岸线空闲任务做完**（工具已做）。岸波折射场在空闲时间片里烘焙、按模拟时间淡入，两页进度不同会在海天线下出一条假差异带。新通道如果也依赖 `requestIdleCallback` 或墙钟时间的工作，要把它加进 `compare.cjs` 的 `finishCoastWork` 等待条件。
- **`Math.random`**：three 建对象时会用它起 UUID，两边消耗次数不同；模拟用自己的种子流。新代码不要让画面依赖 `Math.random`。
- **诊断构建是压缩的**，要看调用栈用 `LONELYSAIL_UNMINIFIED=1`。
- three 的 GLSL 里有函数名与 GLSL ES 3.10 内建重名（`average`），glslang 会拒；第 8 节。
- **`setU` 要从 `gpu.js` 导入。** `webgl.js` 也导出一个同名的，它对着空 `gl` 调用，什么都不做也不报错。移植一个程序时，所有给它设 uniform 的文件都要换导入。
- **清单里的多个程序可以共用一个 `PR` 键之外的归属。** 碎浪唇与波峰水滴原来由 `breakerLips` 对象懒建（`sceneProgram` 加并行编译、`release`），现在是 `PR.breakerLips`、`PR.breakerSpray`，网格在模块加载时建，懒建与释放的那套整个删掉。`compare.cjs` 的基线一侧要按“首次使用时才建”的程序挡绘制（`installBaseline` 里的 `lazy` 表：营火、碎浪唇、波峰水滴），加进 `PORTED` 的键如果不在基线的 `PR` 里，要加到这张表。
- **背面剔除的包围盒体积**（沉睡者，36 个顶点，无属性）：主视图剔除正面、倒影剔除背面，各一个具名状态 `State.blendedCullFront`、`State.blendedCullBack`，网格用 `fullscreen`（只借它的空布局），`draw(P, fullscreen, state, 0, 36)`。
- **一个程序不等于一个通道。** `PR.boat` 画的不只是玩家的船：鲸、岛上的树石、锚地、邮船、遭遇船、船舱陈设都用它，这些调用点和它们共用的网格构建（`MeshBuilder.build()`）要在同一次提交里一起换成 WebGPU 网格。动手前先 `grep` 这个 `PR` 键的全部使用处。
- **移植完的程序的 GLSL 源文件如果再没有人引用**（`src/shaders/breakers.js`），构建会报“Source is unreachable”：翻译脚本读的是基线导出的 `output/webgpu/glsl`，不是 `src` 里的文件，所以直接删，连同 `tools/qa-bindings.cjs` 里它的那一行。
- **uniform 块的绑定**（沉睡者的 `MantleSegments` 等四块）：`gl.bindBufferBase` 换成 `bindBlock(P, '块类型名', makeBuffer(数据, GPUBufferUsage.UNIFORM))`，类型名就是 GLSL 里的块名。
- **被已移植程序采样、但归别的模块管的纹理**（海岸材质数组、浮雕瓦片）要跟着换成 WebGPU 纹理。
- **WebGL 的常量顶点属性**（没开数组的属性槽）：`makeMesh` 的属性写 `{loc, size, constant:[…]}`。同一个程序配不同的属性组合就是不同的顶点布局，各要一条预编译管线。
- **`polygonOffset`** 是 `renderState` 的 `bias:{constant, slope}`；阴影图的投射者用 `State.caster`。
- **uniform 暂存区**（`gpu.js` 的 `arena`）一帧 1 MB，每次绘制前改过 uniform 的程序占一份它的 uniform 块。绘制次数多的通道要量一下峰值（`arena.used`），接近上限就加大。
- **一次提交里每次绘制数据不同的实例缓冲**（陆地的浮雕瓦片）：`queue.writeBuffer` 在整个提交的命令之前生效，同一缓冲写多次只剩最后一次。网格用 `makeMesh(属性, 索引, 实例属性)`，绘制时 `draw(…, instances, {data, length})`，数据进 `gpu.js` 的实例暂存区，与 uniform 暂存区同理。多个网格共用一份索引用 `makeIndex`。
- **只要深度、不要颜色**的程序但目标带颜色（陆地深度）：`State.depthOnly`（颜色写掩码 0），按基线清单里的 `mask 0000` 选。
- **`depth24plus` 读不回来**，阴影图这类只有深度的目标只能从采样它的画面间接核对。
- **每帧变的实例数据不必自己建缓冲**：网格可以只有实例属性（`makeMesh([], null, stream)`），数据是普通的 `{data, count}`，每次绘制作为 `draw` 的最后一个参数交进去（帆索就是这样）。
- **三角带**：清单里 `primitive` 为 `triangle_strip` 的程序（雨、闪电）用 `gpu.js` 的 `stripQuad`（四个顶点的三角带，只有顶点序号，没有属性）：`draw(P, stripQuad, state, 0, 4, 实例数)`。`makeMesh` 的网格不带拓扑，需要别的拓扑就像 `stripQuad` 这样在网格对象上写 `topology`。
- **遮挡查询**（`ANY_SAMPLES_PASSED`，凝视的可见性测试）：通道要用 `beginPass(…, {occlusion:true})` 开出查询集，通道内 `beginOcclusion()` … `endOcclusion()`，后者返回在提交完成后给出“有没有样本通过”的 Promise。结果晚几帧到，与 WebGL 的轮询一样。场景通道（`frame.js`）一直带着查询集。
- **单个点精灵的绘制**（航行灯、辉光）没有顶点属性：`drawPoints(P, fullscreen, state, 0, 1)`，每个点之间改 uniform（`uP`、`uSize`、`uCol`）。要深度测试、相加混合用 `State.additiveTested`；只测深度不写颜色（遮挡查询）用 `State.probe`。
- **色板之外的场景名**：`run.cjs` 与 `compare.cjs` 认 `<场景>-night`（把船钟拨到 23:00，如 `storm-night`）。`run.cjs --eval=JS` 在稳定帧之前执行，`--final=JS` 在之后执行并再画一帧后截图（触发一次闪电：`--final="sailQA.Storm.discharge(1,0,1/30,true);sailQA.Storm.flash=.8"`）。
- 雨幕图集只在附近有阵雨时才画（`calm`、`storm` 里 `showerCapture.ready` 为假，图是全零），对照要看它用 `harbour`（`compare.cjs` 读回 `showerLight 0/1`、`showerDepth 0/1`）。
- `run.cjs` 截图前和 `compare.cjs` 一样等岸线任务做完（共用 `finishCoastWork`），否则岛是低细节的替身网格。
- **画质档与管线**：管线表（`startup.js` 的 `startupPipelines(multisampled)`）按场景目标是否多重采样分两张，高、中档同一张，低档和安全模式一张；启动预编译当前档的，`targets.js` 的 `tierPipelines` 在运行时换档前异步编译另一张，没编译完旧目标继续画。往表里加行时两张都要对：写成 `sceneSamples` 的目标在低档自动变成单采样目标。`compare.cjs --quality=medium|low` 对照这两档；`robustness.cjs` 里 `tier-switch` 与 `tier-low` 数换档后有没有绘制时才编译的管线。
- **场景目标的显存分配**：`resize()` 在 `pushErrorScope('out-of-memory')` 里分配，答复异步，`RT.confirming` 为真时 `drawVoyageFrame` 不画；失败就按基线的降档重试。同步跑帧的脚本（`sailQA.render()` 循环）换档或改尺寸后要先让微任务跑一轮（`configureScene` 已经等了）。
- **设备丢失**：`device.lost`（原因不是 `destroyed`）走 `haltVoyage` 与自动重载一次，见 `graphics-recovery.js`；不在原地重建资源。

### 手写海面查找纹理与覆盖恢复

`sea-surface-film.frag.wgsl` 生成周期性的坡度、泡壁和充气度；`ocean-spectral-detail.frag.wgsl` 分三段累加重力波和毛细波，把两组有符号斜率分别写到 RG / BA。两份静态纹理都不是在游戏画面上直接绘制的颜色。取负 UV 的周期边界、折叠成 f32 的对数常量以及每段波的累加顺序不要顺便调整。

`ocean-resolve.frag.wgsl` 只选带负号（水面）的深度样本。等误差时保留先到样本；先中心，再上下左右，确无候选时才找四个对角。负红色的遮挡哨兵仍须丢弃。三份片元均是手写源码，正常打包和重新运行翻译器都不会改写；共用的全屏顶点和主海面顶点/片元不在此组。

### 手写船体与船影源码

`vessel-shadow.vert.wgsl` 是船体正片和船影共同使用的顶点源码：帆面、桅杆、索具在两条管线按同一姿态变形。`boat.frag.wgsl` 负责船体材质及其采样的阴影；这两份由人维护，不重新翻译。改帆装时应对比收帆、满帆、正负风压与桅脚固定点，不只看一张船的静帧。材质按原有顺序取默认反射率，不能用看似接近的表值代替。

`vessel-shadow.frag.wgsl` 是不写颜色的空深度片元，同时也是 `three-cargo-depth` 的阶段，继续保留译稿，未移入手写名单。`filtered-rigging` 是另一个程序，不是这个共用的船影顶点。

### 手写碎浪唇

`breaking-wave-lips.vert.wgsl`／`breaking-wave-lips.frag.wgsl` 是贴近海面卷破的实例化网格，不是后段的 `released-crest-droplets`；后者仍为翻译产物。根部沿同一波场并保留原 LOD 波长筛选，小段薄片沉入海面避免离缝。片元保留薄边裂缝、导数计算与预乘混合的顺序。只整理局部命名和注释，保留压缩器识别的单用读取，正常构建送入浏览器的两个模块与原版逐字节相同。翻译器仍计算共用阶段，只跳过写入这两个文件。

## 7. 点精灵改成实例化四边形（已定，`pts` 已按此移植）

六个程序：glow、marine snow、pts、released crest droplets、whale exhalation、windblown sea spray。统一做法，全部在脚本和 `gpu.js` 里，各通道不各写一套。

**翻译脚本**（`ported` 表里写 `{points:true}`，函数 `pointSprite`，在交给 glslang 之前改写 GLSL 文本；属于接线补丁）：

- 顶点阶段：
  - 在 `precision highp int;` 之后声明 `float pointSize_`、`uniform vec2 uPointPixel`（= 1 / 目标的宽高）、`out vec2 vPointCoord`。
  - `gl_PointSize` 全部换成 `pointSize_`；原 `main` 改名 `pointMain`。
  - 原来的 `gl_VertexID`（第几个点）换成 `gl_InstanceID`。
  - 追加新的 `main`：调用 `pointMain()`；`int corner_ = gl_VertexID % 6; corner_ = corner_ < 3 ? corner_ : 6 - corner_`（六个顶点对应四个角 0、1、2、3、2、1），`offset_ = vec2(corner_ & 1, corner_ >> 1) * 2.0 - 1.0`，`gl_Position.xy += offset_ * clamp(pointSize_, 1.0, 511.0) * uPointPixel * gl_Position.w`，`vPointCoord = vec2(offset_.x, -offset_.y) * 0.5 + 0.5`（点坐标 y 从点的上沿起算）。
  - **不做“中心在裁剪体外就整个丢掉”的判断**：基线实测不是那样（见下）。四个角的 z、w 相同，z 出界或 w ≤ 0 时整个四边形被裁掉，与点的行为一致。
- 片元阶段：`in vec2 vPointCoord`，`gl_PointCoord` 换成它。
- 脚本对认不得的写法一律抛错：顶点阶段里有 `gl_PointCoord`、没有 `gl_PointSize`、`main` 不止一个；片元阶段里有 `gl_PointSize`、`gl_VertexID`、`gl_InstanceID` 或从不读 `gl_PointCoord`。
- 基线实测（Chrome 158.0.8127.107，`ANGLE (Apple, ANGLE Metal Renderer: Apple M3 Max, Unspecified Version)`，常量在脚本的 `POINT_SIZE_RANGE`）：
  - `gl.getParameter(gl.ALIASED_POINT_SIZE_RANGE)` = **[1, 511]**；小于 1（0、0.5）画 1 像素，大于 511（512、4000）画 511×511，所以新 `main` 两头都钳。
  - 点的中心在 x 或 y 裁剪范围之外时，**屏幕内的那部分仍然画出来**（64 像素的点中心在边缘外 12.8 像素，露出 19 列；400 像素的点中心在边缘外 154 像素，露出 46 列）。z 出界或 w ≤ 0 才整个丢掉。
- 已有的整个翻译链（glslang、naga 校验、步长检查）对 `glow`、`marine snow`、`pts`、`whale exhalation` 通过。

**本来就是实例化的点**（`released crest droplets`、`windblown sea spray`：`gl_InstanceID` 是波峰或网格单元，`gl_VertexID` 是其中的第几个点，没有任何顶点属性）。脚本看到顶点阶段读 `gl_InstanceID` 就自动走这条：实例照旧，每个点占 6 个顶点，`gl_VertexID` 换成 `(gl_VertexID/6)`，角由 `gl_VertexID % 6` 得出；绘制顺序仍是“先实例后点”，半透明混合不变。绘制用 `drawPointInstances(P, state, 每实例点数, 实例数)`。这类程序带顶点属性时脚本报错（每个点 6 个顶点，没有地方放逐点的属性）。两个程序都已接线（`breakers.js` 的 `drawSpray`、`atmosphere.js` 的 `drawSpindrift`）：`drawPointInstances(P, State.blended, 每实例点数, 实例数)`，采样 `uShoreTravel`（`Waves.bind` 带上）与 `uCloudNoise`（`bindTexture(P,'uCloudNoise',cloudNoise)`）。它们在场景通道（4× 目标）和后段通道（单采样）里都画，两条管线都要进预编译表。

**`gpu.js`**（不新增网格种类和拓扑，沿用帆索已经在用的“只有实例属性的网格”）：

- 点的网格是 `makeMesh([], null, 实例属性)`：原来每个点一份的顶点属性改成每个实例一份；每个实例画 6 个顶点（两个三角形，三角形列表），四个角由 `gl_VertexID` 算出，所以管线的拓扑和普通网格相同。
- `drawPoints(P, points, state, first, count, streamed)`：`setU(P, 'uPointPixel', [1/目标宽, 1/目标高])` 后 `draw(P, points, state, 0, 6, count, streamed, first)`；`draw` 多了最后一个参数 `firstInstance`（`gl_InstanceID` 因此从 `first` 起，点的下标保持不变，着色器用它做种子）。`makeTarget` 记下目标的像素尺寸（`{format, view}` 形式的颜色附件要自己带 `width`、`height`）。
- 实例 `i` 读 `streamed` 的第 `i` 个元素（含 `firstInstance`），所以暂存的数据要从第 0 个点铺到 `first + count`，不是只铺 `[first, first + count)`。
- 每帧改写的粒子数据走 `draw` 的 `streamed`（实例暂存区），不要对同一块缓冲一帧写多次；不变的点（一次建好的）用普通的实例缓冲。
- 通道代码里 `gl.drawArrays(gl.POINTS, first, count)` → `drawPoints(P, points, state, first, count, …)`。
- 点画在哪个目标里，管线就按那个目标建：`pts` 在场景通道的 4× 目标里已进预编译表；海雾与营火移植后，后段通道里的单采样目标（第 5、6 节）要再加一条。

验收同第 4 节，场景选点精灵可见的（风暴的船首飞沫、港口、深海）。**核对点的方法**：对照工具的 `--eval` 在两边各执行同一段脚本，把一批已知大小、方向和位置的粒子放到镜头前（含半个在屏幕外的、带运动方向的船首水滴），比单靠场景里零星几十个粒子灵敏。点的位置和大小明显不对时，先核对点径范围和 `vPointCoord` 的方向；边缘零星的差异记账。注意：对照之外自己截画布时，`render()` 之后到读画布之间不能有 `await`，否则读到的是已过期的空画布。

### 手写雾、空气与船影

- `low-sea-mist.frag.wgsl` 积分贴海雾，`sea-mist-depth-resolve.frag.wgsl` 按场景深度上采样。靠近桅杆和索具时要排除深度不连续的采样，不能改成直接双线性插值。
- `offshore-air.frag.wgsl` 积分离岸空气、阵雨与光照；`pine-mist-sunlight.frag.wgsl` 沿太阳方向查询松林遮蔽。两者仍使用原来的步数、积分顺序及纹理采样空间。
- `glow.frag.wgsl` 保留灯芯与光束散射两条路径。`vessel-shadow.frag.wgsl` 是只写深度的空片元，不能增加颜色输出。`windblown-sea-spray.vert.wgsl` 保留实例四边形、裁剪空间换算、谱浪和风驱轨迹。

七份源码均由翻译器的手写清单保护；共享顶点和共享片元仍通过原有生成内容的哈希去重。日后直接维护 WGSL，不同步修改冻结的 GLSL。

### 手写飞沫点

`pts.vert.wgsl` 和 `pts.frag.wgsl` 在此直接维护；重新翻译仍计算共用阶段，不覆盖这两份源码。流式实例的原槽号决定飞沫形状；点中心超出屏幕时，六个顶点展开后仍可能有可见像素，不要提前裁掉。普通飞沫、鲸落磷光和两种船首水滴共用预乘混合；保留点坐标行序和离屏裁剪约定。本次只重命名函数、局部变量并加注释；保留构建压缩器识别的单用读取，确保实际提交给 GPU 的源码与原版逐字节相同。

### 手写钓具、上浪飞溅和雨丝

`fishing-tackle.{vert,frag}.wgsl`、`foredeck-spray.{vert,frag}.wgsl`、`released-crest-droplets.{vert,frag}.wgsl` 与 `rain.frag.wgsl` 直接维护，翻译脚本不覆盖。以改写前同一 WebGPU 分支为对照，不拿 WebGL2 当像素基线。

- 钓具：用 `fishing` 入口实际拿起鱼竿。17 个采样点确定 16 段竿身的弯曲形状，轮柄与手套保留各自枢轴，鱼线按屏幕像素展开。鱼体、网孔与倒影中的水面裁切仍走原有材质路径。
- 上浪：`foredeck-spray` 是船头漫上甲板的水片和飞出的水滴，不是由船灯染暖的 `bow-sheets`。用真实 `Spray.overBow` 接触事件验证。序章夜间检查原有船首灯暖色，同时确认上浪管线确实画出水片和飞滴。
- 浪脊：保持点精灵的六个顶点、实例次序和 WebGPU 裁剪坐标映射。其片元亦供 `windblown-sea-spray` 使用；暴雨测试应验证二者都实际改动画面，而非两个没有绘制的帧恰好相同。
- 雨丝：`rain.vert.wgsl` 的 #531 船灯/灯塔与闪电分支不变。用 `?practice=prologue&scene=rain-lighthouse` 定帧，分别关闭船灯与灯塔雨丝照明做阳性对照；只测白天无法验证这两个光源。

## 8. 原来由 three 画的道具（已定，已按此移植）

清单里的 5 个 three 程序，实际是两类；货物与海龟的程序不在清单里（见下）：

- **three、three-4、three-5**：营地的道具（`pine-camp`）。`three` 是单面、顶点色的备用火塘石；`three-4` 是双面、顶点色加 uv 的天幕与座木；`three-5` 是双面、带底色、遮蔽、法线、粗糙度、金属度贴图和切线的石圈火塘 GLB。three 以后只做 GLTF 加载、场景图和矩阵运算，不再创建 `WebGLRenderer`。
- **three-2、three-3 不是 three 的材质，也不是帆**：它们是港口的泊位和灯塔（`harbourRenderer` 的 `RawShaderMaterial`）用的 `VS_BOAT` 加 `FS_BOAT`，以及阴影用的空片元，GLSL 与 `boat`、`vessel-shadow` 只差 `#define SHADER_TYPE`、`#define SHADER_NAME` 两行，所以不另翻译：`PR.harbour`、`PR.worksShadow` 用同一份 WGSL，只是各自有一份 uniform 状态（原来 three 的程序与 `PR.boat` 也是两个程序，没有被船的 uniform 残值污染）。`three-3` 画进 `worksFBO`，即阴影数组的第 1 层（港口物体影）。

- **着色器照样机器翻译。** 清单导出 three 生成的最终 GLSL（`output/webgpu/glsl/three*.vert|frag`），公式逐字保留。重名问题（`average`）用 `ported` 表的 `rename` 接线补丁解决。不手写一套新的 PBR。
- **供数的那一层**是 `src/render/props.js`：
  - `propMesh`：从 `BufferGeometry` 的属性按着色器的位置建 `makeMesh`，按几何体缓存，几何体 `dispose` 时释放。着色器声明但几何体没有的属性（`three` 的 uv）用 `constant`。16 位索引个数为奇数时补一个空位（缓冲写入要整字）。
  - `propProgram` / `propKind`：按材质特性（有无 `map`、`vertexColors`、`side`）取对应的 `PR` 程序；多材质、清单外的组合直接抛错。
  - `drawProps(scene, camera, sky)`：遍历 `scene`（`matrixWorld` 照用），用 three 的视锥剔除，按 three 的不透明排序（组序、`renderOrder`、材质 id、由近到远）画；每个物体写 `modelMatrix`、`modelViewMatrix`、`normalMatrix`，每个材质写 `diffuse`、`emissive`、`roughness`、`metalness`、`opacity`、贴图与贴图变换。单面网格的矩阵行列式为负时 three 用 `frontFace(CW)`，这里用 `cull:'front'`。**倒影里单面（`FrontSide`）的网格会整个被剔除**，基线如此（倒影的视图是镜像的，three 没有补偿绕向），所以 `three` 与 `three-5` 的倒影里没有画，`three-4`（双面）有。
  - 灯光 uniform 按 `WebGLLights` 的算法算（`gatherLights`）：颜色乘强度，方向光与半球光的方向变到视空间，点光位置变到视空间；程序是按营地的灯组（2 个方向光、1 个点光、1 个半球光）编的，灯数不同直接抛错。
  - **场景级的自定义 uniform**（`sceneStorage`、`sceneWet`、`sceneFog`、`sceneFogColor`）放在 `material.userData.scene`，天空与日月方向（`sceneSkyReady`、`uSceneSunDir`、`uSceneMoonDir`、`uCloudBase`）由 `scene/scene-material.js` 的 `voyageSky` 提供，原来的 `onBeforeCompile` 补丁随 `WebGLRenderer` 一起删了（它改的 GLSL 已在冻结的导出里）。
  - `dfgLUT` 是 three 的静态表（`DFGLUTData.js`，MIT），抄成 `src/render/dfg-lut.js`；`uSkyReflection` 是 `reflectionTex`。
  - 贴图（`ImageBitmap`）用 `copyExternalImageToTexture` 上传，颜色空间决定 `-srgb` 格式，mip 由 `generateMips` 做，所以要在帧外：`prepareProps(root)`（在 GLB 载入完成时调用）里用 `withCommands` 自己开一次提交。
- **`gpu.js` 的反射支持结构体成员**：three 的灯光是 `directionalLights[0].direction` 这样的结构体数组。反射时把成员展平成与 WebGL 相同的带点名字，`setU(P, 'directionalLights[0].direction', v)` 照常用。结构体在 uniform 里按 16 字节对齐，`translate.cjs` 的步长检查也认结构体元素。
- 道具画在第 5 节的场景通道里，与船、岛上物体同一段（`drawHarbourPass`，倒影通道同样）。
- **货物（`harbour-cargo`）与海龟（`sea-turtle`）也走同一条路**。清单没画到它们（货物只在起航港的泊位旁，海龟要有目击），所以用 `tools/webgpu/export-forced.cjs` 把冻结基线推进强制状态（起航港泊位在视野里、货物已载入、海龟放到镜头前），用清单自己的钩子记下程序，GLSL 写进**本检出自己的** `tools/webgpu/extra-glsl/`（`output/webgpu/glsl` 是共用的，不写进去），并把这些程序加进 `docs/webgpu/shader-inventory.json`（带 `note`：强制状态导出）。`translate.cjs` 两个目录都读。新程序的 id：`three-cargo-<字母>`（m 底色、a 遮蔽、n 法线、r 粗糙度、x 金属度、c 顶点色、t 透明度测试）、`three-cargo-contact`（半透明接触影）、`three-cargo-depth`（货物进港口物体影的深度程序）、`three-turtle`。
  - `propKind` 的键里加了 `p`（`MeshPhysicalMaterial`：多一个 `ior`、`specularIntensity`、`specularColor` uniform，glTF 的材质常是它）、`t`（透明度测试，写 `alphaTest`）、`s`（蒙皮）。
  - **蒙皮**：`AnimationMixer` 与骨骼矩阵仍在 three，`drawProp` 每次画前 `skeleton.update()`，把 three 补成方阵的 `boneMatrices` 写进一张 `rgba32float` 纹理（`textureLoad` 读，布局声明为 `unfilterable`）。
  - **半透明**：`collect` 把透明的排在不透明之后，按组序、`renderOrder`、由远到近画；接触影是 `MeshBasicMaterial` 的壳，混合 `src-alpha / one-minus-src-alpha`（颜色），`one / one-minus-src-alpha`（alpha），不写深度。
  - **货物影**：`drawPropShadows` 用 `three-cargo-depth` 把货物模型画进港口物体影（`State.caster`），接触影不进；货物材质自己读游戏的两层阴影（`material.userData.scene.shadow()`）。货物个数变了，`worksFit.cargo` 让影重投。
  - 货物与海龟的管线在 `prepareProps` 里异步预编译（模型载入时），营地的仍在启动时。
- 验收同第 4 节，场景用 `pine-camp` 和 `harbour`。对照工具的 `PORTED` 里的 `three` 表示“three 的渲染器建的所有程序”；货物用 `home-landing`，海龟用 `turtle-reef`。

### 手写后处理与合成源码

`bright.frag.wgsl` 提取高光；`down.frag.wgsl` 和 `up.frag.wgsl` 分别降采样和回填辉光；`retinal-adaptation.frag.wgsl` 把局部亮度编码给凝视余像。四份片元以及最终画布合成的 `comp.vert.wgsl`、`comp.frag.wgsl` 是手写 WGSL，不再由翻译器覆盖。三个辉光核的加法分组、视网膜 4×4 的访问次序和固定采样尺度都属于现有表现，不当作优化机会。

画布顶点与离屏共用顶点不是同一份：此处不翻 Y；合成片元采样静态抖动的行号则用场景纹理高度减画布片元 Y。别用目标画布高度替代。对照时除了常规场景，还应覆盖高光、带/不带雾中光束、凝视与余像；低分辨率场景纹理和画布高度不相等尤其重要。其他 15 个程序共用的 `sea-surface-film.vert.wgsl` 不属于这个家族。

## 9. GPU 计时（已定）

- 口径：**一帧的 GPU 时间 = 这一帧最后一个通道的结束时间戳 − 第一个通道的开始时间戳**。WebGPU 的时间戳只能打在通道边界，所以分项也按通道，不再有通道内部的分段。
- `gpu.js`：设备有 `timestamp-query` 时导出 `canTimeFrames = true` 和 `timeNextFrame()`。调用后，下一次 `beginCommands()` … `submitCommands()` 之间的每个通道都带 `timestampWrites`（每个通道占查询集里的两格），提交时 `resolveQuerySet` 并拷到一块回读缓冲；返回的 Promise 在 `mapAsync` 完成后给出 `{seconds, passes:[{label, seconds}]}`。通道的标签来自 `beginPass(target, {…, label})`。没被要求计时的帧不带任何查询。
- 画质自适应用的 `seaFrameTimer`（`src/render/targets.js`）保持 `begin(now)` / `read(now)` 的形状和原来的抽样节奏：`begin` 调 `timeNextFrame()`，`read` 在结果到了之后交出一次秒数。原来包住 `render()` 的 `gl.endQuery` 删掉。
- **没有 `timestamp-query` 时**：`canTimeFrames` 为假，`seaFrameTimer.begin` 恒返回 `false`，画质自适应走它现有的“没有 GPU 计时”的分支（只凭帧节奏；`tools/render-quality-check.cjs` 里有这条行为的测试）。不拿 CPU 时间冒充。
- 每个通道（含 `generateMips` 的各级和 `resolveDepth` 这类工具通道）都占两格，都从 `gpu.js` 的 `beginRenderPass` 开始，所以没有通道落在帧总时间之外。分项是各通道自己的“开始到结束”，在分块渲染的 GPU（Apple）上相邻通道的顶点与片元阶段互相重叠，**分项之和会大于帧总时间**，不能当作可相加的账；帧总时间可信。
- Chrome 默认把时间戳量化到 100 微秒。画质自适应够用；对照工具对几百帧取平均，量化误差两端对称，不为它加浏览器启动参数。
- `compare.cjs` 的纯 GPU 口径：WebGPU 一侧每帧 `timeNextFrame()`；基线一侧用 `EXT_disjoint_timer_query_webgl2` 的 `TIME_ELAPSED` 包住整帧。两种机制不同源，结果里要写明各自的方法，并保留整帧墙钟时间作参照。
- `drawVoyageFrame(omit, timer)` 的 `timer` 参数是性能工具传进来的分段计时器，正式版里是 `undefined`。它的迁移属于收尾批次，现在不动那些 `timer?.begin/end` 调用。

## 10. 共用文件与并行

下面这些文件每个通道都要改，**同一时间只能一个人动**，改完提交了下一个人再开始：

`tools/webgpu/translate.cjs`（`ported` 表）、`src/shaders/wgsl/index.js`（生成物）、`src/render/programs.js`、`src/render/frame.js`、`src/render/startup.js`、`src/render/targets.js`、`src/render/gpu.js`、`src/render/passes/composite.js`、`tools/webgpu/compare.cjs`、`tools/qa-bindings.cjs`。

所以通道按顺序移植，不并行。可以并行的只有不碰这些文件的事：查清单、量基线数据（点径上限、某个纹理的参数）、写某个通道私有文件里的资源转换。

建议顺序（前面的解锁后面的）：结构体 uniform 反射 → 点精灵机制（先做 `pts`）→ 船影与港口物体影 → 陆地（isl、islDepth、islResolve）→ 船与帆索 → 倒影通道 → 雨幕图集与雨 → 海雾与营火（含中途解析）→ 其余粒子 → three 的道具（营地、港口、货物与海龟，已做）→ 神殿与海底。

## 11. 什么时候停下来

- 出现第 4 节“必须当场停下”的情况，定位了两轮还说不出原因。
- 需要改公式、改美术参数、或在着色器里加分支才能对上。
- 翻译脚本需要一种新的接线补丁（新的类型规则、新的内建变量）。
- 帧图要偏离第 5 节的结构。

停下时写明：哪个通道、卡在哪个目标的哪种差异、试过什么、手里的数字。
- **奇数个 16 位索引**（浮冰的边缘网格 189 个）：`makeIndex` 按 32 位字上传，奇数会在 `writeBuffer` 报“字节数不是 4 的倍数”。补一个 0 再上传，`mesh.count` 改回真实个数。
- **没有颜色清除的通道**（神殿的水下视图）：`frame.js` 开 `beginPass(RT.ms || RT.sceneFBO, {clear, depth:1})`，水柱用 `State.opaque`（全屏三角形，深度 1）、海底雪用 `State.additiveTested`，通道函数 `drawUndersea` 自己不开关通道。该视图没有倒影，`compare.cjs` 读回时跳过没建过的纹理。
- **基线里按需建的程序**（浮冰、垂钓具、飞鱼）：基线的诊断绑定没有暴露它们，`compare.cjs` 给每个页面装了 `__programHook`，`installBaseline` 的 `lazy` 表按链接时的程序名（`window.__programs.get('fishing tackle')`）找。
- **飞鱼、鲸喷气、鱼竿的触发**：`run.cjs` 与 `compare.cjs` 的 `--eval` 里 `sailQA.Fish.spawn(1)` 后 `sailQA.step(1/30)` 五十次，鱼在空中；`for(const w of sailQA.Whales.list) sailQA.Whales.startBreath(w,1.2)`（场景 15）；钓鱼用场景 `fishing`；神殿用场景 19。场景 `flying-fish`（航区名）已加进 `performance-scenes.cjs`。
- **完整清单没见过的程序**（水母、星潮夜泳群、礁石泅群的皮肤与尾迹）：`tools/webgpu/inventory-forced.cjs` 在强制状态（场景 `lantern-gyre`、`star-tide`、`devil-reef`，船钟 23:00）下从基线导出最终 GLSL，写进 `tools/webgpu/extra-glsl/`（入库，`translate.cjs` 先读它再读 `output/webgpu/glsl`）并并入 `shader-inventory.json`。以后再发现这类程序，在它的 `cases` 里加一行。
- **预备通道放在 `update`**（星潮航迹图 `StarTide.update`）：帧开头 `beginCommands` 之后、任何通道之外，自己 `beginPass` 私有目标、`endPass`，再 `generateMips`。目标颜色只含第 0 级（`createView({mipLevelCount:1})`）。
- **每帧只改一部分的实例缓冲**（水母）：不再保留脏区上传，每次绘制把 `0…n` 的实例整段当 `streamed` 交进去。

### 手写神殿水柱

`water-column.frag.wgsl` 直接维护神殿潜视的沟壁、沉积层、海面下侧与水体散射；冻结参考是 `5d56a38` 的 `water-column.frag`（SHA‑256 `2594719989890b9ab6d21316d8ce6d6e59786d220d1dfb833090327ca5c2f8dd`）。翻译器只登记原有阶段映射，不再覆盖这份片元，共用的 `sea-surface-film.vert.wgsl` 不在本批。

追踪在相对断层的坐标中进行；按同一距离从世界相机投影，写入片元深度，供随后绘制的海底雪遮挡测试。验收除常规同分支 WebGPU 对照外，还应在神殿实际潜入时核对有内容的水柱颜色与深度；普通航行场景不画这一通道。

本批先整理函数名、分区注释和只读别名，保留原来的指针调用、循环及计算次序。更激进的改写在 Apple Metal 的两条神殿路线改变了最终画布，最大分别 7/255 和 5/255，故未采用。这里交付的保真稿经过现有压缩器后的 WGSL 与改前逐字节相同；改变追踪结构的后续改动须重新测这两条路线。

### 手写船首水幕

`bow-sheets.vert.wgsl`、`bow-sheets.frag.wgsl` 直接维护 WGSL，不再从冻结 GLSL 生成。顶点从 20 × 7 格逐步抛出水幕，片元控制卷边、破孔与预乘颜色；程序名是 bow sheets。

### 共用的离屏全屏顶点

`sea-surface-film.vert.wgsl` 是 17 条离屏管线共用的手写 WGSL；文件名来自首个共用它的程序，不代表只属于海面薄膜。薄膜和频谱、天空和倒影、天空上采样、近场细浪烘焙、辉光与视网膜、大气与雾、营火以及水体都引用同一文件。输入三角形在 UV 上覆盖 (0,0)、(2,0)、(0,2)，离屏采样需保留 Y 翻转和 Z 映射。不要按此规则翻转独立的画布 `comp.vert.wgsl`。只维护这一个顶点，不按配对的片元复制。

### 手写海洋生物

飞鱼本体和接触圈分开；只有实际离水或落水的状态才应触发可见见证。鲸喷保留固定点实例展开；灯笼水母的折射和夜泳者尾迹继续沿用原有渲染阶段。海雪的透射不改水柱透明度，Safari uniform 数组仍经 vec4 包装。翻译器保留这 12 个手写阶段，不覆盖已编辑源码。

全游戏对照用 flying-fish、15 号鲸喷航线、lantern-gyre 和 star-tide 的 23:00 状态，以及神庙 19 号场景。先确认捕获帧实际绘制，不能只比较两个空画面。

### 礁与浮冰：手写源码

礁石幻影、礁石泅群与尾迹、漂浮海冰共七个阶段，只在 WGSL 源码维护；翻译器保留这些文件，仍沿用现有阶段索引。礁石幻影用包围盒限住雾中步进；泅群沿海面定位，皮肤和划水尾迹分开。海冰保留主视/倒影的裁剪及水线前后两个部分。Safari 的数组仍以 16 字节步长读取，保留 `.value.xy`。

画面对照分别用 18 号场景显出礁石幻影、`devil-reef-night` 检查泅群本体与尾迹、`glacier` 检查海冰；应先确认实际绘制，再比较颜色和深度，不把两张空图相同判为通过。

### 手写闪电与营火

- `lightning-channel.vert.wgsl`、`lightning-channel.frag.wgsl`：主视图和倒影共用的有限宽闪电条带。顶点用每个实例的两端按像素扩宽，保留裁剪空间的 Y 翻转与 Z 映射；片元只累计观察点到闪电之间的雨云遮光。冻结基线 `5d56a38` 的 GLSL 位于 `src/shaders/sky.js`。
- `camp-flame-and-smoke.frag.wgsl`、`camp-fire-composite.frag.wgsl`：前者在火塘坐标中积分预乘颜色和透明度（`uSteps==0` 时用前后两张竖片），后者按场景深度对四个相邻火焰像素加权。火体及合成都继续使用共用的全屏顶点。冻结基线参考为 `src/render/passes/camp-fire.js`。
- 验收必须实际画到短时闪电和点起的营火：在风暴场景把一束闪电保持在镜头内；`pine-camp` 经登岸、点火、加柴后，分别检查火体与合成。只有整帧对比、没有这些通道实际可见的证据，不算对该效果的验证。

### 手写沉睡者

`sleeper-in-fog.frag.wgsl` 从冻结的 GLSL（5d56a38）直接改写成 WGSL，不再沿用逐条翻译的文本，体积从 367 KB 降到约 110 KB。GPU 编译器会把每个调用点各内联一份距离场 `contactDistance`，翻译版有 26 处，Metal 冷编译单条管线约 13 秒，D3D11（ANGLE）超过一分钟，iPhone 和 Windows 的暴雨场景因此卡住。现在距离场查询都放在循环里：主视图的步进、梯度四点与命中点、雾中背光两点各一处，皮肤着色里五条阴影光线共用一次 `hideLight`，两个凹陷探针共用一处。各阴影光线的开关条件只用未受遮挡的量，算在阴影循环之前。新增查询要并进已有循环，不要再写单独的调用。

验收用 17 号场景（`myth`）在同一设备上比较改写前后 `.webgpu.` 原始目标，并用 `cold-pipeline.cjs` 看 `sleeper in fog` 的编译时间。
