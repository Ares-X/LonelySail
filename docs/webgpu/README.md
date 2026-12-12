# WebGPU 迁移（分支 `migrate/webgpu`）

规格见 Issue #152。移植一个通道的步骤、验收门槛和已定的设计见[移植手册](porting.md)。冻结基线是 `release/next` 的 `5d56a383d966a319b7b0bdd0f1c87bae5ffb8678`，着色器只从这个提交翻译一次。

海面薄膜、频谱细节与海面覆盖恢复的三个片元直接维护 WGSL，不再重新翻译。见[手写海面查找纹理与覆盖恢复](porting.md#手写海面查找纹理与覆盖恢复)。

主视天空和天空倒影的片元阶段已改为手写 WGSL，不适用下表关于生成文件的说明；两个阶段的入口、共享顶点和验收方法见[移植手册](porting.md#手写天空源码)。

## 设备验收用的离线版

`npm run build` 在仓库根目录生成单文件离线版 `lonelysail.html`，直接双击或拖进浏览器从 `file://` 打开；`node tools/webgpu/checkpoint.cjs` 会在无头 Chrome 里各开一次有 WebGPU 和没有 WebGPU 的情形。基线上的全部程序（清单 57 个）都已改由 WebGPU 绘制，游戏里没有 WebGL 上下文，也没有回退。与基线的差别和未查清的问题见[已知问题](known-issues.md)。

如果它启动失败，先生成并打开着色器检查页 `output/webgpu/shader-check.html`：它在浏览器里逐个编译全部 WGSL 模块、建全部程序的管线，再用一个故意写坏的模块记录这个浏览器拒绝时给出的错误对象；全选页面文字发回即可。由 `node tools/webgpu/diagnose.cjs` 生成（加 `--run` 在无头 Chrome 里跑一遍）。两个文件都是生成物，不入库。

要看的：能否进入海面；海和天的颜色、云、水面上船和岛的倒影、雨雾与浪花、港口和营地的道具是否正常；没有 WebGPU 的浏览器是否给出说明而不是黑屏。

陆地的共享顶点、表面材质、深度和覆盖解析是手写 WGSL，不属于下表的生成文件；见[陆地源码和验收](porting.md#手写陆地源码)。

远近绳索的屏幕空间四边形与亚像素绳股光照直接维护 WGSL；见[手写筛滤索具](porting.md#手写筛滤索具)。

辉光顶点 `glow.vert.wgsl` 自灯塔光束（Issue #322）起直接维护：光束的点数 `BEAM_PUFFS` 要与 `src/render/passes/surface-objects.js` 的 `drawNavigationLights` 绘制的实例数一致。

碎浪唇的两个阶段直接维护 WGSL；见[手写碎浪唇](porting.md#手写碎浪唇)。

飞沫点的顶点和片元直接维护 WGSL；见[手写飞沫点](porting.md#手写飞沫点)。

另见[共用的离屏全屏顶点](porting.md#共用的离屏全屏顶点)。

闪电通道与营火的四份 WGSL 在源目录维护；程序与验证入口见[闪电与营火](porting.md#手写闪电与营火)。

## 文件

| 路径 | 内容 |
| --- | --- |
| `shader-inventory.json` | 基线在 8 个场景 × 3 档画质及夜间、船坞下实际链接和绘制的程序：阶段哈希、uniform、采样器、顶点属性、目标与状态 |
| `comparison.json` | 同一冻结帧 WebGL2 基线与 WebGPU 的逐像素差和整帧耗时 |
| `src/shaders/wgsl/` | 海面的 `ocean.vert.wgsl`（与 `ocean-resolve` 共用）和 `ocean.frag.wgsl` 直接维护；其余为翻译产物。见[手写模块清单与验收规则](porting.md#0-不能破的规矩) |
| `known-issues.md` | 与基线的差别、没查清的问题和没验证的范围，每行带提交号 |
| `tools/webgpu/extra-glsl/` | 清单场景画不到、在基线上强制出现后导出的 13 个程序的 GLSL 源 |
| `src/render/gpu.js` | 设备之上的程序、布局反射、uniform 暂存、管线缓存、目标与通道 |

辉光、视网膜适应及最终画布合成的 6 份 WGSL 直接维护，不重新翻译。见[手写后处理与合成源码](porting.md#手写后处理与合成源码)。

## 工具

```bash
node tools/webgpu/inventory.cjs          # 重建着色器清单（写 output/webgpu/glsl 和 shader-inventory.json）
node tools/webgpu/inventory-forced.cjs   # 补导出完整清单没跑到的程序（水母、星潮、礁石泅群），GLSL 存 tools/webgpu/extra-glsl，并入清单
node tools/webgpu/translate.cjs          # 只重写生成模块和阶段索引，保留手写源码
node tools/webgpu/translate.cjs --survey # 把清单里所有程序试译一遍，结果在 output/webgpu/wgsl/report.json
node tools/webgpu/run.cjs --scene=storm  # 在无头 Chrome 里跑本分支，报告校验错误并截图
node tools/webgpu/compare.cjs            # 与基线逐像素对照并计时，写 comparison.json
node tools/webgpu/robustness.cjs --test=loss  # 设备丢失、显存分配失败、画质档管线的专项检验（用法见文件头注释）
node tools/webgpu/diagnose.cjs --run  # 生成 output/webgpu/shader-check.html（模块与管线检查页），并在无头 Chrome 里打开、打印结果
```

基线构建来自 `tools/webgpu/baseline.cjs` 在 `output/webgpu/baseline` 建的分离工作树。翻译需要本机有 `glslang`、`spirv-opt`、`spirv-dis`、`spirv-as` 和 `naga`。

船体片元和船影共用顶点直接维护 WGSL，不由翻译器覆盖；与 Three 货物共用的空深度片元仍保留原稿。见[手写船体与船影源码](porting.md#手写船体与船影源码)。

## 翻译脚本里的接线补丁

公式不动，补丁都在 `tools/webgpu/translate.cjs`：

- 裁剪空间 Z 从 GL 的 −w…w 改到 0…w：`z = (z + w) / 2`。
- 保留 naga 的裁剪空间 Y 取反，离屏目标的行序、`gl_FragCoord` 和 `dFdy` 与 WebGL 相同，正面绕向相应改为顺时针。
- 画到画布的程序（`comp`）另出一份不取反 Y 的顶点模块，片元里把 `gl_FragCoord.y` 换成“高度 − y”。
- glslang 按阶段各自给 varying 编号，脚本按名字把片元输入的位置改成顶点输出的位置。
- 片元模块开头关闭 `derivative_uniformity` 诊断，整理着色器时再逐处消除。
- 点精灵（`ported` 里 `points:true`）：每个点改成六个顶点的实例化四边形，`gl_PointSize`、`gl_VertexID`、`gl_PointCoord` 在交给 glslang 前按文本改写，原 `main` 改名 `pointMain` 并追加按目标像素尺寸展开四个角的新 `main`（点径钳在基线实测的 1…511）。机制与测量见[移植手册](porting.md)第 7 节。
- `float`、`int`、`vec2` 的 uniform 数组：元素换成装着 vec4 的结构体 `Padded_<类型>`，读取处加 `.value.x` 或 `.value.xy`。WGSL 的基本规则要求 uniform 里数组步长是 16 的倍数，只有 `uniform_buffer_standard_layout` 这个语言特性放宽它，Safari 没有。`gpu.js` 的布局反射认得这个名字，`setU` 的用法不变。

脚本对每个模块做两道检查，不过就报错：uniform 数组的步长必须是 16 的倍数；整个模块用 naga 按不带放宽的规则校验一遍。

海洋生物的飞鱼本体及接触圈、鲸喷、灯笼水母、夜泳者和海雪已是手写 WGSL；见 porting.md 的对应测试入口。

- [礁与浮冰的手写阶段与验收场景](porting.md#礁与浮冰手写源码)。
