---
name: lonelysail-actor
description: 《孤帆》LonelySail 的像素写实人物建模、表情、转身和剧情演出。复用本地阿莫斯小屋样片，按原型校准或修改动作并离线验收。
---

# 人物表演

全 NPC 制作从 [分支清单](../README.md) 选人。模板只含阿莫斯。先按角色重标，再复用动作与测试。Git 版首次 build、verify 或 movie 用 FFmpeg（含 libmp3lame）和随附合成脚本生成环境声与拟音。修改合成脚本后在新目录重建。

先找当前项目里维护的角色源文件，核对适用的剧情和原型。首次试验可用内置的阿莫斯样片。以下路径相对技能目录，DIR 是可信的源码工作目录。已有游戏依赖可设 GAME_ROOT 指向有 node_modules 的游戏目录。需 Node、esbuild，渲染另需 playwright-core 和 Chrome。

```sh
node scripts/actor.cjs init DIR       # 仅新目录
node scripts/actor.cjs build DIR      # 无浏览器，测试并构建离线页
node scripts/actor.cjs sheet DIR      # 需要 Chrome，生成两张小图
node scripts/actor.cjs verify DIR     # 需要 Chrome，交互验收及构建
```

- 例如将峰值第 28 帧的眨眼提前两帧，运行 `node scripts/actor.cjs blink DIR 28 -2`，命令同步移动起点、峰值和结束，拒绝重叠。
- 只改表演时先看 hut/marks.json 和 director.js。平静、躲闪、疲惫用 film/expression.js 的 express(pose, name, amount)，名称为 calm、avert、tired。改脸型、原型、新角色或接入游戏时读 [建模](references/model.md)。复用已编译模型。不要把顶点数据、HTML、帧序列或整本剧情送入上下文。
- 03 模板已含编译好的四视角模型。优先看 qa/four.png，再按需看 qa/heads.png 和 qa/scene.png。只放大有问题的角度。查同一个人的眉眼、鼻颏、耳后发根与胡须，查视线先行、肩肘跟随、手物接触和停顿时的环境。按镜头决定动作，遵循当前 Ink。
- 造型改动后用 `compare DIR 旧版源码目录` 生成同步转头页。仅处理新原画和遮挡时需要 [分割与保真测试](references/masks.md)，日常动作无需运行模型。
- 小屋提灯试演以第 14 秒为零点，24 fps，第 96–144 帧人物停住，雨、蒸汽和灯火继续。保留环境与拟音，暂不配音。使用代码驱动的网格及动作轨道，避免逐帧生图、贴图拼接和付费导出。
- 只需逻辑检查用 check。需要视频用 movie 代替 verify，另需 FFmpeg。build 产出游戏模块 Amos.mjs、半身立绘和小屋离线页。交接给出源码目录、改动、两张小图和残留问题。样片验收与游戏入口验收分开报告。
