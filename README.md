<div align="center">
  <img src="assets/brand/readme-cover.svg" alt="清序 ClearSignal 品牌头图" />
  <h1>清序 · ClearSignal</h1>
  <p><strong>SCADA 告警压缩与智能治理平台</strong><br />SCADA Alarm Compression &amp; Governance</p>
  <p>合并重复上报，保留可追溯的告警历史，并把当前仍需关注的异常排在前面。</p>
  <p><code>V1.1</code> · <code>React</code> · <code>TypeScript</code> · <code>Vite</code> · 本地计算</p>
</div>

[产品演示](#产品演示) · [核心成果](#核心成果) · [快速启动](#快速启动) · [使用流程](#使用流程) · [架构与算法](#架构与算法) · [开发历程](#开发历程) · [文档与交付](#文档与交付)

## 产品演示

![清序综合演示，从运行总览进入告警治理并播放完整的生命周期演练](assets/demo/v1.1/showcase.gif)

告警治理在数据截止时刻列出仍需关注的异常。场景回放用同一活动队列重建历史状态，同时显示原始上报、窗口处理和恢复。Signal Pulse 提示重点，Signal Timeline 按有效时间片追溯上报，Recovery Flow 保留有效恢复的追溯入口。

<table>
  <tr>
    <td width="50%"><strong>治理队列与详情</strong><br /><img src="assets/demo/v1.1/governance-priority.gif" alt="告警治理活动窗口与历史压缩记录同屏" /></td>
    <td width="50%"><strong>恢复、补位与再次告警</strong><br /><img src="assets/demo/v1.1/recovery-lifecycle.gif" alt="甲站危急恢复后乙站补位，甲站再次告警时重新计时" /></td>
  </tr>
  <tr>
    <td><strong>Signal Timeline</strong><br /><img src="assets/demo/v1.1/signal-timeline.gif" alt="从首报累积到悬浮查看、固定详情、右拖浏览与恢复跟随" /></td>
    <td><strong>Signal Pulse</strong><br /><img src="assets/demo/v1.1/signal-pulse.gif" alt="平稳时单行呼吸带轮换知识和操作提示" /></td>
  </tr>
</table>

**第 42 秒发生了什么？** 完整演练中，这一秒有 8 条告警，其中 3 条危急。悬浮看具体测点，单击固定后展开源行。向右拖动可回看更早的告警，三栏继续播放。横轴跳过空闲与纯恢复时段，实际间隔请看柱下时间。

[观看时间轴专项演示 · 1080p](assets/demo/v1.1/signal-timeline.mp4) · [查看固定详情](assets/screenshots/phase-6/timeline-history-1440.png) · [操作手册](docs/user-guide.md#signal-timeline)

静态界面见 [总览](assets/screenshots/phase-6/overview.png) · [告警治理](assets/screenshots/phase-6/governance-priority-1440.png) · [三栏恢复](assets/screenshots/phase-6/drill-recovery-1920.png) · [规则配置](assets/screenshots/phase-6/rules.png)。 [GIF 与高清 MP4](docs/demo-capture.md)

## 核心成果

标准赛题 **15 条原始事件**中有 **12 条告警、3 条恢复**。引擎保留 **6 条告警**、合并 **6 条重复**，实际导出与任务书六行逐条一致。

| 场景 | 原始事件 | 恢复 | 累计压缩后 | 合并重复 | 综合压缩率 | 纯告警去重率 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 标准赛题原始样例 | 15 | 3 | 6 | 6 | **60.00%** | **50.00%** |
| 常规运行模拟 | 200 | 63 | 96 | 41 | 52.00% | 29.93% |
| 告警风暴模拟 | 1,800 | 157 | 447 | 1,196 | 75.17% | 72.79% |
| 完整预设演练 | 176 | 7 | 35 | 134 | 80.11% | 79.29% |
| 压力模拟 10 万条 | 100,000 | 10,084 | 29,428 | 60,488 | 70.57% | 67.27% |

综合压缩率以原始事件为分母，纯告警去重率以实际告警为分母。随机模拟种子为 `20260425`，完整预设演练种子为 `20261212`。表中为默认规则结果。 [对照实验与复现](docs/experiments.md)

完整演练第 78 秒，甲站危急恢复，乙站补位。第 95 秒甲站再次上报，从这次首报开启新一轮。120 秒截止时，**7 轮有效恢复**中有 **3 轮危急恢复**，另有 **2 轮仍活动**。 [结构化实验结果](data/results/phase6-experiments.json)

## 快速启动

安装 Node.js 24 或更高版本。Windows 可双击 `start.cmd`，或在项目根目录运行以下命令。

```powershell
git clone https://github.com/MingxuHeTxT/ClearSignal.git
cd ClearSignal
npm ci
npm run dev
```

打开 [localhost:5173](http://localhost:5173/)。私有仓库需要管理员邀请。首次安装依赖后，网站数据和运算留在本地。常规场景默认包含 200 条虚构事件。 [团队协作与 PR 流程](docs/team-workflow.md)

## 使用流程

```mermaid
flowchart LR
    A[选择场景或导入 CSV] --> B[校验与预览]
    B --> C[压缩与趋势分析]
    C --> D[三栏回放与重点关注]
    D --> E[调整窗口并比较]
    E --> F[追溯生命周期]
    F --> G[导出结果]
```

| 页面 | 常用操作 |
| --- | --- |
| 运行总览 | 切换标准赛题、常规运行、告警风暴或完整演练，联动级别、时间片与 Signal Pulse |
| 告警治理 | 导入和预览 CSV，生成模拟数据，核对观察截止、优先关注、历史追溯及导出 |
| 场景回放 | 同步查看三栏、动态脉冲轴、Signal Pulse 和恢复统计，拖动浏览历史，固定后展开原始行 |
| 规则配置 | 修改四级窗口，比较默认值或调整前结果，检查实际首报、合并和跨窗位置 |

完整演练长 120 模拟秒，4× 约 30 秒。识别平稳知识轮播时可先用 1×，展示风暴和恢复时再加速。 [图文使用手册](docs/user-guide.md) · [现场演示顺序](deliverables/README.md)

## 架构与算法

```mermaid
flowchart TD
    A[赛题样例 / 本地 CSV / 固定种子] --> B[浏览器 Worker 校验并运行固定窗口算法]
    B --> C[原始事件与源行]
    B --> D[压缩组与处理理由]
    D --> E[活动生命周期与排序索引]
    C --> F[告警密度与 Signal Pulse]
    C --> G[同一观察时点的三栏回放]
    D --> G
    E --> G
    E --> F
    E --> H[治理优先队列与 Recovery Flow]
    C --> I[Signal Timeline 有效告警片]
```

同测点、级别和内容在首报固定窗口内合并。唯一匹配的恢复结束活动状态。历史压缩组使用窗口计数，活动生命周期跨窗口沿用本轮首报。活动队列按级别、首报时间和源行排序。[模块架构](docs/architecture.md) · [压缩、恢复和呼吸带算法](docs/algorithm.md)

## 开发历程

| 阶段 | 证据 |
| --- | --- |
| 需求与核心算法 | 提取标准样例，建立逐条验收，完成固定种子生成器。`aaf0004`、`0aed372` |
| 四页网站 | 接入导入导出、趋势、回放和规则比较，留下 [双栏基线](assets/screenshots/phase-2/storm-replay.png)。`5eca347` |
| 三栏与呼吸带 | 人工提出拆分处理与活动视图、级别与首报排序、克制的单行提示。AI 辅助落地生命周期、密度切换与测试。`36979ef`、`a88f1c5` |
| 实验与汇报 | 固化结构化快照，录制浏览器操作，制作可编辑汇报和逐页讲稿。 |
| V1.1 生命周期深化 | 共享治理队列、基于持续时间的恢复、动态脉冲轴、恢复动态、团队私有仓库。 [协同开发记录](docs/ai-development.md) |

## 文档与交付

| 入口 | 内容 |
| --- | --- |
| [需求](docs/requirements.md) · [使用手册](docs/user-guide.md) · [视觉规范](docs/design-system.md) | 验收标准、操作与品牌语言 |
| [系统架构](docs/architecture.md) · [算法](docs/algorithm.md) · [模拟数据](docs/data-generation.md) | 本地实现、窗口、恢复与复现 |
| [实验](docs/experiments.md) · [活动生命周期](docs/activity-lifecycle.md) · [测试](docs/testing.md) | 对照结果、真实测试和已知限制 |
| [协同开发](docs/ai-development.md) · [更新日志](CHANGELOG.md) · [项目进度](PROGRESS.md) | 人工构想、AI 实现与 Git 记录 |
| [GIF 索引](docs/demo-capture.md) · [现场汇报](deliverables/README.md) | 全部素材、可编辑 PPTX、逐页 Word 讲稿和备用演示 |
| [团队协作](docs/team-workflow.md) | 私有仓库邀请、克隆、测试与 PR |
