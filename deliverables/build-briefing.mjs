import { execFileSync } from 'node:child_process'
import fs from 'node:fs/promises'
import { createRequire } from 'node:module'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const here = path.dirname(fileURLToPath(import.meta.url))
const root = path.dirname(here)
const runtimeNodeModules = process.env.RUNTIME_NODE_MODULES
  ?? path.resolve(path.dirname(process.execPath), '..', 'node_modules')
process.env.RUNTIME_NODE_MODULES ??= runtimeNodeModules
const runtimePython = process.env.RUNTIME_PYTHON
  ?? path.resolve(runtimeNodeModules, '..', '..', 'python', process.platform === 'win32' ? 'python.exe' : 'bin/python')
const skillDir = process.env.PRESENTATIONS_SKILL_DIR
  ?? path.join(os.homedir(), '.codex', 'plugins', 'cache', 'openai-primary-runtime', 'presentations', '26.1210.11222', 'skills', 'presentations')
const requireRuntime = createRequire(path.join(runtimeNodeModules, '_resolve.cjs'))
const { Presentation, PresentationFile } = await import(pathToFileURL(requireRuntime.resolve('@oai/artifact-tool')).href)
const sharp = requireRuntime('sharp')
const JSZip = requireRuntime('jszip')
const toolsDir = path.join(skillDir, 'container_tools')
const { defineLayoutSlot, fillLayoutSlot, addSlideNumber } = await import(pathToFileURL(path.join(toolsDir, 'native_layout_slots.mjs')).href)
const { finalizePresentation, makeSpeakerNotesParagraphs } = await import(pathToFileURL(path.join(toolsDir, 'artifact_tool_utils.mjs')).href)

const exam = JSON.parse(await fs.readFile(path.join(root, 'data', 'results', 'phase6-experiments.json'), 'utf8'))
const output = process.argv[2] ? path.resolve(process.argv[2]) : path.join(root,'项目成果合集','01_项目汇报','清序·告警压缩与智能治理平台.pptx')
const work = path.join(root, 'artifacts', 'briefing')
await fs.mkdir(work, { recursive: true })
await fs.mkdir(path.dirname(output), { recursive: true })

const W = 1280
const H = 720
const X = 68
const R = 1212
const width = R - X
const family = 'Microsoft YaHei'
const palette = {
  paper: '#F4F8F6', white: '#FFFFFF', ink: '#18362E', sub: '#486159', muted: '#506A61',
  green: '#1E6651', mint: '#E2F2E9', line: '#DCE7E2', mid: '#94B4A6',
  blue: '#42687A', ice: '#E9F3F7', red: '#95394C', rose: '#F8E9EC',
  amber: '#815921', oat: '#F7EEDC', dark: '#123D32',
}
const C = palette
const invisible = { style: 'solid', fill: 'none', width: 0 }
const pos = (left, top, width, height) => ({ left, top, width, height })
const font = (size, options = {}) => ({
  typeface: family, fontSize: `${size}pt`, color: C.ink, insets: 0,
  autoFit: 'none', alignment: 'left', verticalAlignment: 'middle', ...options,
})
const stroke = (fill = C.line, width = 1, style = 'solid') => ({ style, fill, width })

const titles = [
  "清序 ClearSignal\n让告警回归有序",
  "告警风暴中，哪些异常仍在持续？",
  "从原始上报到可追溯的压缩结果",
  "首报决定窗口，恢复结束本轮活动",
  "四个页面完成一次告警治理",
  "从总量定位到异常时段",
  "平稳时轮播，异常时优先提示",
  "同一时刻，三栏分别回答三个问题",
  "重复上报不重置活动时长",
  "从一根告警柱追溯到原始上报",
  "调整窗口后，用同一批数据复算",
  "从导入校验到结果导出",
  "标准赛题的六行输出逐条一致",
  "六个场景验证压缩效果和适用范围",
  "业务判断如何变成可验证的功能",
  "让重复上报更少，让活动异常可查"
]
const presentation = Presentation.create({ slideSize: { width: W, height: H } })
presentation.theme.defaultFont = family
presentation.theme.colorScheme = {
  name: 'ClearSignal',
  themeColors: {
    accent1: C.green, accent2: C.blue, accent3: C.red, accent4: C.amber,
    accent5: C.mid, accent6: C.mint, bg1: C.white, bg2: C.paper,
    tx1: C.ink, tx2: C.sub, lt1: C.white, lt2: C.paper, dk1: C.ink,
    dk2: C.dark, hlink: C.green, folHlink: C.blue,
  },
}

