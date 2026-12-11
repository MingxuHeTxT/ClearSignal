import assert from 'node:assert/strict'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright'
import { seekReplay } from './replay-actions.mjs'

const destination = new URL(process.env.CLEARSIGNAL_URL ?? 'http://localhost:5173/')
const root = resolve(process.env.CLEARSIGNAL_DEMO_CAPTURE_DIR ?? 'artifacts/capture/final')
const viewport = { width: 1440, height: 900 }
const alpha = '清序甲站保护Ⅰ'
const beta = '清序乙站保护Ⅱ'
const source = {
  regular: /常规运行 · 虚构模拟/,
  standard: /标准赛题 · 任务书原始样例/,
  storm: /告警风暴 · 虚构模拟/,
  demo: /三栏协同演示 · 虚构模拟 · 种子 20260425/,
}

function actions(page, directory, frames) {
  const button = name => page.getByRole('button', { name, exact: true })
  const pulse = page.getByRole('region', { name: 'Signal Pulse 告警呼吸带' })
  const active = page.getByRole('region', { name: '压缩后活动告警' })
  const order = () => active.locator('.activity-main strong').allTextContents()
  const clock = page.locator('.replay-toolbar .clock')
  const metric = label => page.locator('.metric').filter({ has: page.getByText(label, { exact: true }) }).locator('strong').innerText()

  async function frame(durationMs, note) {
    if (note) await page.waitForTimeout(320)
    const file = `${String(frames.length).padStart(3, '0')}.png`
    await page.screenshot({ path: resolve(directory, file) })
    const signal = await pulse.evaluateAll(nodes => nodes.map(node => {
      const incoming = node.querySelector('.pulse-message:not(.pulse-exiting)')
      return {
        mode: node.dataset.mode,
        priority: node.dataset.priority,
        message: incoming?.querySelector('strong')?.textContent,
        entering: incoming ? Number(getComputedStyle(incoming).opacity) : 1,
        exiting: Boolean(node.querySelector('.pulse-exiting')),
      }
    }))
    frames.push({ file, durationMs, note, clock: (await clock.allTextContents())[0], signal: signal[0] })
  }

  async function point(target, { horizontal = 0.5, vertical = 0.5 } = {}) {
    await target.scrollIntoViewIfNeeded()
    const { x, y, width, height } = await target.boundingBox()
    const position = { x: x + width * horizontal, y: y + height * vertical }
    await page.mouse.move(position.x, position.y)
    await page.evaluate(({ x, y }) => {
      const cursor = document.querySelector('[data-demo-cursor]') ?? document.createElement('div')
      cursor.dataset.demoCursor = ''
      cursor.setAttribute('aria-hidden', 'true')
      cursor.style.cssText = `position:fixed;left:${x + 2}px;top:${y + 2}px;width:17px;height:20px;pointer-events:none;z-index:2147483647;filter:drop-shadow(0 1px 1px #0005)`
      if (!cursor.isConnected) {
        cursor.innerHTML = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 17 20"><path d="M1.5 1.5v14l3.9-3.1 3.3 5.8 2.7-1.5-3.3-5.6H15z" fill="#183d33" stroke="#fff" stroke-width="1.4" stroke-linejoin="round"/></svg>'
        document.body.append(cursor)
      }
    }, position)
  }

  async function click(target) {
    await point(target)
    await target.click()
  }

  async function select(target, value) {
    await point(target)
    await target.selectOption(value)
  }

  async function nav(name) {
    await click(page.getByRole('navigation', { name: '主导航' }).getByRole('link', { name, exact: true }))
    await page.getByRole('heading', { name, exact: true, level: 1 }).waitFor()
  }

  async function choose(id) {
    await select(page.getByLabel('数据场景'), id)
    await page.locator('.page-head').getByText(source[id]).waitFor()
  }

  async function demo() {
    await nav('场景回放')
    await click(button('载入三栏演示'))
    await page.locator('.page-head').getByText(source.demo).waitFor()
  }

  async function seek(seconds) {
    await seekReplay(page, seconds)
    await clock.filter({ hasText: new RegExp(`10:0${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}$`) }).waitFor()
    const slider = page.getByRole('slider', { name: '回放时间轴' })
    const position = await slider.evaluate(input => Number(input.value) / Number(input.max))
    await point(slider, { horizontal: position })
  }

  async function play(speed) {
    await select(page.getByLabel('倍速'), String(speed))
    await click(button('播放'))
    await button('暂停').waitFor()
  }

  async function sample(count, step = 160) {
    for (let index = 0; index < count; index++) {
      await page.clock.runFor(step)
      await frame(step)
    }
  }

  return { active, button, choose, click, demo, frame, metric, nav, order, play, point, pulse, sample, seek, select }
}

