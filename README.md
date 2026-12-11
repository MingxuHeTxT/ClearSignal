<div align="center">
  <img src="assets/brand/readme-cover.svg" alt="清序 ClearSignal 品牌头图" />
  <h1>清序 · ClearSignal</h1>
  <p><strong>SCADA 告警压缩与智能治理平台</strong><br />SCADA Alarm Compression &amp; Governance</p>
  <p>合并重复上报，保留可追溯的告警历史，并把当前仍需关注的异常排在前面。</p>
  <p><code>React</code> · <code>TypeScript</code> · <code>Vite</code> · 本地计算</p>
</div>

[产品演示](#产品演示) · [核心成果](#核心成果) · [快速启动](#快速启动) · [使用流程](#使用流程) · [架构与算法](#架构与算法) · [开发历程](#开发历程) · [文档与交付](#文档与交付)

## 产品演示

![清序综合演示，从运行总览切换赛题数据，经过告警治理、三栏回放和规则配置](assets/demo/showcase.gif)

总览显示当前输入、压缩后记录与双口径指标。三栏回放把原始输入、算法处理和仍活动的告警放在同一时点。规则与追溯操作继续使用这份结果。

<table>
  <tr>
    <td width="50%"><strong>三栏同步回放</strong><br /><img src="assets/demo/alarm-storm.gif" alt="风暴中的原始流、压缩处理和活动队列" /></td>
    <td width="50%"><strong>恢复、补位与再次告警</strong><br /><img src="assets/demo/recovery-lifecycle.gif" alt="甲站危急恢复后乙站补位，甲站再次告警时重新计时" /></td>
  </tr>
  <tr>
    <td><strong>分级窗口对比</strong><br /><img src="assets/demo/rule-config.gif" alt="调整危急窗口并对比真实保留数，查看窗口标尺" /></td>
    <td><strong>Signal Pulse</strong><br /><img src="assets/demo/signal-pulse.gif" alt="单行呼吸带轮换知识与治理提示" /></td>
  </tr>
</table>

静态界面见 [总览](assets/screenshots/phase-3/overview.png) · [告警治理](assets/screenshots/phase-3/governance.png) · [三栏回放](assets/screenshots/phase-3/demo-storm-1920.png) · [规则配置](assets/screenshots/phase-3/rules.png)。其他操作见 [完整 GIF 索引](docs/demo-capture.md)。

## 核心成果

标准赛题 **15 条原始事件**中有 **12 条告警、3 条恢复**。引擎保留 **6 条告警**、合并 **6 条重复**，实际导出与任务书六行逐条一致。

| 场景 | 原始事件 | 恢复 | 累计压缩后 | 合并重复 | 综合压缩率 | 纯告警去重率 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 标准赛题原始样例 | 15 | 3 | 6 | 6 | **60.00%** | **50.00%** |
| 常规运行模拟 | 200 | 41 | 104 | 55 | 48.00% | 34.59% |
| 告警风暴模拟 | 1,800 | 102 | 468 | 1,230 | 74.00% | 72.44% |
| 压力模拟 10 万条 | 100,000 | 5,599 | 29,635 | 64,766 | 70.36% | 68.61% |

综合压缩率以原始事件为分母，纯告警去重率以实际告警为分母。以上均为默认规则结果，模拟种子为 `20260425`。同批四档窗口、1 万条实验、完整耗时及源数据见 [多场景实验](docs/experiments.md)。

![不同场景在默认窗口下的压缩率比较，分别显示综合压缩率与纯告警去重率](assets/experiments/compression-comparison.svg)

三栏演示第 40 秒，甲站危急恢复，乙站补位，活动数从 **45 降至 44**，历史组仍为 **48**。甲站第 58 秒再次告警后，从该时点开启新一轮。持续时间表示异常在模拟观察时间内存续多久，优先队列供辅助关注。[生命周期实验](docs/activity-lifecycle.md)

## 快速启动

安装 Node.js 24 或更高版本。Windows 可双击 `start.cmd`，或在项目根目录运行以下命令。

```powershell
npm ci
npm run dev
```

打开 [localhost:5173](http://localhost:5173/)。首次安装依赖后，网站数据和运算留在本地。常规场景默认包含 200 条虚构事件。现场建议预先安装依赖并完成一次启动。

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
| 运行总览 | 切换标准赛题、常规运行、告警风暴或三栏演示，联动级别、时间片与 Signal Pulse |
| 告警治理 | 导入和预览 CSV，生成模拟数据，按级别与文本筛选，查看原始行及导出结果 |
| 场景回放 | 播放、暂停、倍速或定位时间，观察三栏和当前活动数，打开生命周期详情 |
| 规则配置 | 修改四级窗口，比较默认值或调整前结果，检查实际首报、合并和跨窗位置 |

按 2× 播放「三栏协同演示」约需 32 秒。[图文使用手册](docs/user-guide.md) · [现场演示顺序](deliverables/README.md)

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
```

同测点、级别和内容在首报固定窗口内合并。唯一匹配的恢复结束活动状态。历史压缩组使用窗口计数，活动生命周期跨窗口沿用本轮首报。活动队列按级别、首报时间和源行排序。[模块架构](docs/architecture.md) · [压缩、恢复和呼吸带算法](docs/algorithm.md)

## 开发历程

| 阶段 | 证据 |
| --- | --- |
| 需求与核心算法 | 提取标准样例，建立逐条验收，完成固定种子生成器。`a05d347`、`e012f86` |
| 四页网站 | 接入导入导出、趋势、回放和规则比较，留下 [双栏基线](assets/screenshots/phase-2/storm-replay.png)。`da64d93` |
| 三栏与呼吸带 | 人工提出拆分处理与活动视图、级别与首报排序、克制的单行提示。AI 辅助落地生命周期、密度切换与测试。`e84537c`、`108edea` |
| 实验与汇报 | 固化结构化快照，录制浏览器操作，制作可编辑汇报和逐页讲稿。[协同开发记录](docs/ai-development.md) |

## 文档与交付

| 入口 | 内容 |
| --- | --- |
| [需求](docs/requirements.md) · [使用手册](docs/user-guide.md) · [视觉规范](docs/design-system.md) | 验收标准、操作与品牌语言 |
| [系统架构](docs/architecture.md) · [算法](docs/algorithm.md) · [模拟数据](docs/data-generation.md) | 本地实现、窗口、恢复与复现 |
| [实验](docs/experiments.md) · [活动生命周期](docs/activity-lifecycle.md) · [测试](docs/testing.md) | 对照结果、真实测试和已知限制 |
| [协同开发](docs/ai-development.md) · [更新日志](CHANGELOG.md) · [项目进度](PROGRESS.md) | 人工构想、AI 实现与 Git 记录 |
| [GIF 索引](docs/demo-capture.md) · [现场汇报](deliverables/README.md) | 全部素材、可编辑 PPTX、逐页 Word 讲稿和备用演示 |
