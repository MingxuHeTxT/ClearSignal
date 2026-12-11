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
  ?? path.join(os.homedir(), '.codex', 'plugins', 'cache', 'openai-primary-runtime', 'presentations', '26.1209.12334', 'skills', 'presentations')
const requireRuntime = createRequire(path.join(runtimeNodeModules, '_resolve.cjs'))
const { Presentation, PresentationFile } = await import(pathToFileURL(requireRuntime.resolve('@oai/artifact-tool')).href)
const sharp = requireRuntime('sharp')
const JSZip = requireRuntime('jszip')
const toolsDir = path.join(skillDir, 'container_tools')
const { defineLayoutSlot, fillLayoutSlot, addSlideNumber } = await import(pathToFileURL(path.join(toolsDir, 'native_layout_slots.mjs')).href)
const { finalizePresentation, makeSpeakerNotesParagraphs } = await import(pathToFileURL(path.join(toolsDir, 'artifact_tool_utils.mjs')).href)

const exam = JSON.parse(await fs.readFile(path.join(root, 'data', 'results', 'phase4-experiments.json'), 'utf8'))
const output = process.argv[2] ? path.resolve(process.argv[2]) : path.join(here, 'clearsignal-briefing.pptx')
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
  '清序 ClearSignal\n让告警回归有序',
  '告警风暴让重点异常难以辨认',
  '从赛题要求到本地工作台',
  '首报窗口与恢复匹配',
  '四个页面串起完整使用流程',
  '同一时点看清三种告警状态',
  '危急优先与活动生命周期',
  'Signal Pulse 随告警密度切换',
  '同批数据验证规则与压缩效果',
  '从人工构想到可复验的交付',
  '清序的适用边界与下一步',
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
  const file = path.join(root, 'assets', 'screenshots', 'phase-3', filename)
  const image = sharp(file)
  const pipeline = crop ? image.extract(crop) : image
  const jpeg = await pipeline.jpeg({ quality: 96, chromaSubsampling: '4:4:4' }).toBuffer()
  box(slide, `${alt}边框`, x - 1, y - 1, w + 2, h + 2)
  return slide.images.add({ blob: jpeg, contentType: 'image/jpeg', position: pos(x, y, w, h), alt, fit: 'contain' })
}
async function animation(slide, filename, alt, x, y, w, h) {
  const file = path.join(root, 'assets', 'demo', filename)
  const bytes = await fs.readFile(file)
  box(slide, `${alt}边框`, x - 1, y - 1, w + 2, h + 2)
  slide.images.add({ blob: bytes, contentType: 'image/gif', position: pos(x, y, w, h), alt, fit: 'contain' })
  return path.relative(root, file).replaceAll(path.sep, '/')
}

const standard = exam.scenarios.find(scenario => scenario.id === 'standard')
const storm = exam.scenarios.find(scenario => scenario.id === 'storm')
const pressure = exam.scenarios.find(scenario => scenario.id === 'pressure100k')
const moment = seconds => exam.lifecycle.milestones.find(item => item.second === seconds)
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
  text(slide, 'Subtitle', 'SCADA 告警压缩与治理工作台', X, 410, 485, 43, 19, { color: C.sub })
  label(slide, '赛题验收与本地模拟演示', X, 575, 450, 28)
  await screenshot(slide, 'overview.png', '运行总览实际画面', 625, 172, 585, 365,
    { left: 0, top: 0, width: 1440, height: 900 })
  label(slide, '运行总览  /  虚构模拟数据', 627, 540, 560, 24)
  notes(slide, ['从一条持续异常开始讲。减少重复上报之后，值班人员仍要判断眼下哪些异常值得先看。'],
    ['assets/screenshots/phase-3/overview.png；常规运行，种子 20260425', 'docs/requirements.md；项目目标与数据范围'])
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
  await screenshot(slide, 'storm-replay.png', '告警风暴原始信息流和压缩处理截图', 498, 193, 714, 421,
    { left: 247, top: 61, width: 1640, height: 967 })
  notes(slide, ['这里的 1,800 条是完整的模拟风暴样本，另有一组专门用来展示生命周期的短场景。先说明重复占据视野如何增加寻找当前异常的工作。'],
    ['data/results/phase4-experiments.json；scenarios[storm].results.default',
      'assets/screenshots/phase-3/storm-replay.png；告警风暴实录'])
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

