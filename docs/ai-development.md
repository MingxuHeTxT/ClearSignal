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
- 真实成果包括 [总览](../OLD/v1.0/assets/screenshots/phase-2/overview.png)、[风暴回放](../OLD/v1.0/assets/screenshots/phase-2/storm-replay.png)、[告警追溯](../OLD/v1.0/assets/screenshots/phase-2/trace.png) 和 [规则对比](../OLD/v1.0/assets/screenshots/phase-2/rules.png)。阶段三可从当前已验证的页面继续优化视觉、动效和演示节奏。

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
| 对照已有画面统一信息层级，再在真实浏览器复查 | [阶段二基线](../OLD/v1.0/assets/screenshots/phase-2/) · [阶段三截图](../OLD/v1.0/assets/screenshots/phase-3/) |
| 通过代码审查与回归检验交互并保留事实证据 | [验收](testing.md) · [变更记录](../CHANGELOG.md) |
| 使用固定种子的真实页面生成演示素材 | [录制流程](demo-capture.md) · [汇报索引](../deliverables/README.md) |

## 阶段四 · 从运行证据到展示材料

用户明确了本阶段的使用者与交付口径，提出 12–14 个独立功能 GIF、四档同批窗口对比、活动专项、可编辑 PPTX 和逐页讲稿。沿用阶段三的品牌与网站版本，AI 补充本地实验、浏览器采集、可编辑图文和资料组织，汇报中保留赛题原有结果及辅助关注的业务边界。

```mermaid
flowchart LR
    A[用户定义业务和交付范围] --> B[核心算法与标准样例验收]
    B --> C[网站与固定种子回放]
    C --> D[三栏协同和Signal Pulse]
    D --> E[结构化实验与真实浏览器录制]
    E --> F[README / 使用手册 / PPTX / Word]
    F --> G[本地复验与阶段五交接]
```