function shape(slide, name, geometry, x, y, w, h, fill = 'none', line = invisible, radius) {
  return slide.shapes.add({
    geometry, name, position: pos(x, y, w, h), fill, line, ...(radius ? { borderRadius: radius } : {}),
  })
}
function box(slide, name, x, y, w, h, fill = C.white, edge = C.line, radius = 0) {
  return shape(slide, name, radius ? 'roundRect' : 'rect', x, y, w, h, fill, edge ? stroke(edge) : invisible, radius)
}
function text(slide, name, value, x, y, w, h, size, options) {
  const item = shape(slide, name, 'textbox', x, y, w, h)
  item.text = value
  item.text.style = font(size, options)
  return item
}
function heading(slide, value, x, y, w, h, size = 20, color = C.ink) {
  return text(slide, 'Panel heading', value, x, y, w, h, size, { bold: true, color })
}
function label(slide, value, x, y, w, h, options = {}) {
  return text(slide, value, value, x, y, w, h, 12, { color: C.muted, ...options })
}
function line(slide, name, x1, y1, x2, y2, color = C.line, weight = 1, style = 'solid') {
  return shape(slide, name, 'line', x1, y1, x2 - x1, y2 - y1, 'none', stroke(color, weight, style))
}
function point(slide, name, x, y, radius, color, outline) {
  return shape(slide, name, 'ellipse', x - radius, y - radius, radius * 2, radius * 2,
    color, outline ? stroke(outline, 2) : invisible)
}
function connect(slide, from, to, color = C.mid) {
  return slide.shapes.connect(from, to, {
    kind: 'straight', fromSide: 'right', toSide: 'left',
    line: stroke(color, 2), tail: { type: 'triangle', width: 'sm', length: 'sm' },
  })
}

const master = presentation.masters.add('ClearSignal 正文')
const bodyLayout = presentation.layouts.add('正文标题与来源')
bodyLayout.setParentLayoutId(master.id)
const titleSlot = defineLayoutSlot(bodyLayout, {
  name: 'Title', type: 'title', index: 0, position: pos(X, 44, width, 66),
  style: font(36, { bold: true }),
})
const subtitleSlot = defineLayoutSlot(bodyLayout, {
  name: 'Subtitle', type: 'subtitle', index: 1, position: pos(X, 119, width, 34),
  style: font(16, { color: C.sub }),
})
const footerSlot = defineLayoutSlot(bodyLayout, {
  name: 'Source', type: 'body', index: 2, position: pos(103, 666, 1050, 25),
  style: font(10.5, { color: C.muted }),
})
addSlideNumber(master, { position: pos(1160, 666, 51, 25), style: font(10.5, { color: C.muted, alignment: 'right' }) })
const coverMaster = presentation.masters.add('ClearSignal 封面')
const coverLayout = presentation.layouts.add('项目封面')
coverLayout.setParentLayoutId(coverMaster.id)
const coverTitle = defineLayoutSlot(coverLayout, {
  name: 'Title', type: 'title', index: 0, position: pos(X, 227, 506, 157),
  style: font(42, { bold: true }),
})
const brandLogo = await sharp(path.join(root, 'public', 'clearsignal.svg')).resize(128, 128).png().toBuffer()
master.images.add({ blob: brandLogo, contentType: 'image/png', alt: '清序标志', position: pos(X, 666, 25, 25) })

function body(index, subtitle, footer) {
  const slide = presentation.slides.add({ layoutId: bodyLayout.id })
  slide.background.fill = C.paper
  for (const title of [titles[index - 1], subtitle]) {
    if (/[.。]$/.test(title.trim())) throw new Error(`Heading ends with a period on slide ${index}`)
  }
  fillLayoutSlot(slide, titleSlot, titles[index - 1])
  fillLayoutSlot(slide, subtitleSlot, subtitle)
  fillLayoutSlot(slide, footerSlot, footer)
  return slide
}

function notes(slide, cues, sources) {
  slide.speakerNotes.text = makeSpeakerNotesParagraphs({ cues, sources })
}
async function screenshot(slide, filename, alt, x, y, w, h, crop) {
  const file = path.join(root, '项目成果合集', '04_产品界面截图', filename)
  const image = sharp(file)
  const pipeline = crop ? image.extract(crop) : image
  const jpeg = await pipeline.jpeg({ quality: 96, chromaSubsampling: '4:4:4' }).toBuffer()
  box(slide, `${alt}边框`, x - 1, y - 1, w + 2, h + 2)
  return slide.images.add({ blob: jpeg, contentType: 'image/jpeg', position: pos(x, y, w, h), alt, fit: 'contain' })
}
async function animation(slide, filename, alt, x, y, w, h) {
  const file = path.join(root, '项目成果合集', '02_功能演示GIF', filename)
  const bytes = await fs.readFile(file)
  box(slide, `${alt}边框`, x - 1, y - 1, w + 2, h + 2)
  slide.images.add({ blob: bytes, contentType: 'image/gif', position: pos(x, y, w, h), alt, fit: 'contain' })
  return path.relative(root, file).replaceAll(path.sep, '/')
}

const standard = exam.scenarios.find(scenario => scenario.id === 'standard')
const storm = exam.scenarios.find(scenario => scenario.id === 'storm')
const pressure = exam.scenarios.find(scenario => scenario.id === 'pressure100k')
const moment = seconds => exam.drill.milestones.find(item => item.second === seconds)

const formatInt = value => new Intl.NumberFormat('en-US').format(value)
const pct = (value, decimals = 2) => `${(value * 100).toFixed(decimals)}%`