// 05 / 四页与操作
{
  const slide = body(5, '从选场景或导入 CSV，到观察、调参、回查和导出',
    '来源  清序实际界面，常规运行与三栏协同虚构模拟')
  const pages = [
    ['运行总览', '看压缩率、趋势和时段分布。', 'overview.png', { left: 218, top: 82, width: 1196, height: 725 }],
    ['告警治理', '筛选、追溯，导出当前结果。', 'governance.png', { left: 218, top: 82, width: 1196, height: 725 }],
    ['场景回放', '控时间和倍速，观察三栏联动。', 'demo-storm-1440.png', { left: 218, top: 82, width: 1196, height: 725 }],
    ['规则配置', '调分级窗口，对照同批数据。', 'rules.png', { left: 218, top: 82, width: 1196, height: 725 }],
  ]
  for (const [i, [name, detail, file, crop]] of pages.entries()) {
    const x = X + (i % 2) * 583
    const y = 184 + Math.floor(i / 2) * 190
    await screenshot(slide, file, `${name}实际界面`, x, y, 259, 157, crop)
    heading(slide, name, x + 281, y + 27, 279, 39, 19)
    text(slide, `${name}动作`, detail, x + 281, y + 78, 278, 39, 14, { color: C.sub })
  }
  const steps = ['选场景或导入', '校验与压缩', '统计与回放', '调参和追溯', '导出 CSV']
  const nodes = steps.map((step, index) => {
    const x = X + index * 233
    const node = box(slide, step, x, 586, 211, 50, index === 4 ? C.mint : C.white, C.line, 8)
    text(slide, step, step, x + 4, 590, 203, 42, 13, { alignment: 'center', bold: true })
    return node
  })
  nodes.slice(1).forEach((node, i) => connect(slide, nodes[i], node))
  notes(slide, ['现场时可从总览切换种子固定的常规运行，也可以先在告警治理导入赛题 CSV。规则配置保留基线和当前窗口，对照后再从治理页导出。'],
    ['docs/user-guide.md；四页导航和操作步骤', 'assets/screenshots/phase-3/；overview、governance、demo-storm-1440、rules'])
}

// 06 / 三栏在同一观察时点
{
  const sample = moment(35)
  const slide = body(6, '三栏与 Signal Pulse 共用观察时钟。这里停在回放第 35 秒',
    '来源  三栏协同实际回放，虚构模拟，种子 20260425')
  const roles = [
    [formatInt(sample.raw), '原始事件', '完整输入，包括恢复信号', C.ice, C.blue],
    [formatInt(sample.historical), '累计压缩后告警', '可查窗口判断、合并和恢复处理', C.white, C.ink],
    [formatInt(sample.active), '当前活动告警', '仍未恢复，按关注优先级排队', C.mint, C.green],
  ]
  for (const [i, [number, name, detail, fill, accent]] of roles.entries()) {
    const x = X + i * 390
    box(slide, `${name}说明`, x, 176, 364, 121, fill, C.line, 10)
    text(slide, `${name}数量`, number, x + 16, 191, 86, 53, 34, { color: accent, bold: true })
    heading(slide, name, x + 107, 202, 235, 35, 17)
    text(slide, `${name}定义`, detail, x + 18, 251, 329, 34, 13, { color: C.sub })
  }
  await screenshot(slide, 'demo-storm-1920.png', '回放第 35 秒三栏真实截图', X, 318, width, 326,
    { left: 248, top: 495, width: 1628, height: 464 })
  notes(slide, ['向观众指左、中、右三栏。54 条原始事件含 1 条恢复，压缩后累计 48 条告警，其中活动状态为 45 条。恢复可能改变右栏计数，两个历史数字各自保留其语义。',
    '现场路径为场景回放，载入三栏演示，观察 10:00:35。动态备用见 alarm-storm.gif。'],
    ['data/results/phase4-experiments.json；lifecycle.milestones[35 秒]', 'assets/screenshots/phase-3/demo-storm-1920.png；回放 10:00:35',
     'assets/demo/alarm-storm.gif'])
}

