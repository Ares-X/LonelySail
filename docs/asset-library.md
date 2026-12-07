# 《孤帆》素材指南

[项目索引](../assets/catalog.json)记录已核实来源的第三方 3D 素材。游戏自有的船体、海浪和岛屿仍分别在船只、海况与地形模块维护。取材从具体用途出发，先确定最近观察距离、真实比例、动作和碰撞需求，再检查本地已有资源。

## 去哪里找

- 写实扫描模型、岩岸和木材优先查 Poly Haven，附带的材质贴图遵循其素材许可。[模型库](https://polyhaven.com/models) · [许可](https://polyhaven.com/license)
- 动物或轻量道具可查 Quaternius 与 Kenney。Tevy 和 Sketchfab 可补充船只、帐篷、单件道具等。使用前核对具体资产的作者、下载方式和授权条款。[Quaternius](https://quaternius.com/) · [Kenney](https://kenney.nl/assets) · [Tevy](https://tevy.dev/models) · [Sketchfab](https://sketchfab.com/)
- 对可修改、商用与再分发的授权保留出处。CC BY 依该资产条款署名；来源不清、仅限编辑用途、NC 或 ND 的模型跳过。

## 如何接入一个道具

1. 核对资产、纹理和动画的授权及贡献者。在索引里记录使用位置、来源和必要署名。下载和加工可在忽略提交的临时目录进行。
2. 检查尺寸、朝向、原点和网格，按真实镜头裁切贴图和几何。优先使用能由 Three 直接读取的自包含 GLB。保留材质意图、必要的交互节点与 UV。按实际瓶颈选择压缩和 LOD。
3. 将成品放在 `assets/<用途>/` 下。在相应场景模块使用字面量相对路径，构建器会改写成同源哈希 URL 或单文件内的数据。只在进入可见区域时读取；离开后释放实例持有的几何、材质、纹理及位图。
4. 在网页及断网离线版使用真实玩家镜头核对尺寸、日夜照明、天气和遮挡，并检查缺件、进出后的资源释放与绘制成本。把可复用的来源和成品指标写回索引。

## 风剪松岛火塘

Sebastian Platen 的 Stone Fire Pit 以近乎原始尺度放在营地火位。作者提供的扫描保留了不规则石块、烟灰和菌斑，单个不透明材质即可绘制。加工时仅将网格原点移到底部中心，把原 ARM 纹理的红通道也接入环境遮蔽，并缩小三张贴图、预计算 MikkTSpace 法线切线。原始 1K glTF 的网格与贴图总计 2,535,945 字节，本地 GLB 为 386,172 字节。固定站点只加载近景版本，航海远处使用现有岛岸。火焰、余烬和声音继续消费游戏自己的燃烧状态。[原始模型](https://polyhaven.com/a/stone_fire_pit) · [CC0](https://creativecommons.org/publicdomain/zero/1.0/) · [加载与释放](../src/render/scene/camp-assets.js)

同一机位对比 1K 原图和交付版，在模型覆盖的 35,847 个像素中，RGB 通道平均绝对差为 0.95 / 255。两版均为 3,887 个三角形、一个材质、一次绘制。网页与离线版在此机位逐像素一致。

营地需要可以走入、坐下避雨的低矮开敞天幕。Tevy 的 Dome Tent 是高 1.1 米的双人圆顶帐，另一项 Orange Tarp Street Tent 是高 2.7 米的钢管街头摊位。本场景沿用游戏内天幕的顶点和遮雨边界，木凳和帆布保持同一套可通行尺寸。[Dome Tent](https://tevy.dev/models/camping-tent) · [Orange Tarp Street Tent](https://tevy.dev/models/orange-tarp-street-tent)
