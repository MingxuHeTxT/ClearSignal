# 团队协作

项目远程仓库为 Private。管理员在仓库 **Settings → Collaborators** 添加队友实际使用的 GitHub 账号。队友接受邀请后，可通过浏览器和本机 Git 访问仓库。 [ClearSignal 私有仓库](https://github.com/MingxuHeTxT/ClearSignal)

## Windows 克隆与启动

安装 Git for Windows 和 Node.js 24 或更高版本。使用 Git Credential Manager 或 GitHub CLI 登录获邀账号。

```powershell
git clone https://github.com/MingxuHeTxT/ClearSignal.git
cd ClearSignal
npm ci
npm run dev
```

打开 [localhost:5173](http://localhost:5173/)。可双击 `start.cmd` 启动。首次安装依赖需要联网，应用运行使用本地资源。

## 分支与验证

`main` 是唯一正式交付分支。开始工作时先拉取并核对远端，短期改动从最新 main 建立临时分支，PR 指向 main，写明变更、验证和受影响素材。合并后核实祖先关系并确认无独立提交，再清理已合并分支。

```powershell
git fetch origin
git switch -c codex/my-change origin/main
npm test
npm run typecheck
npm run build
npm run test:browser
```

浏览器测试需要已启动的本地服务以及 Chrome 或 Edge。变更默认流程的 PR 应注明测试场景和对演示的影响。 [完整测试方法](testing.md)

| 目录 | 内容 |
| --- | --- |
| `src/core/` | CSV、压缩引擎、模拟生成及预设演练 |
| `src/web/` | 四页应用、观察时钟、活动索引、脉冲轴、Worker |
| `data/` · `test/` | 可公开使用的赛题样例、结构化实验及回归用例 |
| `scripts/` · `assets/` | 自动化与品牌资源 |
| `docs/` · `deliverables/` | 技术文档与汇报构建脚本 |
| [项目成果合集](../项目成果合集/) | 汇报、视频、手册及验收报告 |

## 仓库边界

首批远程提交从原始 Git 历史生成隐去个人邮箱的副本，提交文件、日期和拓扑保持一致，提交及标签哈希会变化。队友以 GitHub 克隆为协作基线。维护者跨本地原始历史同步时，先校验对应文件树和远程分支的快进关系。

提交仅限授权的项目材料。原始任务书、生产数据、内部配置、私密导入、密钥及开发缓存留在工作区本地。定位故障时使用脱敏或合成用例。 [长期项目约束](../AGENTS.md)
