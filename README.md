<div align="center">
  <img src="assets/brand/readme-cover.svg" alt="ClearSignal 清序 SCADA 告警治理" />
  <h1>清序 · ClearSignal</h1>
  <p><strong>SCADA 告警压缩与智能治理平台</strong></p>
  <p>把重复上报合并为一条可追溯的告警，保留需要处置的首报与恢复过程。</p>
  <p><code>React</code> · <code>TypeScript</code> · <code>Vite</code> · 本地计算</p>
</div>

[快速启动](#快速启动) · [三栏协同](#三栏协同) · [赛题验收](#赛题验收) · [功能预览](#功能预览) · [算法与文档](#算法与文档)

## 三栏协同

![三栏回放在告警风暴中同步展示原始上报、压缩处理过程和活动队列](assets/screenshots/phase-3/demo-storm-1440.png)

同一模拟时间轴让原始告警、压缩处理与当前活动告警可同时核对。活动队列按级别优先，同级别按本轮首报时间排列。跨窗口时持续计时，收到唯一匹配的恢复后退出队列并保留历史。Signal Pulse 根据原始告警密度和当前最高级别活动给出聚合提示。

[查看三栏协同试录（约 8 秒）](assets/previews/replay-pilot.gif) · [查看恢复与补位](assets/screenshots/phase-3/recovery-transition.png) · [打开生命周期抽屉截图](assets/screenshots/phase-3/lifecycle-drawer.png)

## 赛题验收

标准赛题的 **15 条原始事件**包含 **12 条告警**和 **3 条恢复**。程序按任务书生成 **6 条告警**、合并 **6 条重复告警**，综合压缩率 **60%**，纯告警去重率 **50%**。自动化测试逐条比对了输出字段和时间。

| 场景 | 原始事件 | 压缩后告警 | 综合压缩率 | 纯告警去重率 |
| --- | ---: | ---: | ---: | ---: |
| 标准赛题 | 15 | 6 | 60.00% | 50.00% |
| 常规运行模拟 | 200 | 104 | 48.00% | 34.59% |
| 告警风暴模拟 | 1,800 | 468 | 74.00% | 72.44% |

模拟结果来自固定种子与默认规则。[查看完整实验及压力场景](docs/experiments.md)

## 功能预览

| 页面 | 主要功能 |
| --- | --- |
| [运行总览](assets/screenshots/phase-3/overview.png) | 场景切换、趋势、级别分布、时间片联动及 Signal Pulse |
| [告警治理](assets/screenshots/phase-3/governance.png) | 本地 CSV 校验与预览、模拟数据生成、筛选、追溯与结果导出 |
| [场景回放](assets/screenshots/phase-3/demo-storm-1920.png) | 三栏同步、优先队列、活动持续时间、恢复与再次触发 |
| [规则配置](assets/screenshots/phase-3/rules.png) | 四级窗口、默认与调整前对比及真实窗口事件示例 |

完整功能操作见 [使用手册](docs/user-guide.md)。最终素材按 [14 段演示计划](docs/demo-capture.md) 整理。

## 快速启动

安装 Node.js 24 或更高版本。Windows 可双击 `start.cmd`，或在项目根目录运行以下命令。

```powershell
npm ci
npm run dev
```

打开 [localhost:5173](http://localhost:5173/)。默认使用 200 条常规模拟数据。首次启动安装依赖，业务数据与计算留在浏览器。运行 `npm test`、`npm run typecheck` 和 `npm run build` 进行代码验证。

进入「场景回放」，点击「载入三栏演示」和「播放」，可在约 32 秒内看到活动排队、风暴、恢复补位和再次告警。

## 算法与文档

```mermaid
flowchart LR
    A[标准样例 / 模拟 / 本地 CSV] --> B[清洗和稳定排序]
    B --> C[按身份计算固定窗口和恢复]
    C --> D[保留告警组与完整事件决策]
    D --> E[总览 / 治理 / 回放 / 规则配置]
```

| 目录 | 内容 |
| --- | --- |
| [开始使用](docs/user-guide.md) · [需求与验收](docs/requirements.md) | 场景、操作和长期交付标准 |
| [架构](docs/architecture.md) · [算法](docs/algorithm.md) · [模拟数据](docs/data-generation.md) · [视觉规范](docs/design-system.md) | 模块关系、窗口、恢复、复现参数和品牌规范 |
| [实验](docs/experiments.md) · [测试](docs/testing.md) | 实际结果、浏览器回归与已知限制 |
| [开发记录](docs/ai-development.md) · [变更日志](CHANGELOG.md) · [项目进度](PROGRESS.md) | 可验证的 Git 里程碑、AI 辅助内容和当前阶段 |
| [汇报材料](deliverables/README.md) · [演示素材清单](docs/demo-capture.md) | 现场素材和最终交付索引 |