// 07 / 活动生命周期
{
  const before = moment(35)
  const recovered = moment(40)
  const restarted = moment(58)
  const first = before.leaders[0]
  const second = before.leaders[1]
  const slide = body(7, '先按告警级别，再按本轮首报时间。持续时间等于观察时点减本轮首报',
    '来源  三栏协同生命周期实验，虚构模拟，种子 20260425')
  const panels = [
    { second: before.second, title: '跨窗仍是同一轮', summary: '甲站跨窗，首报仍是第 10 秒。', rows: [
      ['甲站', `首报 ${first.firstOffset}s  /  已持续 ${first.durationSec}s`], ['乙站', `首报 ${second.firstOffset}s  /  已持续 ${second.durationSec}s`],
    ] },
    { second: recovered.second, title: '恢复退出，乙站补位', summary: '甲站退出，源事件与历史组可回查。', rows: [
      ['乙站', `首报 ${recovered.leaders[0].firstOffset}s  /  已持续 ${recovered.leaders[0].durationSec}s`], ['甲站', '已恢复，退出本轮'],
    ] },
    { second: restarted.second, title: '甲站再触发', summary: '乙站同级且首报更早，仍在首位。', rows: [
      ['乙站', `首报 ${restarted.leaders[0].firstOffset}s  /  已持续 ${restarted.leaders[0].durationSec}s`],
      ['甲站', `新首报 ${restarted.leaders[1].firstOffset}s  /  已持续 ${restarted.leaders[1].durationSec}s`],
    ] },
  ]
  line(slide, '生命周期顺序线', 248, 224, 1028, 224, C.mid, 2)
  for (const [i, panel] of panels.entries()) {
    const x = X + i * 390
    label(slide, `第 ${panel.second} 秒`, x + 90, 175, 180, 33, { alignment: 'center', color: C.green, bold: true })
    point(slide, `第 ${panel.second} 秒`, x + 180, 224, 8, C.green, C.paper)
    box(slide, panel.title, x, 257, 364, 300, C.white, C.line, 13)
    heading(slide, panel.title, x + 17, 277, 330, 39, 19)
    for (const [j, [station, detail]] of panel.rows.entries()) {
      const y = 343 + 61 * j
      const fill = j === 0 ? C.mint : i === 1 ? C.rose : C.paper
      box(slide, `${station}队列状态`, x + 16, y, 332, 49, fill, null, 7)
      text(slide, `${station}危急告警`, station, x + 27, y + 5, 71, 39, 15, { bold: true })
      text(slide, `${station}的时间`, detail, x + 110, y + 5, 229, 39, 12, { color: C.sub })
    }
    text(slide, `${panel.title}说明`, panel.summary, x + 17, 484, 329, 47, 13, { color: C.sub })
  }
  text(slide, '业务范围', '队列辅助安排关注顺序。实际调度和故障处置由值班人员决定。', X, 594, width, 34, 16, { color: C.sub })
  notes(slide, ['35 秒时举甲站例子。10 秒首报持续 25 秒，跨窗口产生历史组但不改变本轮首报。同级乙站在 12 秒首报。',
    '40 秒匹配甲站恢复后，乙站自然补到首位。58 秒甲站以新生命周期入队，持续时间从 0 开始，历史数据可继续核对。'],
    ['data/results/phase4-experiments.json；lifecycle.milestones、lifecycle.checks', 'assets/demo/recovery-lifecycle.gif；assets/demo/priority-queue.gif'])
}

// 08 / Signal Pulse
{
  const slide = body(8, '固定一行切换知识、提示与告警摘要。告警密集或危急仍活动时优先呈现重点',
    '来源  三栏协同模拟回放与 Signal Pulse 状态判定')
  const demo = await animation(slide, 'storm-transition.gif', 'Signal Pulse 在真实回放中切换状态', X, 171, 748, 467.5)
  heading(slide, '回放中的状态顺序', 849, 179, 360, 42, 19)
  label(slide, '近 10 个模拟秒内的实际告警', 849, 223, 360, 29)
  const states = [
    [0, '平稳', '开始回放', C.mint, C.green],
    [exam.lifecycle.pulseTransitions[0].second, '活跃', '达到 5 条', C.ice, C.blue],
    [exam.lifecycle.pulseTransitions[1].second, '风暴', '达到 30 条', C.rose, C.red],
    [exam.lifecycle.pulseTransitions[2].second, '回落', '返回平稳，危急提示仍可保留', C.mint, C.green],
  ]
  for (const [i, [seconds, mode, detail, fill, color]] of states.entries()) {
    const y = 273 + 66 * i
    line(slide, `${mode}状态行分隔`, 849, y + 51, R, y + 51)
    label(slide, `${seconds}s`, 849, y, 52, 40, { alignment: 'left', bold: true, color })
    box(slide, `${mode}状态`, 905, y + 3, 61, 34, fill, null, 6)
    label(slide, mode, 905, y + 4, 61, 31, { alignment: 'center', bold: true, color })
    label(slide, detail, 979, y + 1, 231, 38, { color: C.sub })
  }
  text(slide, '风暴退出机制', '低于退出阈值持续 10 个模拟秒后回落。', 849, 570, 361, 50, 13,
    { color: C.sub, verticalAlignment: 'top' })
  notes(slide, ['优先现场演示回放状态变化，可在放映视图播放嵌入 GIF。若演示设备不播放嵌入动图，可用本地素材进行备用。回落后注意危急提示仍有可能继续出现。',
    '风暴退出阈值低于 22 条、活跃退出阈值低于 3 条，均需持续 10 个模拟秒。恢复信号不参与风暴计数。系统减少动态效果模式保留文字和状态。'],
    ['data/results/phase4-experiments.json；lifecycle.pulseTransitions', 'docs/algorithm.md；呼吸带状态', demo])
}