// 01 / 项目封面
{
  const slide = presentation.slides.add({ layoutId: coverLayout.id })
  slide.background.fill = C.paper
  box(slide, '封面浅绿展示区', 586, 0, 694, 720, C.mint, null)
  box(slide, '产品画面承托', 610, 145, 617, 431, C.white, null, 22)
  slide.images.add({ blob: brandLogo, contentType: 'image/png', alt: '清序标志', position: pos(X, 135, 66, 66) })
  fillLayoutSlot(slide, coverTitle, titles[0])
  text(slide, 'Subtitle', 'SCADA 告警压缩与治理工作台 V1.2', X, 410, 485, 43, 19, { color: C.sub })
  label(slide, '赛题验收与本地模拟演示', X, 575, 450, 28)
  await screenshot(slide, '01_运行总览.png', '运行总览实际画面', 625, 172, 585, 365,
    { left: 0, top: 0, width: 1440, height: 900 })
  label(slide, '运行总览  /  虚构模拟数据', 627, 540, 560, 24)
  notes(slide, ['从一条持续异常开始讲。减少重复上报之后，值班人员仍要判断眼下哪些异常值得先看。'],
    ['项目成果合集/04_产品界面截图/01_运行总览.png；常规运行，种子 20260425', 'docs/requirements.md；项目目标与数据范围'])
}

// 02 / 背景
{
  const stats = storm.results.default
  const slide = body(2, '同一异常可在短时间内反复上报，恢复信号也进入同一条事件流',
    '来源  清序告警风暴模拟，8 站，种子 20260425')
  text(slide, '原始事件规模', formatInt(stats.inputEvents), X, 185, 360, 89, 65, { bold: true, color: C.green })
  heading(slide, '条原始事件', X + 3, 274, 340, 38, 20)
  text(slide, '同批事件的组成', `${formatInt(stats.alarmEvents)} 条告警 · ${stats.recoveryEvents} 条恢复`, X + 3, 326, 420, 35, 16, { color: C.sub })
  line(slide, '场景规模与业务问题分隔', X, 395, 416, 395)
  text(slide, '值班人员关注的问题', '完成去重后，\n哪些异常仍要优先看？', X, 432, 410, 98, 25, { bold: true })
  await screenshot(slide, '03_告警风暴回放.png', '告警风暴原始信息流和压缩处理截图', 498, 193, 714, 421,
    { left: 247, top: 61, width: 1640, height: 967 })
  notes(slide, ['这里的 1,800 条是完整的模拟风暴样本，另有一组专门用来展示生命周期的短场景。先说明重复占据视野如何增加寻找当前异常的工作。'],
    ['data/results/phase6-experiments.json；scenarios[storm].results.default',
      '项目成果合集/04_产品界面截图/03_告警风暴回放.png；告警风暴实录'])
}

// 03 / 任务与架构
{
  const slide = body(3, '浏览器和实验复用同一套 TypeScript 压缩规则',
    '来源  项目需求与系统架构')
  const stages = [
    ['事件输入', '标准赛题、虚构模拟\n导入 CSV 或生成数据', C.ice],
    ['校验与去重', '五列校验、稳定排序\n按级别窗口合并并保留恢复决策', C.white],
    ['共享算法结果', '统计、回放与 CSV 导出\n原始事件和处理结果可追溯', C.mint],
  ]
  const links = stages.map(([name, detail, fill], index) => {
    const x = X + index * 393
    const frame = box(slide, name, x, 214, 358, 166, fill, C.line, 14)
    heading(slide, name, x + 24, 234, 311, 42, 22)
    text(slide, `${name}详情`, detail, x + 24, 286, 310, 64, 16, { color: C.sub })
    return frame
  })
  connect(slide, links[0], links[1])
  connect(slide, links[1], links[2])
  heading(slide, '可复现的本地场景', X, 443, width, 40, 19)
  line(slide, '场景角色分隔', X, 489, R, 489)
  for (const [i, [name, explanation]] of [
    ['标准赛题', '逐条核对预期输出'],
    ['常规运行', '默认加载，观察日常统计'],
    ['告警风暴', '回放密集上报与重点异常'],
  ].entries()) {
    const x = X + i * 393
    heading(slide, name, x, 510, 350, 32, 16)
    text(slide, `${name}用途`, explanation, x, 548, 350, 30, 14, { color: C.sub })
  }
  notes(slide, ['先指出标准赛题用于正确性验收，常规运行是默认模拟，风暴用于解释状态变化。导入、模拟、实验在同一套业务语义下解释。'],
    ['docs/requirements.md；场景与验收', 'docs/architecture.md；核心模块、Worker、数据流', 'src/core/'])
}

