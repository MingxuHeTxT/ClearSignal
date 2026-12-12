"""Render the approved six-scenario snapshot without changing its timing samples."""
from pathlib import Path
from html import escape
import csv
import json

root = Path(__file__).resolve().parents[1]
out = root / "项目成果合集/05_数据实验与分析"
out.mkdir(exist_ok=True, parents=True)
report = json.loads((root / "data/results/phase6-experiments.json").read_text(encoding="utf-8"))
scenarios = report["scenarios"]
series = report["drill"]["series"]
ink, sub, green, blue, red = "#18362e", "#486159", "#1e6651", "#6391b2", "#a6535c"


def label(x, y, value, color=ink, size=17, weight=400, anchor="start"):
    return f'<text x="{x}" y="{y}" fill="{color}" font-size="{size}" font-weight="{weight}" text-anchor="{anchor}">{escape(str(value))}</text>'


def rect(x, y, w, h, color):
    return f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="2" fill="{color}"/>'


def chart(name, title, desc, content, note, height=560):
    svg = f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1080 {height}" width="1080" height="{height}" font-family="Microsoft YaHei, sans-serif"><title>{escape(title)}</title><desc>{escape(desc)}</desc>'
    svg += rect(0, 0, 1080, height, "#f4f8f6") + label(40, 55, title, green, 29, 700) + label(40, 91, desc, sub)
    svg += ''.join(content) + label(40, height - 26, note, sub, 15) + "</svg>"
    (out / (name + ".svg")).write_text(svg + "\n", encoding="utf-8")


items = []
for i, case in enumerate(scenarios):
    y = 125 + i * 65
    data = case["results"]["default"]
    items.append(label(40, y + 25, case["label"], size=18, weight=600))
    for j, key in enumerate(["compressionRate", "deduplicationRate"]):
        v = data[key]
        items.extend([rect(205, y + 22*j, 700, 15, "#e0ebe7"), rect(205, y + 22*j, v * 700, 15, [green, blue][j]),
                      label(935, y + 14 + 22*j, f"{v:.2%}", [green, "#375d79"][j], 16, 600)])
chart("01_六场景压缩效果", "六个场景下，两种比例各看什么？", "上排绿色为综合压缩率，下排蓝色为纯告警去重率。每条轨道从 0% 到 100%。", items,
      "默认分级窗口 5 / 10 / 20 / 60 秒。标准赛题为原始样例，其余均为预设演练或固定种子模拟。")
items = []
for i, config in enumerate(report["configurations"]):
    x = 82 + i*253
    v = scenarios[0]["results"][config["id"]]["outputAlarms"]
    items += [rect(x, 381 - 18*v, 150, 18*v, green if i == 2 else blue),
              label(x+75, 364-18*v, str(v)+" 条", ink, 21, 700, "middle"),
              label(x+75, 416, config["label"], ink, 18, 600, "middle"),
              label(x+75, 448, " / ".join(map(str, config["windows"].values())), sub, 16, 400, "middle")]
chart("02_同批窗口对照", "同一份赛题，四种窗口", "每组下方依次为危急、严重、一般、提示的窗口秒数。纵向柱高表示保留的历史组数。", items,
      "关闭合并仍保留 3 条恢复的决策记录。输出行数减少不能单独证明某个窗口更适合实际工作。", 520)
items = []
for key, color in [("kept", blue), ("active", green)]:
    points = []
    for r in series:
        v = r["totals"]["kept"] if key == "kept" else r["active"]
        x, y = 70 + r["second"]*7.5, 430-v*8
        if points:
            points.append(f"{x},{prev}")
        points.append(f"{x},{y}")
        prev = y
    items.append(f'<polyline points="{" ".join(points)}" fill="none" stroke="{color}" stroke-width="3"/>')
    items.append(label(985, prev+5, v, color, 20, 700))
for value in [0, 10, 20, 30]:
    items.append(label(33, 435-value*8, value, sub, 15))
for second in [0, 24, 42, 60, 78, 95, 120]:
    items.append(label(70+second*7.5, 465, f"{second}s", sub, 16, 400, "middle"))
for t, msg, y in [(78, '甲站恢复', 205), (95, '再次首报', 260)]:
    x = 70+t*7.5
    items += [rect(x, y+10, 1, 410-y, "#a4bbb4"), label(x, y, msg, ink, 15, 600, "middle")]
chart("03_活动与历史记录", "恢复会改变当前队列，历史组仍然保留", "蓝线为累计历史组，绿线为当前活动轮数。横轴为连续模拟秒，图中展示每秒处理后的状态。", items,
      "完整虚构演练，种子 20261212。第 120 秒保留 35 个历史组，仍有 2 轮活动。")
slots = [r["bucket"] for r in series if r["bucket"]["total"]]
assert len(slots) == 41 and sum(r["total"] for r in slots) == 169
items = []
for i, b in enumerate(slots):
    x = 46 + 24*i
    items += [rect(x, 400-30*b["total"], 18, 30*b["total"], blue),
              rect(x+11, 400-30*b["critical"], 7, 30*b["critical"], red),
              label(x+9, 390-30*b["total"], b["total"], ink, 13, 500, "middle"),
              label(x+9, 423+19*(i%2), b["index"], sub, 13, 400, "middle")]
chart("04_有效告警时间片", "169 条告警分布在 41 个有效秒", "蓝色为全部告警，红色为其中的危急告警。下方数字为距演练起点的秒数，横向距离不代表时间差。", items,
      "第 42 秒有 8 条，其中 3 条危急。第 78 秒只有恢复，不生成告警柱。原始逐秒数据完整保留。", 510)
with (out / "05_全场景窗口核对表.csv").open("w", encoding="utf-8-sig", newline="") as file:
    writer = csv.writer(file)
    writer.writerow(["场景","窗口","原始","实际告警","恢复输入","历史组","合并","综合压缩率","纯告警去重率","默认窗截止活动","默认窗有效恢复"])
    for case in scenarios:
        for config in report["configurations"]:
            d = case["results"][config["id"]]
            writer.writerow([case["label"], config["label"], d["inputEvents"], d["alarmEvents"], d["recoveryEvents"],
                             d["outputAlarms"], d["mergedAlarms"], f'{d["compressionRate"]:.2%}', f'{d["deduplicationRate"]:.2%}',
                             case["lifecycle"]["active"], case["lifecycle"]["recovered"]])
