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

## 部署与费用边界

静态站由 Pages 工作流发布。预生产使用 `api-staging.lonelysail.app`，只接受 `https://lonelysail-staging.pages.dev`。正式环境使用 `api.lonelysail.app`，只接受 `https://lonelysail.app`。两套环境各有 Worker、D1、SQLite Durable Object 命名空间、边缘限流命名空间及签名密钥，共用 LonelySail 专用账户的 Workers Free 配额。玩家存档与匿名身份随站点 origin 保存在浏览器。

Worker 发布使用 Cloudflare CLI 和项目现有的 esbuild。先确认 CLI 的账户与 Workers Free 订阅。为所选环境应用 D1 迁移，并使用同一环境生成部署产物。

```sh
export CLOUDFLARE_ACCOUNT_ID="$(gh variable get CLOUDFLARE_ACCOUNT_ID)"
environment=staging # 正式环境使用 production
export LONELYSAIL_BOTTLES_DATABASE_ID='<所选环境的 D1 UUID>'
cf d1 migrations apply "$LONELYSAIL_BOTTLES_DATABASE_ID" --dir backend/migrations
community_build="$(mktemp -d)"
node backend/prepare-community.cjs "$environment" "$community_build"
(cd "$community_build" && cf deploy --prebuilt --dry-run --no-provision)
(cd "$community_build" && cf deploy --prebuilt --no-provision)
```

首次发布时，在最后一条命令通过 `--secrets-file` 提供含独立高熵 `CHALLENGE_SECRET` 的受限权限临时 JSON 文件。后续发布沿用该环境已注入的密钥。以对应站点 `Origin` 分别验证 `GET /v1/health` 与 `GET /v1/encounters/health` 后，在 GitHub 对应的 `cloudflare-staging` 或 `cloudflare-production` 环境配置 `LONELYSAIL_COMMUNITY_API`。正式网页随 `release/next → main` 发布接入。Worker 发布与 Pages 发布独立，兼容的 API 更新可先发布 Worker。设置 `LONELYSAIL_COMMUNITY_ENABLED=false` 重新部署 Worker 会暂停动态 API，`LONELYSAIL_ENCOUNTERS_ENABLED=false` 可单独暂停偶遇。删除网页的环境变量并重新部署可隐藏整个入口。

审核员可在专用 D1 按 `reports.created_at` 查看举报并以 `bottle_id` 关联短笺。确认需要下架时，向对应 `bottles.id` 设置毫秒时间戳 `hidden_at`，作者仍可查看和撤回。服务每 30 分钟按有效期索引批量清理过期数据。

