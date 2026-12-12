import json
import re
from pathlib import Path

from docx import Document
from docx.enum.style import WD_STYLE_TYPE
from docx.enum.text import WD_TAB_ALIGNMENT
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.opc.constants import RELATIONSHIP_TYPE
from docx.shared import Cm, Pt, RGBColor


root = Path(__file__).resolve().parents[1]
experiment = json.loads((root / "data/results/phase6-experiments.json").read_text(encoding="utf-8"))
scenarios = {item["id"]: item for item in experiment["scenarios"]}
standard = scenarios["standard"]["results"]["default"]
regular = scenarios["regular"]["results"]["default"]
storm = scenarios["storm"]["results"]["default"]
pressure = scenarios["pressure100k"]["timing"]
seed = scenarios["regular"]["parameters"]["seed"]
assert [standard[key] for key in ("inputEvents", "alarmEvents", "recoveryEvents", "outputAlarms", "mergedAlarms")] == [15, 12, 3, 6, 6]
assert experiment["standardVerification"]["matched"] and experiment["standardVerification"]["records"] == 6


def percent(value):
    return f"{value:.0%}"


builder = (root / "deliverables/build-briefing.mjs").read_text(encoding="utf-8")
titles = json.JSONDecoder().raw_decode(builder.split("const titles = ", 1)[1])[0]
clips = json.loads((root / "项目成果合集/演示素材清单.json").read_text(encoding="utf-8"))["clips"]
script = [
 [
  22,
  "各位好，我们做的清序，从一个具体问题开始。一个测点在几秒内反复告警，屏幕上应该留几行？如果只留一行，又怎样追溯每一次上报？今天我用一份赛题和一段模拟演练来回答。",
  "停顿",
  "说完两个问题后停一拍。",
  0
 ],
 [
  27,
  "右侧是告警风暴的模拟回放。这批数据有一千八百条事件，既有重复告警，也有恢复。把相同内容折叠起来，可以减少干扰。值班人员还有两个问题要问，哪一条到现在还没恢复，它已经持续多久？",
  "指图",
  "先指向原始流，再指向右侧队列。",
  0
 ],
 [
  26,
  "我们先把赛题做准。输入包括测点、级别、内容、时间和类型。校验后按时间处理，同秒按源行保留先后。压缩引擎给每条输入留下处理决定，网页统计、回放和导出都读取这份结果。这样，展示的数字能和源文件一一对应。",
  "过渡",
  "按从左到右的顺序说明，再进入窗口示例。",
  0
 ],
 [
  39,
  "同一测点、级别和内容，才按同一身份处理。四级窗口默认是五秒、十秒、二十秒和六十秒。看这条危急告警，第十秒首报，十一秒和十四秒合并，窗口仍在十五秒结束。恰好十五秒再来一条，就另开一组。只有恢复信号唯一匹配，才结束本轮活动。找不到或有多个候选时，保留原文和原因，留待核实。",
  "强调",
  "指向第 15 秒的边界，强调重复上报不延长窗口。",
  0
 ],
 [
  34,
  "请看完整操作。总览先交代数据从哪里来、压缩了多少。进入治理，左边查历史，右边看当前。再到回放，用同一个时钟把原始上报、压缩处理和活动状态放在一起。最后到规则配置复算。四个页面共用输入，便于来回核对。",
  "播放",
  "单击综合视频，最后停在规则配置。",
  1
 ],
 [
  27,
  "常规场景有两百条原始事件，压缩后九十六组。总数能说明规模，却看不出哪些时段上报最密。点击曲线上的一个分桶，下面的信息流就跟到相应时段。也可以先选危急级别，再按时间查到具体测点。",
  "动图",
  "观察两次点选后的列表变化。现场可点击危急级别条。",
  18
 ],
 [
  32,
  "平稳时，呼吸带只占一行，轮换知识和使用提示。这里用最近十个模拟秒的实际告警数判断密度，达到五条进入活跃，三十条进入风暴。密度回落要持续满足退出条件。请注意，风暴结束时仍可能有危急告警，提示会继续保留。",
  "动图",
  "等到密度回落，指出仍在活动的危急提示。",
  5
 ],
 [
  30,
  "把视线移到三栏。左栏保留刚收到的事件，中栏说明为什么保留、合并或者判定恢复，右栏只排还需关注的异常。暂停后，三栏一起停。以第七十八秒为例，历史累计三十三组，当前活动只有六轮，这两个数回答的是不同问题。",
  "播放",
  "单击三栏回放。若切到网站，载入完整演练后定位 11:01:18。",
  8
 ],
 [
  37,
  "队列先排危急、严重、一般、提示。同级里，先发生的排在前面。甲站第二十四秒首报，到第七十七秒持续五十三秒，虽然跨了七个历史组，计时仍连续。第七十八秒收到恢复，乙站补位。第九十五秒甲站重新告警，这一轮从零计时。查看详情不会让告警退出。",
  "播放",
  "单击后依次看甲站退出、乙站补位、甲站重新出现。",
  11
 ],
 [
  41,
  "注意最左边，第一根柱在第二十四秒，第二根在第二十六秒。空闲秒不占横轴，所以间隔要看柱下时间。把鼠标移到一根柱上，可以看到具体告警。单击固定，再展开原始行。向右拖回第四十二秒，这里共有八条，红色三条危急已经包含在八条里。继续播放，历史位置保持不变，点返回最新才重新跟随。",
  "播放",
  "单击视频。现场操作可替代视频，先固定第 52 秒，再右拖到第 42 秒。",
  12
 ],
 [
  28,
  "窗口越大，通常合并越多，但还要看哪些上报被放进了同一组。这里能选默认值或上次配置作为基线，用同一批输入重算。以赛题为例，只关闭危急合并，输出从六行变成七行。通过下方示例可以复核边界。",
  "动图",
  "画面使用常规数据。若现场验证六行变七行，请先切换到标准赛题。",
  15
 ],
 [
  32,
  "导入文件先核对五列和源行，错误会定位到具体行，确认后才替换数据。没有现场样本时，可以设置数量、场站、重复程度、恢复比例和种子生成模拟数据。现在看一次导入、调参、追溯和导出。筛选后，导出包含全部匹配组。",
  "播放",
  "单击流程视频。问到错误校验或生成器时，另放 06 或 07。",
  20
 ],
 [
  32,
  "回到默认窗口。赛题十五条事件中，十二条是告警，三条是恢复。六行输出逐条匹配预期。看甲站断路器这行，四次上报保留一行，重复三次。按全部十五条算，展示行数减少了百分之六十。只看十二条告警，合并六条，去重率是百分之五十。",
  "强调",
  "停在 60% 和 50%，分别说清分母。",
  0
 ],
 [
  36,
  "再看不同输入。常规模拟保留九十六组，风暴保留四百四十七组。同一份赛题只换规则，输出依次为十二、九、六、四条。十万条模拟数据在本机核心压缩的十五次测量中，中位数约一百八十四毫秒。这个时间不含导入和页面渲染，也不能用来推算现场处置速度。",
  "指图",
  "依次看左表与右图，说明性能测量边界。",
  0
 ],
 [
  22,
  "人工先提出业务判断，例如跨窗口能不能重置计时，拖动历史会不会打断回放。我们用 Codex 协助实现索引、生成测试用例和组织录制，再用赛题、固定种子和真实浏览器逐项复核。每个重要决定都留有记录。",
  "简述",
  "开发细节留待提问，直接转到应用边界。",
  0
 ],
 [
  26,
  "清序从重复告警压缩出发，保留每一次上报的依据，也让仍在持续的异常更容易查找。当前是本地模拟和辅助监控原型，没有接入生产系统。下一步要在授权条件下校验字段、恢复词表和长期回放。调度处置仍由值班人员依规判断。谢谢大家。",
  "收尾",
  "可补充说明恢复歧义保留、模拟来源和本地数据边界。",
  0
 ]
]
slides = []
for title, (duration, speech, cue, prompt, clip) in zip(titles, script, strict=True):
    parts = [cue, prompt]
    if clip:
        movie = clips[clip - 1]["mp4"]
        parts.append(("  备用 " + movie[:2], "../03_功能演示视频/" + movie))
    slides.append((duration, title.replace("\n", " · "), [speech], [parts]))


