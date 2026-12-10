# 原声集目录

`/ost/`、`/en/ost/`、`/ja/ost/` 共用一个页面模板和曲序。`ost-tracks.json` 的首辑 ID、曲名和原始时长来自提交 `ba7b3292b152e28f50f4b644c3d1be612a28e09e` 的 `art/studio/soundtrack/v1-first-edition/tracks.json`。这里不包含音频路径，场景说明也不表示已经在游戏中实装。更新显示文字时不要改已公布的曲目锚点。

## 封面

通过独立素材发布将浏览用 WebP 上传到公开域名
`https://assets.lonelysail.app/ost/covers/v1/<SHA-256>.webp`。使用完整文件 SHA-256，主图建议方形 640 px，列表缩略图建议方形 140 px。确认 CDN 的每个对象均返回实际 WebP 并核对哈希后，再设置 GitHub Actions 的仓库变量 `LONELYSAIL_OST_COVERS_JSON`：

- `hero`：公开主图完整 URL，用于页面主图和分享卡片。
- `tracks`：用 `ost-tracks.json` 的全部曲目 ID 为键，每首对应一个公开缩略图 URL。

不设置此变量时，Wiki 使用本地海图装饰和文字曲目表，不访问封面域名。构建器不读取私有对象、签名链接或音频，也不把这些图添加到游戏素材锁。配置启用后在现有 Wiki 发布流程验收三种语言。

```sh
npm run assets:prepare
node tools/website-check.cjs
node --test tools/web-seo.test.cjs
npm run build:wiki
```
