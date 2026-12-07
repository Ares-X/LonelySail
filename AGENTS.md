# 《孤帆》项目规范

## 开发、预生产与发布

- 从最新的 `release/next` 创建工作分支。功能、修复、素材及文档 PR 均以 `release/next` 为目标，例如 `gh pr create --base release/next`。每项改动经相关检查后即可合入，供线上试玩。
- `release/next` 更新后，GitHub Actions 使用 Wrangler 构建并发布到 [Cloudflare Pages 预生产试玩站](https://lonelysail-staging.pages.dev/)。该站和[正式站](https://lonelysail.app/)使用独立域名，浏览器存档各自保存。
- `main` 更新后，同一工作流发布到 [Cloudflare Pages 正式站](https://lonelysail.app/)。把已在预生产环境一起验收的改动组成一个大版本，通过本仓库的 `release/next → main` 发布 PR 晋级。发布说明列出玩家可见的变化、预生产验收结果和候选提交。日常修复随下一批发布。
- 官网、海图分享及玩家文档统一使用 `https://lonelysail.app/`。预生产试玩使用 `https://lonelysail-staging.pages.dev/`。域名退役时移除旧链接和跳转。
- 在预生产地址验证网页入口和受影响的玩法。涉及存档时，用测试账户验证升级与恢复；涉及离线版时，另从生成的 HTML 断网启动。交付时分别说明预生产和生产的实际版本。
- 长期保留 `main` 和 `release/next`。清理工作分支前，确认改动已进入目标分支，或独有成果已妥善保留，同时核对是否仍有开放 PR、活跃工作树或未提交文件。

## 美术资产复用

新增或改善模型、道具、动物、植被和建筑时，先查[项目素材索引](assets/catalog.json)，再按实际玩法和镜头查找允许修改、商用及随游戏分发的现成素材。优先改造合适的模型与材质；找不到符合画质、性能或许可要求的素材，或程序化实现明显更合适时，再自行制作，并在 PR 说明理由。

只提交游戏使用的最终资产，记录作者、来源、许可和改动。网页使用项目自己的资源，离线版包含相同资产。实际验收应从游戏入口检查比例、光照、遮挡和性能。更多细节见[素材指南](docs/asset-library.md)。
