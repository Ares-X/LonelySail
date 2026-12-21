# 网站统计与搜索

## 访问与航行统计

游戏正式站首页的统计随网页加载。预生产、Pages 预览、离线版和 `?test` 测试入口均不采集。Cloudflare Web Analytics 的站点属于 LonelySail 子账号，部署变量 `LONELYSAIL_CF_ANALYTICS_TOKEN` 填写公开的站点 beacon token。Cloudflare 使用页面浏览与性能数据，关闭 SPA 路由跟踪。

GA4 使用《孤帆》专用 Web 数据流，网址为 `https://lonelysail.app`。把公开的衡量 ID 填入 GitHub 的 `cloudflare-production` 环境变量 `LONELYSAIL_GA_MEASUREMENT_ID`，并关闭该数据流的增强型衡量。两个统计变量各自生效。修改变量后重新运行正式分支的 Pages 部署。

官网的三语宣传首页通过仓库级变量 `LONELYSAIL_WIKI_GA_MEASUREMENT_ID` 使用同一 GA4 Web 数据流；分析游戏入口时按 `page_location` 筛选 `https://lonelysail.app/`。两个站点的 Cookie 各自保存在当前主机。官网也可单独配置 `LONELYSAIL_WIKI_CF_ANALYTICS_TOKEN`，其中 Cloudflare 站点须对应 `wiki.lonelysail.app`。配置后重新部署官网即可。官网只统计首页浏览，访问保存过语言偏好的根首页时只记录最终打开的首页。指南、日志等阅读页不采集统计。

| GA4 事件 | 口径 |
| --- | --- |
| `page_view` | 每次打开首页或宣传页发送一次。 |
| `game_ready` | 首次绘制有效游戏画面，附游戏模式和显卡分档。 |
| `voyage_start` | 当页首次进入航程，附游戏模式及进入途径。 |
| `play_milestone` | 当页有效航行累计达到 60、300、600、1800、3600 秒，各发送一次。 |
| `first_harbour_arrival` | 当页第一次新进入港区，开场即在港内不算。 |
| `first_fish_caught` | 当页第一次钓获并收至舷边，尚未计入背包或鱼货账本也算。 |
| `first_camp_landing` | 当页第一次在可以登陆的营地上岸。 |
| `first_contract_completed` | 当页第一次成功结算有偿港务委托（船货、邮班、海上邮务或气象调查）。货款和完成状态提交后才发。 |
| `frame_rate` | 有效航行满 60 秒时一次，附实际渲染提交帧率的区间、画质级别和显卡厂商等分档。 |
| `boot_failed` | 首次启动失败，附失败阶段。 |
| `gpu_device_lost` | 当页设备丢失次数，最多报告五次。 |

`voyage_mode`（`story`、`free`、`hardcore`、`practice`）按实际航程槽位区分，`entry_route`（`launch`、`direct`）按是否从封面启航或直接进入已有/指定位置区分，均为固定枚举。后四项首次玩法进展与航行里程碑都附这两个字段。首次均指当前文档，刷新后重新计算。公开场景试玩属于 practice，私人邀约不采集。

有效航行按游戏推进的实际帧时间累计，排除后台、暂停、锚泊、上岸和落水。GA4 只发送规范页面网址、外站来源域和受限的 UTM 推广字段。事件不包含存档、航海坐标、私人邀请和分享链接。统计接收以后台报表为准。

## 搜索入口

网页构建生成游戏与各语言官网页面的独立搜索标题、描述、规范网址和社交分享卡，两个域名各自发布 `robots.txt` 与 `sitemap.xml`。Pages 的预生产和预览网址返回 `X-Robots-Tag: noindex`，正式自定义域名可供抓取。

官网各语言的规范网址支持直接访问；初次打开根首页时保留中文页面，语言菜单可以切换到英文或日文。Google、Bing 都可通过官网页面的导航与游戏入口链接发现内容。GA4 已关联 Search Console 域名资源，`voyage_start` 标为关键事件，游戏启航漏斗按打开主站、画面就绪、进入航程、达到有效航行里程碑四步分析。

正式发布后，在 Google Search Console 验证 `lonelysail.app` 域名资源，再提交 [游戏 sitemap](https://lonelysail.app/sitemap.xml) 与 [三语官网 sitemap](https://wiki.lonelysail.app/sitemap.xml)。Bing Webmaster Tools 可从已验证的 Search Console 资源导入，再核对 sitemap 的读取状态。后台接受 sitemap 与实际收录是两步。
