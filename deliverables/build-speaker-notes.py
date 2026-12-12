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


slides = [
    (28, "清序 ClearSignal · 让告警回归有序",
     ["大家好。我们做的是清序，一个在浏览器里运行的告警治理工作台。第一步压缩重复上报，第二步把当前还没恢复的异常按优先级摆出来。今天，我们先用标准赛题核对算法，再用一段模拟风暴看看值班人员怎样找到重点。"],
     [("放映", "停留在封面。开场后切到第 2 页。")]),
    (29, "告警风暴让重点异常难以辨认",
     ["在 SCADA 监控画面里，一个测点可能连续上报同一异常。消息越密，第一次告警和后续的恢复就越容易被淹没。赛题先要解决刷屏。做完压缩，我们还要回答值班人员更关心的问题。此刻哪些异常仍在持续？我应该先看哪一个？"],
     [("放映", "指向风暴画面里的连续上报，停顿后再问最后两个问题。")]),
    (29, "从赛题要求到本地工作台",
     ["赛题从一份 CSV 开始。清序先检查五列并保留源行，再按事件时间压缩，同秒按源行排序。统计、回放、追溯和导出都用同一份算法结果。原始事件回答发生了什么，历史压缩组回答算法怎样处理，活动生命周期回答此刻还有哪些异常。先看算法怎样分组。"],
     [("放映", "沿流程指一遍 CSV 校验、算法和各个输出。保留在 PPT。")]),
    (37, "首报窗口与恢复匹配",
     ["判断重复时，我们一起比对测点、级别和告警内容。以危急告警默认五秒为例，从第十秒首报起，十五秒之前的同类告警归入同一组。刚好十五秒就另起一组，续报不会把窗口往后推。严重、一般和提示默认是十、二十和六十秒。恢复按同测点、同级别核对内容，只有唯一匹配才结束本轮活动。无匹配和多候选都会留下原因。"],
     [("放映", "指向固定窗口的右边界，再指向恢复分支。", ("算法说明", "../docs/algorithm.md"))]),
    (29, "四个页面串起完整使用流程",
     ["先在运行总览选场景、看来源和趋势。告警治理左侧是历史，右侧是截至当前数据末尾还需关注的异常。我们可以导入 CSV，也可以生成固定种子的模拟数据。场景回放把处理过程放到时间轴上。规则配置支持调窗口并重算，再回治理页筛选、追溯和导出。现在看回放。"],
     [("放映", "按总览、治理、回放、规则的顺序指认四个页面。", ("使用手册", "../docs/user-guide.md"))]),
    (41, "同一时点看清三种告警状态",
     ["打开完整告警治理演练。左边是原始上报，中间是规则处理，右边是到这一秒仍然活动的异常。先看第七十八秒，甲站的恢复信号出现在左边，中间显示匹配成功，乙站已经补到右边第一位。旁边的恢复记录还能点开，核对首报、恢复和历史压缩组。"],
     [("现场", "从回放载入完整演练，定位 11:01:18。指向左侧恢复输入、中间判定、右侧乙站和恢复记录。"),
      ("备用", "播放 ", ("recovery-lifecycle.mp4", "../assets/demo/v1.1/recovery-lifecycle.mp4"), "。")]),
    (55, "危急优先与活动生命周期",
     ["同等级按本轮首报排。甲站第二十四秒首报，到第七十七秒已经持续五十三秒。虽然记录跨过了多个压缩窗口，右侧还是同一轮，第七十八秒才收到有效恢复。乙站顶上来，第八十八秒乙站也恢复，由己站补位。",
      "第九十五秒，甲站重新上报。这时从新首报计时。己站同为危急，首报更早，仍排在它前面。回到告警治理，右边用固定的数据截止时间算同一份队列。历史数据放在屏幕上，计时不会继续增加。"],
     [("现场", "在 11:01:17、11:01:18、11:01:35 三点切换。可打开甲站详情，核对持续时间、恢复和新的首报。"),
      ("备用", "播放 ", ("priority-queue.gif", "../assets/demo/v1.1/priority-queue.gif"), " 和 ", ("recovery-lifecycle.gif", "../assets/demo/v1.1/recovery-lifecycle.gif"), "。")]),
    (38, "一条时钟联动趋势、提示与恢复",
     ["重置后先看平稳时的知识提示。最初二十四秒没有告警，趋势保留零值。接着出现真实上报，柱体随时钟长出来，红色子柱是其中的危急告警。拖动趋势只看历史，点跳转才改变三栏时点。",
      "风暴减退后还有危急告警在活动。呼吸带继续保留关注，Recovery Flow 只累计真正匹配的恢复。演练结束仍有两轮异常。"],
     [("现场", "若已展示恢复，可直接播平稳到回落片段。独立展示时用 1× 播前 12 秒，再用 4× 看风暴和恢复。"),
      ("备用", "使用 ", ("storm-transition.gif", "../assets/demo/v1.1/storm-transition.gif"), " 和 ", ("signal-timeline.gif", "../assets/demo/v1.1/signal-timeline.gif"), "。")]),
    (39, "同批数据验证规则与压缩效果",
     [f"回到赛题。{standard['inputEvents']} 条原始事件里有 {standard['alarmEvents']} 条告警和 {standard['recoveryEvents']} 条恢复。压缩保留 {standard['outputAlarms']} 条，合并 {standard['mergedAlarms']} 条重复。六行结果逐条对上了任务书。综合压缩率是 {percent(standard['compressionRate'])}，分母是全部原始事件。纯告警去重率是 {percent(standard['deduplicationRate'])}，分母是实际告警。",
      f"同一份赛题输入，关掉合并、使用短窗口、默认窗口和宽窗口，依次保留 {scenarios['standard']['results']['zero']['outputAlarms']}、{scenarios['standard']['results']['short']['outputAlarms']}、{standard['outputAlarms']}、{scenarios['standard']['results']['wide']['outputAlarms']} 条。默认窗口下，常规和风暴模拟的综合压缩率分别是 {percent(regular['compressionRate'])} 和 {percent(storm['compressionRate'])}。十万条模拟事件在本机 Node 上做核心压缩，中位数约 {pressure['medianMs']:.0f} 毫秒。"],
     [("放映", f"切回 PPT。模拟种子为 {seed}。性能口径为 {experiment['environment']['warmups']} 次预热、{experiment['environment']['repetitions']} 次测量，中位数 {pressure['medianMs']:.3f} ms，P95 {pressure['p95Ms']:.3f} ms，计时范围为核心压缩。", ("实验说明", "../docs/experiments.md"), "　", ("实验 JSON", "../data/results/phase6-experiments.json"))]),
    (30, "从人工构想到团队协作交付",
     ["这一版的想法来自实际演示反馈。最早的危急告警一直占据第一位，看不出恢复后的变化。我们改用按类型和持续时间生成恢复的模型，再用固定演练逐步核对。治理页和回放共用一套排序。GitHub 私有仓库已经建立，队友接受邀请后可以克隆、运行测试和发起 PR。"],
     [("放映", "展示仓库主页和团队协作指南。现场断网时使用本地 README 和已保存的视频。", ("协同记录", "../docs/ai-development.md"))]),
    (27, "清序的适用边界与下一步",
     ["清序帮助值班人员去掉重复、排出关注顺序，并回到源记录核对。演示中的恢复来自模拟输入，工作台随信号更新观察状态。调度和处置仍按现场规程执行。下一步会用经授权的脱敏样本复核恢复词表，并验证长时回放和浏览器表现。", "谢谢大家。"],
     [("放映", "停留在收尾页。问答时可查看记录，峰值内存仍待测量。", ("汇报索引", "README.md"), "　", ("验收记录", "../docs/testing.md"))]),
]


