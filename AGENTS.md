# 《孤帆》项目规范

## 开发、预生产与发布

- 从最新的 `release/next` 创建工作分支。功能、修复、素材及文档 PR 均以 `release/next` 为目标，例如 `gh pr create --base release/next`。每项改动经相关检查后即可合入，供线上试玩。
- `release/next` 更新后，GitHub Actions 使用 Wrangler 构建并发布到 [Cloudflare Pages 预生产试玩站](https://lonelysail-staging.pages.dev/)。该站和[正式站](https://lonelysail.app/)使用独立域名，浏览器存档各自保存。
- `main` 更新后，同一工作流发布到 [Cloudflare Pages 正式站](https://lonelysail.app/)。把已在预生产环境一起验收的改动组成一个大版本，通过本仓库的 `release/next → main` 发布 PR 晋级。发布说明列出玩家可见的变化、预生产验收结果和候选提交。日常修复随下一批发布。
- 每次生产发布都要同步更新官网全部现有语言的更新记录（`changelog`）、开发日志（`journal`）和路线图（`roadmap`）。更新记录写玩家能看到的变化，开发日志记录实现或验证，路线图说明本批完成的事项和后续安排。必过的 `Release from staging` 检查比较当前 `main` 与 PR 合并结果；部署前再与上一成功生产版本核对。可在本地运行 `node tools/check-release-docs.cjs origin/main HEAD` 查看缺项。
- 游戏与海图分享使用 `https://lonelysail.app/`，官网、指南、开发日志、更新记录和路线图使用 `https://wiki.lonelysail.app/`。官网由独立的 `lonelysail-wiki` Pages 项目从 `release/next` 发布，使用 `npm run build:wiki` 构建至 `dist-wiki/`。预生产试玩使用 `https://lonelysail-staging.pages.dev/`。域名退役时移除旧链接和跳转。
- 在预生产地址验证网页入口和受影响的玩法。涉及存档时，用测试账户验证升级与恢复；涉及离线版时，另从生成的 HTML 断网启动。交付时分别说明预生产和生产的实际版本。
- 长期保留 `main` 和 `release/next`。

## 本地收尾与清理

- 清理属于任务交付。任务结束前检查本任务创建的工作树、分支、临时目录和生成物。确认改动已合入或已获准放弃，且没有开放 PR、活跃进程、其他聊天占用、未提交改动或唯一的未合入成果后，用 `git worktree remove` 移除工作树，并删除已合入且无其他用途的本地分支。
- 删除本任务不再使用的依赖副本、构建和测试目录、下载缓存、临时脚本及重复截图。必须留存的验收证据集中保留一份。只清理能确认属于本任务的路径，保护用户文件、其他聊天的工作及 Git 恢复引用。
- 提交前移除本任务遗留的废弃实现、未使用的模块和调试入口。删除前核对调用者、构建入口和相关测试，涉及玩家功能的改动走正常验证流程。收尾时重新检查工作树和临时目录，记录需要继续保留的成果及原因。

## 美术资产复用

新增或改善模型、道具、动物、植被和建筑时，先查[项目素材索引](assets/catalog.json)，再按实际玩法和镜头查找允许修改、商用及随游戏分发的现成素材。优先改造合适的模型与材质；找不到符合画质、性能或许可要求的素材，或程序化实现明显更合适时，再自行制作，并在 PR 说明理由。

只提交游戏使用的最终资产，记录作者、来源、许可和改动。网页使用项目自己的资源，离线版包含相同资产。实际验收应从游戏入口检查比例、光照、遮挡和性能。更多细节见[素材指南](docs/asset-library.md)。
