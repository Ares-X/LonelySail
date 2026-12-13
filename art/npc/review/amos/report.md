# 阿莫斯 03 · 四视角与 #800 实测

[研究背景](https://github.com/Ares-X/LonelySail/issues/800)　[演出接口](https://github.com/Ares-X/LonelySail/issues/549)　[序章接入条件](https://github.com/Ares-X/LonelySail/issues/742)

## 结论

采用 04 号原型锁定认人特写，以同一张四视角生成稿标定头宽、侧面轮廓、耳位和后脑。用现有动作轨道控制一套网格。程序在离线阶段将参考色写入顶点，运行时根据朝向调整部分顶点颜色、按深度遮挡，后颈和围巾另有几何结构。没有将四张图放进游戏按帧播放。色彩和光照部分来自原图，保留了手工测量。生成稿的角度和细节是推断，尤其斜侧角度近似。

- 打开 Amos-Compare.html 拖动到 45° 和 73°，观察耳后发根、下巴至颈部的连接、眼神和轮廓。超过 74° 的左侧旧版仅供越界观察。右侧可转至 180°，从正面向右旋转。角度是相对建模基准的旋转。双侧不对称的左转全程未经标定。
- Turnaround.png 是造型参考。Four.png 是运行时画出的四个角度。Amos-Study.html 左侧可切换更早的代码绘制基线，与 02 对 03 的对照页不同。
- Lamplight.mp4 和 Amos-Lamplight.html 是同一段小屋演出，10 秒，1920×1080，24 fps，含环境声和拟音。剧情中最多转到约 73°，180° 用于模型检查。未扩写剧情，未提交到游戏主工程。
- 旧版在侧面有长直发束和突兀耳廓，新版转侧时颧骨、鬓发及后脑更连贯。73° 附近眼窝和鬓发仍出现轻微色彩漂移，过肩角度可见围巾横向拉伸。原型正面没有因侧面校准而变得更精确。

## 实测表

同一台 Mac，离线 Chrome 158.0.8127.108，禁用 GPU。A 为已交付的 02，B 为 03。单位毫秒，p50 / p95 为中位数和 95 分位。表内是 JS 绘制调用和 CPU 环境的观察值，连续批量采样时浏览器可能把多个画面的工作集中到同一帧。无网络加载和屏幕合成计时。

|项目|02|03|
|---|---:|---:|
|认人角度脸部 RGB 平均绝对误差，0–255|6.069|6.179|
|独立头部，0–73° 范围，84 个采样|29.3 / 34.4|9.0 / 11.7|
|完整小屋 640×360，120 个采样|58.8 / 160.9|30.6 / 194.4|
|完整小屋 960×540，120 个采样|51.7 / 222.5|21.1 / 207.5|
|960×540 模块导入到首帧读回，5 次新页面中位数|237.0|278.2|
|Amos.mjs 字节|520,483|799,812|
|gzip 字节|316,982|435,644|
|Brotli 质量 5 字节|293,875|422,220|

人脸测量沿用 02 的对照页和 9,461 个位置，源图也是制作输入。该值只反映静态局部颜色。03 取消了大部分逐帧手绘发束，头部速度有收益。整场 640×360 的 p95 反而变差，两个画幅都未通过 33.3 ms 的研究目标。没有实测 iPhone、GPU 或正式游戏启动，不能承诺设备帧率。首帧计时不含音频和网络。没有可比的 Token 计量。

## 实际运行的工具

1. Pillow 13.0.0、NumPy 2.5.5 做 260×260 局部互斥分解，编码 PNG 再解码合成，67,600 像素零差异。重叠与缺失负例均拒绝。
2. [SAM 2.1 Tiny](https://huggingface.co/facebook/sam2.1-hiera-tiny/tree/de431c4043854a71d8101e17995dfe596bf101a5) 在 CPU 上使用点和框，本地模型校验通过。Transformers 从 sam2_video 配置载入 Sam2Model 时提示配置类型差异，仅测试了图像分割。干净副本复测含预处理、推理和掩码回投约 0.72 秒和 0.61 秒，不含下载与导入。原图头、碗、手候选分别 32,444、14,663、9,469 像素，手碗交集 0。与剩余区域合成后全图 1,573,352 像素零差异。原型头部与手工轮廓交并比 0.8936。四视角与底色阈值对照分别为 0.9587、0.9602、0.9615、0.9540。两种参照都有误差。masks.html 可切换查看，手碗交界可用，碎发和下颌需复核。遮罩仅用于辅助验收，未直接改写网格。全图四个独立 PNG 合计 2,922,433 字节，大于原始单张。
3. [Oxipng](https://github.com/shssoichiro/oxipng) 采用 pyoxipng 9.1.1，level 2。原型 2,581,625 → 2,467,885 字节，四视角 2,598,910 → 2,321,685 字节，均为解码 RGBA 零差异。这里只做内存压缩实验，保留源 PNG 的原始哈希。
4. 网格共 63,567 顶点、126,883 个三角形。利用同一截面共用高度、编码相邻顶点斜率差、拆开颜色索引的高低字节。03 模块从 1,133,603 字节减至 799,812 字节。编码时校验顶点还原，压缩前后 12 格转头与表情检查图、双版对照图逐字节相同。
5. [Qwen-Image-Layered](https://huggingface.co/Qwen/Qwen-Image-Layered/tree/8f0ca708dfff6ba1dd5f2d85d78f8c108a040bcf) 只核对官方清单。三个组件的 safetensors 约 57.7 GB，本机统一内存 64 GiB，本轮遮罩已有轻量结果，未下载或执行它，不能比较其补洞效果。没有四向道具的需求，未试 sprite-stacking。没有使用云端分割或付费推理，造型稿由内置生图工具参考 04 制作。

## 复跑与游戏接口

技能包内 assets/amos 是可编辑模板，附已编译数值模型。拍新镜头无需重建角色。复跑时使用本机 Node、esbuild、playwright-core、Chrome 和 FFmpeg。GAME_ROOT 指向有现成 node_modules 的工程。技能内 references/masks.md 记录可选 Python 依赖及模型版本。需原版 04 原图，权重不随包分发。

```sh
A="$HOME/.codex/skills/lonelysail-actor/scripts/actor.cjs"
REF="/path/to/04-amos-hut-closeup.png"
node "$A" init amos03
node "$A" fit amos03 "$REF" Turnaround.png
node "$A" verify amos03
node "$A" compare amos03 /path/to/amos02-source
node "$A" measure amos03 "$REF" Turnaround.png
node "$A" masks amos03 "$REF" Turnaround.png /path/to/sam2-local
```

游戏按场景载入 Amos.mjs。用 renderHead(canvas, 角度, {mood:'calm'}) 绘制正方形检查画布。半身立绘使用 portraitActor(canvas,'avert',false)，离开时调用返回的释放函数。小屋用 lamplight(canvas) 获取画面函数，传入 0 到 10 秒，用 hut.mp3 的播放时间同步。宿主控制暂停和跳过。

报告的 JSON 见 metrics。实际原型和生成稿 SHA-256 在 analysis.json，分割框、点、耗时和版本在 sam.json。
