# #297：备用画质预热后移，Mac 恢复验收交接

**未合入。** 本目录只交接原候选补丁，不是产品分支。适用公开基线 `c33475df74a1b98bc827370445f5fae5461c9a5a`，候选只动 `src/render/startup.js` 和 `src/render/coordinator.js`（+16 / −9）。在普通航行中，两个备用 MSAA 档 SKY 管线请求移至第一次真实场景提交后的下一个 rAF。这不保证到达合成器或显示器，也不证明提速，可能把工作移到后续帧。手动画质选择、既有低档回退、观察者和 `?test` 的原路径仍分别走原入口。未改着色器、起航等待条件、离线协议、数据或恢复实现。

## 在既有干净测试工作树应用原补丁

工作树必须是专用于验收的干净树、HEAD 为上述基线。不要重置有用户工作在做的目录，不要额外建工作树。如果 `release/next` 已前移，先记录原 SHA 对照，不把新基线重新应用的结果与旧结果混记。仓库依赖按固定版本 Node 24 / Naga 30.0.2 准备。

```bash
set -o pipefail
BASE=c33475df74a1b98bc827370445f5fae5461c9a5a
git fetch origin refs/heads/handoff/297-passive-tier || exit 1
REF=$(git rev-parse FETCH_HEAD)
KIT=docs/qa/handoffs/297-passive-tier
test "$(git rev-parse HEAD)" = "$BASE" && test -z "$(git status --porcelain)" || exit 1
RUN=$(mktemp -d)
git archive "$REF" "$KIT" | tar -x -C "$RUN" || exit 1
PATCH="$RUN/$KIT/passive-tier.patch"
(cd "$RUN/$KIT" && shasum -a 256 -c SHA256SUMS) || exit 1
git apply --check "$PATCH" && git apply "$PATCH" || exit 1
git diff --check || exit 1
git diff --numstat
shasum -a 256 src/render/startup.js src/render/coordinator.js
npm run check
SMOKE_BASE="$BASE" npm run smoke:changed -- --list
```

应用后精确 SHA-256：

| 文件 | SHA-256 |
| --- | --- |
| `src/render/startup.js` | `d5e29069d80a107feeb385ffb24a86522a52b80ac92e29d1a903a2864d374643` |
| `src/render/coordinator.js` | `24f1dbbdbcfc89adece8496f8a5bbfc230c009efa5dd7a3b91619136e6fde91b` |

## 已测 / 未测

- 补丁很小但来自原验收候选，未重新实现。原 CPU 对照 10/10 与官方 `npm run check` 150/150；本交接另校验原 diff 哈希、c334 两文件上下文、两个候选文件哈希、+16/−9 和 Node 模块语法。
- 历史同台 M3 Max / Chrome 158 / Apple Metal WebGPU 实测高低档 A/B 4/4：首个交换链提交前/后候选 0/2，原版 2/0；四臂皆 ready。港口网页和观察者独立测试分别通过，**不是**本轮整套冒烟或设备恢复通过。
- 旧 Mac 检出其他浏览器 GPU 进程，没有触发恢复；云原版未过真实首帧前检同样未触发；Windows 核显和实际收益仍未测。

## Mac 待验

1. 用 #297 原交接中 `tools/startup-profile.cjs` 的 normal / safe 单轮先确认真实 WebGPU 首帧与可操舵。只用 runner 自建的隔离 Chrome 临时档案；不连接、关闭或清理用户 Chrome 或其他人的进程。
2. `smoke:changed -- --list` 历史选中港口网页、observer 和 `renderer-recovery-smoke.cjs`。**因此不要未前检就跑不带 `--list` 的全套命令**。港口与观察者可以用 `SMOKE_BASE="$BASE" npm run smoke:changed -- harbour-scene observer` 与恢复分离；只有确认 Mac 完全空闲、测试浏览器进程及 GPU 归属隔离，才分别持 `tools/gpu-lock.cjs` 先跑原版官方 `node tools/renderer-recovery-smoke.cjs` 再验候选，或在同样前检后用官方 `SMOKE_BASE="$BASE" npm run smoke:changed`（自动持锁）。不要嵌套锁、不要无锁直跑，也不要触发真实用户浏览器的设备丢失。条件不满足就停在 pending。
3. 对比首个实际交换链提交（不算纹理烘焙）、两条备用带深度 SKY 键何时提交、后继帧是否卡顿、启航、实际可操舵、显式画质切换、四种恢复/读档及 WebGL2 回退。使用官方阈值，报告原版与候选的独立版本、实机/非实机、退出码和末行。仅凭 API 提交顺序不能说玩家首屏提速；不能替代 #297 的 Windows 核显与冷/热计时，不能关闭 #298/#506。
4. 不合并、不部署。退出自己的临时浏览器，清本次测试文件/档案，记测试结果及已验证的还原状态；只撤回本次无其他改动的候选补丁。