// 09 / 原题、场景与窗口实验
{
  const base = standard.results.default
  const slide = body(9,
    `标准赛题 ${base.inputEvents} 条原始事件含 ${base.alarmEvents} 条告警和 ${base.recoveryEvents} 条恢复，逐条核对 ${exam.standardVerification.records} 条输出`,
    `来源  标准赛题与清序实验  /  模拟种子 20260425  /  ${exam.environment.node.replace('v', 'Node.js ')}`)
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
  text(slide, '处理耗时', `${pressure.timing.medianMs.toFixed(1)} ms`, 809, 172, 193, 60, 33, { bold: true, color: C.green })
  heading(slide, '10 万条算法实测中位数', 994, 177, 217, 30, 14)
  label(slide, `P95 ${pressure.timing.p95Ms.toFixed(1)} ms  /  ${exam.environment.repetitions} 次`, 994, 211, 217, 30)
  heading(slide, '各场景默认窗口结果', X, 281, 695, 40, 18)
  heading(slide, '标准赛题窗口对照', 816, 281, 396, 40, 18)
  const rows = [['场景', '原始', '告警', '恢复', '压缩后', '合并', '压缩率', '去重率']]
  for (const scenario of exam.scenarios) {
    const r = scenario.results.default
    rows.push([scenario.label, r.inputEvents, r.alarmEvents, r.recoveryEvents, r.outputAlarms, r.mergedAlarms, pct(r.compressionRate), pct(r.deduplicationRate)]
      .map(value => typeof value === 'number' ? formatInt(value) : value))
  }
  const table = slide.tables.add({
    rows: rows.length, columns: rows[0].length, left: X, top: 334,
    width: 714, height: 234, columnWidths: [121, 82, 73, 65, 82, 79, 106, 106], values: rows,
  })
  table.styleOptions = { headerRow: false, bandedRows: false }
  table.borders.assign(stroke(C.line))
  rows.forEach((row, rowIndex) => {
    table.rows[rowIndex].height = 39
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
  notes(slide, ['逐条核验标准输出后，再解释 60% 与 50% 的两个分母。对照图更改四级窗口，输入完全相同。表内五个场景统计采用默认窗口。',
    '压力时间取本机 Node.js 的 compressAlarms，先预热 3 次再执行 15 次。统计包括排序、去重、恢复判定、追溯对象及统计，CSV、模拟生成、Worker 传输及浏览器渲染另计。'],
    ['data/results/phase4-experiments.json；scenarios、configurations、environment、standardVerification', 'docs/experiments.md；数据来源与方法'])
}

// 10 / 协同历程
{
  const slide = body(10, '人工提出业务目标与界面反馈，Codex 将其落成可回放、可测试的功能',
    '来源  《AI 协同开发记录》与本地 Git 历史')
  heading(slide, '人工提出', X, 175, 377, 41, 20)
  heading(slide, 'AI 协助实现与验证', 490, 175, 722, 41, 20)
  line(slide, '协同表头分隔', X, 226, R, 226, C.mid)
  const decisions = [
    ['保留压缩过程，补一个活动列表', '原始输入、处理过程与当前活动状态共用回放时钟。'],
    ['等级优先、同级看本轮首报和持续时间', '补齐恢复退出、自然补位、跨窗和重新触发的验证用例。'],
    ['让提示轻盈地在一行内出现', '实现 Signal Pulse，用 Playwright 验证状态转换和减少动态效果。'],
  ]
  for (const [i, [request, implementation]] of decisions.entries()) {
    const y = 232 + i * 68
    text(slide, `人工反馈 ${i + 1}`, request, X, y, 400, 62, 15, { bold: true })
    text(slide, `工程实现 ${i + 1}`, implementation, 490, y, 722, 62, 15, { color: C.sub })
    line(slide, `协同记录分隔 ${i + 1}`, X, y + 62, R, y + 62)
  }
  const evidence = [
    ['赛题算法', 'e012f86', '原题样例和核心测试'],
    ['四页工作台', 'da64d93', 'Build Web Apps 与浏览器验证'],
    ['活动状态与演示', 'e84537c', 'Data Visualization 与回放测试'],
    ['交付材料', '阶段四', 'GitHub 主页、真实动图、汇报'],
  ]
  for (const [i, [labelText, version, detail]] of evidence.entries()) {
    const x = X + i * 292
    box(slide, labelText, x, 482, 268, 122, i === 3 ? C.mint : C.white, C.line, 9)
    heading(slide, labelText, x + 14, 493, 242, 33, 16)
    label(slide, version, x + 14, 531, 239, 24, { bold: true, color: C.green })
    label(slide, detail, x + 14, 566, 242, 24, { color: C.sub })
  }
  notes(slide, ['重点讲人工如何发现当时的中栏展示更像处理日志，要求另列活动告警，并给出轻量单行提示的构想。Codex 把反馈变成共享时钟、生命周期和浏览器回归。GitHub 主页是仓库内准备好的产品文档。'],
    ['docs/ai-development.md；阶段一到四', '本地 Git e012f86、da64d93、e84537c、108edea',
      'README.md；主页及证据导航'])
}

// 11 / 当前边界及后续验证
{
  const slide = body(11, '从减少重复上报延伸到识别当前仍需关注的异常',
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
for (const number of [2, 6, 8]) {
  const entry = `ppt/slides/slide${number}.xml`
  const xml = await archive.file(entry).async('string')
  const anchor = '</p:sld>'
  if (!xml.includes(anchor)) throw new Error(`Slide ${number} has no expected transition anchor`)
  archive.file(entry, xml.replace(anchor, `<p:transition spd="fast" advClick="1"><p:fade /></p:transition>${anchor}`))
}
// Source and column labels stay outside the plotted ranges in the embedded workbook.
const embeddedPath = 'ppt/slides/charts/embeddings/package.xlsx'
const embedded = await JSZip.loadAsync(await archive.file(embeddedPath).async('nodebuffer'))
const stylesPath = 'xl/styles.xml'
const styles = await embedded.file(stylesPath).async('string')
embedded.file(stylesPath, styles
  .replace('<x:font />', `<x:font><x:sz val="11" /><x:name val="${family}" /></x:font>`)
  .replaceAll('<x:xf />', '<x:xf numFmtId="0" fontId="0" fillId="0" borderId="0" />'))
const sheetPath = 'xl/worksheets/sheet1.xml'
const sheet = await embedded.file(sheetPath).async('string')
const sourceNote = '来源：清序场景实验 data/results/phase4-experiments.json。标准赛题 15 条原始事件，四种配置均使用相同输入。'
embedded.file(sheetPath, sheet
  .replace('<x:sheetData>', '<x:cols><x:col min="1" max="2" width="22" customWidth="1" /></x:cols><x:sheetData>')
  .replace('<x:row r="1">', '<x:row r="1"><x:c r="A1" t="inlineStr"><x:is><x:t>窗口配置</x:t></x:is></x:c>')
  .replace('</x:sheetData>', `<x:row r="7"><x:c r="A7" t="inlineStr"><x:is><x:t>${sourceNote}</x:t></x:is></x:c></x:row></x:sheetData>`)
  .replaceAll('<x:c r=', '<x:c s="0" r='))
archive.file(embeddedPath, await embedded.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' }))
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
  requiredNativeChartOwnerSlides: [9],
  requiredNativeTableOwnerSlides: [9],
  fontPolicy: { basis: 'design', families: [family] },
  layoutArgs: ['--expected-slide-size-emu', '12192000,6858000', '--validate-bullet-geometry', '--require-native-table-slide', '9'],
  verifyArtifactToolImport: true,
  receiptPath: path.join(work, `${stem}.validation.json`),
})
