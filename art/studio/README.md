# Asset Studio

独立素材展示站，源数据在同一仓库，随 release/next 更新，无需游戏发布。

- `npm run asset:studio`：构建并在 http://127.0.0.1:4174/ 本地预览。
- `npm run build:assets`：构建 dist-assets；`npm run check:assets` 校验真实文件、hash、manifest 和独立入口。
- Cloudflare 一次性创建 Pages direct-upload project `lonelysail-assets`，production branch 为 `release/next`，确保现有 cloudflare-staging environment 的 Pages token 可写该项目，然后在项目中绑定 `assets.lonelysail.app`。合并后 cloudflare-assets.yml 自动部署；没有实际完成项目创建或绑定前不要声称域名已经上线。
- 正式模型继续在 assets/catalog.json 登记，自动进入工作室，不复制第二份记录。只需预览的候选在 art/studio/catalog.json 维护，状态为效果图、建模中或待集成。每条包含 id/title/category/status/description，images 数组含 file/label，存在实际 GLB 时可加 model（art/studio/ 下的相对仓库路径）。参考图可独立发布，无需等待模型。
- 候选图片路径须在 art/studio/（现有游戏截图例外为 assets/discover/）；只提交明确可公开的图和 GLB。站点无登录，noindex 不等于隐私保护；不要放 Blender 源文件或密钥。模型超过 Pages 单文件限制时单独评估。
- 黑珍珠号当前条目展示的是仓库现有游戏截图，不是新 GLB 或本次聊天生成的参考图。后者需要将实际图片提交到 art/studio 并登记，不能假称已上传。
- 预览用 Three.js WebGPU，复用 GLTF 解析/释放，非生产引擎。GLB 动画使用真实 clip，独立光照不模拟游戏海况。没有 WebGPU 仍可浏览图片和信息。首版暂不提供新旧程序化船与 GLB 同屏 A/B、真实 LOD 切换、纹理 GPU 内存估算；待实际船模数据与 WebGPU 真机验证后完善。
