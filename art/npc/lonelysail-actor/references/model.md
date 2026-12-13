# 离线建模

- 已有演员的发束和耳廓改 film/locks.js，眨眼、权重和灯光改 film/sculpt.js。这些改动直接跑 sheet。转角使用头部局部坐标，动作从 director.js 取，试验页和游戏共用同一渲染器。
- 改造型时复制到新目录。anchors.json 给原图裁框、双瞳坐标。skull.json 的 outline 用裁框坐标，rows 记录眼轴空间的高度、左右界和前后深度，depth 是局部中心、双半径及隆起量。先核对参考文件和裁框。阿莫斯 03 运行 `node scripts/actor.cjs fit DIR 原图04.png Turnaround.png` 重建 film/head-geometry.json，然后跑 sheet。原型 04 为 1672×941。两张输入的 SHA-256 均须与标定匹配。没有原图时保留预编译模型，直接 build。
- 造型稿用同一人物的正面、右前斜侧、右侧、后脑四视角，正交视线、等高、同光、哑光纯色背景。views.json 的 views 每行定义投影原点和横纵缩放，profiles 每行依次为眼轴相对高度、半宽、鼻尖一侧最远深度和后部深度。换输入要根据新稿重新测量并更新摘要。生成角度仅供校准，尤其斜侧可能偏离 45°。优先保留 04 的正脸。后侧用新稿采集顶点颜色，靠深度缓冲解决遮挡，颈圈独立。运行时不加载原图。
- 先查 0°、45°、90°、180°，再查 25°、60°、73°、115° 和 145°。注意双耳重影、穿插、后颈与袖领，不能只看原位像素差。模块 renderHead(canvas, degrees, {mood, blink, pitch, roll, clay}) 支持正面至向右转 180°，pitch 和 roll 使用弧度。对比页中 02 超出 74° 的结果只作边界演示。
- 新人物需重标轮廓、截面、眼嘴权重，替换发型、衣服、道具和该镜头的测试条件。样片不自动生成陌生角色。用小图定位失败角度，再修模型或动作。
- 阿莫斯专用的原型对照可运行 node scripts/actor.cjs study DIR 原图.png 上一版1920x1080截图.jpg。仅诊断页含原图。颜色误差只用于同角度回归，不能推断身份或侧面质量。
- 构建后从 Amos.mjs 导入 lamplight、drawPortrait、portraitActor、openHut。传入 16:9 画布给 lamplight(canvas)，返回的函数接收镜头秒数 0–10，外部以 hut.mp3 或剧情时钟驱动，跳过时停止音频。drawPortrait(canvas, 'avert', t) 直接按秒绘制透明半身像，建议 384×512。portraitActor(canvas, 'tired', false) 自动播放并返回释放函数，减少动态时第三个参数传 true。openHut(canvas, {reduced, sound}) 返回 act(name) 和 close()，沿用 film/score.js 中的小屋动作。提灯镜头单独使用 lamplight。
- build 输出 Amos.mjs、Amos-Portraits.html、Amos-Lamplight.html。movie 另输出 Lamplight.mp4。使用本地 Chrome，手动预览时用空格播放和方向键逐帧。
