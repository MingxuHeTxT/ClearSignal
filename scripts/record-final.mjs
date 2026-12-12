import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { mkdir, readFile, stat, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { chromium } from 'playwright'
import { seekReplay } from './replay-actions.mjs'

const base = new URL(process.env.CLEARSIGNAL_URL ?? 'http://localhost:5173/')
if (!['localhost', '127.0.0.1', '[::1]'].includes(base.hostname)) throw new Error('录制仅使用本地网站。')
const assets = resolve('项目成果合集')
const plan = JSON.parse(await readFile(new URL('./media-plan.json', import.meta.url)))
const gifs = resolve(assets, '02_功能演示GIF')
const videos = resolve(assets, '03_功能演示视频')
const raw = resolve('artifacts/final-recordings')
const viewport = { width: 1920, height: 1080 }
const standardInput = resolve('data/standard-input.csv')
const only = new Set(process.argv.slice(2))
const byteSize = async file => (await stat(file)).size
const ff = (binary, args, collect = false) => new Promise((done, reject) => {
  const command = spawn(binary, args, { stdio: ['ignore', collect ? 'pipe' : 'inherit', 'inherit'] })
  let output = ''
  command.stdout?.on('data', chunk => { output += chunk })
  command.on('error', reject).on('exit', code => code === 0 ? done(output) : reject(new Error(`${binary} exited ${code}`)))
})

function cursorLayer() {
  const cursor = document.createElement('div')
  cursor.setAttribute('aria-hidden', 'true')
  cursor.style.cssText = 'position:fixed;top:0;left:0;width:22px;height:26px;z-index:2147483647;pointer-events:none;filter:drop-shadow(0 1px 2px #17322870)'
  cursor.innerHTML = '<svg width="22" height="26" viewBox="0 0 22 26"><path d="M2 2v19l5.1-4.1 3.9 7.1 3.7-2.1-4-7h7.4z" fill="#173e32" stroke="#fff" stroke-width="1.5" stroke-linejoin="round"/></svg>'
  document.body.append(cursor)
  addEventListener('pointermove', event => {
    cursor.style.transform = `translate(${event.clientX}px,${event.clientY}px)`
  }, true)
  addEventListener('pointerdown', event => {
    const ring = document.createElement('div')
    ring.style.cssText = `position:fixed;left:${event.clientX - 13}px;top:${event.clientY - 13}px;width:26px;height:26px;border:2px solid #3e8b70;border-radius:50%;pointer-events:none;z-index:2147483646`
    document.body.append(ring)
    ring.animate([{ opacity: .8, transform: 'scale(.35)' }, { opacity: 0, transform: 'scale(1.5)' }],
      { duration: 360, easing: 'ease-out' }).finished.then(() => ring.remove())
  }, true)
}

function controls(page) {
  const button = name => page.getByRole('button', { name, exact: true })
  const hold = ms => page.waitForTimeout(ms)
  const nav = name => page.getByRole('navigation').getByRole('link', { name, exact: true })
  const center = async locator => {
    await locator.scrollIntoViewIfNeeded()
    const { x, y, width, height } = await locator.boundingBox()
    return { x: x + width / 2, y: y + height / 2 }
  }
  const glide = async ({ x, y }) => page.mouse.move(x, y, { steps: 24 })
  const zoom = async ({ x, y }, scale) => page.evaluate(({ x, y, scale }) => {
    const shell = document.querySelector('.app-shell')
    const rect = shell.getBoundingClientRect()
    if (scale !== 1) shell.style.transformOrigin = `${x - rect.left}px ${y - rect.top}px`
    shell.style.transition = 'transform 390ms cubic-bezier(.22,.68,.25,1)'
    shell.style.transform = `scale(${scale})`
  }, { x, y, scale })
  const operate = async (locator, action, closeUp = true) => {
    const target = await center(locator)
    await glide(target)
    await hold(140)
    if (closeUp) { await zoom(target, 1.36); await hold(420) }
    await action(await center(locator))
    if (closeUp) { await hold(650); await zoom(target, 1); await hold(410) }
  }
  const click = (locator, closeUp = true) => operate(locator, ({ x, y }) => page.mouse.click(x, y), closeUp)
  const fill = (locator, value) => operate(locator, async ({ x, y }) => {
    await page.mouse.click(x, y)
    await locator.fill(value)
  }, false)
  const setScenario = async (id, label) => {
    const select = page.getByLabel('数据场景')
    await operate(select, () => select.selectOption(id))
    await page.getByText(label, { exact: false }).first().waitFor()
  }
  const play = () => click(button('播放'), false)
  const pause = () => click(button('暂停'), false)
  const speed = value => page.getByLabel('倍速').selectOption(String(value))
  const pulse = page.getByRole('region', { name: 'Signal Pulse 告警呼吸带' })
  const queue = page.getByRole('region', { name: '压缩后活动告警' })
  const chart = page.getByRole('region', { name: 'Signal Timeline 告警动态脉冲轴' })
  const flow = page.getByRole('region', { name: 'Recovery Flow 告警恢复动态' })
  const drill = async () => {
    await click(button('载入完整演练'), false)
    await page.getByText('完整告警治理演练 · 预设虚构演练', { exact: false }).waitFor()
  }
  const seek = second => seekReplay(page, second)
  return { page, button, hold, nav, click, fill, setScenario, play, pause, speed, pulse, queue, chart, flow, drill, seek, glide, operate, zoom }
}

const records = [
  { id: 'showcase', route: 'overview', async run(c) {
    await c.click(c.nav('告警治理'))
    await c.page.getByRole('region', { name: '活动告警 · 优先关注' }).waitFor()
    await c.hold(1400)
    await c.click(c.nav('场景回放'), false)
    await c.drill()
    await c.speed(8)
    await c.play()
    await c.hold(15_600)
    assert.equal(await c.pulse.getAttribute('data-priority'), 'P0')
    await c.click(c.nav('规则配置'), false)
    await c.hold(1750)
  } },
  { id: 'overview', route: 'overview', async run(c) {
    await c.click(c.page.locator('.severity-row').filter({ hasText: '危急' }))
    await c.page.locator('.severity-row[aria-pressed="true"]').waitFor()
    await c.hold(2700)
  } },
  { id: 'scenario-switch', route: 'overview', async run(c) {
    await c.setScenario('storm', '告警风暴 · 虚构模拟')
    await c.hold(750)
    await c.setScenario('standard', '标准赛题 · 任务书原始样例')
    await c.hold(1000)
  } },
  { id: 'csv-import', route: 'governance', async run(c) {
    const invalid = c.page.waitForEvent('filechooser')
    await c.click(c.button('导入 CSV'), false)
    await (await invalid).setFiles({ name: '合成异常.csv', mimeType: 'text/csv',
      buffer: Buffer.from('测点名称,告警级别,告警内容,时间,类型\n验证点,未知,验证,2026-04-25 10:00:00,告警') })
    await c.page.getByText('第 2 行', { exact: false }).waitFor()
    await c.hold(1700)
    const chooser = c.page.waitForEvent('filechooser')
    await c.click(c.button('导入 CSV'), false)
    await (await chooser).setFiles(standardInput)
    await c.page.getByText('成功识别 15 条记录。').waitFor()
    await c.hold(850)
    await c.click(c.button('使用此数据并压缩'), false)
    await c.button('压缩结果 6').waitFor()
    await c.hold(1400)
  } },
  { id: 'governance-priority', route: 'governance', preset: 'drill', async run(c) {
    const panel = c.page.getByRole('region', { name: '活动告警 · 优先关注' })
    await c.click(panel.getByRole('button', { name: '查看生命周期 演练甲站保护Ⅰ' }), false)
    await c.page.getByRole('dialog', { name: '活动告警生命周期' }).waitFor()
    await c.hold(1300)
    await c.page.keyboard.press('Escape')
    await c.hold(1000)
  } },
  { id: 'alarm-storm', route: 'replay', preset: 'drill', second: 39, async run(c) {
    await c.speed(4)
    await c.play()
    await c.hold(7000)
    assert.equal(await c.pulse.getAttribute('data-mode'), 'storm')
    await c.pause()
  } },
  { id: 'priority-queue', route: 'replay', preset: 'drill', second: 72, async run(c) {
    await c.speed(2)
    await c.play()
    await c.queue.locator('.activity-row').first().getByText('演练乙站保护Ⅱ', { exact: true }).waitFor()
    await c.hold(5500)
    await c.pause()
    assert.equal(await c.queue.locator('.activity-main strong').first().textContent(), '演练己站保护Ⅲ')
  } },
  { id: 'recovery-lifecycle', route: 'replay', preset: 'drill', second: 75, async run(c) {
    await c.speed(4)
    await c.play()
    await c.flow.getByRole('button', { name: '追溯已恢复生命周期 演练甲站保护Ⅰ' }).waitFor()
    await c.hold(5400)
    await c.pause()
    assert.equal(await c.queue.locator('.activity-main strong').first().textContent(), '演练甲站保护Ⅰ')
  } },
  { id: 'signal-pulse', route: 'replay', preset: 'drill', async run(c) {
    await c.speed(2)
    await c.play()
    await c.pulse.getByText('业务提示', { exact: true }).waitFor()
    await c.hold(1150)
    await c.pause()
  } },
  { id: 'storm-transition', route: 'replay', preset: 'drill', async run(c) {
    await c.speed(8)
    await c.play()
    await c.hold(15_500)
    assert.equal(await c.pulse.getAttribute('data-mode'), 'steady')
    assert.equal(await c.pulse.getAttribute('data-priority'), 'P0')
  } },
  { id: 'signal-timeline', route: 'replay', preset: 'drill', async run(c) {
    const bar = index => c.chart.locator('.signal-bin[data-index="' + index + '"]')
    const preview = c.chart.getByRole('tooltip')
    const fixed = c.chart.getByRole('region', { name: '固定时间片详情' })
    assert.equal(await c.chart.locator('.signal-bin').count(), 0)
    await c.speed(8)
    await c.play()
    await c.hold(2150)
    await c.speed(4)
    await bar(24).waitFor()
    await bar(60).waitFor()
    await c.pause()
    await c.hold(550)
    await c.operate(bar(52), async ({ x, y }) => {
      await preview.waitFor()
      await c.hold(1550)
      await c.page.mouse.click(x, y)
      await fixed.waitFor()
      await c.hold(850)
    })
    await c.click(fixed.getByText('展开原始事件').first(), false)
    await c.hold(1000)
    const box = await c.chart.locator('.signal-plot-viewport').boundingBox()
    const y = box.y + 30
    await c.glide({ x: box.x + box.width * .12, y })
    await c.page.mouse.down()
    await c.page.mouse.move(box.x + box.width * .88, y, { steps: 60 })
    await c.page.mouse.up()
    assert.equal(await c.chart.getAttribute('data-mode'), 'history')
    assert.match(await fixed.innerText(), /11:00:52/)
    await c.hold(850)
    await c.click(bar(42), false)
    assert.match(await fixed.innerText(), /11:00:42/)
    await c.hold(1500)
    await c.speed(1)
    await c.play()
    await c.hold(1350)
    await c.zoom({ x: box.x + box.width * .92, y }, 1.18)
    await c.hold(480)
    await c.click(c.button('返回最新'), false)
    assert.equal(await c.chart.getAttribute('data-mode'), 'follow')
    await c.hold(1350)
    await c.zoom({ x: 0, y: 0 }, 1)
    await c.hold(1400)
  } },
  { id: 'recovery-flow', route: 'replay', preset: 'drill', second: 74, async run(c) {
    await c.speed(2)
    await c.play()
    const recovery = c.flow.getByRole('button', { name: '追溯已恢复生命周期 演练甲站保护Ⅰ' })
    await recovery.waitFor()
    await c.hold(1000)
    await c.click(recovery, false)
    await c.page.getByRole('dialog', { name: '活动告警生命周期' }).waitFor()
    await c.hold(1350)
    await c.page.keyboard.press('Escape')
  } },
  { id: 'rule-config', route: 'rules', async run(c) {
    await c.fill(c.page.getByLabel('危急压缩窗口'), '0')
    await c.click(c.button('应用并重新压缩'))
    await c.page.getByRole('status').filter({ hasText: '已按当前窗口重新计算' }).waitFor()
    await c.hold(1400)
  } },
  { id: 'data-generator', route: 'governance', async run(c) {
    await c.click(c.button('生成模拟数据'), false)
    const form = c.page.getByRole('dialog', { name: '生成模拟数据' })
    await c.fill(form.getByLabel('记录数量'), '240')
    await c.fill(form.getByLabel('随机种子'), '20261212')
    await c.click(c.button('生成并压缩'), false)
    await c.button('原始记录 240').waitFor()
    await c.hold(1500)
  } },
  { id: 'alarm-trace', route: 'governance', preset: 'standard', async run(c) {
    await c.click(c.page.getByRole('button', { name: /^查看追溯/ }).first(), false)
    const drawer = c.page.getByRole('dialog', { name: '原始告警追溯' })
    await drawer.waitFor()
    await c.click(c.button('完整生命周期'), false)
    await c.hold(1800)
    await c.page.keyboard.press('Escape')
  } },
  { id: 'export-results', route: 'governance', preset: 'standard', async run(c) {
    await c.page.getByLabel('告警级别').selectOption('危急')
    const download = c.page.waitForEvent('download')
    await c.click(c.button('导出结果 CSV'))
    assert.match((await download).suggestedFilename(), /压缩结果\.csv$/)
    await c.page.getByRole('status').filter({ hasText: '已发起' }).waitFor()
    await c.hold(1500)
  } },
  { id: 'duration', route: 'replay', preset: 'drill', second: 53, async run(c) {
    await c.speed(2)
    await c.play()
    await c.hold(3500)
    await c.pause()
    const clock = c.queue.locator('.activity-duration').first()
    const frozen = await clock.innerText()
    await c.hold(1650)
    assert.equal(await clock.innerText(), frozen)
    await c.play()
    await c.hold(2300)
    assert.notEqual(await clock.innerText(), frozen)
  } },
  { id: 'controls', route: 'replay', preset: 'drill', async run(c) {
    await c.speed(8)
    await c.play()
    await c.hold(4150)
    await c.pause()
    const slider = c.page.getByLabel('回放时间轴')
    const box = await slider.boundingBox()
    await c.glide({ x: box.x + box.width * .55, y: box.y + box.height / 2 })
    await c.page.mouse.down()
    await c.page.mouse.up()
    await c.hold(1450)
    await c.click(c.button('重置'), false)
    assert.equal(await c.chart.locator('.signal-bin').count(), 0)
    await c.hold(850)
  } },
  { id: 'windows', route: 'rules', preset: 'standard', async run(c) {
    const selector = c.page.getByLabel('窗口示例级别')
    for (const level of ['严重', '一般']) {
      await c.operate(selector, () => selector.selectOption(level), false)
      await c.hold(2100)
    }
    await c.page.getByText('跨窗新组 10:00:30', { exact: true }).waitFor()
  } },
  { id: 'trend', route: 'overview', async run(c) {
    const plot = await c.page.locator('.chart-plot').boundingBox()
    for (const ratio of [.31, .73]) {
      const x = plot.x + plot.width * ratio
      const y = plot.y + plot.height * .55
      await c.glide({ x, y })
      await c.hold(550)
      await c.page.mouse.click(x, y)
      await c.hold(1500)
    }
    await c.page.getByLabel('查看时间片').press('Home')
  } },
  { id: 'workflow', route: 'governance', async run(c) {
    const chooser = c.page.waitForEvent('filechooser')
    await c.click(c.button('导入 CSV'), false)
    await (await chooser).setFiles(standardInput)
    await c.hold(1400)
    await c.click(c.button('使用此数据并压缩'), false)
    await c.button('压缩结果 6').waitFor()
    await c.hold(1000)
    await c.click(c.nav('规则配置'), false)
    await c.fill(c.page.getByLabel('危急压缩窗口'), '0')
    await c.click(c.button('应用并重新压缩'), false)
    await c.page.getByText('默认 5 秒 · 当前 0 秒', { exact: true }).waitFor()
    await c.hold(1400)
    await c.click(c.nav('告警治理'), false)
    await c.button('压缩结果 7').waitFor()
    await c.click(c.page.getByRole('button', { name: /^查看追溯/ }).first(), false)
    await c.hold(1450)
    await c.page.keyboard.press('Escape')
    const download = c.page.waitForEvent('download')
    await c.click(c.button('导出结果 CSV'), false)
    assert.match((await download).suggestedFilename(), /压缩结果\.csv$/)
    await c.hold(1300)
  } },
]

await mkdir(gifs, { recursive: true })
await mkdir(videos, { recursive: true })
await mkdir(raw, { recursive: true })
const browser = await chromium.launch({ channel: process.env.CLEARSIGNAL_BROWSER_CHANNEL ?? 'chrome' })
const manifestFile = resolve(assets, '演示素材清单.json')
const manifest = new Map((await readFile(manifestFile, 'utf8')
  .then(contents => JSON.parse(contents).clips)
  .catch(error => { if (error.code === 'ENOENT') return []; throw error }))
  .map(clip => [clip.id, clip]))
try {
  for (const entry of plan) {
    const { id, name } = entry
    if (only.size ? !only.has(id) : manifest.has(id)) continue
    const { route, preset, second, run } = records.find(item => item.id === id)
    console.log('Recording', name)
    try {
      const context = await browser.newContext({ viewport, recordVideo: { dir: raw, size: viewport }, acceptDownloads: true })
      await context.route('**/*', route => new URL(route.request().url()).origin === base.origin ? route.continue() : route.abort())
      const page = await context.newPage()
      page.setDefaultTimeout(14000)
      const recording = page.video()
      try {
        await page.goto(new URL(`#${route}`, base).href)
        await page.getByRole('heading', { level: 1 }).waitFor()
        await page.evaluate(cursorLayer)
        const c = controls(page)
        if (preset) {
          const label = preset === 'drill' ? '完整告警治理演练 · 预设虚构演练' : '标准赛题 · 任务书原始样例'
          await page.getByLabel('数据场景').selectOption(preset)
          await page.getByText(label, { exact: false }).first().waitFor()
        }
        if (second !== undefined) await c.seek(second)
        await c.glide({ x: 250, y: 145 })
        await c.hold(1050)
        await run(c)
        await c.hold(1000)
      } finally {
        await context.close()
      }
      const input = await recording.path()
      const gif = resolve(gifs, name + ".gif")
      await ff('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', '-ss', '0.65', '-i', input,
        '-filter_complex', 'fps=8,scale=960:-2:flags=lanczos,split[a][b];[a]palettegen=max_colors=72:stats_mode=diff[p];[b][p]paletteuse=dither=none:diff_mode=rectangle',
        '-loop', '0', gif])
      const description = { ...entry, gif: name + ".gif", gifBytes: await byteSize(gif) }
      {
        const mp4 = resolve(videos, name + ".mp4")
        await ff('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', '-ss', '0.65', '-i', input, '-vf', 'scale=1920:1080:flags=lanczos',
          '-c:v', 'libx264', '-preset', 'veryfast', '-threads', '4', '-crf', '21', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', mp4])
        description.mp4 = name + ".mp4"
        description.mp4Bytes = await byteSize(mp4)
        description.probe = JSON.parse(await ff('ffprobe',
          ['-v', 'error', '-show_entries', 'stream=width,height,codec_name:format=duration', '-of', 'json', mp4], true))
      }
      manifest.set(id, description)
      const clips = plan.flatMap(({ id }) => manifest.has(id) ? [manifest.get(id)] : [])
      await writeFile(manifestFile, JSON.stringify({ version: '1.2.0', clips }, null, 2) + '\n')
      console.log('Ready', name, description.probe.format.duration)
    } catch (error) {
      console.error('Failed', id, error)
      process.exitCode = 1
    }
  }
} finally {
  await browser.close()
}
