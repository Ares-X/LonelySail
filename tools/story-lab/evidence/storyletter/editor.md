# Storyletter 桌面工作流

macOS arm64 上使用[官方 1.4.3](https://github.com/storylet-studio/storylets/releases/tag/v1.4.3)，Electron 42.11.16，校验发行包 SHA-256 和代码签名。在独立配置目录和项目副本操作。图、属性追踪、改写和覆盖均在桌面应用完成。离线 Board 另由官方 CLI 1.1.3 导出。

|操作|实测与证据|
|---|---|
|打开 Cabin 并切 Node view|[桌面画布](desktop-01-canvas.png)。另外在同版本源码的浏览器画布按关联排列并选中 answer。[舱内图](cabin-graph.json)有 15 张卡，17 条内部边，2 条跨牌组边。|
|Review → Find Property Usage|[`@story.reply`](desktop-02-usage.png) 找到两个选项的写入和两处条件读取。[CLI 结果](reply-usage.txt)与之相符。|
|Find → Replace all|[替换](desktop-03-edit.png)把 `A light?` 换成原有的 `Over here!`，落盘后校验通过。[桌面保存差异](edit.diff)为 +15/−1，含首次写入的 14 个空 outcomes。|
|Review → Coverage Test|[30 次 × 60 回合，种子 11](desktop-04-coverage.png)，全部卡片发出。[CLI 逐项结果](coverage.json)中两回答分别 14、16 次，30 次都到回合上限。|
|条件排查|[未声明属性报错](validate-error.txt)定位到文件和卡。依赖卡名拼错仍可能全覆盖，详见 [author.cjs](../../author.cjs) 的反例。|
|独立 Board|[选择](board-01-choice.png)后硬刷新，[恢复](board-02-reopen.png)到正确的下一张卡，两条路径各走 41 张到 end。[轨迹](board-playthroughs.json)使用浏览器存储。游戏的物理和存档验收另跑。|

## 复现

将下载并解压的 Storyletter.app 放进空临时目录。以仓库根目录为起点，令 `STORYLETTER_TRIAL` 指向该目录。在目录里只使用项目副本，脚本会写入测试用配置、截图和副本。

```sh
export STORYLETTER_TRIAL="/path/to/temporary-directory"
mkdir -p "$STORYLETTER_TRIAL/result"
cp -R tools/story-lab/storylets.storylets "$STORYLETTER_TRIAL/author.storylets"
node tools/story-lab/evidence/storyletter/probe.mjs
npx --yes --package @storylet-studio/cli@1.1.3 storyletengine validate "$STORYLETTER_TRIAL/desktop.storylets"
npx --yes --package @storylet-studio/cli@1.1.3 storyletengine usage reply "$STORYLETTER_TRIAL/author.storylets"
npx --yes --package @storylet-studio/cli@1.1.3 storyletengine coverage "$STORYLETTER_TRIAL/author.storylets" --runs 30 --max-turns 60 --seed 11 --order least --json
npx --yes --package @storylet-studio/cli@1.1.3 storyletengine export-html "$STORYLETTER_TRIAL/author.storylets" -o "$STORYLETTER_TRIAL/board.html"
```

打开导出的 HTML，选择后立刻刷新，核对回应和终点。没有验证团队协作、跨版本迁移和剧情之外的游戏系统。
