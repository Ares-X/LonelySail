# 灯岬港 Stage 0：可编辑鱼铺棚源码交接

Refs [#833](https://github.com/Ares-X/LonelySail/issues/833)。这是一份供后续 Codex 验收的诊断工具草稿，不是港镇发布。只交付左鱼铺一组原生 Three.js 可编辑布棚、木榫与原布材质归属，不接游戏、网页、离线正式入口、观战、存档、地图或碰撞。不带图片、GLB、贴图或历史可执行产物。与 [#813](https://github.com/Ares-X/LonelySail/pull/813) 原松岛/Cape 门与镜头样板分开；那边的显式机位、原位回退和门的验收方法可借用，不能用旧入口代替 #833。

## 从当前 GitHub checkout 可直接验证

    npm ci
    node --test tools/cape-stage0-handoff/shelter.test.mjs

用仓库锁定 Three.js 0.187.0、Node 24。测试用代码构造旧梁、三座支点、占位画布和完全合成的材质描述，不需要贴图、浏览器或 GPU。实际构建关闭/高/低三态，检查关旗不读场景、只退休六个旧对象、高档 5,240 个三角、低档确实保留原布高低边和 27 个接触采点、零图集越界并且新布只有一个 PBR owner；已测试的三类错误（owner、chart、档位）均在修改宿主前拒绝；不保证任意无效宿主能事务回滚。合成测试与原港画面验收分开。此测试不是现有 check:steps 的自动项，请明确运行上面的 Node 命令。

## 下游怎么接

| 源码 | 责任 |
| --- | --- |
| cape-r81-r79-exact-shelter.js | 原左棚两片缝布、薄边、三组定位与原梁。坐标为诊断局部米制，Y 向上。 |
| cape-r81-r80-exact-joinery.js | 原料榫木与两个承载方向。木件调用外部宿主已授权的 createKit，不复制它的实现。 |
| cape-r81-shelter-owner.js | 挂载函数。保原布图和原材料所有权，只按对象身份退六件，只把新木进原标准批次；布由原 PBR 通路独占。 |
| cape-r82-select-natural-shelter-detail.js | 同形量级的高/低静态网格；低档保原裙边、接触及闭合，不是动态 LOD。 |
| cape-shelter-invariant.js | 局部形状/所有者检查，不依赖游戏状态。 |

有现有原 Stage 0 宿主时，挂载放在原鱼棚 PBR chart/owner 已解出、调用原生 packSector 之前：

    mountRebatedOriginalFishShop(root, board, canvasMaterial, selected, detail, {
      role,
      chart,
      createKit,
    });

- OFF：selected=false，什么也不读，保持现有宿主；历史 URL 省掉 left-shop-structure 或显式设为 off，再重载。
- HIGH：detail 为 high；原套查验 URL 设 left-shop-structure=rebated-r80。
- LOW：detail 为 low-physical-curvature；历史 URL 设 left-shop-structure=rebated-r80-low。
- ON 只接受指定原左铺与原 chart 归属。宿主须先提供 board.groups、board.rest（Map）、board.proof（含 originalArea、conservedArea、supportTriangles 三个可写对象）。例如缺 board.proof 可能在旧物件已有变更后报错；重建该诊断场景，不假定自动回滚。接入前的通用字段预检留给 Codex，不把原对象下标当跨镇 ID。现有已测 URL 保持 left-shop-awning=v3-closed-cloth。木棚模块不取灯、天气、海面和窗，也不写地理；未来若跨镇，需要下游先提供本地米制支撑适配。
- 来源为本项目任务期间编写的原始诊断源（R79/R80/R81/R82，R87 提取、无第三方代码或素材副本）；合成夹具在本草稿新写。底景用到的 World Kit 不随本稿分发；其上游 [MIT 代码](https://github.com/iamnbutler/world-kit/blob/faab4cb65c8bc8b1ec8bf433990687529bd4990f/LICENSE) 与 [限定目录资产许可](https://github.com/iamnbutler/world-kit/blob/faab4cb65c8bc8b1ec8bf433990687529bd4990f/LICENSE-ASSETS) 不代替项目原图材质的授权。

## 正式素材与受控原生复跑

纯 GitHub checkout **不含原 Stage 0 宿主**，不要运行正式 build 后冒称复现 R28。由已获访问权限的项目维护者在独立临时树提供原 authored scene、相机天气配方、历史 Stage 0 工具与原模型 adapter（含 createKit），按原锁取得素材；不要从参考图片反建、不用相似 JPG 假装过门。本稿不给私有下载路径、发布权限或访问凭据。

| 输入 | 应核对的定位与 SHA-256 |
| --- | --- |
| 历史正式引擎 | [391b7bdd98c12c338121c7dadb19c0f273a2d89e](https://github.com/Ares-X/LonelySail/commit/391b7bdd98c12c338121c7dadb19c0f273a2d89e)，树 bd6e3764bce6dd2f9ebf9da8b2479eae7302b53d；锁文件 SHA-256 14a9127867ca770a510be2603320789ad03bc2658c367a13999c9fef729eb420。原 343 个引擎源文件不改。 |
| 47 件历史游戏输入 | 按 [已固定的独立资产仓 release 清单](https://github.com/Ares-X/LonelySail-Assets/blob/d0767f35a59ac0396372cd3c90f3ea9c047a6db5/releases/6357f47e75f145b07c1f1b962c9300bf728686be264c369c352d7668e2290505.json) 和历史 checkout 的 npm run assets:prepare 核逐件哈希。清单定位 6357f47e75f145b07c1f1b962c9300bf728686be264c369c352d7668e2290505。这里只引用，不再分发。 |
| 27 件另行受控的诊断图 | 原木9、矿物6、榫木3、左木湿膜2、上坡瓦3、檐左薄湿 MR 1、鱼铺布3；不在正式清单。需要维护者授权的历史资产与逐图 SHA 清单。布三件是原烘焙数据：512×256 色 05c0ec3c3cbd7dcaf8a8ff34ddd9ccb9d162da00ec8baca3157b6ed2dc9aa88c、法线 26f39474523bab2fdf123e7932ec85f9b16256ef4214f88e8d52919cb892ff7d、MR 1b67ee269a6c09202def5b9bf20439249290bc2d5688a30ed5a191f650f5b974。这里只把内容哈希作为防替换约束，不附原文件或源码。 |
| 原生离线验收身份 | 仅当现有授权原套复建：R28 21,494,394 B / 192fed9ca2be891c33172e84e0c562a7a7e8ea1c16c08e6bc02098a96c299d4d；R81 高档 ec5e0eab10258bb62f8f27da7947faa2763871b0f05d3fb3dbedd9a6bd4fb688；原 R83 三态包 7e48a65d1b8b287b99ca5127c5720edecb9466ecaccd0b6c519210508363d686。不同 SHA 不沿用本验收。 |

复跑只用维护者既有 #833 隔离宿主。以原参考机位、1536×864、雨、时刻 18.10、同两灯、同种子、旧组件和同一真实后端开始；关旗先对同设备历史 R28 逐 RGBA，失败即停止。用项目现有 GPU 互斥工具（参见仓库开发文档），所有产物写临时目录；同参独立复跑 HIGH 与 LOW，记录 owner/提交三角/颜色，再撤旗重载。对比双灯芯、塔/天、上窗/右窗、桥面和右水；下窗近遮挡允许提前声明，不裁剪掩盖。若缺受控 chart、宿主、配方或验证资源，只报告缺口，不从正式游戏进诊断。

| 证据已有 | 仍待做 |
| --- | --- |
| 历史 R81 高档同原机位原生：OFF 全 1,327,104 像素同 R28，HIGH 29,258 像素变，换六件；邻下窗 192 变。所核双灯芯、塔/远天、上窗/右窗、右水和桥的保护区无变化。 | 本稿未重跑此原生验收；LOW 与 R87 提取只做原宿主 CPU 预上载等价，原 R83 高 5,240 / 低 3,564 三角，未在真机验证低档。镜/影目标、互动、跨天气和性能没有本次证据。 |
| 单独 R100：原木桥接第一阶的固定脚底几何与三机位 CPU 对照；没有进入本草稿。 | 不算新通路可走。R39 暖湿反射仍未过原生保护域，也不是本稿的画面承诺。 |
