# 汇报构建说明

[中文汇报与逐页讲稿](../项目成果合集/01_项目汇报/) · [现场指南](../项目成果合集/01_项目汇报/现场演示指南.md) · [媒体复录](../docs/demo-capture.md)

正式汇报 16 页，单击播放的 MP4 位于 5、8、9、10、12 页，GIF 位于 6、7、11 页。只拷贝 PPT 时仍保留嵌入媒体。逐页 Word 讲稿的备用视频链接使用相邻中文目录。

重建需本地 Presentations 工具链及 @oai/artifact-tool、sharp、JSZip、FFmpeg、Python 与 python-docx。指定 RUNTIME_NODE_MODULES、RUNTIME_PYTHON 和 PRESENTATIONS_SKILL_DIR 指向本机运行时及技能目录。先检查录制清单，构建时使用新的临时文件名，通过校验后再发布到中文目录。

```powershell
node deliverables/build-briefing.mjs artifacts/export/review.pptx
python deliverables/build-speaker-notes.py
```

第二条命令会按已定义路径重新生成讲稿。重新构建前关闭正在编辑的同名文件并保留人工改动。核验原生 PowerPoint 放映、视频进度与 Word 分页后再替换正式成果。
