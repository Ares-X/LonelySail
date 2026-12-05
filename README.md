# 孤帆

打开 [lone_sail_v2.html](./lone_sail_v2.html) 即可在支持 WebGL 2 的浏览器中航行。按 **H** 打开航海手册，在「场景航线」中选择 01–20。每条航线都有预设的船、起点、时刻和观察角度，启航后可继续掌舵、换船与调整天气。

按 **G** 展开羊皮纸海图。青色风针指向来风，点选海域或地标便可划出朱墨航线。目标位于上风处时，可比较左、右舷受风的两种走法。收图后用 **A / D** 或触屏舵键把罗盘上的金色菱形对准船首刻线，根据风向和剩余距离换舷。也可以从[四片海的实机画面](./output/奇幻海域/index.html)直接启航，分别体验清晨、日落、深夜和午后的水色。

[羊皮纸海图](./output/海图/羊皮纸近海航行图.jpg) · [达贡碑礁换舷航线](./output/海图/达贡碑礁换舷航线.jpg) · [触屏海图](./output/海图/触屏海图.jpg)

按 **B** 打开船坞，选择「黑珍珠号」即可驾驶这艘三桅黑帆海盗船。**W / S** 升帆、收帆，**A / D** 掌舵，**C** 切换镜头，**U** 隐藏仪表。抵近沉没神殿时按 **V** 切换水面与水下视角。

黑珍珠号的三桅十二帆、举鸟艏像和三灯艉楼都由代码生成。船形参考了电影制作团队的[拍摄模型](https://www.jduncandesign.com/work/project-two-8wzh7)、[帆装记录](https://www.courtneyjohnandersen.com/past-projects/black-pearl)和[第一部的艉楼模型](https://propstore.com/product/pirates-of-the-caribbean-the-curse-of-the-black-pearl/black-pearl-light-up-model-stern/)。

[黑珍珠号实航](./output/船坞/黑珍珠号实航.jpg) · [材质前后对照](./output/船坞/黑珍珠号材质前后对照.jpg) · [三档收帆](./output/船坞/黑珍珠号收帆.jpg) · [艏艉雕饰近照](./output/船坞/黑珍珠号艏艉细节.jpg) · [同机位船型对照](./output/船坞/黑珍珠号船型前后对照.jpg) · [风暴转舵](./output/船坞/黑珍珠号风暴转舵.jpg)

[查看概念图](./output/场景天气-第一批/index.html) · [逐场对照实机](./output/实机对照-第一批/index.html) · [风浪与云雨的同机位对照](./output/风浪与云雨/index.html)

## 本地协作

多人同时改同一个游戏文件时，从当前集成提交为各项工作建立单独的 Git 工作树。在各自分支运行游戏、核对改动并提交，再在主工作树合并。用 `git log --graph --oneline --all` 可以查到各组的提交和合并关系。

## 重现实机对照

使用已安装的 Node.js、Playwright 和 Chrome。在包含游戏源码的提交上运行以下命令，结果写入 `output/实机对照-第一批/`。

```sh
node tools/capture-scene-review.cjs
```

如果 Playwright 安装在其他位置，可通过 `PLAYWRIGHT_PATH` 指定它的包路径。验收记录包含源码提交、游戏文件的 SHA-256、截图的视角和航行状态。
