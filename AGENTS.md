# 清序 · ClearSignal

- 当前阶段以 `PROGRESS.md` 为准。每完成一个阶段，验证、记录并停在该阶段边界。
- 原始资料只读保存在 `materials/`。代码和演示仅使用赛题样例、虚构模拟数据与合成异常用例。
- 使用浏览器可直接复用的 TypeScript 业务模块。告警压缩保持确定性，统计、回放和导出以同一份算法结果为依据。
- 综合压缩率按原始事件计算，纯告警去重率按告警计算。恢复事件必须可追溯。
- 界面采用浅色底、细边框和低饱和级别色，所有告警级别和状态都有文字标识。优先验证 1440×900、1920×1080 和减少动态效果模式。
- 保持本地优先。演示只用本地资源。经用户明确授权，可向 `MingxuHeTxT/ClearSignal` 私有仓库推送通过检查的历史副本。保留本地原始历史，隐去个人邮箱，校验全部提交与标签，禁止强推或覆盖队友提交。
- 以 `docs/requirements.md` 为长期验收依据。常规运行是默认模拟场景，告警风暴用于演示，标准赛题用于准确性验收，压力数据按需生成。界面明确显示来源，大数据表格分页、图表聚合。
- 按阶段调用实际安装的相关技能。前端以 Build Web Apps、Data Visualization 与 Browser / Playwright 为主，网站稳定后再制作汇报材料。
- README 是 GitHub 产品主页，以相对链接导航手册、实验和开发记录。每个真实功能里程碑更新 `CHANGELOG.md` 与 `PROGRESS.md`，在 `docs/ai-development.md` 留下可核验的决策、反馈、技能和测试证据。
- 明确区分原始事件、历史压缩组和当前活动生命周期。治理按数据截止时刻观察。回放三栏、Signal Pulse、Signal Timeline 与 Recovery Flow 共用模拟时钟。趋势历史浏览独立于回放定位。跨窗沿用本轮首报，只有唯一匹配的恢复信号结束活动状态。
- 视觉与动效规范见 `docs/design-system.md`。保留阶段性真实截图和 `docs/demo-capture.md` 索引，修复后优先重录受影响的真实 GIF。
- V1.1 与 V1.2 实验、README 和汇报使用 `data/results/phase6-experiments.json`。V1.0 的 `phase4-experiments.json` 保留作历史证据。复测另存文件。
- Signal Timeline 按已发生告警片的先后顺序绘图，保留物理分桶编号和真实时间，不用活动队列替代历史输入。拖动与固定只改变视图，主动跳转才改时钟。逐秒实验须保留空闲片与纯恢复片。专项回归覆盖密集重复、历史固定、双向拖动及返回最新。
- 正式交付以 main 为准。项目成果合集是唯一当前成果入口，中文命名，OLD 只存历史。维护 scripts/media-plan.json、screenshots.json、record-final.mjs 和 docs/demo-capture.md。仅在核对全部隐私、快进祖先及远端状态后按授权同步。新版本重录时使用新清单，勿将旧片段当成已完成。
