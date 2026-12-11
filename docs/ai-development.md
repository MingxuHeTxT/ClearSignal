# AI 协同开发记录

## 阶段一 · 业务引擎与赛题验收

- 人工输入确立了任务目标、建议窗口、预期结果、阶段范围与资料保护规则。Codex 用 docx 技能只读提取任务书示例，保留输入序和全部 6 行预期输出。独立的 TypeScript 代码和测试可通过本地提交 `a05d347` 与 `e012f86` 核对。
- Codex 根据原题设计了左闭右开的固定窗口、稳定排序和恢复映射。使用 brainstorming、writing-plans、test-driven-development、requesting-code-review 和 verification-before-completion 支持计划、开发和验证。
- 初次审查发现模拟事件预算过紧时遗漏场站。为未覆盖站点预留最低记录并加回归测试。阶段一的 15 项测试及 100,000 条核心链路处理已记录在 [阶段一技术记录](phase-one.md)。

## 阶段二 · 四页网站与项目主页

- 人工输入追加了 GitHub 项目主页、长期开发记录和约 8–10 个演示 GIF 的要求，并明确本阶段以功能与真实浏览器验证为主。没有录入额外人工操作或设计评审反馈。
- Codex 用 Frontend App Builder 与 imagegen 建立浅色总览参考，用 React Best Practices 划分页面与共享状态，用 Data Visualization、Dashboard/Real-Time 与 SVG 指南确定趋势、级别联动和回放边界。参考图仅用于布局。图表数据来自算法实际输出。
- Codex 实现 React/Vite 四页、Worker、本地启动脚本与文档，功能提交为 `da64d93`。依赖下载在默认 npm 源发生超时，使用 npm 镜像完成可锁定的安装。浏览器验收先用内置浏览器检查总览和导航，再用 Playwright 与本机 Chrome 在开发服务和生产预览重跑回归。GitHub 展示格式参考官方说明，本轮仓库操作均在本地完成。[GitHub 的 Mermaid 支持](https://docs.github.com/en/get-started/writing-on-github/working-with-advanced-formatting/creating-diagrams)
- 独立审查发现未匹配恢复缺少原因、生成进行中仍提示可取消、较早 CSV 可能覆盖新预览。分别在原始记录及回放展示原因，在生成提交后锁定弹窗，在 Worker 中连贯完成文件读取和校验。已加入相应的浏览器用例。
- 真实成果包括 [总览](../assets/screenshots/phase-2/overview.png)、[风暴回放](../assets/screenshots/phase-2/storm-replay.png)、[告警追溯](../assets/screenshots/phase-2/trace.png) 和 [规则对比](../assets/screenshots/phase-2/rules.png)。阶段三可从当前已验证的页面继续优化视觉、动效和演示节奏。

## 阶段三 · 从压缩结果走向活动观察

- 用户提出三栏协同、活动生命周期、严重度优先、持续时间、Signal Pulse 与统一展示。AI 将阶段二的压缩处理展示保留在中栏，新增只含未恢复异常的右栏。核心压缩器继续作为匹配、历史组和赛题输出的来源。
- 先读取需求、历次截图与现有代码，使用 Product Design 路由、Frontend Design、Frontend App Builder 和 imagegen 建立一套布局参考。Data Visualization 的监控工作台指引用于趋势区间、时间密度和三栏的证据顺序。使用项目内 SVG 建立 GitHub 头图，在本地按 GitHub Markdown 与 Mermaid 支持范围整理文档。
- 先为生命周期跨窗口、稳定排序、匹配恢复和呼吸带阈值编写测试，再实现观察时点索引。现有 Playwright 继续校验阶段二的标准赛题、CSV、规则和压力路径。
- 独立审查发现追溯泄露观察时点之后的数据、悬停替换正在阅读的提示、关闭抽屉后焦点丢失、短风暴分桶漏标和中栏缺少级别。对应修改保存在恢复前的工作区，恢复后核对文件、重跑回归并保存证据。
- 恢复后补完实际窗口可视化、恢复渐隐、处置边界说明、GitHub 品牌与文档，运行 22 项单元测试、类型检查、生产构建和浏览器回归，产出真实截图及试录。功能及脚本提交为 `e84537c`。流程归档见 [验收记录](testing.md) 和 [演示素材清单](demo-capture.md)。

| 可重复的开发步骤 | 产物或入口 |
| --- | --- |
| 从任务和阶段状态提取可验收的业务规则 | [需求](requirements.md) · [进度](../PROGRESS.md) |
| 用原题和合成用例先验证边界，再接入展示投影 | [算法](algorithm.md) · [自动化测试](../test/) |
| 对照已有画面统一信息层级，再在真实浏览器复查 | [阶段二基线](../assets/screenshots/phase-2/) · [阶段三截图](../assets/screenshots/phase-3/) |
| 通过代码审查与回归检验交互并保留事实证据 | [验收](testing.md) · [变更记录](../CHANGELOG.md) |
| 使用固定种子的真实页面生成演示素材 | [录制流程](demo-capture.md) · [汇报索引](../deliverables/README.md) |
