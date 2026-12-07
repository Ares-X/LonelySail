# 孤帆的源码与发布

游戏有两个入口。Vercel 在线版先发首页和封面，浏览器再取游戏脚本、海岸材质和当前用到的图版。离线版把同一份程序、样式、图片和字体嵌入 `lone_sail_v2.html`，下载后可以直接双击。

## 从哪里改

| 任务 | 目录与入口 |
| --- | --- |
| 封面、进度、早点击与报错 | `src/page.html`、`src/startup/cover.js`；网页资源调度在 `src/startup/web-entry.js` |
| 手册、海图、港务和垂钓面板 | `src/views/` 保存 HTML，`src/styles/` 保存样式，`src/ui/` 管仪表 |
| 海色、近岸光照和帆面 | `src/shaders/` 定义着色器；`src/render/` 负责网格、帧缓冲和每帧绘制 |
| 风浪、岛岸、船体和生物 | `src/world/`、`src/vessels/`、`src/wildlife/`；`src/core/math.js` 提供共享数学函数 |
| 航线、掌舵、镜头和海图 | `src/voyage/`、`src/input/`、`src/navigation/` |
| 港务、鱼市、垂钓、相册及存档 | `src/harbour/`、`src/fishing/`、`src/journal/`、`src/storage/` |
| 环境声、航行配乐和材质原图 | `src/audio/` 生成声音，`assets/` 保存游戏使用的图片和字体 |

## 两种构建

在仓库根目录运行 `npm run build`，生成 `dist/index.html`、带内容哈希的网页资源，以及根目录的离线 HTML。主游戏由 Node.js 按清单拼接，经典 Three 港口模块和 WebGPU 实验模块由锁定版本的 esbuild 分别打包。开发前先运行 `npm ci`。开发时可以用 `python3 -m http.server 8000 --directory dist` 启动本地网页，浏览器打开 `http://localhost:8000/`。离线文件可以直接在浏览器中打开。

修改源文件后重新构建，把源文件和更新过的离线 HTML 一起提交。`npm run check` 会从源码重新组装并逐字节核对离线版，也会检查脚本语法和资源引用。Vercel 根据仓库根目录的 `vercel.json` 在 `main` 更新时运行 `npm run build:web`，将 `dist/` 发布到 `lonelysail.vercel.app`。原 GitHub Pages 地址保留书签跳转和旧域存档导出。图片和字体按内容命名，单独改航线时浏览器可继续复用原来的岸岩贴图和海图。

## 运行顺序

`src/manifest.json` 列出样式叠放顺序和游戏脚本的求值顺序。构建器将游戏脚本接成一个经典脚本，保留旧版的词法作用域、函数声明提升和帧循环顺序。添加主游戏脚本时，把它放在对应目录并在清单中登记。实验模块使用 ES module import，构建检查会核对其依赖图。修改 GLSL 时，同时核对渲染代码设置的 uniform 与顶点布局。

首页在游戏初始化之前就能接受启航手势并解锁声音。网页优先呈现封面，海图和图鉴在用到时取图；离线版从内嵌数据读取。航线入口继续使用 `?scene=13` 等参数，`?test` 供测试显式推进时间。`src/startup/voyage.js` 负责启航与恢复。`src/startup/frame-loop.js` 的 `frame` 先推进模拟，再通过 `src/render/coordinator.js` 绘制。物理更新在 `src/voyage/simulation.js`，风浪演化在 `sea-state.js`，浮动原点与船位恢复共用 `position.js`。两种交付共用这些代码，也沿用原有的 IndexedDB 库名和设置键。

航行循环用浏览器提供的单调帧时间。前台出现长帧时，最多处理半秒墙上时间，手动 3× 最多用其中 0.25 秒推进航行。每帧最多推进 1.2 秒模拟时间，船体每步最多 20 毫秒。每批模拟结束后检查 7 毫秒的处理预算，剩余时间舍弃。航行、测铅与任务按实际模拟时间推进，手舵和帆索按本帧处理的现实时间更新。页面隐藏、浏览器暂停和模态面板会停住模拟，恢复时从新的帧时间起算。

每次帧回调最多更新一次音频与面板。天气图和飞沫缓冲在绘制时上传，追赶期间可以继续计算而无需反复上传。`npm test -- frame-pacing` 注入长帧并检查航行、测铅和恢复。

## 修改渲染或玩法

| 改动 | 所属模块和验证入口 |
| --- | --- |
| 改浪高、风向或浮力 | 先检查 `world/waves.js`、`voyage/sea-state.js` 和船体求解。后端只读取这一模拟步的结果。用相同浪相、航向和浮动原点对照 CPU 与画面 |
| 加一个原生渲染通道 | 在 `render/legacy/` 对应职责中实现，明确读写的颜色、深度与历史，在 `render/frame.js` 放入正确顺序。阴影、倒影和主场景共享物体姿态 |
| 改画质与资源寿命 | `render/targets.js` 决定共用像素预算并管理原生可变尺寸目标。`render/legacy/static-targets.js` 管原生固定目标。经典港口由 `render/three-classic/` 释放自己的场景、材质和 VAO，游戏拥有被借用的顶点缓冲。WebGPU 实验的几何、材质和历史由 `experimental/three/` 管理 |
| 新增共享港口物件 | 从所属玩法提供稳定实例键、网格、局部或世界变换和灯光。`render/harbour-pass.js` 将可见实例按同一顺序提交到主画面和倒影。陈列架上的打捞物示例见 `ShoreSalvage.collectRack`。 |
| 改 WebGPU 候选场景 | `render/coordinator.js` 提供当前帧的相机、天气、波参数和几何。`render/harbour-scene.js` 从现有地形与船港资料取得近景，Three 模块用显式 import 组合海面、云和物体 |
| WebGPU 实验遇到尚未迁移的玩法 | 从玩法入口请求切回原生。首帧后只恢复已登记的用户操作，见 `voyage/renderer-actions.js`。港务账本和航程检查点仍由原有玩法模块写入 |

