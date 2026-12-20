# 哈蒂·莱尔：回看旧船队合照（作者候选）

本段 4.42 秒。哈蒂扶住柜台，目光先转向侧墙相框，头与肩随后，片刻后收回目光。依据 [#805](https://github.com/Ares-X/LonelySail/issues/805) CAST 和《孤帆》剧情设计的起航港合照场景。相框只作未具名、不露脸的构图占位，不交付正式船员合照、不揭示主角、不新增说法或对白。没有舀汤、相框声或人声。可选短布擦只随外拉的袖肘动作，默认关。此前哈蒂有离线联排记录，但没有取得其可编辑源码；这不是原联排文件的恢复或覆盖。

原型是固定制作提交 [`402f6cc9` 的 #322 人物标准图](https://github.com/Ares-X/LonelySail/blob/402f6cc921ef5113d585964c406c47587084997f/art/npc/references/322/01-character-standard.png) 右上旧名 «林婆»（Git blob `f8957d22e38d7173d015eeba986ebb2db61b1840`）。银灰暗色发髻、梅紫软襟、褪色围裙和脸形各自手写。参考图无像素采样、复制或打包。不共享阿莫斯的脸或发。沿用正式制作样板的头部打包、软件三角形与深度、绘制原语、眼睑和运动曲线，在本作者编译中只替换头部数据与暖侧光材质，不改共享叶或游戏场景。

## 复跑

在制作 checkout 根目录，使用现有锁定依赖（缺时 `npm ci`）；浏览器项需可执行的 Chrome。不需图片、音源、在线账户或 GPU。

```sh
d=art/npc/lonelysail-actor/assets/hattie
out=$(mktemp -d)
node --test "$d/pose.test.mjs" "$d/cloth-sound.test.mjs"
node "$d/preview.cjs" "$out/hattie.html"
CHROME_PATH=/path/to/chrome node "$d/verify.cpu.cjs" "$out/cpu"
CHROME_PATH=/path/to/chrome node "$d/verify-cloth.cpu.cjs" "$out/cloth"
# 打开 "$out/hattie.html"，点击播放；进度条定位，机位菜单看同一动作；点「衣声」可试听。打开开发者控制台可用 `window.hattieAuthor.portrait(.64,0,true)` 在不启动声源的情况下看先行的眼神；`1.24` 可看转头中的暖面。
```

- `pose.mjs`：绝对时间，+y 向下，+z 朝观众。眼/头/肩按次序响应；视线与实际侧墙相框相交，手指位置锁在柜台。舞台锚和摄影机共用同一组投影。测试的是作者镜头里的接触与目光方向，不是正式游戏 IK 或眼球生理。
- `head.mjs` / `actor.js`：独立头部截面、法线、发髻、衣物和手绘舞台。Key 在同一机位给皱褶与眉眼斜侧暖光，暖/中性控制共用法线和阴影层次、不叠整场滤镜；面部材质只在本候选编译。
- `verify.cpu.cjs`：真实离线 Chromium 画布，三机位 21 张动作帧，三个头像角度各跑暖/中性。整段播放与末帧 direct seek 真 PNG 同，重播/暂停/定位可用，相同机位的扶台接触像素在各动作帧相同。无请求与页面错误。
- `cloth-sound.mjs`：用既有作者拟音的确定性滤波方法合成一次近场短布擦。只在现有袖部两段锚距增加、松弛量耗尽的一小段生成；这是形变代理，不是布料接触物理。眼先动、静看相框和松肩回程静音。开启时画面与 Web Audio 共用时钟，定位不发声；重播按偏移、不会残留旧源。测试旁路在音频线程观测，同一实际输出，无附带音源文件。
- 仍待：原型更成熟的年龄、近景像素簇、手指细节；真实船队合照、完整演员表演、人工试听与全套拟音、Actor Desk/正式宿主和游戏接入都不在该阶段标记完成。舞台只是作者审图，不是港镇场景。
