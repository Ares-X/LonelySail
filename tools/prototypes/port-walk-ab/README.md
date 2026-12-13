# 码头与值班室：2D / 3D 试玩

这是同一段岸上步行的两种做法，不是正式登岸玩法。码头、步行范围、门和桌子用同一套米制尺度。首版只有值班室可以进入，不做剧情、交易、存档或第二间室内。

## 先玩哪一版

**先试 2D，再试 3D。** 用 WASD／方向键走到灯下的门，先不开门往前走一次，再按 E 开门、绕过桌子，从同一扇门回到码头。触屏有方向和门按钮。3D 可用 Q／R 侧看、0 还原；先在默认视角走完两版，再比较自由转视角带来的收益。不要同时打开两版计性能。

- **2D 无依赖：** 用浏览器直接打开 [canvas-2d.html](canvas-2d.html)，断网可试。
- **一起试玩：** 从项目根目录执行下行。使用仓库已安装、锁定的 Three 0.187.0 和 esbuild 0.28.2，无 CDN 或素材下载。命令在系统临时目录生成两份离线 HTML 和一个 `index.html`，打印入口路径；在浏览器中打开该文件。3D 使用浏览器 WebGL2，不可用时会明确提示，不把空白画面当成功。看完后仅清理本次打印的临时目录，不要把产物提交 Git。

```sh
node tools/prototypes/port-walk-ab/review.cjs
```

验收者无需切换原工作树。若原型提交已经在本地，在现有目录用 `git archive <候选SHA> -- tools/prototypes/port-walk-ab` 解到新临时目录。2D 直接打开，3D 用相同入口，并显式设置 `NODE_PATH=<已装依赖的仓库>/node_modules` 和 `THREE_DIR=<已装依赖的仓库>/node_modules/three`。不建新工作树，不需要资产 hydrate、游戏构建或改本机 Chrome 配置。

## 同一条路，已实测什么

- 局部范围 16×12 m，玩家从 `(-2, -2.5)` 出发。两版真输入回调在相同 0.25 s 内移动 0.60 m；门的平面交互半径都是 1.25 m，玩家中心的东西边界是 ±7.50 m。独立复核用同样的远／近点验证 E、关门碰撞、双向过门、再次关门、挡桌和南侧绕行、回岸，另复核键盘与模拟触控。桌西方向物理阻挡仍生效，不随屋顶隐藏而取消。
- 云端用 Node 逐帧运行原页面脚本和打包后的 3D 脚本：2D 11 项、3D 18 项通过。3D 有上下文不可用的负控。离屏软件图用于辨认外景、开门与室内构图；2D 的 Cairo 取证与 3D 的 Mesa 取证不是同一条色彩/光照路径，不用于像素优劣或性能结论。
- 还未验证真实浏览器（包括 `file://` 的实机重开）、真触屏和目标 GPU。没有测出加载耗时、帧率或内存。这两版为固定的湿润港口观感；正式海面、昼夜、风雨联动、遮挡和船到岸的连续体验没有验收。不要把工具画面写成「已接入」。

```sh
node tools/prototypes/port-walk-ab/review.cjs --check
```

该命令复用各版本的 Node 探针，输出测例数量和字节数，不截图、不启动浏览器。字节数是本轮原始文件和 gzip level 9，不是网络或运行内存：

| 候选 | 自写运行源码：原始 / gzip | 离线单页产物：原始 / gzip |
| --- | ---: | ---: |
| Canvas 2D | 28,905 / 12,857 B | 28,905 / 12,857 B |
| Three 3D | 39,974 / 16,297 B | 779,961 / 205,629 B |

3D 源大小包含两份模块、HTML 模板和 pack 脚本，gzip 将四份源码按固定顺序串接后计算。产物包含 Three，按需生成，不入仓。两版均不计共用入口、文档与测试脚本。

## 制作取舍与来源

目前只比较一条路线：固定镜头更容易控制外景的冷暖、遮挡和层次；3D 更容易持续观察合页、门洞与绕桌动作。不同软件样图仅支持这一条观察，不能替代真实游玩。下一轮先复用同一个门、墙洞、桌椅和灯 prefab，用另一份布局数据在**隔离测试**试第二间房，记录是否还要新写走路、碰撞、开门或遮挡逻辑，以及实际重复了多少美术工作。本稿不添加第二扇可进的门，不先做编辑器。

代码与画面为本次自制。参考资料只用于构造方法，未复制第三方源码、纹理、图像或字体：分层与表面细节参考 [HD2D Lab](https://github.com/talizen/hd2d-lab/tree/bc873b06e16970dfaa54048b659399521d946849)，墙洞与围合参考 [Cozy Room](https://github.com/kiuckhuang/cozy-room/tree/92816c185f0454721ba20f9ee13d923faea4e56d)，遮挡与碰撞分开参考 [Vesper Street](https://github.com/winchxyz/vesper-street/tree/fcc2f6eda84311194c0834de6cd7081c2965086f)，3D 街屋构造参考 [Kinstead](https://github.com/daniuluo/kinstead/tree/235f7458dd39aea9a1f1ad4d246aca2b5737d1c4)（这些参考的根许可均为 MIT）。实际依赖只有锁定的 Three.js（MIT，离线包内带原许可）、构建时的 esbuild，以及浏览器 API。未提交私有原件、软件图、原始日志、自动生成 HTML 或依赖副本。

## 将来接正式游戏的两个入口

1. **步行和交还镜头：** [CampShore 的登岸、步行与回船](https://github.com/Ares-X/LonelySail/blob/7a638650eb054f523585c358fd38588c2290a0ea/src/camping/shore.js#L88-L119) 与 [现有相机调用](https://github.com/Ares-X/LonelySail/blob/7a638650eb054f523585c358fd38588c2290a0ea/src/voyage/camera.js#L52-L63)。可复用按键、触屏和交还约定，但现处只允许风剪松岛锚泊并发 `camp` 事实。正式港口要定义自己的泊位和门洞／地表碰撞，不强设营地状态、不复制账本或菜单。
2. **港景与道具：** [HarbourScene.addPortProps](https://github.com/Ares-X/LonelySail/blob/7a638650eb054f523585c358fd38588c2290a0ea/src/render/harbour-scene.js#L11-L39) 用稳定键、网格、世界变换和港灯进入原主/镜路径；需保合页层级的模型看 [现有原生道具场景](https://github.com/Ares-X/LonelySail/blob/7a638650eb054f523585c358fd38588c2290a0ea/src/render/scene/index.js#L12-L48)，不直接移植此试验的 WebGLRenderer。两版最先迁的是布局、碰撞和部件关系，再由正式方案决定画法。

保持 [#742 自由模式闸](https://github.com/Ares-X/LonelySail/issues/742) 和 [#800 分层演出](https://github.com/Ares-X/LonelySail/issues/800) 的范围；不涉及 [#802](https://github.com/Ares-X/LonelySail/issues/802) 的旧网改写。
