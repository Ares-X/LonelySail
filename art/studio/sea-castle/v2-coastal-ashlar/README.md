# 海堡 · v2-coastal-ashlar

静态远景候选。在仓库原海堡模型上增加偏暖的灰色条石、哑光深色塔顶、深灰潮湿海蚀岩和少量苔色。保留既有偏奇幻的轮廓；不是写实历史堡垒，不是可登岛探索的城堡。未接入游戏。

关联 [#445](https://github.com/Ares-X/LonelySail/issues/445)。这是项目既有海堡素材的改版，不引入外部位图。

- 输入：`art/studio/sea-castle/v1/model.glb`，取自 `b270e3a6c52b9add60f51040ef9847a43adde294`。原件保留在仓库，未重复拷贝。
- 输入 SHA-256：`58fa76f71cb5e2a8144052337659b0762d13a8276f8dbdcb506ea8c57da25b23`。
- 输出 SHA-256：`7e7b6df06fd6d3e66bf54b25f9022f7ff4ab5379bd9c0eb059d9cb80c348b8c0`，1,366,552 字节。
- 仍为 44,140 三角面、一个网格/材质/绘制图元；新增 UV 接缝副本使顶点从 22,849 增至 30,595，三角面每个角的坐标、法线与顺序完全不变。没有解码扩展、骨骼、动画、可通行碰撞或 LOD，未宣称减面。
- 沿用 glTF Y-up、中心枢轴。原尺寸 X/Y/Z 为 0.99951/0.99365/0.78369；底点 `Y=-0.496826171875`。场景中按目标横宽缩放，再用底点对齐真实地形；不把中心枢轴误用为地面。几何没有设定航海地图世界尺寸。
- 独立 Three.js 使用 `loadVoyageGLTF(url)` 能读内嵌 512² 石缝贴图、线性顶点色和哑光项；`loadVoyageSolid(url, pickMaterial)` 只保留顶点颜色，仍保有石、岩、屋顶的配色，不显示贴图细节。重复加载应继续沿用现有模型生命周期，不直接读取共享贴图后销毁另一实例。
- 建议第一步仅作为试验海域中远景，不用静态视觉几何作碰撞；上岛玩法、真实海面遮挡、实际设备性能和低端预算需另测。

## 可复建与测试

在仓库根目录：

```sh
python3 -m pip install numpy Pillow
python3 art/studio/sea-castle/v2-coastal-ashlar/source/build.py \
  art/studio/sea-castle/v1/model.glb /tmp/sea-castle-v2.glb
```

贴图和配色由确定性脚本生成，不需额外位图源。经过验证的依赖为 Python 3.12.16、NumPy 2.3.5、Pillow 13.0.0；PNG 编码器版本改变可影响输出哈希。脚本拒绝输入 SHA 不一致。

`preview-ab.webp` 左为原模型，右为新材质，同机位、同光照；另保留港湾、背面和黄昏预览。Chromium 软件 WebGL2 + Three.js r187 测试两个版本，每个 4 个镜头，皆实绘 44,140 三角面、单次 draw、无 WebGL/页面错误。不等于在游戏场景测帧率。

同一固定 Git 提交的实际 `asset-gltf.js`、`gltf-resource.js` 在浏览器中完成 URL 读入、预取 Blob 索引打包、无位置法线漂移、颜色区分、两个独立实例释放和预先中断检查。启动页缓存接口在测试中用本地 Blob 代替；未做生产/断网游戏验收。原始测试结果和脚本在 `source/`，预览不依赖资料外链。

从版本草稿所在目录可运行（Node 能读取已安装 `three`、`esbuild`、`playwright-core` 的仓库；指定已有 Chromium）：

```sh
LS_RUNTIME_ROOT=/abs/path/LonelySail CHROMIUM=/usr/bin/chromium \
  node source/runtime-ab.cjs ../v1/model.glb model.glb
# 游戏装载器测试需要 sea-castle-v1.glb 和 model.glb 同在一个临时目录；
# LS_ASSET_TEST_REPO 指向含有固定提交的 Git 仓库。
LS_RUNTIME_ROOT=/abs/path/LonelySail LS_ASSET_TEST_REPO=/abs/path/LonelySail \
  CHROMIUM=/usr/bin/chromium node /abs/path/to/source/test-game-loader.cjs
```
