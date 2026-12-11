import assert from 'node:assert/strict'
import { mkdir, readFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { chromium } from 'playwright'

const base = process.env.CLEARSIGNAL_URL ?? 'http://localhost:5173/'
const captureDir = process.env.CLEARSIGNAL_CAPTURE_DIR
const browser = await chromium.launch({ channel: process.env.CLEARSIGNAL_BROWSER_CHANNEL ?? 'chrome' })
const failures = []
const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, acceptDownloads: true })
page.setDefaultTimeout(10000)
page.on('pageerror', error => failures.push(error.message))
page.on('console', message => { if (['error', 'warning'].includes(message.type())) failures.push(message.text()) })
page.on('request', request => {
  if (/^https?:/.test(request.url()) && new URL(request.url()).origin !== new URL(base).origin) failures.push(`Unexpected request: ${request.url()}`)
})

async function capture(name) {
  if (!captureDir) return
  await mkdir(captureDir, { recursive: true })
  await page.screenshot({ path: resolve(captureDir, `${name}.png`), animations: 'disabled' })
}

const nav = (name) => page.getByRole('navigation', { name: '主导航' }).getByRole('link', { name, exact: true }).click()
const heading = (name) => page.getByRole('heading', { name, exact: true, level: 1 }).waitFor()
const scenario = page.getByLabel('数据场景')
const choose = async (id, description) => {
  await scenario.selectOption(id)
  await page.getByText(description, { exact: false }).first().waitFor()
  await page.getByText('正在处理数据…', { exact: true }).waitFor({ state: 'hidden' })
}
const metric = (label) => page.locator('.metric').filter({ has: page.getByText(label, { exact: true }) }).locator('strong')
const file = (name, buffer) => ({ name, mimeType: 'text/csv', buffer })

async function holdWorker() {
  let release
  const pause = new Promise(resolve => { release = resolve })
  await page.route(/\/processing\.worker(?:\.ts|-[^/?]+\.js)(?:\?|$)/, async route => {
    await pause
    await route.continue()
  }, { times: 1 })
  return release
}

