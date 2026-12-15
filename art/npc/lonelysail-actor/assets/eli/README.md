# 伊莱·索恩：开盒与蘸墨（制作阶段）

独立演员 `eli`，依据 [#805](https://github.com/Ares-X/LonelySail/issues/805) 和
[人物清单](../../../CAST.md)。`case/` 是 V2：眼镜有鼻托和耳钩，手握原把手，
4.28 秒开盒、观察、覆回；`cue/` 可以用绝对时间定位、回放或取消。
未起盖时取消，沿原路径撤手；已起盖时沿原时序覆回再放手，不跳到闭盒画面。
`ink/` 是独立 3.96 秒动作，沿用 V2 演员。蘸墨后只有笔尖实际接触纸才留下短迹；
空瓶和悬笔是负控。没有文字、对白或拟音，两段不自动接续。

只交作者制作源码。头、纸、瓶、笔与动作是新写的可编辑参数，复用仓库已有
阿莫斯网格打包、软件头部绘制与绘画工具，不复制他的脸或另起渲染器。
人物造型参考仓库已有 #322，运行时不读参考图。原图、截图、音频、
新增第三方素材和受控宿主不随稿提交。V3 颧部和 V4 发型均未纳入。

## 从检出的这份制作稿验收

在仓库根目录执行。使用现有依赖锁中的 Node 工具环境、`esbuild`、`playwright-core`
及已安装的 Chromium。设置 `CHROME_BIN` 指向同一个 Chromium；三次浏览器验证
用同一版本。脚本断网、禁用 GPU，自己生成对照，无需私有截图或外部素材。
保留必要审图后删除这次创建的输出目录。

```sh
set -eu
: "${CHROME_BIN:?请先设置本机 Chromium 可执行文件}"
export CHROME_BIN
eli=art/npc/lonelysail-actor/assets/eli
out=$(mktemp -d)
mkdir "$out/cue"

ELI_V7_CHECKOUT="$PWD" node --test "$eli/case/source.test.mjs"
ELI_SOURCE="$eli/case" node --test "$eli/cue/case-cue.test.mjs"
node --test "$eli/ink/ink-pose.test.mjs"

node "$eli/case/verify.cpu.mjs" . "$out/case"
node "$eli/cue/verify-cue.cpu.mjs" . "$eli/case" "$out/case" "$out/cue/cue-proof.json"
node "$eli/ink/verify-ink.cpu.mjs" . "$eli/case" "$out/case" "$eli/cue" "$out/cue/cue-proof.json" "$out/ink"
printf '%s\n' "$out"
```

产物目录 `$out/case` 有原尺寸正面/斜侧、闭眼和开盒；`$out/ink`
有瓶口、提笔、实际落笔与空瓶对照。可选：用已有 Python 环境的 Pillow 和 NumPy
生成同姿纸面小图，`python "$eli/ink/review-ink.py" "$out/ink" "$out/review"`。
有渲染差异时保留原始 PNG 和三个 JSON 收据，不用合图覆盖失败。

旧正式和作者运行路径没有变更。当前验证 Node 6+7+6 项、离线 Canvas2D
20 张开盒/头部图、17 次编排画面和14张蘸笔图。诊断加载后旧20张和17次编排图
仍逐字节一致，只保证同一受控浏览器，不保证跨平台 PNG 编码一致。
30 岁形象、完整肖像/全身表演、真正三维手物、音效、演员宿主注册、
游戏与设备性能均未验收。眼镜是拟合接触，手握是二维遮挡。

## 可选：中途停笔

传入停止时的原动作秒数与之后经过的秒数：
`drawEliInkRelease(canvas, stoppedAt, elapsed, options)`。零时严格复用原帧，
0.28 秒内沿原笔身姿态把笔和握笔手提离纸面或实际瓶口。只保留停止前已着纸的墨迹；
不会沿旧时间轴继续写。已经离开接触范围的姿势不强制挪动。这是作者预览，
不负责替宿主停钟、换角或停止声音，也不模拟真实笔尖或手指的动力学。

```sh
node --test "$eli/ink/ink-release.test.mjs"
ELI_PROBE_RELEASE=1 node "$eli/ink/verify-ink.cpu.mjs" . "$eli/case" "$out/case" "$eli/cue" "$out/cue/cue-proof.json" "$out/ink-release"
```

可选验证在 `ink-release/release/` 留下瓶内、悬笔、原/双侧机位落笔和空瓶的
起始、中间、提笔图。它也复跑旧开盒、编排、蘸墨，不改变原入口。

## 数据交接范围

`cue/case-cue.mjs` 暴露 `createEliCaseCue`（秒），`ink/ink-stage.js`
暴露 `drawEliInk(canvas, seconds)`。编辑器可以使用 `marks` 和既有作者数据形状
`{ length: 3.96, beats: [] }`，不是 Ink 命令。当前可读的制作分支只有已有
阿莫斯宿主源码；#805 记录过实验合成页，不等于可访问的通用 Actor Desk 源码。
未改正式注册或接入 [#746](https://github.com/Ares-X/LonelySail/issues/746)。
[#742](https://github.com/Ares-X/LonelySail/issues/742) 闸前，不新增正式剧情指令。