canvas = "F4F8F6"
line = "DCE7E2"
accent = "1E6651"
ink = "1B2C27"
muted = "465C53"
font_name = "Microsoft YaHei"
body_width = Cm(16.4)
output = root / "项目成果合集/01_项目汇报/逐页演讲稿.docx"
doc = Document()
sec = doc.sections[0]
sec.page_width, sec.page_height = Cm(21), Cm(29.7)
sec.left_margin = sec.right_margin = Cm(2.3)
sec.top_margin, sec.bottom_margin = Cm(2.35), Cm(2.2)
sec.header_distance, sec.footer_distance = Cm(1.25), Cm(1.15)
for grid in sec._sectPr.xpath("./w:docGrid"):
    grid.getparent().remove(grid)


def xml(parent, tag, **attributes):
    node = OxmlElement(f"w:{tag}")
    for attribute, value in attributes.items():
        node.set(qn(f"w:{attribute}"), str(value))
    parent.append(node)
    return node


def set_style(name, size, color, *, bold=False, before=0, after=0, line_height=18, keep=False):
    if name not in doc.styles:
        doc.styles.add_style(name, WD_STYLE_TYPE.PARAGRAPH).base_style = doc.styles["Normal"]
    style = doc.styles[name]
    style.font.name = font_name
    style.font.size = Pt(size)
    style.font.bold = bold
    style.font.color.rgb = RGBColor.from_string(color)
    properties = style.element.get_or_add_rPr()
    properties.rFonts.set(qn("w:eastAsia"), font_name)
    xml(properties, "lang", val="zh-CN", eastAsia="zh-CN")
    paragraph = style.paragraph_format
    paragraph.space_before, paragraph.space_after = Pt(before), Pt(after)
    paragraph.line_spacing = Pt(line_height)
    paragraph.keep_with_next, paragraph.keep_together = keep, True
    return style


