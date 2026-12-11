# 演示素材清单

阶段三保存 [真实界面截图](../assets/screenshots/phase-3/) 和 [三栏回放试录](../assets/previews/replay-pilot.gif)。阶段四集中制作 12–14 段最终 GIF，每段建议约 6–12 秒。窗口示例与规则调整可共用一段。

| 文件名 | 录制起点与操作 | 成功帧 |
| --- | --- | --- |
| `showcase.gif` | 由总览进入治理，再进入三栏演示 | 场景指标、信号状态与三栏协同 |
| `overview.gif` | 常规总览，点击级别并移动时间片 | 趋势、分桶读数和信息流联动 |
| `scenario-switch.gif` | 常规运行 → 标准赛题 → 告警风暴 | 来源和统计同步变化 |
| `csv-import.gif` | 用标准样例打开预览，再应用 | 显示 15 条预览与 6 条压缩结果 |
| `alarm-storm.gif` | 三栏演示进入密集片段，展示同一时点三栏 | 原始输入、处理与活动数各自变化 |
| `recovery-lifecycle.gif` | 三栏演示观察 40 秒恢复、58 秒重触发 | 原队列退出、次位补位及新一轮首报 |
| `rule-config.gif` | 标准赛题，危急窗口由 5 改为 0 再恢复，切换窗口示例 | 6→7→6，窗口边界有真实事件定位 |
| `data-generator.gif` | 生成自定义模拟并检查参数 | 场站、种子和计数可复核 |
| `alarm-trace.gif` | 打开观察时点的活动生命周期和关联组 | 源行、首报、重复、跨窗口及恢复时间可查 |
| `export-results.gif` | 筛选危急告警后导出 | 下载提示与实际 CSV 对应 |
| `signal-pulse.gif` | 总览控制普通提示，切到有危急活动的时间片 | 单行消息上浮、暂停及重点抢占 |
| `storm-transition.gif` | 三栏演示经过前段、密集区及退出区 | 平稳、活跃、风暴到回落，危急仍保留 |
| `priority-queue.gif` | 甲站与乙站危急告警先后出现，甲站后来恢复 | 重复不移动排序，恢复后乙站补位 |
| `alarm-duration.gif` | 观察甲站跨窗持续、暂停和再触发 | 暂停冻结，新的生命周期重新计时 |

## 可复用流程

先启动 `npm run dev`。用 Playwright 操作真实时间轴，固定 1440×900 和种子，输出带模式、时刻和帧序的 `frames.json`。有 Pillow 的 Python 可统一编码，默认输出 1080×675。试录用时间轴采样以便复现，最终呈现动效的片段可在同一视口用浏览器播放并保留完整过渡。

```powershell
npm run capture:replay
python scripts/encode-preview.py artifacts/capture/alarm-storm assets/previews/replay-pilot.gif
node scripts/capture-replay.mjs recovery-lifecycle
```

脚本另支持 `signal-pulse`、`priority-queue`。阶段四可复用 `scripts/replay-actions.mjs` 的定位方法及 `scripts/browser-smoke.mjs` 的导入、筛选、参数变更与导出操作。录制先确认断言，再审查可读性与首尾帧。README 只放核心预览，汇报索引集中管理其余素材。