现行 Cloudflare Free 上限为 Workers 100,000 请求/日、每次 10ms CPU，D1 500 万行读取和 10 万行写入/日，账号总存储 5GB。读取一页发起一次 D1 批查询，最多九条有界索引查询，成功签名请求通常为挑战、操作和可能的 CORS 预检。D1 写入还包括索引、配额和过期清理。预生产限制每分钟每边缘节点每 IP 约 60 次动态请求，每天最多接受 2,300 次签名操作。只靠近似的边缘限流无法给公开读流量承诺总量。上线前在 Worker Analytics 和 D1 Row Metrics 记录 CPU 与实际行读写，参考每日额度的 50%/70%/85%/95% 分级观察并用上线开关限制高峰。Free 用完由 Cloudflare 停止服务。Cloudflare 承载 Workers、D1 和签名信令，好友中继使用单独的 ExpressTURN 免费档。[Workers Free](https://developers.cloudflare.com/workers/platform/pricing/) · [D1 Free](https://developers.cloudflare.com/d1/platform/pricing/) · [边缘限流语义](https://developers.cloudflare.com/workers/runtime-apis/bindings/rate-limit/)

## 双人实时偶遇

「海图 → 海上偶遇」由玩家在每次航行中主动开启。正常速度自由航行时才加入发现。离开、切到后台、断网、进入特殊场景或使用快航/循标时，客户端关闭当前发现和船位连接。回到可用航行状态后可恢复当前标签页已同意的搜寻。关闭偶遇后停止网络请求和重试。两个浏览器各自运行原有的风浪、时间、船体物理和航簿。

| 接口 | 用途 |
| --- | --- |
| `GET /v1/encounters/health` | 试玩站检查功能开关及信令绑定。 |
| `GET /v1/encounters/challenge` | 取得偶遇协议域独有的短期签名挑战。匿名密钥与漂流瓶共用，签名和凭证各自隔离。 |
| `POST /v1/encounters/ticket` | 验证 P-256 签名，发放 30 秒、一次性的连接票据。 |
| `WSS /v1/encounters/socket` | Cloudflare Worker 复核 Origin，通过子协议传递票据。SQLite Durable Object 验票并保持可休眠信令。 |

预生产世界版本 1 使用一个有界协调器，最多接入 48 个连接。每个签名身份保留一个会话，每个会话最多配对一艘船。客户端按 2,400 米格发送粗略海区，约每 25 秒续约。服务端在本格和相邻格中配对，兼容东西环绕，租约 90 秒。连接退出或越出兴趣区时释放配对。协商失败后的冷却、连接代次及有界退避抑制重复握手。协调器把粗海区和配对放在短期 WebSocket 附件，SQLite 仅保存待用票据和防重放记录。[LonelySky DO 信令](https://github.com/Ares-X/LonelySky/blob/d29858f322f735e122ef45c9c524f0ce104f5200/backend/realtime-rendezvous.js) · [Cloudflare WebSocket Hibernation](https://developers.cloudflare.com/durable-objects/best-practices/websockets/)

双方只交换一次完整 offer 和 answer。ICE 只配置 Cloudflare STUN，直连可能向对端暴露网络地址。直连失败时继续单机航行。连通后水平位置、船型、航向和帆态每秒最多发送两次，经无序、零重传的 DataChannel 直达对端，附带单连接序号。信令服务只收海区与握手信息。对端限制单帧大小和输入频率，过期姿态自动消失。WebGL2 使用现有船型截面生成低细节船影，插值使用世界短弧，本地采样波面浮动。远端实体不会改变本船物理、任务或经济。传输层直接移植 LonelySky 的丢弃积压样本、序号检查、UTF-8 帧限长、通道属性校验与当前 ICE 路径读取。孤帆沿用自己的船位数据和 v1 信令格式。 [LonelySky 原生传输源码](https://github.com/Ares-X/LonelySky/blob/d29858f322f735e122ef45c9c524f0ce104f5200/src/native-broker-transport.js) · [LonelySky 船位通道](https://github.com/Ares-X/LonelySky/blob/d29858f322f735e122ef45c9c524f0ce104f5200/docs/webrtc-pose-channel.md) · [Cloudflare STUN](https://developers.cloudflare.com/realtime/turn/faq/)

偶遇和漂流瓶共用各自环境的 Worker 域名。设置 `LONELYSAIL_ENCOUNTERS_ENABLED=false` 重发 Worker 可单独暂停偶遇。费用按首次挑战和握手、DO 票据/租约操作、入站 WebSocket 消息与告警计量。连续 1 小时约 144 条续约/客户端。以 48 人全天在线估算，心跳约折合 8,300 次 DO 计费请求/日，另含握手、海区变化、SQLite 操作和告警。船位数据不会增加服务端帧流量。最终容量取决于边缘请求、DO 时长、SQLite 行操作及真实连接成功率。[Durable Objects 计费](https://developers.cloudflare.com/durable-objects/platform/pricing/)

## 好友结伴

在安全水域按正常速度启航后，从「海图 → 海上偶遇 → 邀请朋友」复制私人链接。链接携带同一部署的随机邀请码和当时的游戏内会合坐标，存放在 URL 片段。朋友打开链接会预览在会合点附近的独立试航，点击「加入结伴」后才启动签名信令和 WebRTC。房主继续自己的航程。访客的试航和正式航程使用各自的存档。邀请流程参考 LonelySky 的链接预览、主动加入和私人房间。 [LonelySky 邀请界面](https://github.com/Ares-X/LonelySky/blob/d29858f322f735e122ef45c9c524f0ce104f5200/src/ui.js#L1034-L1077) · [LonelySky 私人邀请](https://github.com/Ares-X/LonelySky/blob/d29858f322f735e122ef45c9c524f0ce104f5200/docs/public-turn-invitations-20261118.md)

原有签名 WebSocket 新增 `invite-create`、带邀请码的 `join` 与 `invite-revoke`。协调器为房主保留一个房间，邀请发出后 15 分钟内可由首位访客占用第二个席位，随后房间在创建后 6 小时内仅允许原有双方凭各自签名身份重连。房主可以提前撤销。私人信令只按邀请码配对，不发送公开偶遇的格子或精确船位。船位继续沿用 WebRTC DataChannel。

好友结伴和公开偶遇都先用 STUN 建立 WebRTC P2P。好友房间中，双方首次直连失败后可各发送一次 `turn-request`。服务端收到同一房间双方请求后，分配新的协商 ID，并提供 ExpressTURN Free 的 UDP 和 TCP 地址。备用连接仍允许 ICE 选择直连。只有实际选中中继，界面才显示「已通过免费中继与朋友联机」。公开偶遇继续使用直连。

发布 Worker 时，可用 `LONELYSAIL_ENCOUNTER_RELAY_ENABLED=true` 为目标环境启用备用中继，并通过 `ENCOUNTER_EXPRESSTURN` Secret 提供 JSON 字段 `endpoint`、`username`、`password`，endpoint 使用 `free.expressturn.com:3478`。默认关闭。ExpressTURN Free 使用长期凭据，备用连接的浏览器可读取它。同一账号共用服务商标注的每月 1,000 GB。关闭应用开关会停止向新会话提供凭据；静态凭据的作废由供应商管理。 [ExpressTURN Free](https://www.expressturn.com/) · [LonelySky ExpressTURN 记录](https://github.com/Ares-X/LonelySky/blob/d29858f322f735e122ef45c9c524f0ce104f5200/docs/turn-operations-20261117.md#expressturn)

## 验收入口

- `npm run check` 包含签名、重放、越权、限流、环绕分页和过期测试。
- `npm test -- chart-share community-bottles` 检查离线链接和两个浏览器上下文的漂流瓶流程。设置 `LONELYSAIL_COMMUNITY_TEST_URL` 可用同一流程验证预生产或正式站，测试会撤回自己发布的短笺。
- `LONELYSAIL_ENCOUNTER_URL=https://lonelysail-staging.pages.dev node tools/encounters-e2e.cjs` 从正式游戏入口检查两浏览器实连、海区环绕、船位和帆态、退区、断网恢复及主动关闭。它通过 WebRTC 统计核对实际候选路径。可选 `LONELYSAIL_ENCOUNTER_CAPTURES` 保存屏幕截图。
- `LONELYSAIL_ENCOUNTER_URL=https://lonelysail-staging.pages.dev node tools/encounter-invites-e2e.cjs` 检查浏览器邀请、主动加入、P2P 船位同步、断网重连、第三人拒绝和房主撤销。
- 使用同一验收命令并设置 `LONELYSAIL_ENCOUNTER_TEST_TURN=1`，在两端浏览器禁用直连候选，检查直连失败后才接到备用配置、双方实际中继同步船位和房主撤销。
- 跨运营商、不同 NAT、手机真机及同屏远端船的帧时仍需独立验收。可将上述验收命令指向正式站，漂流瓶测试会撤回自己发布的测试内容。
