# Asset Studio

独立素材展示站，源数据在同一仓库，随 release/next 更新，无需游戏发布。

- `npm run asset:studio`：构建并在 http://127.0.0.1:4174/ 本地预览。
- `npm run build:assets`：构建 dist-assets；`npm run check:assets` 校验真实文件、hash、manifest 和独立入口。
- Cloudflare 一次性创建 Pages direct-upload project `lonelysail-assets`，production branch 为 `release/next`，确保现有 cloudflare-staging environment 的 Pages token 可写该项目，然后在项目中绑定 `assets.lonelysail.app`。合并后 cloudflare-assets.yml 自动部署；没有实际完成项目创建或绑定前不要声称域名已经上线。
- 正式模型继续在 assets/catalog.json 登记，自动进入工作室「正式」分类，代表当前开发版资产库而非 main 已发布版本；不复制第二份记录。候选在 art/studio/catalog.json 维护，状态可为参考阶段、效果图、建模中、待审核、待集成。
- 草稿记录使用稳定素材 id + 独立 version（小写字母、数字、连字符），另含 title/category/status/description，images 数组含 file/label，存在实际 GLB 时可加 model（art/studio/ 下的相对仓库路径）；可记录 author/license/source/issue。待集成必须有真实 GLB。同一正式 id 可有多个草稿版本，页面提供关联版本切换；版本 URL 如 ?asset=black-pearl--reference-01，原 ?asset=black-pearl 可解析当前匹配素材。正式版本由真实文件 SHA 标识。
- 只有显式 `"publish": true` 的草稿才会进入公开素材站；缺失或 false 均不发布，也不复制其媒体。参考图可以独立发布。草稿/正式是游戏集成状态，不是权限；本仓库是公开仓库，不能用此字段隐藏 Git 历史或实现保密。真正私有的制作源文件留在本地或单独私有仓库。
- 通过验收的候选由 PR 把优化 GLB/必要纹理与游戏接入代码一起纳入现有 assets/、更新 catalog 真实 hash/许可/尺寸等并跑原资产及游戏回归；不以网页按钮直接改游戏状态。已采纳的候选版本可保留作对照，取消展示时设 publish:false。无需 Git submodule、后台写接口或持久素材分支。
- 候选图片路径须在 art/studio/（现有游戏截图例外为 assets/discover/）；只提交明确可公开的图和 GLB。站点无登录，noindex 不等于隐私保护；不要放 Blender 源文件或密钥。模型超过 Pages 单文件限制时单独评估。
- 黑珍珠号当前条目展示的是仓库现有游戏截图，不是新 GLB 或本次聊天生成的参考图。后者需要将实际图片提交到 art/studio 并登记，不能假称已上传。
- 预览用 Three.js WebGPU，复用 GLTF 解析/释放，非生产引擎。GLB 动画使用真实 clip，独立光照不模拟游戏海况。没有 WebGPU 仍可浏览图片和信息。首版暂不提供新旧程序化船与 GLB 同屏 A/B、真实 LOD 切换、纹理 GPU 内存估算；待实际船模数据与 WebGPU 真机验证后完善。
