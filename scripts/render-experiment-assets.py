"""Render publication figures from the measured Phase 4 experiment JSON."""

import json
import os
from datetime import datetime, timezone
from pathlib import Path

import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt
from matplotlib.font_manager import FontProperties
from matplotlib.patches import Patch


ROOT = Path(__file__).resolve().parent.parent
DATA = json.loads((ROOT / "data/results/phase4-experiments.json").read_text(encoding="utf-8"))
OUT = ROOT / "artifacts/phase4-figures"
OUT.mkdir(parents=True, exist_ok=True)

MIST, WHITE, TEXT, MUTED, GRID = "#F4F8F6", "#FFFFFF", "#17392E", "#4C665B", "#DDE9E3"
GREEN, BLUE, AMBER, RED = "#1E6651", "#4F7797", "#8B6331", "#9E4C55"
FONT_PATH = Path(os.environ.get("CLEARSIGNAL_CHART_FONT", "C:/Windows/Fonts/msyh.ttc"))
if not FONT_PATH.is_file():
    raise SystemExit("Set CLEARSIGNAL_CHART_FONT to a local font that supports Chinese.")
FONT = FontProperties(fname=FONT_PATH)
plt.rcParams.update({
    "svg.fonttype": "path",
    "svg.hashsalt": "clearsignal-phase4",
    "font.family": FONT.get_name(),
    "text.color": TEXT,
    "axes.labelcolor": MUTED,
    "axes.unicode_minus": False,
})


def begin(title, subtitle, *, height=5.5):
    fig, ax = plt.subplots(figsize=(11.2, height))
    fig.patch.set_facecolor(WHITE)
    fig.subplots_adjust(left=.15, right=.93, top=.76, bottom=.20)
    fig.text(.075, .925, title, fontproperties=FONT, fontsize=23, fontweight="bold")
    fig.text(.075, .845, subtitle, fontproperties=FONT, fontsize=11, color=MUTED)
    ax.set_facecolor(MIST)
    ax.set_axisbelow(True)
    ax.spines[:].set_visible(False)
    ax.tick_params(axis="both", length=0, labelsize=10, colors=MUTED)
    return fig, ax


def finish(fig, name, source):
    fig.text(.075, .055, source, fontproperties=FONT, fontsize=9, color=MUTED)
    path = OUT / f"{name}.svg"
    fig.savefig(path, facecolor=WHITE, metadata={"Date": None})
    plt.close(fig)
    svg = path.read_text(encoding="utf-8")
    path.write_text("\n".join(line.rstrip() for line in svg.splitlines()) + "\n", encoding="utf-8", newline="\n")


def legend(ax, handles=None):
    ax.legend(handles=handles, frameon=False, loc="upper left", bbox_to_anchor=(0, 1.15),
              ncol=3, prop=FONT, labelcolor=MUTED)


def compression():
    fig, ax = begin("几类场景的压缩结果", "默认窗口下的综合压缩率和纯告警去重率，各自使用独立分母。")
    rows = [s for s in DATA["scenarios"] if s["id"] != "pressure10k"]
    for i, row in enumerate(rows):
        stats = row["results"]["default"]
        for offset, key, color in [(-.17, "compressionRate", GREEN), (.17, "deduplicationRate", BLUE)]:
            rate = 100 * stats[key]
            ax.barh(i + offset, rate, height=.26, color=color)
            ax.text(rate + 1, i + offset, f"{rate:.2f}%", va="center", fontsize=10)
    ax.set_yticks(range(len(rows)), [row["label"] for row in rows])
    ax.invert_yaxis()
    ax.set_xlim(0, 100)
    ax.set_xticks(range(0, 101, 20), [f"{i}%" for i in range(0, 101, 20)])
    ax.grid(axis="x", color=GRID)
    legend(ax, [Patch(facecolor=GREEN, label="综合压缩率"), Patch(facecolor=BLUE, label="纯告警去重率")])
    finish(fig, "compression-comparison", "来源　标准赛题原始样例与固定种子 20260425 的虚构模拟　｜　默认窗口 5 / 10 / 20 / 60 秒")


def windows():
    fig, ax = begin("同一输入下的窗口效果", "告警风暴场景固定为 1,800 条原始事件，其中 1,698 条实际告警。")
    storm = next(row for row in DATA["scenarios"] if row["id"] == "storm")
    configs = DATA["configurations"]
    for i, config in enumerate(configs):
        value = storm["results"][config["id"]]["outputAlarms"]
        ax.bar(i, value, width=.54, color=GREEN if config["id"] == "default" else BLUE)
        ax.text(i, value + 28, f"{value:,} 条", ha="center", fontsize=11)
    ax.set_xticks(range(len(configs)), [c["label"] + "\n" + "/".join(map(str, c["windows"].values())) + " 秒" for c in configs])
    ax.set_ylim(0, 1900)
    ax.set_ylabel("历史压缩记录（条）", fontproperties=FONT)
    ax.grid(axis="y", color=GRID)
    finish(fig, "window-comparison", "来源　虚构风暴，种子 20260425　｜　每组都从相同输入重新计算，恢复事件口径一致")


