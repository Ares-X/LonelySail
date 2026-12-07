# 孤帆 · 开发与素材许可

[返回游戏介绍](../README.md)

## 素材许可

- 海图手写字使用马善政毛笔楷书的字形子集，依 SIL Open Font License 1.1 内嵌在离线 HTML 中。 [字体来源和许可证](https://github.com/googlefonts/mashanzheng)
- 岸岩与地被贴图使用 Poly Haven 的 CC0 摄影材质（[Marble Cliff 05](https://polyhaven.com/a/marble_cliff_05)、[Cliff Side](https://polyhaven.com/a/cliff_side)、[Coast Sand Rocks 02](https://polyhaven.com/a/coast_sand_rocks_02)，[许可说明](https://polyhaven.com/license)），已直接嵌入 HTML 以便离线使用。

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

### 局部破浪原型

在离线版或本地预览打开 `?scene=squall-passage&breakers`，从天气菜单选择「风暴」，在水面上方低机位观察前方的浪脊。原型使用既有风浪的相位，按世界位置生成逐段翻落的浪唇、飞滴和局部白水。每帧最多绘制 12 片浪唇及 384 个额外飞滴。靠船、浅滩及低画质时淡出或停用。船的浮力继续从原波面取样。

`npm test -- breaker-lips` 会核对两种渲染格式、转镜与浮动原点下的事件稳定性、绘制上限，以及低画质和晴海的停用行为。真机验收完成前请使用入口参数启用。