| 决策或证据 | 本轮做法 |
| --- | --- |
| 多处使用同一数字 | 在 Node.js 跑固定输入，逐行对照官方 CSV，并冻结 [实验 JSON](../data/results/phase4-experiments.json)。图表和汇报读取同一批结果。用 Data Visualization 指导 Matplotlib 图表的编码、轴与标注。实验提交为 `d3bdc88`。 |
| 真实动态素材 | 以阶段三浏览器用例中的定位器、真实本地上传、播放和导出动作录制，保留资产索引与可复用入口。[录制流程](demo-capture.md) |
| 面向汇报读者 | 使用本地 Presentations 和 Documents 工作流编排可编辑文件。内容依次介绍核心赛题、完整业务路径、三栏模型、实测限制与人机协作。[汇报索引](../deliverables/README.md) |
| README 端的发布边界 | 在本地用相对链接、主题中性的品牌画布和 GitHub 支持的 Markdown、HTML、Mermaid 完成展示。以本地预览与引用检查确认交付范围。[GitHub Markdown](https://docs.github.com/en/get-started/writing-on-github/getting-started-with-writing-and-formatting-on-github/basic-writing-and-formatting-syntax) · [GitHub Mermaid](https://docs.github.com/en/get-started/writing-on-github/working-with-advanced-formatting/creating-diagrams) |

关键人机协同案例仍可由前后画面核对。用户指出旧的“压缩后信息流”实际展示算法处理，并提出独立的活动列表、等级与首报联合排序和持续时间。AI 将累计历史组、活动状态和原始事件建模为各自可检查的结果。用户提出舒适的单行冒泡，AI 补全了信息优先级、观察时钟、风暴滞回、暂停与减少动画。[阶段二双栏](../OLD/v1.0/assets/screenshots/phase-2/storm-replay.png) · [阶段三三栏](../OLD/v1.0/assets/screenshots/phase-3/demo-storm-1920.png)

## 阶段五 · 全量验收与版本边界

按赛题逐行核对导出，复测双轮回放、生命周期、浏览器和本地启动。将核心耗时与端到端体验分开记录。阶段一至五的工作在 v1.0.0 标签封存，[历史测试记录](testing.md) 保留当时证据。

## 阶段六 · 从回放反馈到团队交付

用户发现最早的危急告警容易一直占据队首，提出按时间生成恢复并展示补位。原生成器在每簇上报前只判断一次是否恢复。Codex 引入按类型采样的持续时间，将预设演练和通用模拟分开。用户同时提出把关注队列放入治理页，强化平稳提示、动态时间轴和恢复记录。AI 将活动索引提升至 App，治理按数据截止观察，回放各组件共用模拟时钟。

- 参考 Build Web Apps 前端测试、Product Design Audit、Data Visualization 的检验方法。Browser plugin not available，使用 Playwright 和本机 Chrome、Edge。新增活动分页后旧测试的“下一页”同时匹配两处，改为精确定位。跨页比对先等待观察截止渲染，再校验队列。25 项单测及浏览器回归通过。
- Browser Video Recording 用于评估鼠标、镜头和抽帧检查方法。Cutaway 实际完成规则配置试录，样片为 1080p、约 6.7 秒。Screen Recording and Demos 指导批量流程，使用 Playwright 真操作、仅录制期间注入的指针与点击环、FFmpeg 编码。两份视频源尺寸 1600×900，输出 1920×1080。素材以自动化检查和代表性抽帧验收。
- Presentations 与 Documents 用于沿用原版 11 页结构、真实截图及可编辑图表，更新逐页讲稿。实验记录同一份 V1.1 JSON，重新采样后同步耗时。
- 用户通过 GitHub CLI 完成设备授权并要求隐去历史邮箱。GitHub 连接器验证账号，CLI 创建私有仓库，独立副本替换作者、提交者和标签邮箱。原始提交保留在本地，远程哈希与旧开发记录不同。首次全新克隆暴露 npm 镜像地址兼容问题，改为官方注册表。

## Signal Timeline · 从连续秒到事件追溯

用户希望告警到达时才推进横轴，直接拖回历史，看到一根柱内的具体上报。AI 保留 React 柱图和原有时钟，在五条计数索引外增加有效告警片序列。以首条告警可见时间控制出现，以物理片号固定详情，避免跨片、恢复或滚动后更换记录。逐秒实验单独使用原物理分桶，复测 121 个时点一致。

- 参考 Data Visualization、Product Design 和前端测试流程，用 Playwright 驱动 Chrome、Edge。首轮发现 Esc 同时关闭原生追溯抽屉和固定卡片，改为优先处理打开的 dialog，补入回归断言。另用合成 CSV 验证重复计数、延迟缩轴和恢复分离。
- 结合 Browser Video Recording 的镜头检查、Cutaway 的录制能力评估和 Screen Recording and Demos 工作流，连续拖动采用现有 Playwright 与 FFmpeg 脚本。只重录时间轴。Presentations 与 Documents 用于同步可编辑汇报、演讲稿和原生渲染检查。
- [专项测试](testing.md#signal-timeline-专项回归) · [操作路径](../项目成果合集/06_产品使用手册/产品使用手册.md#signal-timeline) · [录制索引](demo-capture.md#时间轴专项)

## V1.2.0 · 以最新稳定网站重新交付

人工要求每段实录都能反映最新时间轴，讲解重点回到业务、算法和操作。AI 整理 21 组演示计划，增加非法 CSV、暂停计时、窗口边界、趋势联动及连续业务流程。Playwright 只访问本地应用，同一录制分别输出 GIF 与 MP4。核对全部文件的时长、编码和历史哈希，分开存放旧成果和本次新录制。原始业务引擎保持不变。

- 按前端测试、Product Design 与 Data Visualization 工作流检查交互和两种时间尺度。用 Screen Recording and Demos 的指针、放大及抽帧方法配合 Playwright 和 FFmpeg。重新核对六组场景与四档窗口，保持原测量口径。
- Presentations 构建 16 页可编辑汇报。先在 PowerPoint 创建内嵌视频样本，核实媒体、预览图和点击动作关系。校验发现原生空关系 ID 无法解析，保留动作并移除空属性。两张表分别注册校验。实测 5 个视频均能推进播放。Documents 生成对应 Word 讲稿，原生 Word 检查分页。
- 归档按真实版本标签及增量来源划分。GitHub 连接器和 CLI 核查 PR 与私有仓库，正式分支以 main 为准。发布保持原始提交不变，另从同树的匿名邮箱历史快进。
- [实录索引](../项目成果合集/功能演示索引.md) · [正式交付](../项目成果合集/) · [复现说明](demo-capture.md)
