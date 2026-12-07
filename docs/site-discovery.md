# 网站统计与搜索

## 访问与航行统计

游戏正式站首页的统计随网页加载。预生产、Pages 预览、离线版和 `?test` 测试入口均不采集。Cloudflare Web Analytics 的站点属于 LonelySail 子账号，部署变量 `LONELYSAIL_CF_ANALYTICS_TOKEN` 填写公开的站点 beacon token。Cloudflare 使用页面浏览与性能数据，关闭 SPA 路由跟踪。

GA4 使用《孤帆》专用 Web 数据流，网址为 `https://lonelysail.app`。把公开的衡量 ID 填入 GitHub 的 `cloudflare-production` 环境变量 `LONELYSAIL_GA_MEASUREMENT_ID`，并关闭该数据流的增强型衡量。两个统计变量各自生效。修改变量后重新运行正式分支的 Pages 部署。

官网的三语宣传首页可单独配置仓库级变量 `LONELYSAIL_WIKI_GA_MEASUREMENT_ID` 和 `LONELYSAIL_WIKI_CF_ANALYTICS_TOKEN`，其中 Cloudflare 站点须对应 `wiki.lonelysail.app`。配置后重新部署官网即可。官网只统计首页浏览，切换至浏览器首选语言时只记录最终打开的首页。指南、日志等阅读页不采集统计。

| GA4 事件 | 口径 |
| --- | --- |
| `page_view` | 每次打开首页或宣传页发送一次。 |
| `game_ready` | 首次绘制有效游戏画面。 |
| `voyage_start` | 当页首次进入航程，包含恢复存档和直达场景。 |
| `play_milestone` | 当页有效航行累计达到 60、300、600 秒，各发送一次。 |

有效航行按游戏推进的实际帧时间累计，排除后台、暂停、锚泊、上岸和落水。GA4 只发送规范页面网址、外站来源域和受限的 UTM 推广字段。事件不包含存档、航海坐标、私人邀请和分享链接。统计接收以后台报表为准。

## 搜索入口

网页构建生成游戏与各语言官网页面的独立搜索标题、描述、规范网址和社交分享卡，两个域名各自发布 `robots.txt` 与 `sitemap.xml`。Pages 的预生产和预览网址返回 `X-Robots-Tag: noindex`，正式自定义域名可供抓取。

正式发布后，在 Google Search Console 验证 `lonelysail.app` 域名资源，再提交 [游戏 sitemap](https://lonelysail.app/sitemap.xml) 与 [三语官网 sitemap](https://wiki.lonelysail.app/sitemap.xml)。Bing Webmaster Tools 可从已验证的 Search Console 资源导入，再核对 sitemap 的读取状态。后台接受 sitemap 与实际收录是两步。