const clips = {
  async showcase(page, ui) {
    await ui.frame(2600, '常规运行总览')
    await ui.choose('storm')
    assert.equal(await ui.metric('原始事件'), '1,800')
    await ui.frame(2300, '告警风暴总览')
    await ui.nav('告警治理')
    await ui.choose('standard')
    await ui.button('压缩结果 6').waitFor()
    await ui.frame(2400, '标准赛题治理')
    await ui.click(page.getByRole('button', { name: /查看追溯 .*保护/ }).first())
    const trace = page.getByRole('dialog', { name: '原始告警追溯' })
    await trace.getByText('保护信号复归', { exact: true }).waitFor()
    await ui.frame(1800, '原始告警追溯')
    await page.keyboard.press('Escape')
    await ui.nav('规则配置')
    await page.getByRole('heading', { name: '实际窗口示例' }).waitFor()
    await ui.frame(2200, '分级窗口与真实窗口示例')
    await ui.demo()
    await ui.seek(12.3)
    await ui.frame(1600, '三栏协同：两条危急进入活动队列')
    await ui.play(8)
    await ui.sample(23)
    await ui.click(ui.button('暂停'))
    assert.equal((await ui.order())[0], beta)
    await ui.frame(1900, '甲站恢复，乙站补位')
  },

  async 'alarm-storm'(page, ui) {
    await ui.demo()
    await ui.seek(26)
    const entered = Number(await ui.metric('已回放事件'))
    await ui.frame(1500, '进入密集片段前')
    await ui.play(4)
    await ui.sample(25)
    assert.equal(await ui.pulse.getAttribute('data-mode'), 'storm')
    assert(Number(await ui.metric('已回放事件')) > entered + 30)
    assert(Number(await ui.metric('已合并重复')) > 0)
    assert(Number(await ui.metric('当前活动告警')) > 30)
    await ui.click(ui.button('暂停'))
    await ui.frame(2200, '并排核对原始输入、窗口处理和活动队列')
  },

  async 'recovery-lifecycle'(page, ui) {
    await ui.demo()
    await ui.seek(38.8)
    assert.equal((await ui.order())[0], alpha)
    await ui.frame(1800, '恢复前，甲站位于活动队首')
    await ui.play(2)
    await ui.sample(9)
    assert.equal((await ui.order())[0], beta)
    await ui.click(ui.button('暂停'))
    await ui.active.getByRole('button', { name: alpha, exact: true }).waitFor()
    await ui.frame(2200, '40 秒甲站恢复并退出，乙站补位')
    await ui.seek(56.3)
    assert(!(await ui.order()).includes(alpha))
    await ui.frame(1050, '再次触发前，甲站已不在活动队列')
    await ui.play(2)
    await ui.sample(11)
    await ui.click(ui.button('暂停'))
    await ui.active.locator('.activity-row').filter({ hasText: alpha }).getByText(/首报 10:00:58/).waitFor()
    await ui.frame(2100, '新的活动生命周期从 58 秒开始')
  },

  async 'storm-transition'(page, ui, frames) {
    await ui.demo()
    await ui.seek(8)
    await ui.frame(1250, '开场平稳')
    await ui.play(8)
    await ui.sample(44)
    await ui.button('播放').waitFor()
    const modes = frames.map(frame => frame.signal?.mode).filter((mode, index, values) => index === 0 || mode !== values[index - 1])
    assert.deepEqual(modes, ['steady', 'active', 'storm', 'steady'])
    assert.equal(await ui.pulse.getAttribute('data-priority'), 'P0')
    assert.equal((await ui.order())[0], beta)
    await ui.frame(2100, '告警频率回落，危急仍活动')
  },

  async 'priority-queue'(page, ui) {
    await ui.demo()
    await ui.seek(9)
    await ui.frame(1250, '一般、提示按等级排序')
    await ui.seek(10.3)
    assert.equal((await ui.order())[0], alpha)
    await ui.frame(1500, '甲站危急抢占队首')
    await ui.play(2)
    await ui.sample(12)
    await ui.click(ui.button('暂停'))
    assert.deepEqual((await ui.order()).slice(0, 2), [alpha, beta])
    await ui.frame(1500, '乙站同级但首报较晚，甲站重复后仍在前')
    await ui.seek(38.8)
    assert.deepEqual((await ui.order()).slice(0, 2), [alpha, beta])
    await ui.frame(1250, '密集上报期间保留原有队首顺序')
    await ui.play(2)
    await ui.sample(9)
    await ui.click(ui.button('暂停'))
    assert.deepEqual((await ui.order()).slice(0, 1), [beta])
    assert(!(await ui.order()).includes(alpha))
    await ui.frame(1950, '恢复时乙站成为新的队首')
  },

  async 'alarm-duration'(page, ui) {
    await ui.demo()
    await ui.seek(13.8)
    const row = ui.active.locator('.activity-row').filter({ hasText: alpha })
    const elapsed = row.locator('.activity-duration')
    assert.equal(await elapsed.innerText(), '00:00:03')
    await ui.frame(1300, '甲站从 10 秒首报累计')
    await ui.play(2)
    await ui.sample(11)
    await ui.click(ui.button('暂停'))
    assert.equal(await elapsed.innerText(), '00:00:07')
    await row.getByText(/首报 10:00:10 · 末次 10:00:15/).waitFor()
    await ui.frame(1900, '跨越 5 秒窗口仍沿用 10 秒首报，暂停冻结')
    await page.clock.runFor(2000)
    assert.equal(await elapsed.innerText(), '00:00:07')
    await ui.click(ui.button('播放'))
    await ui.sample(7)
    await ui.click(ui.button('暂停'))
    assert.equal(await elapsed.innerText(), '00:00:09')
    await ui.frame(1550, '恢复播放后继续计时')
    await ui.seek(41.3)
    assert.equal(await row.count(), 0)
    await ui.frame(1050, '40 秒恢复后，旧生命周期结束')
    await ui.seek(59.2)
    assert.equal(await elapsed.innerText(), '00:00:01')
    await row.getByText(/首报 10:00:58/).waitFor()
    await ui.frame(1950, '58 秒再触发，从新首报重新计时')
  },

  async overview(page, ui) {
    assert.equal(await ui.metric('原始事件'), '200')
    assert.equal(await ui.metric('压缩后告警'), '104')
    await ui.frame(1750, '常规运行、趋势与当前告警')
    const level = page.locator('.severity-row').filter({ hasText: '危急' })
    await ui.click(level)
    assert.equal(await level.getAttribute('aria-pressed'), 'true')
    const rows = page.locator('.overview-feed tbody .level')
    const levels = await rows.allTextContents()
    assert(levels.length && levels.every(text => text === '危急'))
    await ui.frame(1600, '级别筛选同步趋势和信息流')
    const plot = page.locator('.chart-plot')
    await ui.point(plot, { horizontal: 0.7, vertical: 0.4 })
    await page.locator('.chart-tooltip').waitFor()
    await ui.frame(1200, '悬停查阅分桶原始和保留计数')
    const slice = page.getByLabel('查看时间片')
    await ui.point(slice)
    await slice.press('End')
    assert.match(await page.locator('.trend-control output').innerText(), /原始 \d+ · 保留 \d+/)
    await page.getByText('危急 · 所选时间片', { exact: true }).waitFor()
    await ui.frame(1600, '选择时间片并收窄场景信息流')
    await ui.click(ui.button('播放信息流'))
    await ui.sample(12)
    await ui.click(ui.button('暂停信息流'))
    await page.getByText(/压缩后 · 2026-05-18/).waitFor()
    await ui.frame(1100, '暂停动态压缩信息流')
  },

  async 'scenario-switch'(page, ui) {
    assert.equal(await ui.metric('原始事件'), '200')
    await ui.frame(1900, '常规运行：200 条虚构事件')
    await ui.choose('standard')
    assert.equal(await ui.metric('原始事件'), '15')
    assert.equal(await ui.metric('压缩后告警'), '6')
    assert.equal(await ui.metric('综合压缩率'), '60.0%')
    await ui.frame(2700, '标准赛题：15 条任务书样例，保留 6 条告警')
    await ui.choose('storm')
    assert.equal(await ui.metric('原始事件'), '1,800')
    assert.equal(await ui.metric('压缩后告警'), '468')
    await ui.frame(2800, '告警风暴：1,800 条虚构事件，保留 468 条告警')
  },

  async 'csv-import'(page, ui) {
    await ui.nav('告警治理')
    const importCsv = ui.button('导入 CSV')
    await ui.point(importCsv)
    await ui.frame(1250, '从告警治理选择本地文件')
    const [chooser] = await Promise.all([page.waitForEvent('filechooser'), ui.click(importCsv)])
    await chooser.setFiles(fileURLToPath(new URL('../data/standard-input.csv', import.meta.url)))
    await page.getByRole('heading', { name: 'CSV 导入预览' }).waitFor()
    await page.getByText('成功识别 15 条记录', { exact: false }).waitFor()
    await ui.frame(2500, '标准样例预览识别 15 条原始记录')
    await ui.click(ui.button('使用此数据并压缩'))
    await page.locator('.page-head').getByText(/standard-input.csv · 本地导入 CSV/).waitFor()
    await ui.button('压缩结果 6').waitFor()
    assert.equal(await page.locator('tbody tr').count(), 6)
    await ui.frame(2300, '应用导入并得到 6 条压缩后告警')
    await ui.click(ui.button('原始记录 15'))
    assert.equal(await page.locator('tbody tr').count(), 10)
    await ui.frame(1700, '原始记录仍可按行核对')
  },

  async 'rule-config'(page, ui) {
    await ui.choose('standard')
    await ui.nav('规则配置')
    await page.getByText('默认 5 秒 · 当前 5 秒', { exact: true }).waitFor()
    const comparison = page.getByRole('row', { name: /压缩后告警/ }).getByRole('cell')
    assert.deepEqual(await comparison.allTextContents(), ['6', '6', '—'])
    await ui.frame(1550, '同一标准赛题的默认窗口结果为 6 条')
    const window = page.getByLabel('危急压缩窗口')
    await ui.point(window)
    await window.fill('0')
    await ui.frame(1200, '将危急压缩窗口从 5 秒改为 0 秒')
    await ui.click(ui.button('应用并重新压缩'))
    await page.getByText('默认 5 秒 · 当前 0 秒', { exact: true }).waitFor()
    assert.deepEqual(await comparison.allTextContents(), ['6', '7', '+1 条'])
    await ui.frame(2300, '危急不合并，压缩后告警从 6 条变为 7 条')
    await ui.click(ui.button('恢复默认'))
    await page.getByText('默认 5 秒 · 当前 5 秒', { exact: true }).waitFor()
    await ui.select(page.getByLabel('比较基线'), 'previous')
    assert.deepEqual(await comparison.allTextContents(), ['7', '6', '-1 条'])
    await ui.frame(1800, '恢复默认窗口，压缩后告警重新变为 6 条')
    await ui.select(page.getByLabel('窗口示例级别'), '一般')
    await page.getByText('窗口内合并 10:00:10', { exact: true }).waitFor()
    await page.getByText('跨窗新组 10:00:30', { exact: true }).waitFor()
    await ui.frame(2400, '一般告警在真实时间轴上标记窗口内合并和跨窗新组')
  },

  async 'data-generator'(page, ui) {
    await ui.nav('告警治理')
    await ui.frame(1200, '从告警治理打开模拟生成器')
    await ui.click(ui.button('生成模拟数据'))
    const generator = page.getByRole('dialog', { name: '生成模拟数据' })
    await ui.select(generator.getByLabel('场景模板'), 'storm')
    await ui.frame(1400, '选取告警风暴模板')
    for (const [label, value] of [['记录数量', '600'], ['场站数量', '6'], ['随机种子', '23'],
      ['连续上报概率', '0.77'], ['恢复概率', '0.22']]) {
      const field = generator.getByLabel(label)
      await ui.point(field)
      await field.fill(value)
      assert.equal(await field.inputValue(), value)
    }
    await ui.frame(2300, '设置 600 条记录、6 站、种子 23 和两项概率')
    await ui.click(ui.button('生成并压缩'))
    await page.locator('.page-head').getByText(/自定义模拟 · 虚构模拟 · 6 站 · 种子 23/).waitFor()
    await ui.button('原始记录 600').waitFor()
    const groups = await page.getByRole('button', { name: /压缩结果 \d+/ }).innerText()
    assert(Number(groups.match(/\d+/)[0]) < 600)
    await ui.click(page.getByText('模拟参数', { exact: true }))
    await page.getByText('记录 600 条 · 6 站 · 连续上报概率 0.77 · 恢复概率 0.22 · 种子 23', { exact: true }).waitFor()
    await ui.frame(2600, '生成后查阅真实参数与压缩规模')
    await ui.click(ui.button('原始记录 600'))
    assert.equal(await page.locator('tbody tr').count(), 10)
    await ui.frame(1700, '原始 600 条记录分页可查')
  },

  async 'alarm-trace'(page, ui) {
    await ui.demo()
    await ui.seek(35.2)
    await ui.frame(1350, '在观察时点定位甲站跨窗口活动告警')
    const trace = page.getByRole('dialog', { name: '活动告警生命周期' })
    await ui.click(ui.button(`查看生命周期 ${alpha}`))
    assert.match(await trace.innerText(), /本轮首报 2026-05-18 10:00:10[\s\S]*3 组/)
    await trace.getByText('已到固定窗口右边界，建立新组', { exact: true }).first().waitFor()
    await ui.frame(2800, '源行、首报、去重和 3 个关联窗口组')
    await page.keyboard.press('Escape')
    await ui.seek(41.1)
    await ui.frame(1250, '恢复后仍可查历史告警详情')
    await ui.click(ui.active.getByRole('button', { name: alpha, exact: true }))
    await trace.getByText(/观察时点 2026-05-18 10:00:41 · 恢复 2026-05-18 10:00:40/).waitFor()
    await ui.click(trace.getByRole('button', { name: '下一页' }))
    await trace.getByText('保护信号复归', { exact: true }).waitFor()
    await trace.getByText('唯一匹配活动告警，清除压缩状态', { exact: true }).waitFor()
    await ui.frame(2700, '原始恢复事件结束活动状态，完整保留判定原因')
  },

  async 'export-results'(page, ui) {
    await ui.choose('standard')
    await ui.nav('告警治理')
    await ui.button('压缩结果 6').waitFor()
    await ui.frame(1800, '标准赛题完整压缩结果')
    await ui.select(page.getByLabel('告警级别'), '危急')
    assert.equal(await page.locator('tbody tr').count(), 1)
    await page.locator('tbody').getByText('危急', { exact: true }).waitFor()
    await ui.frame(2200, '仅筛选危急告警')
    const [download] = await Promise.all([page.waitForEvent('download'), ui.click(ui.button('导出结果 CSV'))])
    assert.equal(download.suggestedFilename(), 'ClearSignal-标准赛题-压缩结果.csv')
    const path = resolve(root, 'export-results', download.suggestedFilename())
    await download.saveAs(path)
    const csv = await readFile(path, 'utf8')
    const expected = (await readFile(new URL('../data/standard-expected.csv', import.meta.url), 'utf8')).trim().split(/\r?\n/)
    assert.deepEqual(csv.replace(/^\uFEFF/, '').trim().split(/\r?\n/), [expected[0], ...expected.slice(1).filter(line => line.split(',')[1] === '危急')])
    await page.getByText('已发起 1 条结果的 CSV 下载。', { exact: true }).waitFor()
    await ui.frame(3200, '下载完成，CSV 内容与筛选后的真实结果一致')
  },

  async 'signal-pulse'(page, ui, frames) {
    await ui.choose('demo')
    const slice = page.getByLabel('查看时间片')
    await ui.point(slice)
    await slice.press('Home')
    await slice.press('ArrowRight')
    const incoming = ui.pulse.locator('.pulse-message:not(.pulse-exiting)')
    await incoming.getByText('处理动态', { exact: true }).waitFor()
    assert.equal(await ui.pulse.evaluate(node => node.getBoundingClientRect().height), 46)
    await ui.frame(1500, '早段只有普通处理动态')
    for (const label of ['压缩规则', '业务提示', 'SCADA 知识', '操作提示']) {
      await ui.click(ui.button('下一条提示'))
      for (let index = 0; index < 4; index++) await ui.frame(70)
      await incoming.getByText(label, { exact: true }).waitFor()
      await page.waitForTimeout(160)
      await ui.frame(1150, label)
    }
    await ui.click(ui.button('暂停普通提示'))
    await ui.button('继续普通提示').waitFor()
    await ui.frame(1500, '暂停普通提示')
    await ui.point(slice)
    for (let step = 0; step < 5; step++) await slice.press('ArrowRight')
    for (let index = 0; index < 4; index++) await ui.frame(70)
    await incoming.getByText('危急关注', { exact: true }).waitFor()
    assert.equal(await ui.pulse.getAttribute('data-priority'), 'P0')
    assert(frames.filter(frame => frame.signal?.exiting && frame.signal.entering < 1).length >= 4)
    await ui.frame(2450, '危急活动告警抢占已暂停的普通提醒')
  },
}