// 04 / 压缩窗口和恢复
{
  const slide = body(4, '同一测点、级别和告警内容构成同一身份。窗口从每组首报起算',
    '来源  《告警压缩与追溯算法》与三栏协同模拟事件')
  const levels = [['危急', 5, C.rose, C.red], ['严重', 10, C.oat, C.amber], ['一般', 20, C.ice, C.blue], ['提示', 60, C.mint, C.green]]
  levels.forEach(([name, seconds, fill, color], i) => {
    const x = X + i * 291
    box(slide, `${name}默认窗口`, x, 177, 271, 72, fill, null, 10)
    heading(slide, name, x + 18, 198, 100, 30, 16, color)
    text(slide, `${name}窗口秒数`, `${seconds} 秒`, x + 124, 192, 130, 42, 22,
      { bold: true, color, alignment: 'right' })
  })
  heading(slide, '甲站危急告警的首报窗口', X, 280, 700, 44, 20)
  label(slide, '相对回放时间  /  秒', X, 334, 670, 27)
  box(slide, '首组窗口 [10, 15)', 110, 402, 298, 73, C.mint, null, 7)
  box(slide, '第二组窗口 [15, 20)', 408, 402, 298, 73, C.ice, null, 7)
  line(slide, '时间轴', 110, 475, 706, 475, C.mid, 2)
  line(slide, '窗口边界', 408, 392, 408, 488, C.blue, 1.5, 'dashed')
  const ticks = [
    [10, '首报', C.green], [11, '合并', C.green], [14, '合并', C.green],
    [15, '新组', C.blue], [18, '合并', C.blue],
  ]
  for (const [second, action, color] of ticks) {
    const x = 110 + (second - 10) * 59.6
    point(slide, `${second} 秒事件`, x, 475, 5.5, color)
    label(slide, `${second}s`, x - 30, 484, 60, 26, { alignment: 'center', bold: true, color })
    label(slide, action, x - 30, 517, 60, 28, { alignment: 'center', color })
  }
  text(slide, '固定窗口语义', '左闭右开，合并更新次数和末次时间。', X, 571, 695, 32, 16, { color: C.sub })
  box(slide, '恢复处理说明区', 793, 284, 419, 337, C.white, C.line, 13)
  heading(slide, '恢复按唯一候选关联', 818, 304, 370, 47, 20)
  line(slide, '恢复匹配分隔线', 818, 363, 1187, 363)
  heading(slide, '唯一匹配', 818, 381, 350, 30, 16, C.green)
  text(slide, '匹配结果', '结束活动，关联历史组和恢复原文。', 818, 420, 370, 34, 14, { color: C.sub })
  heading(slide, '无匹配或有歧义', 818, 480, 370, 33, 16, C.red)
  text(slide, '未匹配结果', '保留恢复原文和原因，活动继续。', 818, 521, 370, 34, 14, { color: C.sub })
  notes(slide, ['用第 15 秒的边界说明第一个窗口不会滑动，新组仍可属于同一轮活动。恢复先按测点和级别定位，再采用原文或内置精确映射判定唯一候选。'],
    ['docs/algorithm.md；窗口、恢复与活动生命周期', 'src/web/replay-demo.ts；甲站事件 10、11、14、15、18 秒'])
}

