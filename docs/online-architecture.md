# 《孤帆》联机架构

对应 [Local-first 路线图 #134](https://github.com/Ares-X/LonelySail/issues/134)、[异步联机 #104](https://github.com/Ares-X/LonelySail/issues/104) 和 [实时偶遇 #105](https://github.com/Ares-X/LonelySail/issues/105)。

## 数据所有权与启用方式

| 模式 | 玩家入口 | 数据和服务 |
| --- | --- | --- |
| 本地 | 打开网页或离线 HTML，直接启航 | 航簿、经济、家园、相册和航行状态由当前设备持有，照常导出离线备份。海图分享链接使用游戏世界坐标，由收件人的浏览器解析。 |
| 匿名 | 海图 → 漂流瓶 → 开启匿名漂流瓶 | 第一次投放、举报或查询我的漂流瓶时，在当前网站的 IndexedDB 创建 P-256 船长密钥。Worker + D1 持有短笺、游戏坐标、有效期和处理举报所需的最少数据。 |
| 认证（后续） | 主动选择跨设备恢复或永久发布 | 在验证过的账号会话下绑定已有匿名身份。单独定义带修订号的云档和只读公开快照。同步仅接受白名单字段。 |

网页构建可从显式环境变量取得社区 API 的 HTTPS origin，预生产试玩站使用自己的 Worker 和 D1。离线 HTML 和未配置 API 的网页隐藏漂流瓶入口。开启后也只在玩家按下按钮时发请求。关闭、离开页面或隐藏标签页会撤销在途请求，航簿和渲染循环没有网络调用。请求等待上限为 10 秒。投放回复丢失时可打开「我的漂流瓶」确认状态。

公钥只用于证明请求身份，私钥以不可导出 CryptoKey 留在同一浏览器。清除该站点数据会丢失身份，以及自行撤回此前短笺的能力。短笺按原有时效过期。身份备份与跨设备恢复留给后续阶段。

## 航点与漂流瓶

航点 URL 片段为 `#waypoint=1,x,z`。海图只接收版本 1 和可航水域中的规范坐标。玩家打开链接时设置海图目标，船位、任务和当前航速仍由本机航程决定。

地图世界版本 1 使用绝对游戏米数，X 沿东西环绕，宽 76,800 米，范围 `[-314112,-237312)`。Z 极区范围 `[34816,73216]`。船的局部坐标会随渲染原点平移。共享使用 `Weather.absX()/absZ()` 和 `Globe.xNear` 归一化。漂流瓶坐标投放时量化到 100 米，读取时由 ID 和年龄计算最多 400 米的漂移。落到陆地或浅水的显示坐标仍由海图复核后才允许标点。

| API v1 | 权限 | 请求与数据预算 |
| --- | --- | --- |
| `GET /v1/health` | 试玩站 | 验证 Worker 配置和 D1 基础查询。 |
| `GET /v1/challenge` | 试玩站 | 发出有效期两分钟的服务端签名挑战。无 D1 访问。 |
| `GET /v1/bottles?world=1&x=…&z=…` | 试玩站 | 查最多九个 2,400 米海区，按索引每区最多取 13 条候选。每页返回 12 条和后续游标。过期和审核隐藏内容不出现在结果中。 |
| `POST /v1/bottles` | 匿名签名 | 160 字符短笺，保留 30 天。按身份、网络、全库三层配额限制，预生产全库每日最多 500 次。 |
| `GET /v1/bottles/mine` | 匿名签名 | 按签名身份返回尚未过期的记录，最多 90 条。 |
| `DELETE /v1/bottles/:id` | 发布者签名 | 由 D1 的所有权条件原子撤回。删除同一瓶的举报记录和公开内容。 |
| `POST /v1/bottles/:id/report` | 其他匿名身份签名 | 进入人工审核队列。每身份每瓶一条举报，接收报告的浏览器立即屏蔽该瓶。 |

签名采用 P-256 和 SHA-256。挑战用 HMAC 绑定站点和 API origin。客户端签名覆盖应用协议域、API origin、HTTP 方法、路径及查询、挑战和原始请求正文。服务端使用公钥摘要作为私有所有者 ID，并在同一个 D1 批事务中记录挑战、执行限流和应用操作。短笺返回字段只有 ID、文本、游戏坐标、创建及过期时间。页面以纯文本显示。边缘提供的 IP 仅用于突发限流和每日轮换的网络摘要，D1 不记录原始 IP。预生产密钥与数据库独立于生产和 LonelySky。[LonelySky 签名实现](https://github.com/Ares-X/LonelySky/blob/d29858f322f735e122ef45c9c524f0ce104f5200/src/identity-protocol.js) · [LonelySky 社区 Worker](https://github.com/Ares-X/LonelySky/blob/d29858f322f735e122ef45c9c524f0ce104f5200/backend/worker.js)

## 预生产部署与费用边界

静态站继续由 Pages 工作流从 `release/next` 发布。Worker 使用独立的 `api-staging.lonelysail.app`，允许 `https://lonelysail-staging.pages.dev` 发起浏览器请求。生产 Pages 环境可留空 `LONELYSAIL_COMMUNITY_API`。预生产 Worker 发布使用 Cloudflare CLI 和项目现有的 esbuild。先确认 CLI 的所选专用账户与 Workers Free 订阅，再对目标 D1 应用迁移。

```sh
export CLOUDFLARE_ACCOUNT_ID="$(gh variable get CLOUDFLARE_ACCOUNT_ID)"
export LONELYSAIL_BOTTLES_DATABASE_ID='<staging D1 UUID>'
cf d1 migrations apply "$LONELYSAIL_BOTTLES_DATABASE_ID" --dir backend/migrations
staging_build="$(mktemp -d)"
node backend/prepare-staging.cjs "$staging_build"
(cd "$staging_build" && cf deploy --prebuilt --dry-run --no-provision)
(cd "$staging_build" && cf deploy --prebuilt --no-provision)
```

首次发布时，最后一条命令需通过 `--secrets-file` 提供带有独立 32 字节以上随机 `CHALLENGE_SECRET` 的受限权限临时文件。后续发布沿用已注入的密钥。发布后用带试玩站 `Origin` 的 `GET /v1/health` 确认数据库连通，再设置 GitHub `cloudflare-staging` 环境的 `LONELYSAIL_COMMUNITY_API`。Worker 发布与 Pages 发布独立，API v1 兼容更新可先发 Worker。需要及时暂停时，用 `LONELYSAIL_COMMUNITY_ENABLED=false` 生成并发布 Worker，动态 API 返回 503。删除网页的环境变量并重新构建可隐藏整个入口。

审核员可在专用 D1 按 `reports.created_at` 查看举报并以 `bottle_id` 关联短笺。确认需要下架时，向对应 `bottles.id` 设置毫秒时间戳 `hidden_at`，作者仍可查看和撤回。服务每 30 分钟按有效期索引批量清理过期数据。

现行 Cloudflare Free 上限为 Workers 100,000 请求/日、每次 10ms CPU，D1 500 万行读取和 10 万行写入/日，账号总存储 5GB。读取一页发起一次 D1 批查询，最多九条有界索引查询，成功签名请求通常为挑战、操作和可能的 CORS 预检。D1 写入还包括索引、配额和过期清理。预生产限制每分钟每边缘节点每 IP 约 60 次动态请求，每天最多接受 2,300 次签名操作。只靠近似的边缘限流无法给公开读流量承诺总量。上线前在 Worker Analytics 和 D1 Row Metrics 记录 CPU 与实际行读写，参考每日额度的 50%/70%/85%/95% 分级观察并用上线开关限制高峰。Free 用完由 Cloudflare 停止服务。该实现使用 Workers 和 D1，未配置 TURN、SFU、R2 或付费兜底。[Workers Free](https://developers.cloudflare.com/workers/platform/pricing/) · [D1 Free](https://developers.cloudflare.com/d1/platform/pricing/) · [边缘限流语义](https://developers.cloudflare.com/workers/runtime-apis/bindings/rate-limit/)

## 实时偶遇预留契约

异步切片验收后，#105 先做双人偶遇。按相邻海区和地图版本发现候选。独立 Worker 将短期、经签名的会话加入请求路由到可休眠 SQLite Durable Objects。DO 仅保留有界候选、显式邀请和约 90 秒的租约，连接使用 WebSocket Hibernation。退出联机、跨海区、标签页隐藏和客户端故障应能让旧会话过期。注册、续约与断线重连采取有界退避，客户端按会话代次丢弃旧响应。[LonelySky DO 信令](https://github.com/Ares-X/LonelySky/blob/d29858f322f735e122ef45c9c524f0ce104f5200/backend/realtime-rendezvous.js) · [Cloudflare WebSocket Hibernation](https://developers.cloudflare.com/durable-objects/best-practices/websockets/)

实时使用 WebRTC DataChannel 和 STUN。控制动作使用可靠通道，低频船位使用可丢弃、带序号的通道。船只状态包括有限位置、船型、航向、航速与帆态。远端船在本地插值，按当前波面放置，使用低细节模型。世界环绕使用相对本机的最短横向距离。快航倍率、时间与天气保持本机属性，只有双方接受同一个版本化共享海况会话才临时同步。停止、拒绝或掉线时恢复原先的本地设置。直连失败仍可使用航点和漂流瓶。实时时钟、船位、资产和收益均不写进社区 D1。[LonelySky 船位通道](https://github.com/Ares-X/LonelySky/blob/d29858f322f735e122ef45c9c524f0ce104f5200/docs/webrtc-pose-channel.md)

## 验收入口

- `npm run check` 包含签名、重放、越权、限流、环绕分页和过期测试。
- `npm test -- chart-share community-bottles` 检查离线链接和两个浏览器上下文的漂流瓶流程。设置 `LONELYSAIL_STAGING_URL=https://lonelysail-staging.pages.dev` 可用同一流程验证预生产，测试会撤回自己发布的短笺。
- 实时进入预生产前增加双真机、跨网络及不同 NAT 的连接和异常回退验证。用同机位采样单机、空闲在线、同屏远端船的帧时、内存和网络流量。当前漂流瓶切片没有同屏远端船，浏览器模拟移动设备也无法代替真实手机性能测试。
