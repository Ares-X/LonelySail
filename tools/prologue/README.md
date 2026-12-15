# 灯岬小屋联排

本目录给 #855 的双港试航加上小屋演出。只在另外生成的离线游戏中启用。正式游戏的入口、剧情航簿、自由模式和普通的雨夜练习仍按原规则运行。

在已装好游戏依赖、锁定素材和 FFmpeg 的仓库里执行。构建需要本地 Git 能读到 [Dots 的阿莫斯样板](https://github.com/Ares-X/LonelySail/tree/402f6cc921ef5113d585964c406c47587084997f/art/npc/lonelysail-actor/assets/amos)。缺这个提交时先执行第一行。

```sh
git fetch origin 402f6cc921ef5113d585964c406c47587084997f
node tools/prologue/build.cjs
```

打开 `output/prologue/play.html`，启航后循罗盘金标驶入灯岬，收帆减速。按「上岸 → 小屋门前 → 进小屋」。可先看塔，回到小屋再进门。清晨回船后金标指向起航港，还要自己驾船到对岸。重新试航可再选另一条回答。

- 使用 [#749](https://github.com/Ares-X/LonelySail/pull/749) 的 Ink 运行器、选项、人物和事实校验。`hut.ink` 按 `content/story/prologue.ink` 的顺序选用 [#783 的对白草稿](https://github.com/Ares-X/LonelySail/blob/279fcb3b05e36e64a0fa990f84bfb963f183b91e/writing/rain.zh.json)。动作由试演构建单独登记，普通剧本不能用这些标签。事实只供这次试演，结束后丢弃。
- [#805](https://github.com/Ares-X/LonelySail/issues/805) 的角色、动作时间表和原声在临时目录生成。改动作请在上游样板完成，再更新构建脚本的提交号并复测。素材锁和 Dots 的工作目录不会变化。
- 梦境用暗场和文字试节奏，醒来暂留值夜簿末帧。正式开场、梦境画面、配音、序章存档和露丝任务仍待各自接入。

## 离线验收

```sh
node tools/prologue/build.cjs --qa
node tools/prologue/smoke.cjs
```

先启动普通试演文件，再用诊断文件定位到两个泊位，实点上岸、进屋、两种回答、略过动作、清晨回船及起航港栈桥。检查船位、剧情记录和天光时间。两段海路没有自动驾驶。截图写在 `output/prologue/`。
