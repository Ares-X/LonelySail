# 孤帆架构与拆分计划

开发时可以把船、海和港务分开维护。交付给玩家的仍应是一份能双击离线启航的 HTML，GitHub Pages 也应发布同一份游戏。以下基线取自 `104cd80`。拆分步骤是后续工作的建议。

## 当前运行方式

`lone_sail_v2.html` 共 33,444 行、4,964,162 字节，含界面、内嵌材质、一个经典脚本，以及 41 个以 `VS_` 或 `FS_` 命名的着色器声明。可以用 `git show 104cd80:lone_sail_v2.html | wc -lc` 和 `git show 104cd80:lone_sail_v2.html | rg -c '^const (VS_|FS_)'` 复核。下面几个交界处最容易因移动代码而改变行为。

| 交界处 | 当前调用与副作用 | 拆分要守住什么 |
| --- | --- | --- |
| 启动与场景 | 顶层用 `location.search` 选择 `voyages`，创建 WebGL 程序。预热后，`startRenderer` 等着色器链接完毕，发布 `window.GAME` 并启动帧循环。 | 普通启航与 `?scene=13` 都能进入航行。`?test` 让工具自行推进时间。部分工具还从页面直接访问顶层的 `gl`、`Ledger` 等名称。 |
| 航行与画面 | `frame → advanceFrame → step` 依次更新天气、波浪、船体和航程。`step` 会同时移动船、镜头、浪场原点和船迹，`render` 再读取这些状态。 | 快航时掌舵按现实时间响应。越过浮动原点时，船、相机与尾迹连续。暂停手册时仍须画出第一帧。 |
| 海面与地形 | `FS_OCEAN` 和 `FS_ISL` 拼入共享的 `GLSL_COMMON`。海面顶点与片元阶段另共享 `OCEAN_UNI`；CPU 在绘制前填写对应的 uniform。 | 按依赖成组移动 shader 源码。保留模板拼接顺序、换行和 uniform 名称，同时验证浮点帧缓冲与回退路径。 |
| 港务与存档 | `Ledger` 管理 IndexedDB 的 `lone-sail.harbour` 数据库，`accounts` 存放 `captain` 和 `photo:<id>` 原图。`FishMarket` 处理暂存在 localStorage 的鱼获回执。`SaveArchive` 导出前先结算回执。 | 延用已有库名、对象仓库和设置键。读入旧 v1 和当前 v2 备份，保留跨标签页的 `archiveId` 与修订号检查。 |

## 拆分后的维护方式

数学、场景表等基础代码可以在 Node 中独立读取。航行模拟接收操舵输入和经过的时间，更新船和海况；绘制层读取这些状态。港务界面通过账本操作提交交易，由存档代码负责持久化。这样，改一条港务规则时可以用一份测试账本核对余额，调帆的测试也可以直接推进模拟时间。

每块迁出的代码只在对应源文件里编辑。过渡期间，尚未迁出的部分继续在 HTML 里维护。等最后一块迁出，再把剩余页面变成模板，由同一个组装命令生成完整 HTML。发布工作流继续只取这个经过验证的文件作为首页。这样可以逐个系统交付，玩家仍然可以直接打开离线版。

## 第一个重构 PR

先提取 `src/core/math.js`。选中从 `const TAU` 开始、到 `GL helpers` 注释之前的连续 63 行，包含向量运算、`angWrap`、随机数生成器 `mulberry32` 和矩阵方法 `M4`。这 4,309 字节可以直接在 Node 中运行，无需 DOM、存档或显卡。

1. 将这段原文移入源文件。用仅依赖 Node 标准库的组装脚本，把它嵌回现有经典脚本的原位。以两侧现有注释定位，检查边界唯一性。此阶段其余源码仍在原 HTML 中维护。
2. 以独立源文件作为数学代码的编辑入口。提供 `--check` 只读比对模式，接入现有 `npm run check`，防止修复只写在生成段中。继续提交完整 HTML，下载单文件和现有工具都能直接工作。
3. 在同一个基线版本比较组装前后的完整文件。已做过内存提取并嵌回的试验，所得 SHA-256 同为 `419b0c1d505bfbe7856073405c49cda8fb1d8e32172db89df4e52dc0390660bf`。独立执行时，种子 7 的首个随机数为 `0.011704753153026104`，单位矩阵保持坐标 `[1,2,3]`，`angWrap(2*TAU+.25)` 得到 `0.25`。若实施前主线已更新，用该 PR 起点的文件重新对照。

第一步完成的标准是游戏文件字节一致、修改数学源文件能触发一致性检查、重新组装能消除差异，以及从离线文件与 Pages 项目路径均能实际启航。该 PR 可单独撤回。

## 后续顺序与验收

| 顺序 | 改动边界 | 复验 |
| --- | --- | --- |
| 2 | 提取场景表 `voyages` 和材质、着色器片段；分别落实到单独 PR，保持声明顺序与场景 ID。 | `npm test -- capture-scene-review light-cycle-review renderer-recovery`；固定机位对照晴昼、暴雨和夜海。 |
| 3 | 在 `step` 原位置把风浪、船体积分和浮动原点迁移分别收成有明确输入输出的函数；保留更新顺序以及模拟、手舵和显示各自的时间参数。 | `npm test -- frame-pacing directional-sailing ocean-circuit passage-camera`；从港口实际出发，操舵并连续穿越世界经线。 |
| 4 | 将 `Ledger` 与 `SaveArchive` 的读写逻辑移出界面，由手册负责确认、下载和展示结果；随后逐个迁移货运、雾航和邮班。 | `npm test -- save-archive save-album voyage-storage fog-voyage mail-relay`；用独立浏览器数据验证旧档、照片原图、空间不足与多标签页恢复。 |

每步合并前，在本地跑完整 `npm test`（基线含 57 项），并从普通入口复验。离线验收用浏览器打开 `file://` 文件；线上验收从 `/LonelySail/` 和 `/LonelySail/?scene=13` 进入，检查操舵、声音解锁和刷新后的存档。使用同一个浏览器配置从线上迁到离线或反向迁移时，通过手册的备份文件转移进度。真实存档、截图、录像保留在 Git 之外。

每个拆分 PR 都保留可以立即玩的完整产物。出现回归时，撤回该 PR，重新运行原来失败的场景；涉及 Pages 时重新发布上一份通过验证的 HTML。涉及存档结构的升级另行设计迁移，避免代码回退后旧版读不出玩家的账本。

## 海水与云光的实现参考

- 岩岸浅水从 `uShoreSurvey` 读取船只测深所用的海床剖面。波面法线决定视线在水底的落点，阳光入水和海床反光返回水面的两段路径分别计算颜色衰减。[Tideline 的水下折射](https://github.com/ProfRino/tideline/blob/7999581dcd61e158e8277d9b54592b45c790e2b3/src/tideline.js#L713-L729)
- 破浪会在退下去的水面留下残沫。海面顶点着色器用现有波速重建同一水团在两个较早时刻的挤压程度，片元着色器用它调整泡沫覆盖。[SeedOcean 的泡沫补充与消散](https://github.com/reed-soul/SeedOcean/blob/115e0ba0d79c46fcb1a0fe27df2046651aa2c103/src/core/fft/maps.js#L63-L86)
- 层云和积云共用随透光率变化的间接散射近似。天空和海面倒影复用同一组云光函数，太阳移动时两者的受光方向一致。[Takram 的云内多次散射](https://github.com/takram-design-engineering/three-geospatial/blob/b012ad06d858fc035d88aacfd73f092f93c994e4/packages/clouds/src/shaders/clouds.frag#L397-L415)
