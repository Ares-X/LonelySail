# 孤帆 · 全 NPC 像素写实人物制作

Dots 从 `dots/npc-art` 获取制作源文件。目标是全体 NPC 的独立造型、可编辑模型、动态半身、全身表演及生活拟音。[逐人清单](CAST.md)列出首轮工作，按[剧情设计](../../docs/story-design.md)、[Ink](../../content/story/) 和[现有港口交互](../../src/harbour/)继续补齐。阿莫斯 03 是制作基线，尚未达到美术与性能终验。

## 先看图

[人物标准图](references/322/01-character-standard.png) · [道具](references/322/02-prop-standard.png) · [沿岸生活](references/322/03-coastal-life-standard.png) · [诡异海域](references/322/04-uncanny-seas-standard.png)来自 [#322 原始提交](https://github.com/Ares-X/LonelySail/tree/23fffba83c704dac47407513b918b5b46bb89d07)。旧名按清单映射。另有作者提供的 [#549 五张演出概念图及说明](references/549/)，其中 [04 小屋](references/549/04-amos-hut-closeup.png)优先决定阿莫斯的脸。图中的错误塔灯和临时台词不进游戏。

![六人原型](references/322/01-character-standard.png)

[阿莫斯四向标定稿](references/Turnaround.png)是本次生成的辅助输入。下图由代码渲染。另看[转角与表情](review/amos/heads.png)、[半身](review/amos/portraits.jpg)、[场景](review/amos/scene.png)、[旧版对照](review/amos/Comparison.png)和[历史实验记录](review/amos/report.md)。参考图用于离线建模，运行时无需加载。其他人物由 Dots 先画各自的原型，再制作和验证。

![阿莫斯 03 实际运行时四向](review/amos/Four.png)

## 从仓库根目录复跑

使用项目 Node 环境及锁定依赖（缺依赖时运行 `npm ci`），安装可执行的 FFmpeg（含 libmp3lame）和 Google Chrome。无需安装全局技能、账户、外部权重或独立素材服务。以下命令在临时目录工作，不覆盖模板。

```sh
set -e
base=art/npc
actor="$base/lonelysail-actor/scripts/actor.cjs"
out="$(mktemp -d)/amos"
node "$actor" init "$out"
node "$actor" fit "$out" "$base/references/549/04-amos-hut-closeup.png" "$base/references/Turnaround.png"
cmp "$out/film/head-geometry.json" "$base/lonelysail-actor/assets/amos/film/head-geometry.json"
node "$actor" verify "$out"
echo "$out"
```

首次构建会从原创脚本合成环境声与拟音。日常只改动作可跳过 fit 和 cmp。没有浏览器时先用 build，记录未验收项。打开输出目录下 Amos-Portraits.html 和 Amos-Lamplight.html，空格播放、方向键逐帧检查小屋。输出还有可导入模块 Amos.mjs 和 qa 下的 four.png、heads.png、scene.png。视频可用 movie 在本地生成。历史报告中 02 的对照工具需另备旧源，日常不依赖它。

## 新人物的工作方式

1. 从 [CAST.md](CAST.md) 选一个角色，检查 [#322](https://github.com/Ares-X/LonelySail/issues/322)、[#549 最新时序](https://github.com/Ares-X/LonelySail/issues/549#issuecomment-7666935792)和原剧本。每人用稳定 ID，保存出处、原型、同一人四向稿和授权来源。没有定稿的用候选标记并继续制作，避免编造对白或身份。
2. 阅读[最短操作说明](lonelysail-actor/SKILL.md)和[建模方法](lonelysail-actor/references/model.md)。按人重标轮廓、截面、双眼、耳鼻颏、表情权重和遮挡，保留可编辑源与编译模型。使用共享渲染器和动作轨道，按人分离参数、骨架比例、发型、衣服、手势、道具、声音与测试。现有工具的 init 只会复制阿莫斯，不能直接改名批产。新角色先抽出共用接口，保住阿莫斯回归结果。
3. 改动作先看 marks、director 和表情代码。每次只读该角色小图和失败角度，避免把大网格、内嵌页面和帧序列塞入上下文。仅需遮挡诊断时参考[可选分割](lonelysail-actor/references/masks.md)。运行时不用拼贴图、逐帧换图或付费导出。
4. 给每人留一条从原型到模型、预览、验收的命令。按剧情时钟控制表情、走位、接触、光影和环境声。对照原图与中间角度，审看连续动作。交带说明的源、模型、检查图和实测，按角色分组交付。原画与制作输入留在制作分支，避免随游戏首屏打包。

本分支仅提供制作基线。小屋样片覆盖 14–24 秒，实际镜头约转至 73°，模型检查可向右到 180°。左右全程、完整小屋、游戏入口、真机和性能仍需验收。#742 及正式素材接入流程保持不变。