try {
  await page.goto(base)
  await heading('运行总览')
  assert.equal(await page.title(), '清序 · ClearSignal')
  assert.equal(await metric('原始事件').textContent(), '200')
  assert.equal(await metric('压缩后告警').textContent(), '104')
  await capture('overview')
  const level = page.locator('.severity-row').filter({ hasText: '危急' })
  await level.click()
  assert.equal(await level.getAttribute('aria-pressed'), 'true')
  assert((await page.locator('.overview-feed tbody .level').allTextContents()).every(text => text === '危急'))
  await page.getByLabel('查看时间片').press('End')
  await page.locator('.trend-control output').waitFor()
  await page.getByRole('button', { name: '播放信息流' }).click()
  await page.getByRole('button', { name: '暂停信息流' }).click()
  await page.getByText('压缩后 · 2026-05-18', { exact: false }).waitFor()
  console.log('✓ 默认总览、级别联动、键盘选择时间片')

  await choose('standard', '任务书原始样例')
  assert.equal(await metric('综合压缩率').textContent(), '60.0%')
  assert.equal(await metric('压缩后告警').textContent(), '6')
  await nav('告警治理')
  await heading('告警治理')
  await page.getByLabel('告警级别').selectOption('危急')
  await page.getByLabel('搜索测点或内容').fill('保护')
  assert.equal(await page.locator('tbody tr').count(), 1)
  await page.getByRole('button', { name: /查看追溯/ }).click()
  const trace = page.getByRole('dialog', { name: '原始告警追溯' })
  assert.match(await trace.innerText(), /保护信号复归[\s\S]*唯一匹配活动告警/)
  await capture('trace')
  await page.keyboard.press('Escape')
  await trace.waitFor({ state: 'hidden' })
  await page.getByLabel('告警级别').selectOption('')
  await page.getByLabel('搜索测点或内容').fill('')
  await page.getByText('共 6 条', { exact: true }).waitFor()
  const downloadEvent = page.waitForEvent('download')
  await page.getByRole('button', { name: '导出结果 CSV' }).click()
  const downloaded = await downloadEvent
  const csv = await readFile(await downloaded.path(), 'utf8')
  const expected = await readFile(new URL('../data/standard-expected.csv', import.meta.url), 'utf8')
  assert.equal(csv.replace(/^\uFEFF/, '').replaceAll('\r\n', '\n'), expected)
  console.log('✓ 标准赛题、筛选、追溯、CSV 下载逐行比对')

  const upload = page.getByLabel('CSV 文件')
  const resumeImport = await holdWorker()
  try {
    await upload.setInputFiles(file('invalid.csv', Buffer.from('测点名称,告警级别,告警内容,时间,类型\n测试,错误,测试,2026-04-25 10:00:00,告警')))
    assert.equal(await upload.isEnabled(), false)
    assert.equal(await page.getByRole('button', { name: '导入 CSV' }).isEnabled(), false)
  } finally { resumeImport() }
  await page.getByRole('alert').filter({ hasText: '导入校验失败' }).waitFor()
  await page.getByText('第 2 行', { exact: false }).waitFor()
  const input = await readFile(new URL('../data/standard-input.csv', import.meta.url))
  await upload.setInputFiles(file('standard-upload.csv', input))
  await page.getByText('成功识别 15 条记录', { exact: false }).waitFor()
  await page.getByRole('button', { name: '使用此数据并压缩' }).click()
  await page.getByText('本地导入 CSV', { exact: false }).waitFor()
  await page.getByRole('button', { name: '原始记录 15' }).click()
  await page.getByRole('button', { name: '下一页' }).click()
  assert.equal(await page.locator('tbody tr').count(), 5)
  console.log('✓ 非法 CSV 行号反馈、有效 CSV 预览和导入、原始记录分页')

  const columns = '测点名称,告警级别,告警内容,时间,类型\n'
  const unmatched = '复归验证点,一般,通信恢复,2026-04-25 10:00:01,恢复'
  await upload.setInputFiles(file('unmatched.csv', Buffer.from(columns + unmatched)))
  await page.getByRole('button', { name: '使用此数据并压缩' }).click()
  await page.getByRole('button', { name: '原始记录 1', exact: true }).click()
  await page.getByText('没有对应的活动告警', { exact: true }).waitFor({ timeout: 2500 })

  const ambiguous = [
    '复归验证点,一般,电压超过上限,2026-04-25 10:00:01,告警',
    '复归验证点,一般,电压恢复正常,2026-04-25 10:00:02,告警',
    '复归验证点,一般,电压恢复正常,2026-04-25 10:00:03,恢复',
  ]
  await upload.setInputFiles(file('ambiguous.csv', Buffer.from(columns + ambiguous.join('\n'))))
  await page.getByRole('button', { name: '使用此数据并压缩' }).click()
  await page.getByRole('button', { name: '原始记录 3', exact: true }).click()
  await page.getByText('命中多个候选，保留各组状态', { exact: true }).waitFor()
  await nav('场景回放')
  await page.getByRole('slider', { name: '回放时间轴' }).press('End')
  await page.getByText('命中多个候选，保留各组状态', { exact: true }).waitFor()
  console.log('✓ 无匹配和多候选恢复的原始记录及回放原因')

  await choose('standard', '任务书原始样例')
  await nav('规则配置')
  await page.getByLabel('危急压缩窗口').fill('0')
  await page.getByRole('button', { name: '应用并重新压缩' }).click()
  await page.getByText('默认 5 秒 · 当前 0 秒', { exact: true }).waitFor()
  const comparison = page.getByRole('row', { name: /压缩后告警/ })
  assert.deepEqual(await comparison.getByRole('cell').allTextContents(), ['6', '7', '+1 条'])
  await capture('rules')
  await page.getByRole('button', { name: '恢复默认' }).click()
  await page.getByText('默认 5 秒 · 当前 5 秒', { exact: true }).waitFor()
  console.log('✓ 四级窗口重算、同数据基线比较和恢复默认')

  await nav('运行总览')
  await choose('storm', '告警风暴 · 虚构模拟')
  assert.equal(await metric('原始事件').textContent(), '1,800')
  await nav('场景回放')
  const timeline = page.getByRole('slider', { name: '回放时间轴' })
  await page.getByRole('button', { name: '播放', exact: true }).click()
  await page.getByRole('button', { name: '暂停', exact: true }).click()
  assert(await page.getByRole('button', { name: '播放', exact: true }).isVisible())
  await page.getByLabel('倍速').selectOption('32')
  await timeline.press('End')
  assert.equal(await metric('已回放事件').textContent(), '1,800')
  assert.equal(await metric('已保留告警').textContent(), '468')
  assert.equal(await metric('已合并重复').textContent(), '1,230')
  await page.setViewportSize({ width: 1920, height: 1080 })
  await capture('storm-replay')
  await page.getByRole('button', { name: '重置' }).click()
  assert.equal(await metric('已回放事件').textContent(), '0')
  console.log('✓ 告警风暴、播放暂停、倍速、时间轴和重置')

  await nav('告警治理')
  await page.getByRole('button', { name: '生成模拟数据' }).click()
  const generator = page.getByRole('dialog', { name: '生成模拟数据' })
  await generator.getByLabel('场景模板').selectOption('pressure')
  await generator.getByLabel('记录数量').fill('100000')
  await generator.getByLabel('场站数量').fill('8')
  await generator.getByLabel('随机种子').fill('7')
  await generator.getByLabel('连续上报概率').fill('0.8')
  await generator.getByLabel('恢复概率').fill('0.25')
  const resumeGeneration = await holdWorker()
  try {
    await generator.getByRole('button', { name: '生成并压缩' }).click()
    assert.equal(await generator.getByRole('button', { name: '取消' }).isEnabled(), false)
    assert.equal(await generator.getByRole('button', { name: '关闭' }).isEnabled(), false)
    await page.keyboard.press('Escape')
    assert.equal(await generator.isVisible(), true)
  } finally { resumeGeneration() }
  await page.getByRole('button', { name: '原始记录 100,000' }).waitFor()
  assert.equal(await page.locator('tbody tr').count(), 10)
  await choose('csv', 'ambiguous.csv · 本地导入 CSV')
  await nav('运行总览')
  await choose('regular', '常规运行 · 虚构模拟')
  await page.setViewportSize({ width: 390, height: 844 })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await capture('overview-mobile')
  assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
  await nav('告警治理')
  assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
  assert.deepEqual(failures, [])
  console.log('✓ 五参数生成 100,000 条数据、表格限 10 行、恢复导入场景、390px 减少动态效果检查')
  console.log('✓ 页面标题、渲染、控制台与本地请求检查')
} finally {
  await browser.close()
}