def storm_trend():
    fig, ax = begin("告警风暴的时序对照", "两个序列共享时间桶和计数轴，淡红区域来自实际风暴状态判定。")
    trend = DATA["stormTrend"]
    start = trend["buckets"][0]["start"]
    x = [(bucket["start"] - start) / 1000 for bucket in trend["buckets"]]
    axis_end = x[-1] + trend["step"] / 1000
    for interval in trend["stormRanges"]:
        ax.axvspan((interval["start"] - start) / 1000, min(axis_end, (interval["end"] - start) / 1000),
                   color=RED, alpha=.12, linewidth=0)
    ax.plot(x, [bucket["raw"] for bucket in trend["buckets"]], color=BLUE, linestyle="--",
            linewidth=2.3, label="原始事件")
    ax.plot(x, [bucket["kept"] for bucket in trend["buckets"]], color=GREEN, linewidth=2.5, label="压缩后新组")
    ax.set_xlim(0, axis_end)
    ax.set_ylim(bottom=0)
    ax.set_xlabel("从场景首条事件起（秒）", fontproperties=FONT)
    ax.set_ylabel("每桶计数（条）", fontproperties=FONT)
    ax.grid(axis="y", color=GRID)
    legend(ax)
    step = trend["step"] / 1000
    finish(fig, "storm-trend", f"来源　虚构风暴，种子 20260425　｜　每桶 {step:g} 秒，原始事件含恢复，风暴阈值只计实际告警")


def activity():
    fig, ax = begin("历史压缩组累计增加，活动数随恢复下降", "三栏演示每模拟秒采样，两条曲线都取自同一观察时点。")
    series = DATA["lifecycle"]["series"]
    seconds = [row["second"] for row in series]
    ax.step(seconds, [row["historical"] for row in series], where="post", color=BLUE, linewidth=2.4,
            label="累计历史压缩记录")
    ax.step(seconds, [row["active"] for row in series], where="post", color=GREEN, linewidth=2.7,
            label="当前活动告警")
    for t, label in [(40, "甲站恢复"), (58, "甲站重触发")]:
        active = series[t]["active"]
        ax.axvline(t, color=AMBER, linestyle=":", linewidth=1.4)
        ax.scatter([t], [active], color=AMBER, zorder=4, s=37)
        ax.text(t - 1.3, active + (4 if t == 40 else 5), label, fontproperties=FONT, ha="right", color=AMBER, fontsize=10)
    ax.set_xlim(0, seconds[-1])
    ax.set_ylim(0, max(row["historical"] for row in series) + 8)
    ax.set_xlabel("从场景首条事件起（模拟秒）", fontproperties=FONT)
    ax.set_ylabel("计数（条）", fontproperties=FONT)
    ax.grid(axis="y", color=GRID)
    legend(ax)
    finish(fig, "activity-timeline", "来源　三栏协同虚构演示，种子 20260425　｜　模拟恢复仅指输入的恢复事件")


def performance():
    fig, ax = begin("压缩引擎耗时随数据规模变化", "每批数据预热 3 次，再独立测量 15 次。横轴单位为毫秒，使用对数刻度。")
    rows = DATA["scenarios"][1:]
    for i, row in enumerate(rows):
        result = row["timing"]
        ax.plot([result["medianMs"], result["p95Ms"]], [i, i], color=GRID, linewidth=3)
        ax.scatter(result["medianMs"], i, s=68, color=GREEN, zorder=3)
        ax.scatter(result["p95Ms"], i, s=60, color=BLUE, marker="D", zorder=3)
        ax.text(result["p95Ms"] * 1.13, i, f'{result["medianMs"]:.2f} / {result["p95Ms"]:.2f} ms',
                va="center", fontsize=10)
    ax.scatter([], [], color=GREEN, marker="o", label="中位数")
    ax.scatter([], [], color=BLUE, marker="D", label="P95")
    ax.set_yticks(range(len(rows)), [f'{row["results"]["default"]["inputEvents"]:,} 条' for row in rows])
    ax.invert_yaxis()
    ax.set_xscale("log")
    ax.set_xlim(.05, 200)
    ax.set_xlabel("单次压缩引擎耗时（ms，对数刻度）", fontproperties=FONT)
    ax.grid(axis="x", color=GRID)
    legend(ax)
    version = DATA["environment"]["node"]
    date = datetime.fromisoformat(DATA["measuredAt"]).astimezone(timezone.utc).strftime("%Y-%m-%d UTC")
    finish(fig, "performance", f"来源　本机 Windows，Node.js {version}，{date}　｜　计时范围为压缩引擎，不含网页渲染")


for render in (compression, windows, storm_trend, activity, performance):
    render()
