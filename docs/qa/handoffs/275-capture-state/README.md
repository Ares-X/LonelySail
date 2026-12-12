# #275：固定实际雨量、倒影与船灯输入
仅 Codex 交接，不是可合入分支。基线 `c33475df74a1b98bc827370445f5fae5461c9a5a`。先读 AGENTS.md。此目录只存文件，补丁未应用。始终使用一个已有工作树或隔离的临时源码归档，不改用户树；需要设备时另经授权独占。
    
- 窄补丁只改 `tools/webgpu/golden-scenes.cjs` (+32/-7)，保留报告旧字段、原矩阵和逐字节门槛，与 [#629](https://github.com/Ares-X/LonelySail/pull/629) 的失败留图互补，独立提交。
- 实测：CPU 捕获/状态/PNG 回归能区分实际雨量、镜面宽高/层级、雨中船灯强度的漂移；同状态差一像素仍拒绝，#629 留三图。原版与补丁的官方自测通过，15 场计划逐字节相同。隔离 `npm run check` 150/150（末行 duration_ms 26846.687191），`npm run smoke:changed -- --list` 只选 Wiki 与 departure，**未实跑**，无真 GPU 画面。
- 不要把校验 `W.rain > .001` 误写成照明已经实拍；照明按实际雨着色器所取船灯验证，保留无雨/灯关负控，真实差异从正式报告单独说明。与港口镜面差异无关。
- 先按 `SHA256SUMS` 核文件，然后在精确基线执行 `git apply --check <绝对路径>/capture-state.patch`。CPU 夹具在临时目录内运行：将原基线与 #629 16873a1bb43f996927362059b5200c93897e4323 的 `tools/webgpu/golden-scenes.cjs` 分别放入 `stock/tools/webgpu/`、`head/tools/webgpu/`；复制到 `candidate/`、`headplus/` 的相同路径并分别应用差异；将 `state-regression.cjs` 放在四臂父目录，执行 `node state-regression.cjs <精确 c334 源码目录>`。夹具仅模拟图像读回，不是浏览器 smoke。
- 正式验收用官方 `npm run check`、`npm run smoke:changed` 并保留退出码和原始末行；按 #275 再做真实动态雨灯与镜面状态验证。不降门槛、不改着色器、不要直接合入或部署本分支。