set_style("Normal", 13, ink, after=8, line_height=20)
set_style("Title", 25, ink, after=9, line_height=34, keep=True)
set_style("Heading 1", 16, accent, after=7, line_height=24, bold=True, keep=True)
set_style("Slide timing", 9.5, accent, bold=True, before=15, after=4, line_height=14, keep=True)
set_style("Stage cue", 10.5, muted, before=3, after=3, line_height=16)
set_style("Run of show", 10.5, muted, after=4, line_height=16)
set_style("Header", 9.5, muted, bold=True, line_height=14)
set_style("Footer", 9, muted, line_height=14)
for style_name in ("Slide timing", "Header", "Footer"):
    tabs = doc.styles[style_name].paragraph_format.tab_stops
    tabs.clear_all()
    tabs.add_tab_stop(body_width, WD_TAB_ALIGNMENT.RIGHT)

for item in (doc.styles["Title"], doc.styles["Heading 1"]):
    for border in item.element.xpath("./w:pPr/w:pBdr"):
        border.getparent().remove(border)

header = sec.header.paragraphs[0]
header.style = doc.styles["Header"]
header.add_run("清序  ClearSignal\t项目汇报")
borders = xml(header._p.get_or_add_pPr(), "pBdr")
xml(borders, "bottom", val="single", sz=7, color=line, space=7)

footer = sec.footer.paragraphs[0]
footer.style = doc.styles["Footer"]
footer.add_run("逐页演讲稿\t")
field = xml(footer._p, "fldSimple", instr="PAGE")
xml(xml(field, "r"), "t").text = "1"
borders = xml(footer._p.get_or_add_pPr(), "pBdr")
xml(borders, "top", val="single", sz=7, color=line, space=7)


def add_link(paragraph, label, target):
    relationship = doc.part.relate_to(target, RELATIONSHIP_TYPE.HYPERLINK, is_external=True)
    hyperlink = xml(paragraph._p, "hyperlink")
    hyperlink.set(qn("r:id"), relationship)
    run = xml(hyperlink, "r")
    properties = xml(run, "rPr")
    xml(properties, "color", val=accent)
    xml(properties, "u", val="single")
    xml(run, "t").text = label


def add_cue(label, *parts):
    paragraph = doc.add_paragraph(style="Stage cue")
    fmt = paragraph.paragraph_format
    fmt.left_indent, fmt.right_indent = Pt(10), Pt(8)
    properties = paragraph._p.get_or_add_pPr()
    borders = xml(properties, "pBdr")
    xml(borders, "left", val="single", sz=9, color="9DBCAF", space=6)
    xml(properties, "shd", val="clear", fill=canvas)
    run = paragraph.add_run(label + "　")
    run.bold = True
    run.font.color.rgb = RGBColor.from_string(accent)
    for part in parts:
        if isinstance(part, str):
            paragraph.add_run(part)
        else:
            add_link(paragraph, *part)
    return paragraph


def clock(seconds):
    return f"{seconds // 60:02}:{seconds % 60:02}"


total = sum(slide[0] for slide in slides)
doc.add_paragraph("清序 ClearSignal V1.2 逐页演讲稿", "Title")
doc.add_paragraph(f"建议用时 {total // 60} 分 {total % 60} 秒，含第 5–12 页现场演示。", "Run of show")
add_cue("开场前", "用放映模式试播第 5 页。第 5、8、9、10、12 页单击画面播放，第 6、7、11 页自动循环。现场网站与视频择一展示。")

elapsed = 0
for index, (duration, title, copy, cues) in enumerate(slides, start=1):
    timing = doc.add_paragraph(f"幻灯片 {index:02}\t{clock(elapsed)}–{clock(elapsed + duration)}", "Slide timing")
    if index in (3, 6, 9, 11, 14):
        timing.paragraph_format.page_break_before = True
        timing.paragraph_format.space_before = Pt(0)
    doc.add_heading(title, level=1)
    for segment in copy:
        doc.add_paragraph(segment)
    for cue_index, cue in enumerate(cues):
        add_cue(*cue).paragraph_format.keep_with_next = cue_index < len(cues) - 1
    elapsed += duration

doc.core_properties.title = "清序 ClearSignal V1.2 逐页演讲稿"
doc.core_properties.subject = "对应 16 页汇报，包含现场回放提示"
doc.core_properties.author = "ClearSignal"
doc.core_properties.language = "zh-CN"
doc.core_properties.keywords = "告警压缩, 活动生命周期, Signal Pulse, 逐页演讲稿"
doc.save(output)

proof = Document(output)
assert [p.text for p in proof.paragraphs if p.style.name == "Heading 1"] == [slide[1] for slide in slides]
assert [p.text for p in proof.paragraphs if p.style.name == "Slide timing"][-1].endswith(clock(total))
assert not proof.inline_shapes
print(f"{len(slides)} slide headings, {clock(total)} total")
for index, (duration, _, copy, _) in enumerate(slides, start=1):
    print(f"{index:2d} {duration:2d}s {len(re.findall(r'[\u4e00-\u9fff]', ''.join(copy))):3d} CJK characters")
