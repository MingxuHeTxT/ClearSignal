<div align="center">
  <img src="public/clearsignal.svg" width="64" height="64" alt="清序标志" />
  <h1>清序 · ClearSignal</h1>
  <p><strong>SCADA 告警压缩与智能治理平台</strong></p>
  <p>把重复上报合并为一条可追溯的告警，保留需要处置的首报与恢复过程。</p>
  <p><code>React</code> · <code>TypeScript</code> · <code>Vite</code> · 本地计算</p>
</div>

![清序运行总览，显示常规模拟数据的统计、趋势、级别分布和信息流](assets/screenshots/phase-2/overview.png)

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
| 运行总览 | 切换内置场景，查看真实指标、时间趋势、级别分布，联动时间片与信息流 |
| 告警治理 | 本地 CSV 校验与预览、模拟数据生成、筛选与分页、原始记录追溯、CSV 导出 |
| 场景回放 | 原始与压缩后同步播放，支持暂停、倍速、重置及时间轴定位 |
| 规则配置 | 独立调整四级窗口，直接对比同一数据的默认结果和当前结果 |

阶段截图还有 [风暴回放](assets/screenshots/phase-2/storm-replay.png)、[告警追溯](assets/screenshots/phase-2/trace.png) 和 [规则对比](assets/screenshots/phase-2/rules.png)。真实功能 GIF 将在界面稳定后按 [演示素材计划](docs/demo-capture.md) 录制。

## 快速启动

安装 Node.js 24 或更高版本。Windows 可双击 `start.cmd`，或在项目根目录运行以下命令。

```powershell
npm ci
npm run dev
```

打开 [localhost:5173](http://localhost:5173/)。默认使用 200 条常规模拟数据。首次启动安装依赖，业务数据与计算留在浏览器。运行 `npm test`、`npm run typecheck` 和 `npm run build` 进行代码验证。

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
| [架构](docs/architecture.md) · [算法](docs/algorithm.md) · [模拟数据](docs/data-generation.md) | 模块关系、窗口、恢复和复现参数 |
| [实验](docs/experiments.md) · [测试](docs/testing.md) | 实际结果、浏览器回归与已知限制 |
| [开发记录](docs/ai-development.md) · [变更日志](CHANGELOG.md) · [项目进度](PROGRESS.md) | 可验证的 Git 里程碑、AI 辅助内容和当前阶段 |
| [汇报材料](deliverables/README.md) · [演示素材清单](docs/demo-capture.md) | 现场素材和最终交付索引 |
