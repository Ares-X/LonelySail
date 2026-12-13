# 可选的离线分割和保真检查

常规工作直接用已编译模型。只在校准新素材、检查遮挡时运行下面的工具，脚本不下载模型。此试验的坐标和标注针对阿莫斯 04 及 1254×1254 的四视角稿，换图需调整 segment.py 的框、提示点和 measure.py 的底色、区域。使用已有隔离环境，将 ACTOR_PYTHON 设为解释器绝对路径。

- `node scripts/actor.cjs measure DIR 原图.png 四视角.png` 运行 Pillow、NumPy、pyoxipng，检查原型局部的遮罩互斥、逐像素重组和压缩等价，查看 qa/measure/analysis.json。
- `node scripts/actor.cjs masks DIR 原图.png 四视角.png 本地权重目录` 同时运行 SAM 2.1 Tiny。看 qa/masks/masks.html，检查指缝、碗沿、细发。诊断用的分割页嵌入原图和遮罩。不可把它放进游戏。额外读数在 qa/masks/analysis.json 和 sam.json。
- 底色清晰时先用几何和底色。复杂遮挡用提示点生成候选，头、手、碗分别判断。先检查选区，再处理重叠，遮挡下的新表面仍须造型依据。像素重组只能证明编码无损，交并比衡量相互一致性。SAM 输出不自动覆盖模型。无需默认运行 Qwen 或使用外部推理。

本次 CPU 验证用 Python 3.12.9、Pillow 13.0.0、NumPy 2.5.5、pyoxipng 9.1.1、torch 2.8.0、torchvision 0.23.0、transformers 4.57.6、safetensors 0.8.0。facebook/sam2.1-hiera-tiny 的 revision 为 de431c4043854a71d8101e17995dfe596bf101a5。需官方 model.safetensors、config.json、processor_config.json、preprocessor_config.json。脚本校验权重 SHA-256，不分发权重。
