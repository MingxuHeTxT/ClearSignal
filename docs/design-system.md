# 清序视觉与交互规范

网站、GitHub 与后续材料统一使用 [清序标志](../public/clearsignal.svg) 和 [品牌头图](../assets/brand/readme-cover.svg)。头图的波形为品牌示意，实际趋势使用算法产生的分桶。头图使用不透明浅色底和高对比文字，GitHub 正文交由平台主题渲染。

| 项目 | 规范 |
| --- | --- |
| 画布、面板、边线 | 雾绿白 `#F4F8F6`、白 `#FFFFFF`、细边 `#DCE7E2`，用间距和区域分隔建立层级 |
| 主色和对照 | 按钮使用深绿 `#1E6651`。趋势用冷蓝虚线表示原始，绿实线表示压缩后。两者共享时间与数值范围 |
| 状态 | 危急低饱和红，严重琥珀，一般淡蓝，提示灰绿。级别、决策和风暴均保留文字标签。优先队列首项采用淡绿底 |
| 字体 | Segoe UI Variable Text、Segoe UI、Microsoft YaHei UI、PingFang SC 与系统回退。正文 14 px，呼吸带 12–13 px。时间、持续时间和读数采用等宽数字 |
| 桌面与窄屏 | 1440×900 和 1920×1080 展开三栏。空间不足时活动栏移到下一行，再缩窄时单列排列。每栏独立限制渲染和滚动 |
| 动效 | 操作反馈约 150–220 ms，按压缩放到 0.98。呼吸带固定 46 px，消息从下方 6 px 淡入约 300 ms，旧提示约 250 ms 淡出。恢复渐隐和持续时间都依赖观察时点，系统减少动态效果会关闭位移和淡出 |

设计参考用于信息层级、动画时长、稳定布局及提示状态。阶段二真实截图提供基线，阶段三的图像概念只用于构图，所有页面读数来自实际输入和算法。[Apple Motion](https://developer.apple.com/design/human-interface-guidelines/motion) · [Linear 设计更新](https://linear.app/now/behind-the-latest-design-refresh) · [Carbon Notification](https://www.carbondesignsystem.com/building-blocks/core/components/notification/guidelines) · [Material Motion](https://m1.material.io/motion/duration-easing.html) · [Atlassian Motion](https://atlassian.design/foundations/motion)

呼吸带知识条目引用 SCADA 监控中心采集、呈现和分析现场信息的通用说明。业务提示只描述清序的回放与匹配逻辑。[NIST SP 800-82r3，图 2](https://nvlpubs.nist.gov/nistpubs/SpecialPublications/NIST.SP.800-82r3.pdf#page=30)
## V1.1 动态信息

Signal Pulse 高 50 px，入场上浮 16 px、460 ms，退场上浮 14 px、360 ms。平稳沿用浅绿，活跃采用浅蓝，严重与危急分别使用琥珀及浅红，并保留文字状态。脉冲轴用浅蓝主柱、暗红危急子柱及独立绿点编码恢复输入。恢复动态保持低饱和绿色底，显示结束时间、级别及持续时长。减少动态效果关闭 CSS 与列表、柱区的位置动画。

### Signal Timeline

每片标准间距至少 68 px，宽松间距至少 90 px。标签为真实片起点，跨日加月日。固定宽度从左填入，蓝柱右下角嵌入危急数，绿点只标记同片恢复。纵轴按可见峰值取 1、2、5 的十进制刻度，立即扩容，拖动中不缩小，峰值回落稳定 850 ms 后收缩。跟随平移 170 ms，跨多片返回 300 ms，减少动态效果时取消位移补间。
