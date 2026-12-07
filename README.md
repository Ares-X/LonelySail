# 孤帆

WebGL 2 航海游戏。**[在线启航](https://lonelysail.vercel.app/)**，也可以下载 [lone_sail_v2.html](./lone_sail_v2.html)，在支持 WebGL 2 的浏览器里离线游玩。

如果航行中反复提示图形上下文丢失，可以从[低显存入口](https://lonelysail.vercel.app/?graphics=safe)启航。它减少画面缓冲的显存占用。要恢复原画质，打开手册里的「声音与画质」。

以前在 GitHub Pages 玩过的玩家，可以用原来的浏览器[导出旧站存档](https://ares-x.github.io/LonelySail/save-export.html)，然后在新站打开航海手册 → 存档备份 → 导入存档。

在线版和离线版各自保存进度。要把已有航程带到另一边，在航海手册的「存档备份」里先导出，再到另一边导入。

停在起航港时可以拖动环视四周，点 **启航** 直接出海，或拆开「灯岬来信」替阿岚捎去一块透镜。右上角可以打开海图、钓鱼、港务、船坞和手册（按 **H**）。手动航行时，开海图、翻手册或进船坞会暂停航程。循标远航时可以边看海图边航行。

手册里的「存档备份」可以导出或恢复一个 JSON 文件，包含港务账本、相册照片、鱼类图鉴和本机设置。要避免航行时误改天气或时段，在「天气与船钟 → 天气与时段快捷键」中关闭预览快捷键。

## 操船与看海

- **第一次开船**：直接按住 **W** 出港并向船头方向加速，满帆后继续按仍有推进力。顶风能缓行，横风更快，顺风最快。按住 **W + A** 或 **W + D** 边开边转，松开 **W** 后靠风和余速继续航行。**S** 降帆减速。触屏在右下 **帆装** 中按住 **前进**，左手拖舵柄转向。
- **帆装**：按住 **W / S** 可以连续升降帆。**R** 切换自动或手动调帆角，手动时用 **Q / E** 收放帆索。阵风压舷时可按住 **X** 临时卸风。触屏左下角拖舵柄，右下角点 **帆装** 升降帆。
- **快航与视角**：首次出港使用 **原速 1×**。点航速旁的速度按钮可切换三倍快航，游戏会记住选择。航速表始终显示实际船速。快航时舵和帆索按真实时间响应，同样按住一秒，船会走得更远。**C** 切换追随、远景和甲板视角，滚轮或双指捏合可调远近。在沉没神殿上方按 **V** 可潜入海底。
- **船坞（B）**：可在白鹭、夜鸦、丹霞、渡星和黑珍珠号之间换船。货重和渔获都会压低吃水。黑珍珠号的三桅十二帆和艉楼参考了电影的[拍摄模型](https://www.jduncandesign.com/work/project-two-8wzh7)、[帆装记录](https://www.courtneyjohnandersen.com/past-projects/black-pearl)与[艉楼模型](https://propstore.com/product/pirates-of-the-caribbean-the-curse-of-the-black-pearl/black-pearl-light-up-model-stern/)。
- **绕标试航**：从右上角 **航具 → 绕标试航** 可在当前水面摆出三道红白旗门，按罗盘金标和「向标」读数跑完三段并对比上次用时。计时期间统一原速，结束后恢复所选航速档。
- **声音与天气**：**M** 开关音乐，**T** 暂停船钟，**[ / ]** 调节时间快慢，**U** 隐藏界面。手册里可以预览晴、阴、雨、雾、雷暴和不同时段。在「声音与画质」里可切换自动或手动分辨率。自动模式会区分持续的绘图压力与偶发卡顿；若调低海景分辨率没有让航行更流畅，会恢复原来的清晰度。手动模式可锁定分辨率，海图和仪表始终使用屏幕分辨率。

## 世界海图与航区

世界东西环绕 **76.8 公里**、南北 **38.4 公里**，越过左右经度边缘后航线、天气与里程连续衔接。按 **G** 打开海图：

- **世界海图**：点选海域会按实际水深绘出绕岸航线；上风目标可自选左舷或右舷受风，在圆圈处换舷。可手舵跟标，也可开 **循标远航**（1 / 8 / 24 倍速），碰舵即接管。
- **近海航行图**：凭鸬鹚灯岬、月门岩、三针礁、风剪松岛等地标认路设标。

| 海域 | 水面所见 |
| --- | --- |
| 云镜海 | 背风静水映出云影，起风与尾流经过时倒影破开。 |
| 回帆海盆 | 外洋长涌穿过海盆，傍晚朝西看，浪峰接金光、波谷偏紫蓝。 |
| 星潮海 | 深水冷流带起荧光，夜里鳐群与船尾扰动会泛出蓝光。 |
| 长屿水道 | 暖流呈青蓝色，飞鱼成群贴浪滑翔，落水起圈纹。 |
| 南回海盆 | 暖涡聚着半透明水母，鲸会在深水跃出或喷出雾柱。 |
| 风暴海峡 | 长涌挤进岬间，雨墙阵阵压过水面，船身会落进浪谷。 |
| 浮翠环礁 | 红树林与热带岛环之间留有深水入口，藻毯被船尾划开。 |
| 北冕外海 | 碎冰随浪倾斜并从两舷让开，西北可到双脊冰川，晴夜北望可见极光。 |

### 白沙浅湾与弦月列岛北槽

在 **海图 → 开放海域** 点选白沙浅湾或弦月列岛北槽，可以从现有船位沿海图驶入。两处也可从手册的「海图航线」直接启航。

- [白沙浅湾](https://lonelysail.vercel.app/?scene=glass-lagoon)位于沙岛背风岸。海图将船引到浅湾外沿，大船可留在深处。开场的小帆船位于约三米水深处，俯看能见沙底和帆影，把镜头放低则能看见天空的倒影。
- [弦月列岛北槽](https://lonelysail.vercel.app/?scene=ink-sea)位于火山岛链以北的深水。阴天下浪谷呈石墨色，晴昼的浪面映蓝天，月夜朝月亮望去可见细碎银光。

## 海上异闻

按 **H** 打开手册，在「海上异闻」中选「深渊独石」或「魔鬼礁」启航；也可按 **G** 从海图设标，自岸外驶近。清晨绕过独石，可以看见礁壁上的鲸纹和被涌浪扬起的盐雾。天亮前驶进魔鬼礁，留意露出水面的眼睛和横穿浪脊的水痕。

从海图的「拉莱耶断城」进入雾海，古神会沿水道移行，船身能感到随它而来的涌浪。迎着目光停留片刻，周边视野会渐暗。开启系统「减少动态效果」后，凝视保留明暗变化，关闭扭曲与残影。

## 港口、邮班与沿岸故事

起航港与灯岬港相距约 167 米，按 **K** 打开港务（进入航标 40 米内即可交接），余额、鱼舱、船具与在途航程都保存在当前浏览器里：

- **货运与船贷**：送透镜、跑急信或做自营玻璃买卖（小批 / 整舱，可选保赔）。攒够银币可以在船匠处升舵叶、帆装、船肋，或染海靛蓝 / 茜草红帆；缺周转银币时可去钱庄借船贷或认购航运合伙。
- **雾里回灯岬**：从港口带上阿岚画的月门岩岸图出海，在岩外遇上收网的赭帆船主，可选走内湾或外水道护送她回灯岬；靠港后再跟她去认「塔背沙槽」或「岬外鲭线」。收起航簿后可自由航行。从港务接续，会回到记录的船位与时辰；先交清货运再接续。
- **沿岸拾物与借灶**：捞起落水的刻字浮球、绕线筒或船钉匣，还给失主或卖去船具铺；在码头饭馆可以按客人喜欢的火候借炭炉烤鱼。
- **外海邮班**：到邮栈接「一袋迟到的信」或「风口换班」，鸣号听铃、在听音纸上圈出两条声线交点去找蓝篷邮艇；两程收齐后，可接「岬南班」「镜海班」在航行中并舷换袋。
- **海上博物手记**：按 **P** 取出相机拍鲸和海鸟，最多存八张实拍。

## 船边垂钓

按 **F** 收帆停船备竿，**← / →** 瞄准、**↑ / ↓** 调抛距，轻点或长按 **空格** 蓄力抛竿；十片渔场共 **125 种鱼**（常见全天可见、少见分时段、稀有还要看天气）：

- **三种钓法**：**浮漂**（调 0.5–6 米钓棚，等漂尖持续被拖下再扬竿）、**路亚**（米诺/亮片/波爬/羽毛钩/铁板，**← / →** 调轮速，**J** 或上划抽竿，吃重再刺）、**沉底**（未挂饵时按 **P** 探底读水深与底质，换 15/45/90 克铅守底，看红白竿梢）。
- **遛鱼与图鉴**：鱼冲时松手让线并调泄力，回头时 **↑ / ↓** 抬竿落竿收余线，往礁缝钻就用 **A / D** 横向带出；近舷侧翻稳住后按 **N** 抄网或水中稳鱼量尺。首次钓获会解锁鱼谱彩色标本与记录。

## 素材许可

- 海图手写字使用马善政毛笔楷书的字形子集，依 SIL Open Font License 1.1 内嵌在离线 HTML 中。 [字体来源和许可证](https://github.com/googlefonts/mashanzheng)
- 岸岩与地被贴图使用 Poly Haven 的 CC0 摄影材质（[Marble Cliff 05](https://polyhaven.com/a/marble_cliff_05)、[Cliff Side](https://polyhaven.com/a/cliff_side)、[Coast Sand Rocks 02](https://polyhaven.com/a/coast_sand_rocks_02)，[许可说明](https://polyhaven.com/license)），已直接嵌入 HTML 以便离线使用。

## 本地检查与复现

游戏源码在 `src/`，图片和字体在 `assets/`。网页与可下载的单文件离线版都由这些源文件生成。目录分工和发布方法见[项目架构](docs/architecture.md)。

实机截图、录像和报告写入本地临时目录或 Git 忽略的 `output/`。验收后清理本次生成的文件，需长期参考的资料另存在仓库外。

本地验收使用 Node.js 20 或更新版本，以及已安装的 Google Chrome。

```sh
npm ci
npm run build            # 生成网页 dist/，并更新根目录的离线 HTML
npm run check            # 检查游戏和工具的 JavaScript 语法
npm test                 # 顺序运行全部冒烟与航线检查
npm test -- deck-cargo    # 按文件名筛选一项，多个关键词取并集
```

需要单独调用工具时，先设置 Playwright 的包路径，再运行对应命令。

```sh
export PLAYWRIGHT_PATH="$(node -p 'require.resolve("playwright-core")')"

# 场景与视觉图册
node tools/capture-scene-review.cjs
node tools/light-cycle-review.cjs --capture
node tools/ocean-atlas-check.cjs        # 加 --capture 重拍八海图册
node tools/ocean-circuit-check.cjs

# 操船与声效
node tools/sail-audio-smoke.cjs
node tools/helm-trial-smoke.cjs
node tools/directional-sailing-smoke.cjs
node tools/gust-handling-smoke.cjs
node tools/coastal-relief-smoke.cjs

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

### 性能基线（真实浏览器帧）

```sh
node tools/performance-baseline.cjs --self-test
node tools/performance-baseline.cjs --scenario=storm --seconds=30 --output=output/perf-storm.json
node tools/performance-baseline.cjs --scenario=all --seconds=30 --output=output/perf-all.json
```

默认使用实际 Chrome 前台帧循环（不使用 `?test`），记录帧间隔 p50/p95/p99、长帧比例、模拟时间推进、CPU 回调及渲染提交耗时、自动画质档位变化、浏览器已有的条件性整帧 GPU 查询结果，并附带 GPU/浏览器/构建哈希。`--headless` 可用于工具调试；软件渲染、视口模拟不代表真实移动硬件。GPU 无样本时报告不可用，不使用 CPU 提交耗时代替。长航可以使用 `--seconds=1800`；结果放 `output/`，不要提交实机报告。场景 `storm` 对应灯岬暴雨，其他场景见工具顶部。
