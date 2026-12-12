# V1.1 演示素材

全部素材使用本地虚构数据或标准赛题。点击片段名称查看 GIF。三份高清 MP4 可下载供离线放映。

| 片段 | GIF 时长 | MP4 |
| --- | ---: | --- |
| [产品综合演示](../assets/demo/v1.1/showcase.gif) | 24.0 秒 | [1080p](../assets/demo/v1.1/showcase.mp4) |
| [总览级别联动](../assets/demo/v1.1/overview.gif) | 6.4 秒 | — |
| [数据场景切换](../assets/demo/v1.1/scenario-switch.gif) | 8.1 秒 | — |
| [CSV 导入与压缩](../assets/demo/v1.1/csv-import.gif) | 6.3 秒 | — |
| [治理优先关注](../assets/demo/v1.1/governance-priority.gif) | 5.9 秒 | — |
| [三栏风暴协同](../assets/demo/v1.1/alarm-storm.gif) | 10.9 秒 | — |
| [危急排序与补位](../assets/demo/v1.1/priority-queue.gif) | 12.8 秒 | — |
| [恢复与重新触发](../assets/demo/v1.1/recovery-lifecycle.gif) | 10.3 秒 | [1080p](../assets/demo/v1.1/recovery-lifecycle.mp4) |
| [平稳知识提示](../assets/demo/v1.1/signal-pulse.gif) | 11.1 秒 | — |
| [平稳、活跃、风暴与回落](../assets/demo/v1.1/storm-transition.gif) | 18.0 秒 | — |
| [有效告警片、固定追溯与历史拖动](../assets/demo/v1.1/signal-timeline.gif) | 32.0 秒 | [1080p](../assets/demo/v1.1/signal-timeline.mp4) |
| [有效恢复与历史链路](../assets/demo/v1.1/recovery-flow.gif) | 9.6 秒 | — |
| [分级窗口调整与比较](../assets/demo/v1.1/rule-config.gif) | 6.8 秒 | — |
| [种子参数生成](../assets/demo/v1.1/data-generator.gif) | 6.4 秒 | — |
| [原始记录与生命周期追溯](../assets/demo/v1.1/alarm-trace.gif) | 6.0 秒 | — |
| [筛选并导出](../assets/demo/v1.1/export-results.gif) | 6.1 秒 | — |

## 时间轴专项

从演练起点播放，空白期使用 8×，首报前切到 4×。窗口滚动后暂停，局部放大第 52 秒并固定、展开源行。按住向右拖动，再选第 42 秒，恢复 1× 播放，观察历史新增片数，点击返回最新并拉远。Playwright 实际发送鼠标事件，画面叠加跟随指针与按下圆环。仅替换本段，其他片段保留 V1.1 原录画面。GIF 256 帧，MP4 32.4 秒。

## 复录

在本地启动网站，准备 Chrome、FFmpeg 和 ffprobe。首次使用 Playwright 视频录制时执行 `npx playwright install ffmpeg`。另开终端执行 `node scripts/record-v11.mjs`，或追加片段名，例如 `node scripts/record-v11.mjs signal-timeline`。复录会替换对应的 V1.1 片段并更新清单。原始视频保存在忽略目录 `artifacts/record-v11/`。

导览和局部操作采用浏览器内录制专用指针、点击反馈及局部镜头。回放片段重点展示连续时间变化，起始场景和观察时点由脚本预设。录制源为 1600×900，MP4 经缩放编码为 1920×1080，GIF 为 960×540。 [文件清单](../assets/demo/v1.1/manifest.json)

V1.0 的截图与动图作为历史档案留在原目录。 [旧版清单](../assets/demo/manifest.json)