const movieSlides = new Map()
const kit = path.join(root, '项目成果合集')
const clips = JSON.parse(await fs.readFile(path.join(kit, '演示素材清单.json'), 'utf8')).clips
const stories = [
 [
  5,
  1,
  "mp4",
  16,
  "运行总览先看规模，告警治理查记录，场景回放看过程，规则配置复核参数",
  "常规运行与完整演练",
  [
   [
    "先看来源",
    "切换赛题、模拟或导入场景，核对运行总览的统计口径。"
   ],
   [
    "再查异常",
    "治理页左侧查历史组，右侧看截至数据末尾仍活动的异常。"
   ],
   [
    "最后验证",
    "在回放中核对处理过程，调整窗口后再比较结果。"
   ]
  ]
 ],
 [
  6,
  18,
  "gif",
  0,
  "只看整批压缩率容易漏掉短时集中上报。选择趋势图上的一个时间片，再核对下方事件",
  "常规运行，种子 20260425",
  [
   [
    "200 条原始事件",
    "137 条告警、63 条恢复，默认窗口保留 96 个历史组。"
   ],
   [
    "按级别缩小范围",
    "点击级别条，趋势和原始事件流只看所选级别。"
   ],
   [
    "按时间核实细节",
    "蓝虚线为原始事件，绿实线为压缩结果。选中分桶查看源行。"
   ]
  ]
 ],
 [
  7,
  5,
  "gif",
  0,
  "Signal Pulse 根据最近 10 个模拟秒内的告警量切换状态，优先呈现仍需关注的异常",
  "完整演练，种子 20261212",
  [
   [
    "0–23 秒　平稳",
    "单行轮播知识、操作和业务提示，可暂停或手动切换。"
   ],
   [
    "31 秒活跃，46 秒风暴",
    "近 10 秒达到 5 条转活跃，达到 30 条聚合提示，避免刷屏。"
   ],
   [
    "87 秒　密度回落",
    "低于退出阈值持续 10 秒才降级。尚未恢复的危急提示仍有优先权。"
   ]
  ]
 ],
 [
  8,
  8,
  "mp4",
  7,
  "回放共享模拟时钟。暂停、倍速和跳转同步作用于事件、压缩决策和活动队列",
  "完整演练，观察第 39 秒起的密集上报",
  [
   [
    "左栏　收到什么",
    "逐条呈现原始告警与恢复信号，保留事件时间和测点。"
   ],
   [
    "中栏　如何处理",
    "说明首报保留、窗口内合并、跨窗开组及恢复匹配原因。"
   ],
   [
    "右栏　还要看什么",
    "只排列当前活动的异常。第 78 秒累计 33 个历史组，活动仅 6 轮。"
   ]
  ]
 ],
 [
  9,
  11,
  "mp4",
  4,
  "危急、严重、一般、提示依次排列。同级按本轮首报先后排序，持续时间从首报算起",
  "完整演练，甲站保护Ⅰ与乙站保护Ⅱ",
  [
   [
    "77 秒　甲站持续 53 秒",
    "甲站从第 24 秒到现在跨了 7 个历史组，仍是同一轮异常。"
   ],
   [
    "78 秒　乙站补位",
    "甲站收到唯一匹配的恢复，退出队列。历史记录继续保留。"
   ],
   [
    "95 秒　甲站重新触发",
    "新一轮从零计时。查看或确认告警不会触发恢复。"
   ]
  ]
 ],
 [
  10,
  12,
  "mp4",
  20,
  "Signal Timeline 从左累积有效告警片，跳过空闲和纯恢复时段。真实时间标在柱下",
  "完整演练，169 条告警分布在 41 个有效秒",
  [
   [
    "悬浮查看测点",
    "第 42 秒有 8 条告警，红色的 3 条危急已计入总数。"
   ],
   [
    "单击固定，展开源行",
    "按测点、级别和内容聚合。恢复后仍能回查当时的上报。"
   ],
   [
    "右拖回看，左拖向前",
    "浏览时三栏继续播放。返回最新恢复跟随，主动跳转才改时钟。"
   ]
  ]
 ],
 [
  11,
  15,
  "gif",
  0,
  "分级窗口可以单独修改。压缩结果随规则重算，原始输入保持一致",
  "常规运行。右侧示例另取标准赛题",
  [
   [
    "先选比较基线",
    "可对照默认值或上一次配置，避免把输入变化误认成规则影响。"
   ],
   [
    "再看边界样例",
    "赛题乙站一般告警首报在第 1 秒。第 10 秒合并，第 30 秒另开一组。"
   ],
   [
    "复核权衡",
    "赛题危急窗口由 5 秒改为 0 秒，保留行数从 6 增至 7。"
   ]
  ]
 ],
 [
  12,
  20,
  "mp4",
  11,
  "导入、重算、回查、导出均沿用同一份数据，便于核实每一行结果的来源",
  "标准赛题 CSV 导入，调整危急窗口后导出",
  [
   [
    "校验五列输入",
    "字段、级别或时间不合规时提示源行。预览无误再压缩。"
   ],
   [
    "没有现场数据也能复测",
    "生成器可设数量、场站、重复程度、恢复比例和随机种子。"
   ],
   [
    "从输出返回源行",
    "按级别或关键词筛选，展开历史组及生命周期，导出全部匹配行。"
   ]
  ]
 ]
]
for (const [page, sequence, format, second, subtitle, context, rows] of stories) {
  const clip = clips[sequence - 1]
  const name = clip.name
  const video = format === 'mp4'
  const slide = body(page, subtitle, `来源  ${context}    /    实录 ${name}    /    ${video ? '放映时单击播放' : '放映时循环播放'}`)
  const bounds = [X, 182, 800, 450]
  if (video) {
    const file = path.join(kit, '03_功能演示视频', clip.mp4)
    movieSlides.set(page, file)
    const poster = execFileSync('ffmpeg', ['-v','error','-ss',String(second),'-i',file,'-frames:v','1','-f','image2pipe','-vcodec','mjpeg','-q:v','2','-'], { maxBuffer: 4000000, windowsHide: true })
    slide.images.add({blob: poster, contentType:'image/jpeg', position:pos(...bounds), alt:name, fit:'contain'})
  } else await animation(slide, clip.gif, name, ...bounds)
  for (const [i, [headline, copy]] of rows.entries()) {
    const y = 184 + i * 152
    heading(slide, headline, 897, y, 315, 39, 17, i === 0 ? C.green : C.ink)
    text(slide, headline+'说明', copy, 897, y+47, 315, 88, 14, { color:C.sub, verticalAlignment:'top' })
    if (i < 2) line(slide, '观察点分隔', 897, y+137, R, y+137)
  }
  notes(slide, [video ? '单击画面播放，等待演示结束。' : '进入放映后观察循环演示。', ...rows.map(row => row.join('。'))],
    [context, name + '.' + format, 'docs/user-guide.md'])
}

