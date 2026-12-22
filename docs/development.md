# 孤帆 · 开发与素材许可

[返回游戏介绍](../README.zh-CN.md)

## 素材许可

- 海图手写字使用马善政毛笔楷书的字形子集，依 SIL Open Font License 1.1 内嵌在离线 HTML 中。 [字体来源和许可证](https://github.com/googlefonts/mashanzheng)
- 岸岩与地被贴图使用 Poly Haven 的 CC0 摄影材质（[Marble Cliff 05](https://polyhaven.com/a/marble_cliff_05)、[Cliff Side](https://polyhaven.com/a/cliff_side)、[Coast Sand Rocks 02](https://polyhaven.com/a/coast_sand_rocks_02)，[许可说明](https://polyhaven.com/license)），已直接嵌入 HTML 以便离线使用。

## 官网的自动航行背景

官网源码位于 `website/`，中文页面在根目录，英文和日文分别在 `en/` 和 `ja/`。同一章节在三种语言中使用相同的锚点，便于读到一半时切换语言。首页在同源的 `observer/` 页面播放永夜的实机航行。观察模式和可操作的游戏使用同一套船体、海面、天气、光照和绘制流程。修改这些效果请直接改 `src/` 中对应的游戏代码；官网会在下一次预生产构建时更新。镜头采用的航线、天气、时段、取景和三语文字集中在 [官网镜头清单](../tools/website-passages.cjs)。每次打开从五个海域中抽取镜头、当地时间与天气强度，停留期间自动轮换。减少动态效果时显示实机封面；实时渲染不可用时播放该海域预录的永夜航行短片。

## 音效制作

船身、帆布、拍舷、雨、阵风和远雷的采样使用 ElevenLabs Sound Effects 辅助创作。经试听、剪辑后接入游戏，由船体受力、风雨和闪电距离驱动混音。

松岛营地的篝火、雨棚、添柴、脚步和烤鱼，以及锚具、船舱茶杯、甲板过水和落水自救，也使用剪辑后的 ElevenLabs Sound Effects 采样。现场位置、火势、雨量、甲板积水及操作时机由游戏决定。 [ElevenLabs](https://elevenlabs.io/) · [音效使用条款](https://elevenlabs.io/creative-terms)

细化声景新增林冠风声、夜间虫鸣、木码头和不同岸质的浪声。脚步和帆索按材质及动作轮换短声，海上细雨、暴雨和舱顶雨根据天气和听者位置混合。网页版在开启声音后异步下载压缩录音，离线版直接内嵌。更新编码时从原始底稿重做，保留采样偏移并核对起音、频带、响度及循环接缝。

## 本地检查与复现

游戏源码在 `src/`，构建从 `assets/` 读取图片、字体、模型和音频。网页与可下载的单文件离线版使用相同的素材。目录分工和发布方法见[项目架构](architecture.md)。

游戏和官网构建根据 `assets.lock.json` 恢复 [LonelySail-Assets](https://github.com/Ares-X/LonelySail-Assets) 发布的正式素材。可提前运行 `npm run assets:prepare` 下载缺失的对象并核对 SHA-256。下载缓存按 SHA-256 存在 Git 公共目录的 `.git/lonelysail-assets/`，同一克隆的所有工作树共用，新工作树不需要联网（旧的 `.cache/asset-blobs/` 可以删除）；恢复的 `assets/` 仅作为本地构建输入。候选素材在[工作室](https://assets.lonelysail.app/)审核。

实机截图、录像和报告写入本地临时目录或 Git 忽略的 `output/`。验收后清理本次生成的文件，需长期参考的资料另存在仓库外。

本地验收使用与 CI 相同的 Node.js 24，或支持内置 SQLite 和 ESM 的更新版本，以及已安装的 Google Chrome。构建还需要 naga 30.0.2（`cargo install naga-cli --version 30.0.2 --locked`，或 Homebrew 的 `naga`）：它把 WGSL 翻译成 WebGL2 后端用的 GLSL ES 3.00，`npm run check` 检查每个模块都能翻译、资源用量不超出 WebGL2 的保证，并在 Chrome WebGL2 实际编译构建输出的所有着色器、链接全部程序。本机和 CI 都在 ANGLE 的 SwiftShader 软件后端运行此检查，不占 GPU 锁；PR 上的 CI 只在这项检查的输入（`tools/wgsl-glsl.cjs` 里的 `inputs`）有改动时才运行它，`release/next` 的每次推送、`release/<日期>` 与 `release:verify` 都完整运行；推送后这一项失败属于阻断问题，先修再合别的；真机画面与性能仍由另行验收确认。

```sh
npm ci
npm run build:wiki       # 独立静态官网写入 dist-wiki/
npm run build            # 生成网页 dist/，与可下载的离线版，并在根目录生成本地试玩文件
npm run check            # 并行运行 check:steps 的各步：从源码重新生成交付文件，检查脚本并运行单元测试
npm test                 # 顺序运行全部冒烟与航线检查（耗时长）
npm test -- deck-cargo    # 按文件名筛选一项，多个关键词取并集
```

### 按改动选择检查

`npm run check` 在 GitHub 上对每个 PR 与 `release/next` 的合并结果运行（约 1.5 分钟），合入后在 `release/next` 上再跑一次；完整浏览器矩阵在切发布分支时由 `npm run release:verify` 跑。所以本地只补 CI 跑不了的那部分：

| 改了什么 | 本地跑什么 | 说明 |
| --- | --- | --- |
| 只有 Markdown（`AGENTS.md`、`docs/`、README、PR 模板） | 不跑 | 没有构建读取 Markdown；`smoke:changed` 也不会选中冒烟 |
| 官网 `website/`、维基工具 | `npm run smoke:changed` | 只跑 `wiki-smoke.cjs`，不构建游戏、不占显卡名额，几秒 |
| 一个玩法模块、工具或单测 | `npm run smoke:changed` | 最多三项冒烟，真 GPU，并行，单模块实测约 45 秒；需要快速反馈时再跑 `npm run check`（各步并行，实测约 20 秒，不联网、不等锁） |
| 着色器、渲染 | `npm run smoke:changed`，并按[短需求开发流程](agent-development-workflow.md)对比金帧 | WGSL→GLSL 编译检查在 `npm run check` 里，CI 必跑 |
| 跨模块重构、构建器、`package.json` | `npm run smoke:changed`（会带上启航和维基）加 `npm run check` | 共享路径会选中启航用例 |

存档读写与迁移的单测、WGSL/GLSL 编译门槛都在 `npm run check` 里，由 CI 必跑，不因分级省掉。新工作树先 `npm ci`（约 1 秒）；正式素材从同一克隆共用的缓存恢复，不需要联网。

规则集不要求 PR 跟上 `release/next`，所以合并前不必并入最新 `release/next` 再等一轮 CI。PR 的 CI 变绿就合并，有冲突时先解决冲突；解决冲突的改动碰到 `npm run smoke:changed -- --list` 所选冒烟的源码时，再在本地重跑 `smoke:changed`。两个各自通过的 PR 合在一起出的问题，由合入后 `release/next` 推送上的 CI 发现。合入者要等这次结果出来再收尾；失败属于阻断问题，立即修复或回退，修好之前不合别的 PR。

本地冒烟按改动挑选：

```sh
npm run smoke:changed              # 按改动构建对应入口，再并行跑最多三个脚本，可与别人的冒烟同时跑
npm run smoke:changed -- --list    # 只看会跑哪些
npm run smoke:changed -- renderer-recovery --list   # 只看这次改动是否会跑图形恢复检查
```

指定文件名关键词时，先从这次改动适用的检查中筛选，再按原顺序取最多三项。多个关键词用空格或逗号分开，匹配其中任一个即可。名字拼错会报错并返回 2。名字有效但不适用时显示「未运行」。要单独强制验证图形恢复，可用 `node tools/renderer-recovery-smoke.cjs`，按下文约定等 GPU 空闲。

它比较当前工作树与分出 `release/next` 时的提交，用 `.github/ci/select-gameplay.cjs` 的选择规则挑脚本。纯 Wiki/OST 改动用独立的 `wiki-smoke.cjs`，不启动航行或观战、不占显卡名额；混合改动照跑 Wiki 和游戏，共享或未知路径保留启航用例。PR 的 Source checks 也按同样分流验证独立 Wiki。直接影响两边入口的构建器改动也保留游戏与观战的联动冒烟；正式发布矩阵仍全量检验。

需要全量时用 `npm run release:verify`。

显卡只有测性能时才独占，其余工作共用，最多同时开 6 个浏览器：

- **测帧时间、GPU 或 CPU 耗时、启动时间**：脚本里用 `tools/gpu-lock.cjs` 的 `acquireGpuLock(标签)`。它等别人都跑完再独占，测完马上放。
- **冒烟、试玩、截图、录像、内存**：用 `acquireGpuSlot(标签, 浏览器数)`，与别人同时跑。`smoke:changed` 和 `release:verify` 已经这样做，`smoke:changed` 总计最多占 10 分钟。共用时量到的时间不能当性能证据。

两种都按先来后到排队，进程退出即放开。手动启动没有接入的浏览器脚本时，在同一条命令里先等计时的人结束：

```sh
while [ -d /tmp/lonelysail-gpu-quiet ]; do sleep 30; done; npm test -- deck-cargo
```

没有 DRI3 的 Xvfb（例如容器里的 Chrome）上不要有头运行：ANGLE Vulkan 会退回逐帧同步读回，GPU 进程以 exit 512 退出。这类机器只用无头模式（`--headless=new`），其崩溃不能当作玩家设备故障。

构建后可以断网，双击根目录的 `lonelysail.html` 试玩。该文件和 `dist/` 都是本地生成物。Pages 将相同的离线 HTML 随网页一起发布，在[预生产下载](https://lonelysail-staging.pages.dev/download/lonelysail.html)或[正式下载](https://lonelysail.app/download/lonelysail.html)取得对应版本。通过 GitHub 查看 README 时，离线版链接指向正式下载。

GitHub 在目标为 `release/next` 的 PR 和合入结果上只运行 `npm run check`，发布 PR 另在无 GPU 的 Linux 上启动网页版和离线版（`Clean Linux entry`）。完整浏览器矩阵在本机的真 GPU 上跑，约一两分钟：

```sh
git switch -c release/<日期> <候选提交>   # 候选提交须在 release/next 上
npm run release:verify <候选提交>
git push -u origin release/<日期>         # 再向 main 提发布 PR
```

它占 4 个显卡名额，按 `.github/ci/select-gameplay.cjs` 的完整清单 4 并行运行，并把结果写成该提交的 `Release matrix (local)` 状态；必过的 `Release from staging` 核对这个状态。先写状态再把发布 PR 转为待审；顺序反了就在状态写入后重跑该检查。不带提交号只运行、不记录。帧时间仍通过本机 GPU 性能评估。

只改文档或官网时不需要发布分支、矩阵和九页发布说明。`.github/ci/change-kind.cjs` 按改动文件分三类：`docs`（`website/` 以外的 Markdown 和 `docs/` 里的图片视频）、`site`（另含 `website/`、`.github/ci/`、`.github/workflows/` 和 `tools/*.test.*`）、其余都是 `game`。前两类先合入 `release/next`，再把同样的内容向 `main` 提 PR，CI 只核对这些文件与 `release/next` 一致，合并后也不重新部署正式版。`release/next` 上还有未发布的玩法时，从 `main` 切分支，用 `git checkout origin/release/next -- <文件>` 带过去。

需要单独调用工具时，先运行 `npm run build` 并设置 Playwright 的包路径，再运行对应命令。

旧的灯岬小屋联排是一次单独的离线试演，不再随日常工具保留；[原构建和说明](https://github.com/Ares-X/LonelySail/tree/ce3e711d679f4f63bc1a343156da6a466d6afbab/tools/prologue)仍可按该提交复做。正式 Ink 剧情继续用 `node tools/story-pipeline-smoke.cjs` 检查。

```sh
export PLAYWRIGHT_PATH="$(node -p 'require.resolve("playwright-core")')"

# 场景与视觉图册
node tools/capture-scene-review.cjs            # 逐一进 20 场看实际画面，并查入口、海图与触屏
node tools/capture-scene-review.cjs --check    # 日常只查入口、海图与触屏
node tools/light-cycle-review.cjs              # 昼夜过渡、天气切换和触屏舵
node tools/ocean-atlas-check.cjs               # 海区入口、跨日和海域连通
node tools/ocean-atlas-check.cjs --watch=south-polar-drift  # 单独复跑南冠跨日
node tools/ocean-atlas-check.cjs --watch=south-polar-drift --unattended  # 复现满帆未接舵
node tools/ocean-circuit-check.cjs

# 操船与声效
node tools/sail-audio-smoke.cjs
node tools/helm-trial-smoke.cjs
node tools/directional-sailing-smoke.cjs
node tools/gust-handling-smoke.cjs

# 垂钓与港务
node tools/fishing-smoke.cjs
node tools/fish-take-smoke.cjs
node tools/fish-fight-styles-smoke.cjs
node tools/fishing-audio-smoke.cjs
node tools/big-water-smoke.cjs
node tools/fish-almanac-smoke.cjs
node tools/sounding-smoke.cjs
node tools/keeper-voyage-smoke.cjs
node tools/deck-cargo-smoke.cjs
node tools/harbour-freight-smoke.cjs
node tools/port-finance-smoke.cjs
node tools/fish-market-smoke.cjs
node tools/galley-smoke.cjs
node tools/coastal-salvage-smoke.cjs
node tools/fog-voyage-smoke.cjs
node tools/offshore-mail-smoke.cjs
node tools/harbour-windward-smoke.cjs
node tools/post-office-smoke.cjs
node tools/mail-relay-smoke.cjs
node tools/shipyard-smoke.cjs
node tools/naturalist-smoke.cjs
```

### 局域网真机测试（Test Lab）

在 Mac 上 `npm run lab:serve` 启动 hub。它把当前工作树（含未提交修改）的 QA 构建经局域网 https 提供给真机，不需要推送或部署。局域网不做任何鉴权；https 只因 WebGPU 需要安全上下文，证书在 `output/test-lab/cert/` 自动生成。

设备各自只需设置一次：

- Windows：PowerShell 运行 `iex (curl.exe -sk https://<Mac 的局域网 IP>:38810/lab/windows.ps1 | Out-String)`。脚本让本用户信任 lab 证书（Windows 会问一次），用独立配置启动 Chrome 打开接任务页；有 Edge 时同时用 Edge 以“节能”GPU 首选项打开 `<名字>-igpu`，测笔记本的核显；两个页面共用一把锁，不会同时测。浏览器由脚本在后台起的守护循环（`worker.ps1`）打开，循环每 10 秒问一次 hub 要不要重启它们。浏览器的启动参数取消了 GPU 进程的重启次数上限，不会因为 GPU 进程连续崩溃而停用 WebGL2 和 WebGPU。先设 `$LabDevice='名字'` 可改设备名，设 `$LabAtLogon=1` 则登录时自动启动。
- iPhone / Android：浏览器打开 `https://<Mac 的局域网 IP>:38810/lab?device=iphone`，越过证书提示后点“开始接任务”，屏幕保持常亮。

Agent 自己调度：

```bash
npm run lab -- devices
npm run lab -- run --device all --scenario calm,storm --backend webgpu,webgl2 --seconds 20
npm run lab -- run --device razer --scenario calm,storm --backend webgpu --quality high --resolution 3840x2160
npm run lab -- status <runId>
npm run lab -- stop <runId>
npm run lab -- restart razer   # 关掉并重新打开这台 Windows 的实验浏览器
```

`--quality low|medium|high` 固定游戏对应的画质档，关闭自动升降档。`--resolution WIDTHxHEIGHT` 固定画布与场景目标的像素尺寸，省略画质时用 `high`；两个参数都省略时沿用自动画质。设备页可缩放预览以适应屏幕，实测尺寸以 `result.json` 中的 `render.canvas` 和 `render.targets` 为准。结果同时记录请求的档位和实际档位，固定参数无法满足时标为 `blocked`。

设备页报告浏览器没有可用的 WebGL2 或 WebGPU 时，先 `stop` 正在跑的那一轮，再 `restart` 那台机器，不用请作者到场。

`--query` 可以给游戏页加测量开关：

- `labboot=<秒>`：放宽启动时限，默认 90 秒。
- `labshaders=1`：记录每个 WebGL2 程序从链接到完成的时间。
- `labcold=1`：让浏览器的着色器缓存全部失效，按完全冷启动编译。它会把缓存塞满一次性的条目，之后几轮不带它的测量也可能是冷的。
- `labframes=1`：在没有缓存、先画简化画面的启动里截几张图，存在结果目录。截图包括画面出现一秒后、换成完整画面前，以及替换过程中每 100 毫秒一张。

设备首次连上或掉线后重新连上时，hub 自动给它排一轮 calm、storm × WebGPU、WebGL2 各 20 秒（`LAB_ON_CONNECT=off` 关闭）。每台设备同一时间只跑一项（按设备名取 `tools/gpu-lock.cjs` 的锁），不同设备并行。结果写到 `output/test-lab/<runId>/result.json`：构建 SHA、是否有未提交修改、QA 构建哈希，以及每项的设备、浏览器、请求与实际后端、GPU、渲染尺寸、启动与管线时间、帧间隔分布（与 `performance-baseline.cjs` 同一套采样和统计）和错误。实际后端与请求不符记 `blocked`，超时、掉线和取消各自标明，只有 `pass` 算通过。要测别的分支（如待合并 PR 的工作树），启动时设 `LAB_GAME_ROOT=<那个检出>`，hub 改用它的 QA 构建并记录它的 SHA。目前设备页能自行布置的场景是不需要键盘步骤的练习场景（如 `calm`、`storm`、`storm-night`）。

每轮排队时固定实际交付的 QA HTML；之后改工作树只影响下一轮，迟到设备或刷新也不会换构建。报告同时记录原始构建 `gameSha256` 和注入测试运行器后交付的 `servedGameSha256`，同一份交付内容只在未完成的轮次需要时留在内存；轮次结束后保留结果和哈希，旧轮次链接不会改为最新构建。


#### 同机对比两个构建

把基线提交签出到独立且干净的工作树，按本页准备依赖与正式素材。启动支持 compare 的 Hub 时，设置 `LAB_BASE_ROOT=<基线检出>` 和 `LAB_GAME_ROOT=<候选检出>`（候选默认是 Hub 所在检出）。设备继续使用此 Hub 的同一张设备页。基线路径只由 Hub 操作者在本机配置。

```bash
npm run lab -- compare --device razer --base <基线SHA> --candidate worktree --scenario storm --backend webgpu --seconds 20
```

Hub 会固定两个 QA 构建，在同一设备上连续排队，并把两次实测和构建哈希写入同一个 `result.json`。CLI 输出已提交画面间隔的 p50、p95、p99，差值为候选减基线。任一任务失败，或设备、实际渲染后端、画质及尺寸不一致时，命令退出非零，结果仍可按运行编号查看。

### 近岸涌浪与船体水高

月门岩（航线 06）和三针礁（航线 07）的第一组长涌浪随海床变浅而减速、缩短波长，浪线绕向岬角两侧。两岛使用本身的测深数据。水面网格、反射法线、岸边白水、飞沫和船体共享变化后的水面。其他波组以及原有水平水粒子运动继续驱动船体和尾流。

每处 96×96 的传播场盖住整张测深图（3.4 倍岛半径），以入射平面波为边界，解有限水深色散关系和二维首达相位。较浅水域的群速度决定浅化增益，前方浅滩限制可传递的振幅。越过岬角后，直达能量减弱，两侧早到的浪仍可进入背风水面。这是首达近似，未模拟干涉、反射和完整绕射。同一套场在沿岸流式任务的时间预算内逐行构建，海上航行期间重复使用，缓存固定为两个 CPU 场与一张双层 GPU 纹理。

### 深水破浪

在风暴海峡等深水海域，风速、风暴强度和有效波高共同触发翻卷浪唇。浪唇沿已有风浪的世界相位逐段翻落，飞滴从同一段浪脊释放，白水短暂留在落水处。中档每片使用 16×4 个截面与 16 个飞滴，并稀疏选取浪峰。高档最多 12 片、6,144 个三角形和 384 个飞滴。浅滩以及船体接触区内不产生翻卷水片。低档和窄渲染目标使用原有海面白沫。

`npm test -- breaker-lips` 检查两种颜色格式、转镜与浮动原点下的事件稳定性、绘制预算和低画质的资源释放。深度探针使用正式水片顶点和海面深度，在同一轮廓上分别检查埋入海中的根部与越出水面的上缘。

在安装本机 Chrome、运行 `npm ci && npm run build` 后，可离线重复对照。

```sh
node tools/breaker-lips-review.cjs            # 三轮交错航行，每组预热 30 秒、600 帧
node tools/breaker-lips-review.cjs --gpu      # 同一海况／同一帧，分别查询整帧、水片和飞滴
node tools/breaker-lips-review.cjs --visual   # 侧视和低机位各 10 秒，需本机 ffmpeg
```

原始采样和画面写入 `output/wave-lips/`。对照仅在测试上下文内跳过新增水片和飞滴，正式航行由天气和画质决定。

追尾镜头看不到船体水线。要查穿模，用固定机位在 Hs 7 m 的风暴海里拍船：正横低机位、正横眼高、船首和船尾斜后低机位，每 0.25 秒一帧。每帧记下横倾、纵倾，以及船首、船中、船尾三处船舷高出海面多少。

```sh
node tools/hull-waterline-review.cjs                      # sloop、catamaran、black-pearl，各 12 秒，需本机 ffmpeg
node tools/hull-waterline-review.cjs sloop,junk 20        # 指定船和秒数
```

帧序列、视频、拼图和 `poses.json` 写入 `output/hull-waterline/<船>/<机位>/`。

### Game interface languages

`src/i18n/` has matching English and Chinese dictionaries by module. Use
`t(module, key)` for display and keep stable identifiers in saves. Player
Settings stores only `en` or `zh`; without a preference, a Chinese browser
opens in Chinese and other browsers default to English. The setting changes
the translated controls in place. The page still declares Chinese until the
remaining modules are translated; the settings path declares each translated
control’s language. The remaining migration is tracked in #1065, section I.
This doesn't change Ink or the Wiki.

`node tools/language-check.cjs` reports new Chinese text by file and line.
When removing old literals, prune only the affected entries from
`tools/chinese-source.json` (inspect `--print-baseline` to see the current
counts). A PR cannot add allowances. Browser smokes default to Chinese;
`tools/language-smoke.cjs` explicitly checks both browser defaults and switches
the setting in a disconnected game.
