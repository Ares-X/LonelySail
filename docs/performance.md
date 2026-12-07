# 性能基线（真实浏览器帧）

```sh
node tools/performance-baseline.cjs --self-test
node tools/performance-baseline.cjs --scenario=storm --seconds=30 --output=output/perf-storm.json
node tools/performance-baseline.cjs --scenario=all --seconds=30 --output=output/perf-all.json
```

默认使用实际 Chrome 前台帧循环（不使用 `?test`），记录帧间隔 p50/p95/p99、长帧比例、模拟时间推进、CPU 回调及渲染提交耗时、自动画质档位变化、浏览器已有的条件性整帧 GPU 查询结果，并附带 GPU/浏览器/构建哈希。`--headless` 可用于工具调试；软件渲染、视口模拟不代表真实移动硬件。GPU 无样本时报告不可用，不使用 CPU 提交耗时代替。长航可以使用 `--seconds=1800`；结果放 `output/`，不要提交实机报告。场景 `storm` 对应灯岬暴雨，其他场景见工具顶部。
