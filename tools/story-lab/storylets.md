# Storylet Studio 对照实验

`storylets.storylets` 是原生 Storyletter 项目。序章和非线性测试各有一份原生项目，便于单独测量序章。世界事件盒子在 `complex.storylets`。序章按渡海、舱内、清晨分牌组。卡片通过播放历史开放，每张只播放一次。玩家应答是原生 outcome，由它写入 `@story.reply` 并开启对应卡片，两路在 `window` 汇合。游戏通过卡片的 Game ID 查找翻译后的台词和动作。如需复用一条表现，用卡片字段 `beat` 指定表现 ID。

世界事件卡通过原生条件和优先级返回当前可用动作。身份推断在牌组中写成五项证据任两项成立的布尔表达式，其中约拿的口供须同时有信件。每次查询从游戏读入当下世界状态，所以同一事件的前一个动作落地后，下一个动作会重新比对条件。探查只返回可用卡片，游戏负责将调查和信件结果落到账本。CLI 会将属性名编译成小写，适配层按这一约定映射游戏字段。

JS 适配层用官方运行时的 `deal`、`outcomes`、`play` 驱动序章，用 `peek` 查询世界事件。序章时序、动作、文本和账号存档沿用游戏的公共驱动。对照实验按已记录选择重走序章的 `next()`，无须保存 Storylet Engine 内部状态。

## 编译和验证

使用 npm 发布的 CLI 1.1.3 与游戏锁定的 `@storylet-studio/runtime` 1.1.1。在仓库根目录运行下列命令。可在桌面编辑器 Storyletter 中打开 `tools/story-lab/storylets.storylets`，编辑牌组、卡片、条件和 outcomes，再从 CLI 导出同一个项目。生成物 `storylets-bundle.json` 跟随源码提交，游戏测试通过 JSON 导入它。

```sh
npx --yes --package @storylet-studio/cli@1.1.3 storyletengine format tools/story-lab/storylets.storylets --check
npx --yes --package @storylet-studio/cli@1.1.3 storyletengine export tools/story-lab/storylets.storylets
npx --yes --package @storylet-studio/cli@1.1.3 storyletengine validate tools/story-lab/storylets.storylets
npx --yes --package @storylet-studio/cli@1.1.3 storyletengine coverage tools/story-lab/storylets.storylets --runs 20 --max-turns 50 --seed 322
npx --yes --package @storylet-studio/cli@1.1.3 storyletengine export tools/story-lab/complex.storylets
npx --yes --package @storylet-studio/cli@1.1.3 storyletengine validate tools/story-lab/complex.storylets
npm run story:test
```

实测 CLI 格式化、导出和校验。原生覆盖工具在 20 轮中发出 42/42 张序章卡，两种 outcome 全部出现。无 outcome 的 41 张卡仅统计发出。20 轮都走满 50 步上限，不能用这个统计判断是否完成序章。原先合在一起跑时，依赖外部世界的 16 张卡均未出现。现用 `complex.test.js` 注入世界状态独立测试。未启动桌面编辑器。

[原生分片格式](https://storylets.dev/format/shards/) · [CLI 文档](https://storylets.dev/cli/) · [Storyletter 文档](https://storylets.dev/storyletter/overview/) · [JavaScript 运行时 API](https://storylets.dev/play/javascript/)

## 改写成本

两项分别从基线复制项目，重新格式化、导出、校验和运行。行数由格式化后的 diff 计算。

| 独立改动 | 手写改动 | 生成物 | 运行验证 |
| --- | --- | --- | --- |
| 加第三选项 `listen` | `cabin.storyletdeck` 中为 `answer` 加 outcome，写入既有 `memory` 路由。+9 行 | +15 / −1 行 | 第三个选项可用，进入 `nothing` 并继续到结尾。原两个选项均重走通过。 |
| 只在 `follow` 后插一条表现 | 同一牌组加 `light-follow-up`，要求已播放 `light`，字段 `beat` 复用 `light`。修改 `window` 的开放条件指向新卡片。+12 / −1 行 | +33 / −3 行 | `follow` 得到 `light → light → window`，`memory` 得到 `nothing → window`。两路都到结尾。 |

两项实验均保留原有台词、适配层和游戏接口。新增选项验证的是 ID 与路由，游戏中的多语选项文案仍由游戏提供。

## 来源和维护

Storylet Studio 的源码、Storyletter、CLI 与官方 JS 运行时由上游在同一仓库维护，采用 MIT 许可。项目使用本次实验编写的原生分片。升级时复验分片校验、bundle 重新导出、序章分支、世界条件及存档重读。上游发布分别跟踪编辑器、CLI 与运行时，各组件版本可以不同。

[上游源码](https://github.com/storylet-studio/storylets) · [发布记录](https://github.com/storylet-studio/storylets/releases) · [MIT 许可](https://github.com/storylet-studio/storylets/blob/main/LICENSE) · [第三方许可说明](https://storylets.dev/licensing/)
