# 孤帆 · 开发与素材许可

[返回游戏介绍](../README.md)

## 素材许可

- 海图手写字使用马善政毛笔楷书的字形子集，依 SIL Open Font License 1.1 内嵌在离线 HTML 中。 [字体来源和许可证](https://github.com/googlefonts/mashanzheng)
- 岸岩与地被贴图使用 Poly Haven 的 CC0 摄影材质（[Marble Cliff 05](https://polyhaven.com/a/marble_cliff_05)、[Cliff Side](https://polyhaven.com/a/cliff_side)、[Coast Sand Rocks 02](https://polyhaven.com/a/coast_sand_rocks_02)，[许可说明](https://polyhaven.com/license)），已直接嵌入 HTML 以便离线使用。
- 船身、帆布、拍舷、雨、阵风和远雷使用 ElevenLabs Sound Effects 生成的采样，经过剪辑后作为游戏音效使用。 [素材来源](https://elevenlabs.io/) · [使用条款](https://elevenlabs.io/creative-terms)

## 本地检查与复现

游戏源码在 `src/`，图片和字体在 `assets/`。网页与可下载的单文件离线版都由这些源文件生成。目录分工和发布方法见[项目架构](architecture.md)。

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

### 近岸涌浪原型

为离线版或本地预览追加 `?scene=06&shore-waves` 可在月门岩试航，`scene=07` 对应三针礁。靠近两处已有测深地形时，第一组长涌浪按水深缩短波长，并限制越过浅礁后的振幅。海面与船体水位使用同一张传播图。试验保留其余波组及原水平水粒子映射。支持的两处礁岛采用沿原来浪向的独立直线积分，全场绕射和真机性能仍待验证。

`npm test -- shore-propagation` 检查频率与水深对应的波数、沿射线的振幅上限、实际海面顶点与 CPU 水高以及浮动原点。