// 13 / 原题逐行验收
{
  const slide = body(13, '分母决定指标含义。完整输入包括恢复，纯告警去重只计算实际告警',
    '来源  标准赛题原始样例  /  六列 CSV 逐行核对，表内省略相同日期')
  const source = (await fs.readFile(path.join(root,'data/standard-expected.csv'),'utf8')).trim().split(/\r?\n/).slice(1)
  const rows = [['测点','级别','内容','首报','末报','重复'],...source.map(row => row.split(',').map(v => v.replace('2026-04-25 ','')))]
  const table = slide.tables.add({rows:7,columns:6,left:X,top:215,width:746,height:330,
    columnWidths:[180,73,170,120,123,80],values:rows})
  table.styleOptions = {headerRow:false,bandedRows:false}
  table.borders.assign(stroke(C.line))
  rows.forEach((row, i) => {
    table.rows[i].height = 46
    row.forEach((_, j) => {
      const cell = table.getCell(i,j)
      cell.fill = i ? C.white : C.mint
      cell.text.style = font(12, {bold:!i,alignment:j < 3 ? 'left':'center'})
    })
  })
  heading(slide,'15 条事件中，12 条为告警，3 条为恢复', X, 162, 760, 43, 18)
  text(slide,'首报说明','首报单独保留。表中 6 次重复分别并入对应历史组。',X,564,740,46,16,{color:C.sub})
  for (const [i,[v,t,rule,fill]] of [
    ['60%','综合压缩率','（15 − 6）÷ 15 条原始事件',C.mint],
    ['50%','纯告警去重率','6 次重复 ÷ 12 条实际告警',C.ice]
  ].entries()) {
    const y=195+i*214
    box(slide,t,848,y,364,191,fill,null,14)
    heading(slide,t,871,y+16,305,37,17)
    text(slide,t+'数值',v,870,y+51,300,81,46,{bold:true,color:i?C.blue:C.green})
    text(slide,t+'分母',rule,871,y+136,306,36,15,{color:C.sub})
  }
  notes(slide, ['以甲站断路器为例，四条上报生成一组，重复三次。恢复行不直接作为输出告警，仍可从源记录追溯。'],['data/standard-expected.csv','data/results/phase6-experiments.json'])
}

// 14 / 原题、场景与窗口实验
{
  const base = standard.results.default
  const slide = body(14,
    `标准赛题 ${base.inputEvents} 条原始事件含 ${base.alarmEvents} 条告警和 ${base.recoveryEvents} 条恢复，逐条核对 ${exam.standardVerification.records} 条输出`,
    `来源  标准赛题与清序实验  /  随机模拟 20260425，演练 20261212  /  ${exam.environment.node.replace('v', 'Node.js ')}`)
  for (const [i, [value, name, definition, fill, color]] of [
    [pct(base.compressionRate, 0), '综合压缩率', `(${base.inputEvents} − ${base.outputAlarms}) ÷ ${base.inputEvents} 条原始事件`, C.mint, C.green],
    [pct(base.deduplicationRate, 0), '纯告警去重率', `${base.mergedAlarms} 条合并重复 ÷ ${base.alarmEvents} 条告警`, C.ice, C.blue],
  ].entries()) {
    const x = X + i * 352
    box(slide, name, x, 171, 335, 86, fill, null, 10)
    text(slide, `${name}结果`, value, x + 15, 185, 113, 60, 31, { bold: true, color })
    heading(slide, name, x + 137, 185, 187, 31, 16)
    text(slide, `${name}口径`, definition, x + 137, 221, 187, 25, 11, { color: C.sub })
  }
  text(slide, '处理耗时', `${pressure.timing.medianMs.toFixed(1)} ms`, 802, 172, 183, 60, 24, { bold: true, color: C.green })
  heading(slide, '10 万条算法实测中位数', 994, 177, 217, 30, 14)
  label(slide, `P95 ${pressure.timing.p95Ms.toFixed(1)} ms  /  ${exam.environment.repetitions} 次`, 994, 211, 217, 30)
  heading(slide, '各场景默认窗口结果', X, 281, 695, 40, 18)
  heading(slide, '标准赛题窗口对照', 816, 281, 396, 40, 18)
  const rows = [['场景', '原始', '告警', '恢复', '压缩后', '合并', '压缩率', '去重率']]
  for (const scenario of exam.scenarios) {
    const r = scenario.results.default
    rows.push([scenario.id === 'drill' ? '完整演练' : scenario.label, r.inputEvents, r.alarmEvents, r.recoveryEvents, r.outputAlarms, r.mergedAlarms, pct(r.compressionRate), pct(r.deduplicationRate)]
      .map(value => typeof value === 'number' ? formatInt(value) : value))
  }
  const table = slide.tables.add({
    rows: rows.length, columns: rows[0].length, left: X, top: 334,
    width: 714, height: 234, columnWidths: [101, 91, 88, 80, 86, 86, 91, 91], values: rows,
  })
  table.styleOptions = { headerRow: false, bandedRows: false }
  table.borders.assign(stroke(C.line))
  rows.forEach((row, rowIndex) => {
    table.rows[rowIndex].height = 32
    row.forEach((_, colIndex) => {
      const cell = table.getCell(rowIndex, colIndex)
      cell.fill = rowIndex === 0 ? C.mint : rowIndex === 1 ? '#ECF6F0' : C.white
      cell.text.style = font(rowIndex === 0 ? 11.5 : 12, {
        alignment: colIndex === 0 ? 'left' : 'right',
        bold: rowIndex < 2,
      })
    })
  })
  label(slide, '表内计数单位为条。常规、风暴及压力均为虚构模拟。', X, 580, 710, 25)
  label(slide, '耗时仅含 Node.js 压缩算法，范围详见实验文档。', X, 610, 710, 25)
  const configLabels = ['关闭', '短', '默认', '宽']
  const chartText = (size, color = C.sub) => ({ typeface: family, fontSize: `${size}pt`, color })
  slide.charts.add('bar', {
    position: pos(816, 326, 396, 240), categories: configLabels,
    series: [{
      name: '压缩后告警（条）', values: exam.configurations.map(rule => standard.results[rule.id].outputAlarms), fill: C.mid,
      points: [{ idx: 2, fill: C.green }],
    }],
    title: '压缩后告警（条）', titleTextStyle: chartText(13, C.ink),
    hasLegend: false, chartFill: C.paper, barOptions: { direction: 'column', grouping: 'clustered', gapWidth: 79 },
    xAxis: { textStyle: chartText(11.5), line: stroke(C.line) },
    yAxis: { min: 0, max: 15, majorUnit: 3, textStyle: chartText(11), majorGridlines: stroke(C.line) },
    dataLabels: {
      showValue: true, position: 'outEnd', showLegendKey: false, showCategoryName: false,
      showSeriesName: false, showPercent: false, showBubbleSize: false, textStyle: chartText(12, C.ink),
    },
  })
  label(slide, '四级窗口同步比较，3 条恢复始终可查。', 816, 580, 396, 25)
  notes(slide, ['逐条核验标准输出后，再解释 60% 与 50% 的两个分母。对照图更改四级窗口，输入完全相同。表内六个场景统计采用默认窗口。',
    '压力时间取本机 Node.js 的 compressAlarms，先预热 3 次再执行 15 次。统计包括排序、去重、恢复判定、追溯对象及统计，CSV、模拟生成、Worker 传输及浏览器渲染另计。'],
    ['data/results/phase6-experiments.json；scenarios、configurations、environment、standardVerification', 'docs/experiments.md；数据来源与方法'])
}

