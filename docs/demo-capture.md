# 完整演示素材

以下 14 段均采集自本地运行的网站。同一套截图及 GIF 用于项目主页、使用手册和汇报。标准赛题采用原始样例，风暴与活动队列采用标明来源的固定种子虚构模拟。规则短片合并了窗口示例，以便直接用同一批输入比较窗口。

| 片段 | 核心操作与观察点 | 适合位置 |
| --- | --- | --- |
| [综合演示](../assets/demo/showcase.gif) | 浏览总览、治理、回放与规则，看到端到端结果 | README，汇报备用 |
| [运行总览](../assets/demo/overview.gif) | 点选级别和时间片，观察趋势与信息流联动 | 使用手册 |
| [场景切换](../assets/demo/scenario-switch.gif) | 常规、标准赛题与风暴依次切换，来源与计数同步 | 使用手册 |
| [CSV 导入](../assets/demo/csv-import.gif) | 打开实际文件，核对 15 条预览并压缩为 6 条 | 使用手册 |
| [告警风暴](../assets/demo/alarm-storm.gif) | 同一时钟下查看三栏、合并数与活动优先队列 | README，PPT |
| [恢复生命周期](../assets/demo/recovery-lifecycle.gif) | 甲站 40 秒恢复、乙站补位、甲站 58 秒再次告警 | README，PPT |
| [规则与窗口](../assets/demo/rule-config.gif) | 调整危急窗口，对比 6→7→6 并查看真实事件标尺 | README，使用手册 |
| [模拟生成](../assets/demo/data-generator.gif) | 修改参数、应用并查看数据来源 | 使用手册 |
| [告警追溯](../assets/demo/alarm-trace.gif) | 打开生命周期、关联历史组和源行历史 | 使用手册，汇报备用 |
| [结果导出](../assets/demo/export-results.gif) | 筛选并触发真实下载 | 使用手册 |
| [Signal Pulse](../assets/demo/signal-pulse.gif) | 浏览使用提示、暂停并观察危急内容抢占 | README，PPT |
| [风暴状态切换](../assets/demo/storm-transition.gif) | 平稳、活跃、风暴、回落，危急活动保持可见 | 专项实验，汇报备用 |
| [活动优先队列](../assets/demo/priority-queue.gif) | 多级先后进队、同级首报顺序、恢复后补位 | 专项实验，汇报备用 |
| [持续时间](../assets/demo/alarm-duration.gif) | 跨窗口沿用首报，暂停时冻结，重触发从新时点计时 | 使用手册，汇报备用 |

## 复现与更新

完整 [编码清单](../assets/demo/manifest.json) 记录帧数、时长、分辨率及体积。综合片段为 18.48 秒，其余为 7.20–11.45 秒，单个最大约 1.44 MB。录制指针为辅助标记。界面、结果和动态状态均取自真实运行。

启动 `npm run dev` 后，用本机 Chrome、Playwright 和 Python Pillow 录制。`scripts/capture-demo.mjs` 复用已验证的页面定位器及真实时间轴操作。使用固定 1440×900 的浏览器窗口，编码为 1152×720，便于 Markdown 和幻灯片共用。回放跨时刻部分通过实际页面时间轴采样，动作和过渡片段保留变化帧。

```powershell
node scripts/capture-demo.mjs alarm-storm
python scripts/encode-preview.py artifacts/capture/final/alarm-storm assets/demo/alarm-storm.gif --width 1152
```

批量复现可运行 `node scripts/capture-demo.mjs`，再运行 `python scripts/encode-preview.py artifacts/capture/final assets/demo --width 1152 --batch`。原始帧留在 Git 忽略的 `artifacts/`。阶段三 [试录素材](../assets/previews/replay-pilot.gif) 独立保留，作为流程验证证据。
