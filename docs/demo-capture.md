# 实录与复现

[21 组演示实录](../项目成果合集/功能演示索引.md) · [对应场景与推荐页码](../scripts/media-plan.json) · [文件大小与时长](../项目成果合集/演示素材清单.json)

## 录制条件

准备 Node.js 24+、Chrome、FFmpeg 和 ffprobe。执行 `npm ci` 和 `npx playwright install ffmpeg`。网站先构建并在 localhost 启动。Playwright 只允许目标本地服务的请求，使用 1920×1080 视口。鼠标指针、点击圆环和局部放大仅用于录制，不改变业务数据。

```powershell
npm run build
npm run preview -- --port 5173 --strictPort
```

另开终端。下列第一行从清单断点继续，第二行示范明确指定一段重录，已存在的同名片段会被替换。新一轮全部重录时，先将旧文件和清单归档，再从空清单开始，或者传入计划中的全部 ID。

```powershell
node scripts/record-final.mjs
node scripts/record-final.mjs signal-timeline
python scripts/check-recordings.py
```

原始 WebM 仅保存在忽略目录 artifacts/final-recordings。两种编码均从同一原片起始去掉 0.65 秒浏览器加载过程。GIF 为 960×540、8 帧每秒、72 色，MP4 为 H.264、yuv420p、1920×1080。脚本通过实际断言后登记清单，检查工具完整解码并生成中文索引。截图单独使用 `CLEARSIGNAL_CAPTURE_DIR` 指向项目成果合集/04_产品界面截图 后运行 `npm run test:browser`，命名表在 scripts/screenshots.json。更新演示后同步重建演讲稿与 PPT。

## 时间轴专项

第 12 段从未播放状态开始。8× 经过前段平稳期，首报前改 4×，满窗后暂停。放大第 52 秒，固定并展开。向右拖回第 42 秒，恢复 1× 播放后返回最新。第 14 段另示倍速、定位和重置。片号、柱下标签和源记录均来自回放时钟及真实决策。