// 15 / 协同历程
{
  const slide = body(15, '人工提出业务目标与界面反馈，Codex 将其落成可回放、可测试的功能',
    '来源  《AI 协同开发记录》与 GitHub 私有仓库')
  heading(slide, '人工提出', X, 175, 377, 41, 20)
  heading(slide, 'AI 协助实现与验证', 490, 175, 722, 41, 20)
  line(slide, '协同表头分隔', X, 226, R, 226, C.mid)
  const decisions = [
    ['治理与回放共用关注队列', '复用活动索引和详情，两处队列按各自观察时点计算。'],
    ['恢复由事件和持续时间驱动', '建立分类型模拟恢复模型及固定种子生命周期演练。'],
    ['直接回看历史并追溯每根告警柱', '分开存储浏览位置与模拟时钟，按源行验证固定与拖动行为。'],
  ]
  for (const [i, [request, implementation]] of decisions.entries()) {
    const y = 232 + i * 68
    text(slide, `人工反馈 ${i + 1}`, request, X, y, 400, 62, 15, { bold: true })
    text(slide, `工程实现 ${i + 1}`, implementation, 490, y, 722, 62, 15, { color: C.sub })
    line(slide, `协同记录分隔 ${i + 1}`, X, y + 62, R, y + 62)
  }
  const evidence = [
    ['赛题算法', '15 条输入', '原题样例和核心测试'],
    ['四页工作台', '可重复操作', 'Build Web Apps 与浏览器验证'],
    ['活动状态与演示', '120 秒演练', 'Data Visualization 与回放测试'],
    ['团队交付', 'V1.2', '私有仓库与可复现实录'],
  ]
  for (const [i, [labelText, version, detail]] of evidence.entries()) {
    const x = X + i * 292
    box(slide, labelText, x, 482, 268, 122, i === 3 ? C.mint : C.white, C.line, 9)
    heading(slide, labelText, x + 14, 493, 242, 33, 16)
    label(slide, version, x + 14, 531, 239, 24, { bold: true, color: C.green })
    label(slide, detail, x + 14, 566, 242, 24, { color: C.sub })
  }
  notes(slide, ['人工提出优先关注应进入治理、恢复应随时间并由实际事件完成。Codex 完成共享索引、时间模型和浏览器验收。队友以私有仓库作为协作起点。'],
    ['docs/ai-development.md；阶段一到六', 'docs/team-workflow.md；分支及权限',
      'README.md；主页及证据导航'])
}

