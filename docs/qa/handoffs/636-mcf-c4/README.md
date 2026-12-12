# 《孤帆》私有 CPU 交接：mcF C4 镜面水线

**候选未通过**。基线为公开 `Ares-X/LonelySail@c33475df74a1b98bc827370445f5fae5461c9a5a`（tree `91d71e1c0a3da7b03c65ebf0389298cfa1fee317`）。历史 C3 在 Mac 的全水上组三角形仍差 253/230400 个 RGBA16F 像素；未保存该轮隔离像素原位，原因未知。新 C4 只删除镜面专用片元的 flag、保留相同水线谓词。纯 CPU 验案已过，在只读 Dot Cloud 上新 C4 **没有真正生成 GLSL ES300 或离线游戏，也没有运行浏览器或 GPU**。包中的构建脚本供下一位在有正常写权限的工作区执行。

## 文件和范围
- `A.patch`, `B.patch`, `C-r2-only.patch`, `C3-over-R2.patch`：已核对精确历史 QA 源差量。与正式游戏、正式资产与线上网站无关。
- `C4-over-C3.patch`：唯一新增改动。保持原 main/vert 和既有 vSceneWorld 插值/单面剔除。镜面源 SHA-256 `052a3224d718dad96d6dd47dc74b293fa960b9fc64bef153e7c87be873d29a2c`，经原 minifier 后 `6bc1394198e672952ab9ad9b11b94f95927a6c43605d901fcd71bf6361940e76`。
- `cpu-fixture.cjs`：现已实跑的只读 CPU + GLSL 历史/反例摘要另见 `evidence.md`；要复跑 CPU 仿真用三份旧输入归档见命令。下文 CPU-only 构建则从公开 git 和可核对正式素材恢复，无须旧私有归档。
- `build-c4.sh`, `build-c4.cjs`, `run-c4-native.cjs`, `reference.json`, `SHA256SUMS`：新的一次构建/验收接线；本包做过脚本解析与比较器正负控，未全流程实跑。镜面诊断保留原 runner strict 门，添加原始捕获和报告，不降低门槛。不包含 HTML、GLB、照片、个人路径、凭据或私有原始回执。

## 在可写的 CPU 工作区先做
1. 验证 ZIP 的外部 SHA-256，再解压和检查 `sha256sum -c SHA256SUMS`（macOS 也可 `shasum -a 256 -c SHA256SUMS`）。不要以管理员或写现行个人树。需要 Node v24.24.0、Naga 30.0.2、基线的 lock 安装完依赖（Playwright Core 1.65.2），以及公开正式 manifest 锁定的 47 项素材。取这些到你获准的 scratch，例如从公开 clone 定位基线，常规 `npm ci` / `npm run assets:prepare`；这一阶段不要运行任何图形检查，也不要启动新服务器。精确准备好的同基线材料路径可以和 STOCK 相同。
2. 从公开仓库旧提交 `c075ec6c14c11d333844d8e678fa0102582b3ee3` 取 `art/studio/starter-sloop/v1-weathered/model.glb`，SHA-256 必须 `41034c6c1c1a4d38b0ea2ceb030ad41717e442c4682e6397b9268c86228e0b2f`。历史路径不可访问时停止，不用生产船或其他 v1/v2 替代。可用 `git show c075ec6c14c11d333844d8e678fa0102582b3ee3:art/studio/starter-sloop/v1-weathered/model.glb > "$FRESH_TMP/starter.glb"`；如果是 Git LFS pointer，必须用授权 Git LFS 方式拿原对象并验证完全同 SHA。
3. `bash build-c4.sh "$STOCK" "$PREPARED_ASSETS" "$FRESH_TMP/starter.glb" "$FRESH_TMP/c4-output"`。最后一个目录必须不存在且在所有 worktree 之外。脚本用 `git archive`，不新增 worktree 、分支或 commit，不改原仓。核对 47/47 exact 正式资源后不走网络。它在 C4 对原版 `node tools/wgsl-glsl.cjs` 和官方 QA `renderBuild(false, {diagnostics:true})` 分别跑，核对 98 个输出中共享 97 个逐字节、原 PBR/绑定、镜面独有尾句和 400B/30 字段/7 绑定。A/R1 的 HTML 按保留历史 SHA 硬验证；历史原始构建没法重现就停，不从不同缓冲/编译器版本拿图背书。C4 产物的 SHA 只在真正生成后由脚本记载，包内没有预造。结束会执行 `MCF_PREFLIGHT_ONLY=1`，不是设备测试。
4. 只读 CPU 仿真复跑：仅在你已获准拿到实际 R1/R2/C3 输入归档时，`node cpu-fixture.cjs "$STOCK" "$R1_TGZ" "$R2_TGZ" "$C3_TGZ"`。CPU 夹具用不落盘 overlay，并需要 Pillow。它不是第 3 步的正式 Naga ES300 输出。

## 必须另获 GPU 时间窗，当前禁止运行
```
MCF_STOCK_SOURCE="$STOCK" MCF_DEVICE_WINDOW=approved CHROME_CHANNEL=chrome \
  node run-c4-native.cjs "$FRESH_TMP/c4-output/refs" "$FRESH_TMP/c4-output/c4" "$FRESH_TMP/new-native-receipts"
```
不使用个人浏览器、先确认 GPU 设备调度与锁、仅读原工作树。保持原 Mac renderer (Apple Metal-3/非 fallback，同 Chromium 版) 的 A/R1/C4 三臂，或先报不同硬件不可与旧数据直接比、多设备分开。不得 re-run 旧 C3 以代替 C4；旧 C3 只作材料和签名历史。

这次假设证伪为不复写 416 B 镜面旗时，原材料全水上输出能否恢复完全相等。仍要求真非 QA 自动首帧 composite、额外模块同步/异步管线/draw 为零及实际旧 cF/cD 正控；旧 cargo 真像素、相同 clock/fence、同版本复拍、摘资产恢复背景，A/R1/C4 无探针 3 目标精确；关闭镜面探针三目标差异零，完全水下 C4 vs 空场零而 R1 正，跨线 C4 vs 空场正且与 R1 不同，完全水上 584 面逐字节零（不是最大容差）。各组 raw RGBA16F 以 gzip 留写到新的授权回执目录，原像素与逐通道变化指标证据必须在判定前存档，不使用 debug PNG 比较。持锁的额外混合面独立门始终未跑：原 776 面未切网格，非遮挡正水区的颜色/alpha严格不变，正负 grazing 姿态和真实横摇/升沉拉过水线、轮廓无假影。不能只为通过而把纯水上分组改用 R1。当前 runner 完成探针仍用 exit 2/明确 HOLD，不能宣称可用或发布；另行设计加强的混合、擦线、运动测试。只清本次私有临时树和运行生成物，不动固定树、他人测试、任何正式发布或 GitHub。

