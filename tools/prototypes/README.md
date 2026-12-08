# 雨夜码头 · 材质试验（QA-only）

直接打开 [wet-dock.html](wet-dock.html)，不用构建、联网或加载模型。两边同一摄影机；左边恒干，右边湿润。切“停雨”观察涟漪先停、湿痕缓慢消失；用镜头滑杆确认花纹跟随木板而不是屏幕。本原型仅能验证视觉机制，不是孤帆实机性能对照。默认入口不引用这个目录。

```sh
npm ci --ignore-scripts
node tools/prototypes/wet-dock-smoke.cjs
```

烟测固定时间，比较左右像素，检查停雨、重置、镜头、窄屏、零外部请求与 GL 错误。支持 `PLAYWRIGHT_PATH` / `CHROME_CHANNEL` 及可选 `WET_DOCK_SCREENSHOT`。浏览器需 WebGL2。

## 接到孤帆（首版只给港口一块木板）

1. 从 [wet-dock.html](wet-dock.html) 只拿 `dockPool`、`dockRipples` 及 `wet/roughness` 混合方式。预览里的木板/灯光、色调映射、相机和 WebGL 程序都不是移植对象。第一版不需要贴图、模型、额外通道和着色器运行时分支之外的资源。
2. 现有港口 Three.js GLB 使用 `src/render/scene/scene-material.js` 的材质接入方式；不同对象共享此助手，**不要默认给所有材质开湿膜**。若目标是原生着色的港口木板，则在对象材质分支接入，不向整岛 `src/shaders/shore.js` 复制（它已处理岸线与露营湿地）。读取项目现有的模拟时间、降雨/表面湿润；局部坐标与浮动原点统一。使用真实上游粗糙度，别复制示例灯光。
3. 用同一船位和海况跑 #275：雨停后环纹不再生成、湿痕保留再缓退；移动/绕拍不在屏幕滑动；HDR 与 8-bit 不双重曝光；控制组不变。对比初见港口和稳态帧时，确认不新增 FBO、不增加首次进入依赖。暂不把延迟和画面结论扩到整个游戏。

## 已核对的原始源码

- Chiro Visuals 的 **Cinematic Rainstorm**，MIT：[共享暴雨时钟](https://github.com/achrefelouafi/RainSystemThreeJS/blob/6d13106d35bfd3a363f85685d90f0e88f83fdd3b/src/main.js#L154-L183)、[基于世界坐标的积水遮罩](https://github.com/achrefelouafi/RainSystemThreeJS/blob/6d13106d35bfd3a363f85685d90f0e88f83fdd3b/src/main.js#L195-L257)、[许可证](https://github.com/achrefelouafi/RainSystemThreeJS/blob/6d13106d35bfd3a363f85685d90f0e88f83fdd3b/LICENSE)。保留共享时钟思路，不搬雨粒子与后处理。
- **Rainy Dock Materials**，MIT：[木材生成](https://github.com/wquguru/fable52-fps-repro/blob/a7e1df3ce32eb2bb05e23ae457fe5fe2bffab961/demos/02-materials/index.html#L207-L230)、[许可证](https://github.com/wquguru/fable52-fps-repro/blob/a7e1df3ce32eb2bb05e23ae457fe5fe2bffab961/LICENSE)。需要高质量法线/纹理时可离线烘焙，避免把浏览器内的贴图生成放进开航关键路径。

原型源码独立撰写，未随 PR 再分发两项目的源码或素材；如果接手人直接搬其中的代码，保留对应版权与许可证。关联 #268、#275，不关闭。