canvas = "F4F8F6"
line = "DCE7E2"
accent = "1E6651"
ink = "1B2C27"
muted = "465C53"
font_name = "Microsoft YaHei"
body_width = Cm(16.4)
output = root / "deliverables/clearsignal-speaker-notes.docx"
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
doc.add_paragraph("清序 ClearSignal V1.1 逐页演讲稿", "Title")
doc.add_paragraph(f"建议用时 {total // 60} 分 {total % 60} 秒，含第 6–8 页现场演示。", "Run of show")
add_cue("开场前", "提前在本地打开工作台和演示文件。在「场景回放」预载完整演练。全程 120 模拟秒，按 4× 播放约 30 秒。讲解知识提示时先用 1×。若现场切换失败，可先播 ", ("showcase.mp4", "../assets/demo/v1.1/showcase.mp4"), "，再按各页提示选重点片段。")

elapsed = 0
for index, (duration, title, copy, cues) in enumerate(slides, start=1):
    timing = doc.add_paragraph(f"幻灯片 {index:02}\t{clock(elapsed)}–{clock(elapsed + duration)}", "Slide timing")
    if index in (4, 7, 9):
        timing.paragraph_format.page_break_before = True
        timing.paragraph_format.space_before = Pt(0)
    doc.add_heading(title, level=1)
    for segment in copy:
        doc.add_paragraph(segment)
    for cue_index, cue in enumerate(cues):
        add_cue(*cue).paragraph_format.keep_with_next = cue_index < len(cues) - 1
    elapsed += duration

doc.core_properties.title = "清序 ClearSignal V1.1 逐页演讲稿"
doc.core_properties.subject = "对应 11 页汇报，包含现场回放提示"
doc.core_properties.author = "ClearSignal"
doc.core_properties.language = "zh-CN"
doc.core_properties.keywords = "告警压缩, 活动生命周期, Signal Pulse, 逐页演讲稿"
doc.save(output)

proof = Document(output)
assert [p.text for p in proof.paragraphs if p.style.name == "Heading 1"] == [slide[1] for slide in slides]
assert [p.text for p in proof.paragraphs if p.style.name == "Slide timing"][-1].endswith("06:22")
assert not proof.inline_shapes
print(f"{len(slides)} slide headings, {clock(total)} total")
for index, (duration, _, copy, _) in enumerate(slides, start=1):
    print(f"{index:2d} {duration:2d}s {len(re.findall(r'[\u4e00-\u9fff]', ''.join(copy))):3d} CJK characters")
