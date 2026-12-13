# 原声集目录

`/ost/`、`/en/ost/`、`/ja/ost/` 共用一个页面模板和曲序。`ost-tracks.json` 的首批 13 首 ID、曲名和原始时长来自提交 `ba7b3292b152e28f50f4b644c3d1be612a28e09e` 的 `art/studio/soundtrack/v1-first-edition/tracks.json`。第 02 首的器乐版按用户提供的原始文件测得 272.904 秒，与第 01 首共用封面。场景说明不表示已在游戏中实装。原有两份英文歌词以段落保存。《无名之潮》的展开歌词与滚动字幕共用 `ost-cues.json`，不再把同一歌词抄进曲目索引；中文页按英文原句、中文译句顺序展示，英日页只显示英文。滚动字幕仍只用于文件哈希相符的录音，展开歌词无需播放。缺失的不要补写。更新显示文字时不要改已公布的曲目锚点。

## 封面

通过独立素材发布将浏览用 WebP 上传到公开域名
`https://assets.lonelysail.app/ost/covers/v1/<SHA-256>.webp`。使用完整文件 SHA-256，主图建议方形 640 px，列表缩略图建议方形 140 px。确认 CDN 的每个对象均返回实际 WebP 并核对哈希后，再设置 GitHub Actions 的仓库变量 `LONELYSAIL_OST_COVERS_JSON`：

- `hero`：公开主图完整 URL，用于页面主图和分享卡片。
- `tracks`：曲目没有 `motif` 时以 ID 为键；共享母题的曲目以 `motif` 为键。现需 13 张缩略图，第 02 首不新增重复图。

不设置此变量时，Wiki 使用本地海图装饰和文字曲目表，不访问封面域名。构建器不读取私有对象、签名链接或音频，也不把这些图添加到游戏素材锁。

## 点播
独立发布使用 `https://assets.lonelysail.app/ost/audio/v1/<SHA-256>.mp3`。审核完整文件与区间请求（`200` 与带 `Content-Range` 的 `206`），再设置 GitHub Actions 仓库变量 `LONELYSAIL_OST_AUDIO_JSON`，以全部 14 个曲目 ID 为键、公开完整 URL 为值。无需下载或编入游戏、Wiki JS、离线包。进入已配置音频的原声集页面后自动以最多 3 个并发请求读取全部曲目至 EOF，低优先级后台预取，不自动播放。点击时立即将已完成的本地副本或原始 MP3 URL 交给原生播放器，优先排队当前曲目；切歌和关闭播放栏不取消后台加载，完整压缩副本保留到离开页面。未设置变量时只显示曲目和已有歌词。CDN 需要允许官网跨域 GET、正确返回音频类型及区间请求；后台失败不阻塞原生流式播放。配置后按现有送测流程验证三种语言。

```sh
npm run assets:prepare
node tools/website-check.cjs
node --test tools/web-seo.test.cjs
npm run build:wiki
```