const selected = process.argv.slice(2)
const browser = await chromium.launch({ channel: process.env.CLEARSIGNAL_BROWSER_CHANNEL ?? 'chrome' })
try {
  for (const name of selected.length ? selected : Object.keys(clips)) {
    assert(Object.hasOwn(clips, name), `可用片段：${Object.keys(clips).join('、')}`)
    const directory = resolve(root, name)
    await mkdir(directory, { recursive: true })
    const page = await browser.newPage({ viewport, deviceScaleFactor: 1, reducedMotion: 'no-preference', acceptDownloads: true })
    const failures = []
    page.setDefaultTimeout(7000)
    page.on('pageerror', error => failures.push(error.message))
    page.on('console', message => {
      if (['error', 'warning'].includes(message.type())) failures.push(message.text())
    })
    await page.route('**/*', async route => {
      const url = new URL(route.request().url())
      if (/^https?:$/.test(url.protocol) && url.origin !== destination.origin) {
        failures.push(`Unexpected request: ${url}`)
        await route.abort()
      } else {
        await route.continue()
      }
    })
    try {
      if (name !== 'signal-pulse') {
        const origin = Date.UTC(2026, 4, 18)
        await page.clock.install({ time: origin })
        await page.clock.pauseAt(origin + 1000)
      }
      await page.goto(destination.href)
      await page.getByRole('heading', { name: '运行总览', exact: true, level: 1 }).waitFor()
      assert.equal(await page.title(), '清序 · ClearSignal')
      assert.equal(await page.locator('vite-error-overlay').count(), 0)
      const frames = []
      await clips[name](page, actions(page, directory, frames), frames)
      assert.deepEqual(failures, [])
      const durationMs = frames.reduce((sum, frame) => sum + frame.durationMs, 0)
      await writeFile(resolve(directory, 'frames.json'), JSON.stringify({ name, ...viewport, durationMs, frames }, null, 2) + '\n')
      console.log(`${name} · ${frames.length} 帧 · ${(durationMs / 1000).toFixed(2)} 秒`)
    } finally {
      await page.close()
    }
  }
} finally {
  await browser.close()
}
