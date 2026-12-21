# 风剪松岛接近录像 · #269

基线 434f11e03711f55bdbb341f5f026b86a0254740d，候选 421871b39966e913f9c3458e3756f1ad381f955b。左图和 before 为基线，右图和 after 为候选。

Chrome 桌面 WebGPU，1280×720，画质 2，单桅帆船，种子 6629，晴朗，正午 12:00、黄昏 17:48。沿松岛登陆水域指向岛心的线，按地形高度 0.16 m 处量到船的距离。船后 19 m、侧向 8 m、高 5.8 m，垂直视野 36°。每段 450 帧、30 秒，按距离对数等分推进。诊断版逐帧指定船位，保留实机海况与船姿演算，便于复拍，不代表实际航速。

- [正午改前](before-noon.mp4) · [改后](after-noon.mp4)
- [黄昏改前](before-dusk.mp4) · [改后](after-dusk.mp4)
- [全程取样](approach.jpg) · [原网格切换前后相邻帧](cut.jpg) · [50 m 林缘](landfall.jpg)

在对应游戏提交准备依赖和正式素材后，把 route.cjs 放到游戏仓库 output/ 下，分别运行 `node output/route.cjs before`、`node output/route.cjs after`，按 15 fps 编码各目录的四位编号 JPEG。只用于本地诊断。
