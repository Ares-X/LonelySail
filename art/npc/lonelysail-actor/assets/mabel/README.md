# 梅布尔·格里尔：补网一针（作者候选）

5.76 秒，坐着前倾的梅布尔以右手推木梭，从一格破网穿过；左手在网后接稳后右手才松，再把同一根线拉住旧结。不是把整张网修好，也不宣称补了一个锁死的实用渔结。来源：[制作 CAST](https://github.com/Ares-X/LonelySail/blob/402f6cc921ef5113d585964c406c47587084997f/art/npc/CAST.md#L18)、[灯岬的补网人](https://github.com/Ares-X/LonelySail/blob/5b246709412f9953b589ea575db9425ceca55234/src/harbour/fish-market.js#L296-L303)、[莫德的妹妹](https://github.com/Ares-X/LonelySail/blob/5b246709412f9953b589ea575db9425ceca55234/docs/story-design.md#L54-L57)、[原单 #805](https://github.com/Ares-X/LonelySail/issues/805)。旧名小禾，莫德的妹妹；没有取得她的专属定稿肖像。近景头型、低发结、旧棕背心是独立作者提案，不是定稿年龄或原画，不用莫德或阿莫斯的模型、像素或动作。无剧情变化、对白、点灯、解浮球或正式港口场景。

## 复跑

从制作 checkout 根目录使用项目锁定依赖（缺时 `npm ci`）。真浏览器项需可执行的 Chromium/Chrome；不依赖联网素材、图片、录音或 GPU。

```sh
d=art/npc/lonelysail-actor/assets/mabel
out=$(mktemp -d)
node --test "$d/pose.test.mjs" "$d/hemp-foley.test.mjs"
node "$d/preview.cjs" "$out/mabel.html"
CHROME_PATH=/path/to/chrome node "$d/verify.cpu.cjs" "$out/stage"
CHROME_PATH=/path/to/chrome node "$d/verify-hemp.cpu.cjs" "$out/audio"
# 打开 "$out/mabel.html"：播放／暂停／定位、三机位；「绳声」为可选试听。
```

- `pose.mjs`：作者秒与相对场景单位，不是世界米制。木梭是同一刚体；将包络横断面过网眼，换手共同握约 .25 秒，梭轨及双腕连续。线从真旧结通向同一个梭眼，有松量。后段一处旧结移动约 4.68 作者单位，相关旧网边与这一针受力，顶部悬挂锚不动。这里是参数化结构响应，不是绳动力学；手指用贴锚二维轮廓，不是完整 IK。
- 可编排接口 `createMendCue({at})` 给出独立 `{at,length,beats,sample(hostSeconds)}`，可按作者时钟求值；倒退重放不会积累针脚或触发剧情。三维头部截面和法线走已存在的制作预览 CPU 画法，仅局部作者包虚拟装配、没有改共享叶。
- 可选唯一声音为受拉旧结有接触且发生实际参数滑移的一次短干麻绳声；默认关闭。梭穿、换手、停稳时没有第二声。无独立录音，在原声音图中做浏览器数字信号验证，未替代人工听感。
- 已测：Node 7/7、固定阿莫斯 241 姿势回归；离线 Chromium CPU 21 张动作帧（0°／±18°）及 3 张头部（0°／±43°）；真实播放末帧等于直接定位，暂停、重播与求值无跳梭。后三机位同一帧关闭该结受力为负控，变化仅在一格邻域，顶部悬挂锚与实测外域像素守住。AudioWorklet 并联观察真实一次短声，关闭默认无源；在发声前暂停后，原计划响的区间为零。无外部请求或页面错误。
- 未验：定稿年龄和姐妹相似度、鼻翼与真实手指及其他角度、完整生活拟音、全身动画、实网受力与打结、正式 Actor Desk、游戏或性能。近镜头尤其在右斜视有真实投影重叠，不能从该图断言完整手指曲面碰撞。
