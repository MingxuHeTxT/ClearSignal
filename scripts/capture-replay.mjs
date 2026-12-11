import { mkdir, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { chromium } from 'playwright'
import { seekReplay } from './replay-actions.mjs'

const segments = {
  'alarm-storm': { start: 7, stop: 63, step: 1, frameMs: 135 },
  'signal-pulse': { start: 0, stop: 63, step: 1.5, frameMs: 175 },
  'recovery-lifecycle': { start: 35, stop: 63, step: 0.75, frameMs: 180 },
  'priority-queue': { start: 9, stop: 44, step: 0.8, frameMs: 170 },
}
const [name = 'alarm-storm', output = `artifacts/capture/${name}`] = process.argv.slice(2)
if (!Object.hasOwn(segments, name)) throw new Error(`可用片段：${Object.keys(segments).join('、')}`)
const { start, stop, step, frameMs } = segments[name]
const directory = resolve(output)
await mkdir(directory, { recursive: true })
const browser = await chromium.launch({ channel: process.env.CLEARSIGNAL_BROWSER_CHANNEL ?? 'chrome' })
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 })
  const destination = new URL(process.env.CLEARSIGNAL_URL ?? 'http://localhost:5173/')
  destination.hash = 'replay'
  await page.goto(destination.toString())
  await page.getByRole('button', { name: '载入三栏演示' }).click()
  await page.getByText('三栏协同演示 · 虚构模拟', { exact: false }).waitFor()
  const frames = []
  const pulse = page.getByRole('region', { name: 'Signal Pulse 告警呼吸带' })
  for (let time = start; time <= stop; time += step) {
    await seekReplay(page, time)
    const name = `${String(frames.length).padStart(3, '0')}.png`
    await page.screenshot({ path: resolve(directory, name), animations: 'disabled' })
    frames.push({ file: name, mode: await pulse.getAttribute('data-mode'), time })
  }
  await writeFile(resolve(directory, 'frames.json'), JSON.stringify({ name, width: 1440, height: 900, frameMs, frames }, null, 2))
  console.log(`${frames.length} 帧 · ${[...new Set(frames.map(frame => frame.mode))].join(' / ')} · ${directory}`)
} finally {
  await browser.close()
}
