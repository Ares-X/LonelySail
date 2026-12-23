# 《孤帆》双岸规划与雨港美术样板

面向 [#833](https://github.com/Ares-X/LonelySail/issues/833) 和 [#831](https://github.com/Ares-X/LonelySail/issues/831) 的独立工具。依据 [港镇与上岸](../../docs/story-design.md#L115) 和 [序章](../../docs/story-design.md#L557) 分开规划两处岸线。默认美术样板保留 V6 的雨夜构图。**实际布局看“两岸规划”**，不能按样板把整个鱼市、十座坡屋和一座新灯塔堆到灯岬。

## 复建和查看

从游戏仓库根目录用 Node 24.2+、npm 和 curl 运行。仅运行规划数据测试需要 npm 依赖，无需下载素材。

```sh
npm ci
node --test tools/beacon-cape/shores.test.mjs
npm run assets:prepare
node tools/beacon-cape/media.mjs
node --test tools/beacon-cape/test.mjs
node tools/beacon-cape/build.mjs
```

直接打开 `output/beacon-cape/index.html`。首次准备复用仓库的 9 份正式素材，包含 3 张 Poly Haven 木材贴图。另将 14 个 World Kit 构件下载到被忽略的预览目录。下载和构建分别核验 SHA-256。哈希不符时先核对来源，清除对应的损坏缓存后重新准备。源码、构建和测试共用根依赖；单文件可离线复看，无参考原图、运行时外链或生产入口。工具测试独立于游戏 CI。

| 入口参数 | 检查内容 |
| --- | --- |
| `?plan=cape` | 拖动看岬角、坡度和折返平台，点标记切到定点机位 |
| `?plan=cape&site=pier&sky=night` | 序章最后一段的灯光关系。马灯亮、塔灯灭，点出口到小屋看窗火 |
| `?plan=home` | 对岸全图，检查货驳接桥、五处前排、两条上坡巷和墓园 |
| `?plan=home&site=inn` | 饭馆门前，点招牌查看相对坐标，沿出口去船匠铺 |

总图的琥珀线标出主通道。点建筑标记进入机位，底部出口双向切换，可随时回全图。在栈桥切换对岸落到另一端栈桥，仅方便评审。上方可切晨夜、全分辨率和 360 行最近邻（16:9 时为 640×360）。布局用简化的海面、灯光和地形，固定第一人称取景，无剧情或自由行走。美术规划视图不运行实时天气和人物动作，检查这两项请从游戏港务进入。

## 两岸交接

[port-shores.js](../../src/world/port-shores.js) 是游戏和规划共用的数据源，直接读取 [layout.js](../../src/world/layout.js) 的泊位和塔址。坐标为相对泊位的 [x, y, z] 米，+X 向西，+Z 向北，Y 为海拔。房屋原点是门面中心，+Z 为局部朝外方向。walks 记录净宽与折点。sites 保存眼点、目标、垂直视场、三维查看点与出口。地图和机位共用 [shore-model.js](src/shore-model.js) 建出的同一组构件。[shore-view.js](src/shore-view.js) 负责在屏幕投影查看按钮，不生成对白或日志。

| 地点 | 布局与动线 | 机位 |
| --- | --- | --- |
| 灯岬港 cape | 保留海图塔址和固定栈桥，桥面 1.76 米。船屋在桥边，约 100 米折返石阶经歇脚台上升 17.62 米，到守灯人小屋、油料间和塔下平台 | pier 栈桥 ↔ cottage 小屋门前 ↔ tower 塔下平台 |
| 起航港 home | 原货驳外接缓坡和约 50 米木桥。120 米岸墙后由东向西是鱼市棚、港务处、哈蒂饭馆、船具铺和船匠铺。另有 5 处沿街作坊与店面，16 栋民居沿弯阶从 4.6 米分布到 25 米。东西两巷通到东侧 26 米墓园 | pier 栈桥、office 港务处、inn 哈蒂饭馆、yard 船匠铺、lane 坡上巷口、cemetery 墓园 |

序章在灯岬接船，小屋门口是进入室内演出的交接点。雨夜高处引航灯、阿莫斯接船、姜汤、梦境、日志和清晨离港后的片头交由剧情切片。次晨由玩家驾驶前往起航港，船匠和饭馆是第一篇的去向。露丝住址和墓碑身份未在规划中指定。

### 游戏内查看

`npm run build` 后打开仓库根目录的 `lonelysail.html`。在起航港或灯岬港的泊位范围内打开「港务 → 上岸」。用下方地名移动，拖动或按左右方向键转头。按 Esc 或「回船」恢复航行视角。上岸沿用港务暂停，起航港的港务处、饭馆、船匠铺分别通往已有货运、市场和船坞面板。两港间仍需航行。

- [岸线](../../src/world/coastlines.js) 与海图共用岛址和房基地形。保留起航港浮驳、灯岬栈桥和原灯塔。近景按栋生成并合批，沿用游戏日夜、雾和降雨，远处用简化轮廓。
- [上岸机位](../../src/harbour/shore-visit.js) 只改变观察位置。室内、角色对白和 Ink 剧情留给 #742。上岸期间只有画面时钟在走，雨、雾和港民照常运动，航行模拟保持暂停。
- [游戏绘制通道](../../src/render/passes/shore.js) 在下雨时按板面高度重绘倒影，主画面用场景深度裁切灯雾，再绘制受灯光影响的雨丝。游戏与样板共用木板几何、码头接触阴影生成器、人物、衣饰和动作曲线。游戏着色器位于 [port-town](../../src/shaders/wgsl/port-town.frag.wgsl)、[port-mist](../../src/shaders/wgsl/port-mist.frag.wgsl) 和 [port-rain](../../src/shaders/wgsl/port-rain.vert.wgsl)。雨量与日夜由航行状态决定。两港共用正式清单中的 1K 漫反射、OpenGL 法线和粗糙度。木纹沿原始 UV 采样，划痕和露木在照明前计算。雨夜将游戏天光与[样板参数](../../src/render/scene/port/grade.js)按雨量和夜色混合。
- 上岸时，[辉光](../../src/shaders/wgsl/port-glow.frag.wgsl) 复用游戏的两张临时缓冲，[像素油画](../../src/shaders/wgsl/port-paint.frag.wgsl) 沿用样板模式 1 的 768 行网格、八点深度遮蔽、昼夜调色板和明暗描边。回船恢复航行合成。样板模式 0 和 2 留在工具中。
- 起航港铺面前有搬鱼工、买家、摊主与背包客。前三人共用六个关节变换，背包客保持原样板定姿。灯岬保留序章的空栈桥。对照建议在起航港选大雨、傍晚 18:30，查看箱子、手指和脚的位置，再到饭馆门口观察玻璃与柜台视差。
- 运行 `node tools/port-shores-smoke.cjs` 检查双向移动、回船、房基、台阶和航道，再用 `node tools/harbour-freight-smoke.cjs` 实航往返。独立样板的性能不能用于估算游戏开销。

## V6 美术样板操作

拖动环绕、右键平移、滚轮缩放。H 隐藏或显示控制栏，R 回到栈桥。“板面”看湿木反光，“部件”单看七组对象、切换港民与塔灯。用 `?sky=rain&route=mix&mode=1&still` 固定首帧并隐藏界面。sky 可选 day、mist、dusk、rain，route 可选 kit、code、mix，mode 为实时 3D、768 行像素油画、360 行 13 色对照（0、1、2）。用 `&empty` 隐藏人物，`&view=boards` 或 `&view=porter` 检查木板与人物。code 方案仍使用部分成品道具。

## 修改和复用

下表中 `port/` 指游戏与工具共用的 [src/render/scene/port/](../../src/render/scene/port/)，`src/` 指本工具目录下的源码。

| 文件 | 内容 |
| --- | --- |
| src/kit.js | 米制、Y 朝上。共享材质、几何工厂、确定性变化、材质合批和顶点范围登记 |
| port/houses.js | house 按铺面中心定位，局部 +Z 朝外。kind 取 shop、shed 或 home。width、depth、eaves、rise 控制外形，门窗布局随房型定制 |
| port/awning.js | #846 双层缝布的本地坐标改造，支持改变跨度与进深 |
| port/fittings.js、port/nets.js、src/dressing.js | 马灯、缆桩、岸吊、晾鱼架、货物、鱼网、帆布、小艇和街景 |
| port/crew.js、port/tailor.js | 港民装配、四肢和手部、衣褶、袖口、围裙及随身物 |
| port/portrait.js | 头部截面、眉眼鼻唇、帽饰、发束和头巾 |
| port/gesture.js | 合批时登记上身与头部顶点，按绝对时间更新承重、呼吸与交谈姿态 |
| src/timber.js、port/repairs.js | 弯曲外墙板、木件表面坐标、木纹和磨损着色、门铰与修补构件 |
| src/glazing.js | 窗格局部坐标、冷凝水、带视差的柜台和灯火 |
| src/mist.js | 基于场景深度的薄雾与灯光散射，供 finish.js 调用 |
| src/quayside.js | 东侧泊位、吊篮和檐口滴水位置 |
| port/harvest.js | 近景鱼箱和鲱鱼、绳笼玻璃网浮、标网浮子、黑尾鸥 |
| port/patina.js | 盐鱼棚、瓦面苔斑、石地草丛 |
| port/weathering.js | 起航港木料的新旧：每根料各自取银灰、褐、黑、残漆，各屋配比不同，远景用同一套颜色 |
| port/decay.js | 断口、翘板、补板、缺瓦、苔堆、破篷 |
| port/stores.js | 起航港码头杂物、灯柱、桶、驳岸石和铺内货架 |
| src/island.js | 岬角和湾口、坡面、崖石、海松、十处房基、顺坡主街和支路 |
| port/boards.js | 梁上拼缝、曲线板面、翘曲、崩边和沿木纹的局部坐标 |
| src/wet-deck.js | 木纹采样、缝隙与钉头、积水分布、灯光高光和局部雨圈 |
| port/contact.js | 组装后从低处几何生成码头接触阴影贴图 |
| src/cape.js | 临港双铺、灯塔、栈桥梁柱、活动船体和系缆 |
| src/weather.js、src/finish.js | 风雨、烟、灯光、水面、倒影以及像素后处理 |
| media-sources.json | 23 个输入文件的来源与 SHA-256 |

独立复用建筑时，先用 library 载入素材，再用 createKit 创建局部工具集。传给 house 的 at 是三元数组，yaw 以弧度表示。需要变动轮廓或拆分部件时在 batch 之前操作。静态几何按材质合并，合并后不再保留逐块梁板的独立网格。船、塔和灯光控制点单独保留。改动素材后需更新输入清单。

新增道具可直接调用，例如在静态合批之前调用 `fishBox(K, group, x, y, z, yaw)`。鱼箱以底部中心为原点，网浮函数 `glassFloat(K, group, x, y, z, radius)` 以球心为原点。晾布和系船缆绳通过 `K.onPack` 登记顶点范围。独立播放时先更新船的局部矩阵，再对每个 `K.animated` 回调传入秒数。场景中由 `atmosphere.advance(t)` 统一完成。灯光与反射池共用 11 个光源槽位，目前 11 处有能量。改动房屋位置时需同步调整 quayside.js 里的滴水线。栈桥周围的遮光与浪花使用平面范围近似，若移动栈桥，需同步调整 weather.js 中的 pier 和 quay。

## 游戏中的坡镇与阴影

[坡道数据](../../src/world/port-steps.js) 同时控制地表开槽和 [上街构件](../../src/render/scene/port/upper-street.js)。每巷 65 排楔形石板，含六段平台。两巷共用样板的扶栏、杆灯、晾布和海松。晾布上沿固定，下沿按风摆动。近景石阶下沿加深以封住 1.4 米岛网格之间的落差。调整台地时运行 `node tools/port-shores-smoke.cjs`，它在游戏高度图上检查房角、街口和每排石板的九个点。

[港镇阴影](../../src/render/passes/shore-shadows.js) 与样板共用 [光源范围和尺寸](../../src/render/scene/port/grade.js)。上岸时按观察点缓存 3072² 的主光深度，受设备最大边长限制。雨中首盏挂灯另用 6 × 512² 深度面。阴影采用静止姿态，换点或光向变化时重绘主光，回船释放。窗火和其余灯光只参与照明、雨雾和反射。起航港近景合批约 38.8 万三角形，灯岬约 4 万，移动端性能尚待测量。

## 岛坡与板面

岛内坐标 d 等于世界坐标 −Z。调整 plots 中的房屋中心、朝向与标高时，同步调整 walks 中同名门前小路的折点。lane(d) 提供主街中心、半宽与踏步高度。shore(x,d) 同时用于陆地网格、近岸碎石和浅水带。崖壁沿主法线所在方向投影。海面用 192×192 的岸线采样估计近岸浪带，小块离岸石没有单独模拟流体。

layDeck(K, parent, x, z, width, length, bend) 默认直铺，主桥开启 bend。主跨按 4.67 米桥宽设定三处可用的内部拼接梁位。修改主跨时，联动调整 boards.js 的接缝位置、cape.js 的梁位和 weather.js 的水下遮光范围。单板的 board 属性依次保存距板端米数、横向归一化位置、板长与随机值。板面着色由 weather.js 调用 wet-deck.js 的 weatherDeck 装配。独立使用 layDeck 可得到实体曲板，若需要原样的潮湿效果还需装入天气材质与反射通道。

阴影图在重建和切换光照时刷新。潮湿天气为引路灯启用一张局部立方体阴影图。货物接触阴影在重建时从合批几何生成，作用范围覆盖主码头。木板反射使用水平方向的平面镜纹理，按表面法线、起伏和雨点扰动。水洼深浅是着色近似，未计算雨水流动。

V6 将贴图中的木纹与控制反光的湿痕分开。按每个像素覆盖的板面大小衰减高频纤维和窄裂纹，保留木材原有的基色、法线和粗糙度。积水由板高、缓慢变化的湿痕与木材明暗共同控制。反射纹理生成多级缩略图，较干处取更模糊的层级。雨点只在雨夜的湿区局部扩散，整块板面不会随时间重新生成噪声。

主画面在色阶量化前对几何边缘做多重采样。根据半浮点颜色和深度缓存共同支持的采样数选择 4×、2× 或关闭。倒影和泛光不使用多重采样。显存有限时可在网址后添加 ?aa=0，已有查询参数时追加 &aa=0。木纹过滤和湿面效果仍生效。

## 近景材质与雨雾

dressedBox 在合批前为每个木件写入 cut 属性，保存该面局部坐标和半长、半宽。墙板专用的 siding 参数开启分段与弓弯。木纹开裂沿长轴，盐渍、湿痕按世界高度和朝向分布。非方形的木件保留原有纹理，cut 默认为零。外墙上的拼补板、门扣、包铁和支架由 repairs 组装。

鱼铺玻璃上的 opening 属性保存整扇窗的归一化坐标与物理宽高。瓶罐、灯和店员剪影采用着色器分层视差，只供隔窗观看。雨丝根据与灯芯的距离染色。mist.js 用深度缓冲限制暖光散射范围，在相机和可见表面之间采样四段雾。属于实时近似，未模拟完整的多次散射。

## 美术样板人物

默认栈桥机位按用户提供的雨夜图调整了灯塔、双铺、岸吊和船的投影位置。港民可在完整场景的“部件”面板里关闭。搬鱼工随呼吸轻微转肩、低头，鱼箱与两只手共用上身变换。铺前两人交替侧头、点头，肩膀跟随视线。远处背包客仍为定姿。没有步行循环和游戏角色交互。港民只在完整场景构建，单件视图不会带出这些人物。独立复用时在静态合批前调用 `harbourCrew(K, root)`。合批后每帧给动作回调传入秒数，更新位置与法线。三个栈桥足下遮光点来自几何锚点，阶上的背包客不参与栈桥遮光。

## 范围与来源

独立构建，使用预览专用水面、天气、灯塔和镜头。没有复原 R28 的受控材质与宿主。规划读取正式海图锚点。该独立预览不运行游戏地形、剧情、碰撞、导航、存档或远近 LOD。背面与遮挡区按风格补建，坡屋和远船仍为背景构件。

- 项目源码改编自 [LonelySail #846](https://github.com/Ares-X/LonelySail/pull/846) 的 ae41e174。昼夜色阶沿用本机上岸原型 56cdada6。未携带历史诊断材质。
- [World Kit](https://github.com/iamnbutler/world-kit/blob/faab4cb65c8bc8b1ec8bf433990687529bd4990f/LICENSE-ASSETS) 的 export 目录模型为 CC0，仅使用导出物。
- [Weathered Brown Planks](https://polyhaven.com/a/weathered_brown_planks) 来自 Poly Haven，CC0。使用 1K 基色、法线、粗糙度。
- 《孤帆》现有资产来自 [素材仓 #15](https://github.com/Ares-X/LonelySail-Assets/pull/15) 的 c97accd1 锁定清单，保留项目来源。木箱来自 James Ray Cock / Poly Haven，桶、提桶和盘绳来自 Tevy，按原始索引为 CC0。海岸材质沿用项目资产。
- Three.js 及其附属模块使用 MIT，见 THREE-LICENSE.txt。esbuild 仅用于构建。
