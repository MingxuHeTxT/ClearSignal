# 清序 · ClearSignal

面向 SCADA 告警压缩与智能治理的本地项目。阶段一提供可复用的 TypeScript 引擎、CSV 导入与导出、逐事件追溯、可复现的场景生成器和标准赛题验收测试。

## 本地验证

使用 Node.js 24 或更高版本。在 PowerShell 中进入项目目录后运行以下命令。

```powershell
npm ci
npm test
npm run typecheck
npm run experiment
node scripts/experiment.mjs 100000
```

`npm run experiment` 输出标准赛题、常规运行和告警风暴的实际统计。最后一条命令额外生成并处理 100,000 条虚构事件。运行测试和实验使用 Node.js 内置功能，TypeScript 开发依赖用于静态检查。

## 标准赛题结果

15 条原始记录包含 12 条告警与 3 条恢复。程序输出 6 条告警、合并 6 条重复告警，综合压缩率为 **60%**，纯告警去重率为 **50%**。自动化测试比对了任务书输出中的全部 6 行。

## 项目结构

| 位置 | 用途 |
| --- | --- |
| `src/core` | CSV 校验、固定窗口压缩、追溯、筛选和模拟数据生成 |
| `data` | 从任务书提取的标准输入和预期输出 |
| `test` | 赛题验收、算法边界、导入异常和模拟数据测试 |
| `scripts/experiment.mjs` | 从算法输出生成场景对照统计 |
| [阶段一技术记录](docs/phase-one.md) | 需求来源、算法约定、生成参数及实测结果 |
| [项目进度](PROGRESS.md) | 阶段状态与后续工作 |

原始资料保存在本地 `materials/`，由 Git 忽略。