// 16 / 当前边界及后续验证
{
  const slide = body(16, '从减少重复上报延伸到识别当前仍需关注的异常',
    '依据  清序需求、实验记录与现场演示索引')
  box(slide, '适用边界', X, 184, 667, 424, C.mint, null, 17)
  heading(slide, '当前可验证', X + 32, 217, 585, 45, 24, C.dark)
  text(slide, '当前使用范围', '使用标准赛题与虚构模拟验证\n去重、恢复关联和当前活动排序。', X + 32, 289, 593, 100, 22, { bold: true })
  line(slide, '当前用途说明分隔', X + 32, 426, X + 631, 426, '#BCD9CC')
  text(slide, '关注辅助和现场职责', '工作台辅助监控与关注排序。\n实际调度、处置与复核由值班人员决定。', X + 32, 453, 595, 95, 17, { color: C.sub })
  heading(slide, '后续验证', 783, 213, 419, 52, 24)
  const future = [
    ['复核匹配规则', '用经授权的脱敏样本验证恢复词表和歧义处置。'],
    ['评估接入条件', '检查更长时间的历史回放及现有流程的对接。'],
  ]
  for (const [i, [name, detail]] of future.entries()) {
    const y = 303 + i * 128
    heading(slide, name, 783, y, 425, 34, 17)
    text(slide, `${name}范围`, detail, 783, y + 38, 422, 62, 15, { color: C.sub, verticalAlignment: 'top' })
    if (i === 0) line(slide, '后续验证分隔线', 783, y + 105, R, y + 105)
  }
  notes(slide, ['用去重可追溯、关注有序两件事收尾。汇报指标都来自赛题或模拟，接入前仍要验证真实字段、恢复词表和现有现场流程。'],
    ['docs/requirements.md；项目边界', 'docs/testing.md；已知限制', 'deliverables/README.md；本地汇报与演示'])
}

// PowerPoint stores phase changes as native click-to-advance transitions.
const stem = path.basename(output, '.pptx')
const rawFile = path.join(work, `${stem}-raw.pptx`)
const candidate = path.join(work, `${stem}-candidate.pptx`)
await (await PresentationFile.exportPptx(presentation)).save(rawFile)
const archive = await JSZip.loadAsync(await fs.readFile(rawFile))
// Preserve the rendered still as the video poster. Use the two internal media
// relationships and click action emitted by PowerPoint AddMediaObject2.
for (const [page, file] of movieSlides) {
  const entry = `ppt/slides/slide${page}.xml`
  const rels = `ppt/slides/_rels/slide${page}.xml.rels`
  const xml = await archive.file(entry).async('string')
  const rel = await archive.file(rels).async('string')
  const relationships = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships'
  if (xml.split('<p:pic>').length !== 2) throw new Error('Expected one video poster on slide ' + page)
  const updated = xml.replace(/<p:pic>[\s\S]*?<\/p:pic>/, poster => poster
    .replace('<p:pic>', `<p:pic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="${relationships}">`)
    .replace(/<p:cNvPr [^>]*>/, tag => tag + '<a:hlinkClick action="ppaction://media"/>')
    .replace(/<p:nvPr\s*\/>/, '<p:nvPr><a:videoFile r:link="rIdVideo"/><p:extLst><p:ext uri="{DAA4B4D4-6D71-4841-9C94-3DE7FCFB9230}"><p14:media xmlns:p14="http://schemas.microsoft.com/office/powerpoint/2010/main" r:embed="rIdMedia"/></p:ext></p:extLst></p:nvPr>'))
  if (!updated.includes('rIdMedia')) throw new Error('Missing video anchor')
  const target = `media${page}.mp4`
  archive.file(entry, updated)
  archive.file(rels, rel.replace('</Relationships>', `<Relationship Id="rIdVideo" Type="${relationships}/video" Target="../media/${target}"/><Relationship Id="rIdMedia" Type="http://schemas.microsoft.com/office/2007/relationships/media" Target="../media/${target}"/></Relationships>`))
  archive.file('ppt/media/' + target, await fs.readFile(file), {compression:'STORE'})
}
const types = await archive.file('[Content_Types].xml').async('string')
archive.file('[Content_Types].xml',types.replace('</Types>', '<Default Extension="mp4" ContentType="video/mp4"/></Types>'))
for (const number of [2, 5, 8, 13]) {
  const entry = `ppt/slides/slide${number}.xml`
  const xml = await archive.file(entry).async('string')
  const anchor = '</p:sld>'
  if (!xml.includes(anchor)) throw new Error(`Slide ${number} has no expected transition anchor`)
  archive.file(entry, xml.replace(anchor, `<p:transition spd="fast" advClick="1"><p:fade /></p:transition>${anchor}`))
}
await fs.writeFile(candidate, await archive.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' }))
await finalizePresentation({
  workspaceDir: root,
  candidatePath: candidate,
  finalPath: output,
  pythonExecutable: runtimePython,
  integrityValidatorPath: path.join(toolsDir, 'inspect_presentation_package_integrity.py'),
  layoutValidatorPath: path.join(toolsDir, 'inspect_presentation_layout_geometry.py'),
  explicitTotalSlideCount: titles.length,
  requiredVerbatimHeadings: titles.slice(1).map((wording, index) => ({ slide: index + 2, text: wording })),
  requiredNativeChartOwnerSlides: [14],
  materializeLiteralChartWorkbooks: true,
  chartSources: { 'ppt/slides/charts/chart1.xml': '清序场景实验 data/results/phase6-experiments.json。四种窗口配置使用相同的 15 条赛题事件。' },
  requiredNativeTableOwnerSlides: [13, 14],
  fontPolicy: { basis: 'design', families: [family] },
  layoutArgs: ['--expected-slide-size-emu', '12192000,6858000', '--validate-bullet-geometry', '--require-native-table-slide', '13', '--require-native-table-slide', '14'],
  verifyArtifactToolImport: true,
  receiptPath: path.join(work, `${stem}.validation.json`),
})
