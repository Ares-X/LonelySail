# #322 · 第九盏灯：可运行交接原型（非生产功能）

这是给 Claude/Codex 的实际半成品，目标是避免重新阅读长篇 Issue 并人工转写。独立工具不进入游戏 bundle，不新建运行时引擎，不改变真实存档、经济、地图、天气或图形。**本分支保持 Draft；不要直接作为游戏功能合入。** 将实际接入的部分迁移到拥有行为的现有模块，删除临时原型/重复资料，遵循 AGENTS.md。内容是 #322 v1.2 的设计快照（2026-12-08T18:53:55Z），不是玩家已可领取的任务。

## 直接运行

```sh
node tools/story-prototype/check.mjs
```

不需要 npm install，无第三方依赖。11项检查覆盖82条稳定ID（44支线、8异闻、8区域事业、6关系、6调查、10远征），地区ID映射、阶段拆分、预览隔离、证据去重、早发现、东西线任一与安全档案替代、保存往返、首章不同职业。catalog.mjs 的 action/outcome 为原设计文本，stages 是结构化候选，**不是触发器、奖励或已实现的世界设施**。每个记录 status=design，等到真实领域动作实现并实测再接入正式任务目录。避免再次从 Markdown 人工复制。未拆解的单段故事保留实际行动和退路在 action/outcome 中。

## 可直接复用的最小主线代码

progress.mjs: initialStory(), setPrologue(), recordClue(), deriveProgress(), finishHomecoming()。纯函数不发银币、不操控物理、不持有 DOM。每条证据按 stable ID + 来源类型 + 原领域记录引用保存；重复事件幂等，先行发现不丢；任选东/西关键证据和旧信/港口档案可得到北冕路线，早期取得最后手记也可回认，归帆只能在证据充分后完成。恐怖效果不是条件。goals 最多3条可选建议，不自动追踪、不设地图锁。

接入前把 fixture source/ref 换为**领域已完成的真实事件与记录**，不能允许玩家自行伪造输入；原型 mode 只区分 voyage/preview，不替代现有权限与试航判断。正式剧情存档需要 AccountSchema 边界校验、迁移和 Ledger 事务；不额外建数据库。主线奖励（若任何）须和领域交易或一次性领取在同一事务，不在 recordClue 发奖励。新旧档、图形恢复、跨标签、低画质及离线真机仍待测试。

## 实际接入位置（核对 release/next）

| 工作 | 复用现有入口 | 交接说明 |
|---|---|---|
| 首次序章/跳过/恢复 | src/startup/voyage.js startVoyage/setSail，src/startup/cover.js，src/startup/ledger.js，src/voyage/catalog.js | 必须先等 Ledger.loaded 判断新/旧正式档；不覆盖旧船位/场景预览/邀请/图形恢复。安全出生点、真实靠港和渲染需实际验收。 |
| 首次靠港三选一 | src/harbour/port-office.js open/visit/mark，已有 freight/market/tackle/shipyard 页签 | 直接复用实际港务和船坞；自由航行关闭对话。避免新建假的交易按钮。 |
| 持久化 | src/storage/account-schema.js fresh/readAccount，src/storage/ledger.js Ledger.change，src/storage/account-records.js | 先只落需要的 story 字段，旧档补默认但不重发钱；记录已提交证据，勿复制鱼谱/账本。 |
| 领域事实 | src/harbour/freight.js、src/harbour/contract-catalog.js、src/harbour/shore-salvage.js、src/fishing/catch-journal.js、src/journal/naturalist.js、src/journal/archaeology.js | 只在实际成功的领域事件之后提交 clue；勿在刷新、进入面板或每帧触发。 |
| 显示 | src/journal/voyage-journal.js、src/journal/voyage-log.js、src/harbour/port-office.js | 从 deriveProgress 读取摘要；不替换现有航海日志，追踪可关闭。 |
| 美术 | #322 四张已嵌入标准图、assets/catalog.json | 参考图非运行时资产；不要把四张大板全预载进序章。 |

### 第一个可合入的垂直切片

1. 首次新档进入雨中白鹭，真实驾驶到灯岬；确保可跳过、失败重试、低档可辨灯。
2. 使用现有港务提供送信/垂钓/自由出航三个真实入口；以真实领域动作提交 coastal_activity，守望人信提交 keeper_letter。先完成两个 clue 的实际显示/旧档兼容。
3. 下一步接 pine_log、mail_dates 证据和日志，复用现有营火/邮班；这才是 M1。
4. 后续实现东/西、北冕、归帆及其它记录；不要因 catalog 包含82项就并行实现全部。待依赖完成再把对应项标为 playable。

**验收状态：** 独立数据/逻辑检查可运行；没有浏览器真机、完整仓库构建、存档迁移或生产部署。只有原型逻辑，不声明已经有玩家可见剧情。关联 #322，不能关闭原 Issue。