默认进入原生 WebGL2。追加 `renderer=classic` 可在实际航行中使用经典 Three `WebGLRenderer` 绘制港口。`render/frame.js` 拥有一帧的通道顺序、主深度和倒影目标。起航港的浮驳、灯岬栈桥、导航灯塔和陈列架上的打捞物由持久的 Three 场景节点提交。游戏提供两台镜头的投影、物件姿态、灯光及原有 GLSL；后端借用游戏的顶点缓冲，每个有可见港口物件的视图只调用一次 `renderer.render()`。Three 负责自己的程序、几何包装与 VAO。模块或着色器加载失败可继续原生航行，绘制异常时原生路径在本帧的同一目标重画港口物件。[共享港口通道](../src/render/harbour-pass.js) · [经典 Three 实现](../src/render/three-classic/index.js) · [体验灯岬晴航](https://lonelysail.ares-x.com/?scene=01&renderer=classic)

`renderer=webgpu` 和 `renderer=forceWebGL` 运行独立的 WebGPU/TSL 实验。各条路线沿用一个航行时钟，实际后端、能力与回退原因从 `window.LoneSailRenderer` 读取。在线版只下载当前选择的模块，单文件版内嵌两份可选模块。[#152 引擎决策记录](adr/0152-renderer-evaluation.md)

## 显存与中断恢复

`src/render/targets.js` 负责画面尺寸、抗锯齿和缓冲区寿命。调整窗口会合并相邻的重建请求。显存紧张时先保留必需的颜色和深度目标，申请失败才降低像素预算。首次上下文丢失后，本标签页会以低显存配置重启一次；再次中断会等待玩家手动重试。

自由航行把中断时的绝对船位、航向和帆态临时放在当前浏览器历史条目，恢复首帧后消费。货运、邮班等任务沿用自己的航簿检查点。中断处理在 `src/render/webgl.js`、`src/startup/graphics-recovery.js`，船位的保存和恢复在 `src/voyage/position.js`。

远海云雨的体积计算沿方位分 16 条更新。每条轮流写入两层图集，天空、海面及远景采样时在 0.32 秒内平滑过渡，统一插值光照、覆盖率、雨量和预乘距离。条带接缝和 360° 环绕两侧分别按各自进度采样。缓存启用、时间跳转或相机迁移时直接重建；同一时刻重复取样不会推进历史。两层图集较原版增加约 9 MiB（RGBA16F）或 4.5 MiB（SRGB8_ALPHA8）。只在过渡区域对两层取样，捕获频率、体积采样次数和固定帧缓冲数量不依赖窗口尺寸。

## 验证

`npm test` 运行项目的航行和渲染检查。`npm test -- web-entry startup renderer-recovery render-memory` 检查网页入口、早点击、离线启动和显存不足后的恢复。涉及海面或船模时，固定船位、时刻和浪相对照原版；涉及存档时，加跑 `npm test -- save-archive save-album voyage-storage`。实机截图和性能报告保留在仓库外。

`npm test -- cloud-continuity film-response` 检查云雨捕获之间的逐帧变化、半浮点/兼容路径的预乘距离、暂停/回退/迁移后的缓存，以及天空和海面读取的雨幕纹理。固定前沿回归可以证明不再硬切换，不能代替自然云运动的实机录像和性能对照。

## 海水与云光的实现参考

- 岩岸浅水从 `uShoreSurvey` 读取船只测深所用的海床剖面。波面法线决定视线在水底的落点，阳光入水和海床反光返回水面的两段路径分别计算颜色衰减。[Tideline 的水下折射](https://github.com/ProfRino/tideline/blob/7999581dcd61e158e8277d9b54592b45c790e2b3/src/tideline.js#L713-L729)
- 破浪会在退下去的水面留下残沫。海面顶点着色器用现有波速重建同一水团在两个较早时刻的挤压程度，片元着色器用它调整泡沫覆盖。[SeedOcean 的泡沫补充与消散](https://github.com/reed-soul/SeedOcean/blob/115e0ba0d79c46fcb1a0fe27df2046651aa2c103/src/core/fft/maps.js#L63-L86)
- 层云和积云共用随透光率变化的间接散射近似。天空和海面倒影复用同一组云光函数，太阳移动时两者的受光方向一致。[Takram 的云内多次散射](https://github.com/takram-design-engineering/three-geospatial/blob/b012ad06d858fc035d88aacfd73f092f93c994e4/packages/clouds/src/shaders/clouds.frag#L397-L415)
