# Golden Scenes：固定画面回归

此处是 [#275] 的静态画面部分。它复用 `performance-scenes.cjs` 的真实入口和机位、`webgpu/compare.cjs` 的诊断启动和画布读回、`gpu-lock.cjs` 的独占 GPU 锁。正式网页或下载版不增加测试入口。只对比原生 WebGPU；不是旧 WebGL2 的迁移报告，也不能用来宣称画质好坏或性能提升。

[#275]: https://github.com/Ares-X/LonelySail/issues/275

## 对比命令

先安装本仓库依赖（`npm ci`），确保本机浏览器能用 WebGPU。拉取需要的提交时不要移动玩家正在使用的工作树。以下命令从已取得的 Git 提交构建诊断版，图片只写在忽略的 `output/webgpu/golden-scenes/run-*/`：

```sh
# 在当前 release/next 上跑两次完整矩阵，应全部 0 差异。
node tools/webgpu/golden-scenes.cjs --base=origin/release/next --candidate=origin/release/next

# 对照某个提交，检测修前/修后场景变化。
node tools/webgpu/golden-scenes.cjs --base=<基准提交SHA> --candidate=HEAD

# 只在本地复核指定场景；不等于全矩阵通过。
node tools/webgpu/golden-scenes.cjs --base=origin/release/next --scenes=rainstorm-night,prologue-arrival

# 不启动浏览器的工具自检和当前清单。
node tools/webgpu/golden-scenes.cjs --self-test
node tools/webgpu/golden-scenes.cjs --plan
```

把各行的前/后/差异图和 `report.md`、`results.json` 作为同一个产物上传，再把 Markdown 表贴到 PR。图片相对链接须指向上传后的同目录位置。不要提交 PNG，也不维护任何历史参考图在 Git 中。为了更新基准，只换 `--base` 的 SHA 后重跑。若画面变化是预期，可用 `--report-only` 产出对照；它不允许同提交不稳定、设备错误或启动失败通过。

### 固定工作树（可选）

macOS / Linux 上只有一个可用工作树时，从**专用、干净、已检出候选 HEAD 的链接工作树**执行：

```sh
GOLDEN_NPM_CACHE=/absolute/path/to/approved-readonly-npm-cache \
  node tools/webgpu/golden-scenes.cjs --single-worktree --base=origin/release/next --candidate=HEAD
```

此入口不切换分支、不注册新工作树；按两个 Git 提交顺次导出源码、核对 blob 和执行位，再用各自的锁生成诊断文件。两版的正式素材和本机平台所需 npm 包都须已在批准的本地缓存中，缺失或摘要错误直接失败，不联网补取。依赖仅复制到任务私有缓存，不修改共享缓存或依赖目录。取消会等待当前构建命令结束；不能确认相关进程退出时保留该任务临时目录并报失败。仍使用原来的场景、GPU 锁、复拍和零差门；结果另记两个实际构建的树与 HTML 摘要。默认命令不变。

## 提交画面 PR

改动 `src/shaders/`、`src/render/` 或 `src/gpu/` 时，把[画面回归小节](../PULL_REQUEST_TEMPLATE/rendering.md)贴进 PR。模板进默认分支后，也可在 GitHub 的新建 PR 地址加 `template=rendering.md`。仅跑部分场景、无 GPU 或运行中断时，注明实测范围并留空复选框；勾选表示跑完并核对，不代表零差异。非画面 PR 不用这一节，不新增 CI 门槛。

## 首批画面

入口、档位、固定时刻和采样帧以 `--plan` 的输出为准。统一种子 9848、1280×720 画布和内部像素、独立诊断上下文；场景的天气、初始船只、视角和航线来自已注册入口，不猜造天气 API。除诊断机位和序章抵达位置之外，不修改游戏场景、不屏蔽渲染通道。

| ID | 核对对象 |
| --- | --- |
| `offshore-day` | 晴天外海、渡星，浪面、船与地平线 |
| `working-harbour` | 实际离港港景，近景码头、货物、灯塔 |
| `arch-sunset` | 月门石拱落日，逆光、轮廓 |
| `offshore-moon` | 外海月色、暗处的层次 |
| `rainstorm-night` | 灯岬暴雨夜，云海、亮面和降雨 |
| `lighthouse-fog` | 灯岬浓雾，前中后景的消隐 |
| `lagoon-shallows` | 玻璃浅湾，岸边折射与浅水海床 |
| `pine-island` | 风剪松岛近景，空气透视、树与岸线 |
| `pine-campfire` | 风剪松岛登岸后真实点火，光照和烟气 |
| `still-reflection` | 灯岬无风，低角度水面倒影 |
| `prologue-start` | 序章原版夜间起点，船与远处灯塔 |
| `prologue-arrival` | 序章原路线港口内，真实抵达判定后的画面 |
| `prologue-fog` | 序章起点改为雾中长涌，夜间灯塔与近海雾 |
| `prologue-dawn` | 序章起点改为晨间薄雾、6 时，灯岬港湾全景 |
| `temple-silt` | 沉没神殿水下，海床、光斑、海雪 |
| `calm-low` | 无风低画质，与高档看同一构图 |
| `rainstorm-low` | 暴雨夜低画质，检测常用低档路径 |

港口基准走 `practice&nostart`，保留起航港机位与素材但不启动正式封面的 11 秒轮播，天气固定微风。序章的雾与黎明沿用序章起点，用游戏自己的天气初始化换成对应预设（#742）。拍照核对实际航线、船钟、天气档位、渲染配置和本帧真实提交的管线；暖场历史（例如此前点燃过营火）不能代替当前帧的绘制。提交记录只证明走了对应管线，不保证物体每个像素未被遮挡。

序章抵达用诊断中的 `returnToVoyage` 把原船放在游戏检查过的进港线终点并收帆；仍要让真实进港探测和 HUD 判定“已抵达”，不会直接写成功标记。它测试抵达的那一帧，不等同于实航全过程。营火沿既有登岛、走近、点火路径，验收时必须有实际火焰通道。

拍摄前先等待沿岸资源与 LOD 收敛，再推进固定数目的步，最后再次清空任务；如果同一提交的机位、模拟时间、天气、岸线工作状态等指纹或画布不同，就报告不一致而不是提高容差。配对使用新上下文，真实绘制并且等 GPU 结束；纯色空帧、设备错误、无原生 WebGPU、意外分辨率都不计入通过。每个 SHA 至少独立拍两次。不同 GPU 或驱动之间不保证逐字节一致，应在同台机器、同配置拍完一组。差异率以任一 RGBA 通道改变的像素比例计算，黑色是没差别，绿色是仅 alpha 不同。

慢设备初次编译、资源未就绪、海岸 LOD 没收敛和实际像素不稳定是不同失败。查 `results.json`，分别定位，不把软件 GPU 的离屏结果当游戏截图。若没有可用硬件或整个游戏没启动，不生成伪基准、不标 0 差异。首个失败之后未执行的场景在报告里明确标记。

## 与现有性能验收的分工

帧成本用 `node tools/webgpu/pass-cost.cjs --scenes=11,glass-lagoon,prologue-arrival`，它和本工具共享场景配置，但不把 GPU 计时附会为画面对错。动态轨迹、30 秒视频、ROI 和分设备预算继续由 #275 后续及现有 performance/smoke 工具验收，不用静态矩阵替代。

## 在外海复拍黎明的两个时刻

默认仍跑 17 个静态场景。下面的命令另选外海航线 13，在原生 WebGPU 下复拍 05:48 与 06:10:30。两个时刻都从同一种子开始，在 05:48 预先运行 90 帧并等待海岸准备完毕。工具核对两次起步时的机位、船位和船钟，再用游戏的 `Weather.jumpHour(6.4)` 推进时间。第一个时刻马上取样，第二个时刻按 30 Hz 模拟 5 秒，必须成功提交 150 帧。两次取样都要核对光照和船钟。

~~~sh
node tools/webgpu/golden-scenes.cjs --plan --scenes=dawn-transition-start,dawn-transition-mid
node tools/webgpu/golden-scenes.cjs --base=HEAD --candidate=HEAD --scenes=dawn-transition-start,dawn-transition-mid
~~~

报告逐行比较基准和候选在同一时刻的 RGBA。每个版本另有一张图比较两个时刻，基准和候选相同时共用这张图。仅 alpha 变化会标绿。两个时刻必须有 RGB 差异，每个时刻在独立浏览器上下文复拍两次的 RGBA 必须逐字节一致，`--report-only` 也保留这两项检查。

这两张图只验证黎明的两个时刻。完整昼夜视频、闪电、雨灯和破浪仍需分别验证。
