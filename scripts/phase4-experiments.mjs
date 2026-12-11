import assert from 'node:assert/strict'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { availableParallelism, cpus, release, totalmem } from 'node:os'
import { dirname, resolve } from 'node:path'
import { performance } from 'node:perf_hooks'
import { compressAlarms, DEFAULT_WINDOWS } from '../src/core/compress.ts'
import { exportResultsCsv, parseAlarmCsv } from '../src/core/csv.ts'
import { generateScenario } from '../src/core/simulate.ts'
import { activityAt, buildActivity, lifecycleAt } from '../src/web/activity.ts'
import { bucketTrends, buildReplay, replayFrame } from '../src/web/presentation.ts'
import { buildPulse, pulseAt, stormRanges } from '../src/web/pulse.ts'
import { DEMO_SEED, generateReplayDemo } from '../src/web/replay-demo.ts'

const output = resolve(process.argv[2] ?? 'data/results/phase4-experiments.json')
const configurations = [
  { id: 'zero', label: '关闭合并', windows: { 危急: 0, 严重: 0, 一般: 0, 提示: 0 } },
  { id: 'short', label: '短窗口', windows: { 危急: 2, 严重: 5, 一般: 10, 提示: 30 } },
  { id: 'default', label: '默认窗口', windows: DEFAULT_WINDOWS },
  { id: 'wide', label: '宽窗口', windows: { 危急: 10, 严重: 20, 一般: 40, 提示: 120 } },
]
const standardInput = parseAlarmCsv(readFileSync(new URL('../data/standard-input.csv', import.meta.url)))
assert.equal(standardInput.ok, true)
const simulated = [
  { id: 'regular', label: '常规运行', run: generateScenario('regular') },
  { id: 'storm', label: '告警风暴', run: generateScenario('storm') },
  { id: 'pressure10k', label: '压力 1 万', run: generateScenario('pressure', { count: 10_000 }) },
  { id: 'pressure100k', label: '压力 10 万', run: generateScenario('pressure', { count: 100_000 }) },
]
const inputs = [
  { id: 'standard', label: '标准赛题', source: '任务书原始样例', parameters: null, events: standardInput.events },
  ...simulated.map(({ id, label, run }) => ({
    id, label, source: '虚构模拟', parameters: run.source.parameters, events: run.events,
  })),
]
const warmups = 3
const repetitions = 15
function measure(events) {
  for (let i = 0; i < warmups; i++) compressAlarms(events)
  const samplesMs = Array.from({ length: repetitions }, () => {
    const start = performance.now()
    compressAlarms(events)
    return performance.now() - start
  })
  const sorted = samplesMs.toSorted((a, b) => a - b)
  return { samplesMs, minMs: sorted[0], medianMs: sorted[Math.floor(repetitions / 2)],
    p95Ms: sorted[Math.ceil(repetitions * .95) - 1] }
}

const scenarios = inputs.map(({ events, ...info }) => {
  const results = Object.fromEntries(configurations.map(({ id, windows }) => [id, compressAlarms(events, { windows }).stats]))
  for (const result of Object.values(results)) {
    assert.equal(result.inputEvents, result.alarmEvents + result.recoveryEvents)
    assert.equal(result.alarmEvents, result.outputAlarms + result.mergedAlarms)
  }
  return { ...info, results, timing: measure(events) }
})

const expected = readFileSync(new URL('../data/standard-expected.csv', import.meta.url), 'utf8').trimEnd().split(/\r?\n/)
const standardResult = compressAlarms(standardInput.events)
const actual = exportResultsCsv(standardResult.groups).trimEnd().split(/\r?\n/)
assert.deepEqual(actual, expected)
assert.deepEqual(standardResult.stats, { inputEvents: 15, alarmEvents: 12, recoveryEvents: 3,
  outputAlarms: 6, mergedAlarms: 6, reducedEvents: 9, compressionRate: .6, deduplicationRate: .5 })

const demo = generateReplayDemo()
const demoStart = demo[0].timeMs
const demoResult = compressAlarms(demo)
const activity = buildActivity(demoResult.decisions)
const replay = buildReplay(demoResult.decisions, demoResult.groups)
const pulse = buildPulse(demoResult.decisions)
const lastSecond = (demo.at(-1).timeMs - demoStart) / 1000
const majorPoints = ['清序甲站保护Ⅰ', '清序乙站保护Ⅱ']
const series = Array.from({ length: lastSecond + 1 }, (_, second) => {
  const now = demoStart + second * 1000
  const frame = activityAt(activity, now, 0, 5)
  const { totals } = replayFrame(replay, now)
  const leaders = frame.active.map(row => {
    const life = lifecycleAt(row, demoResult.decisions, frame.countThrough, now)
    return { point: row.first.point, level: row.first.level, first: row.first.time, last: life.last.time,
      firstOffset: (row.first.timeMs - demoStart) / 1000, durationSec: life.duration / 1000,
      sourceLine: row.first.sourceLine, merged: life.merged, windowGroups: life.windows }
  })
  return { second, raw: totals.raw, historical: totals.kept, merged: totals.merged,
    recoveries: totals.recoveries, active: frame.count, pulse: pulseAt(pulse, now), leaders }
})
const milestones = [0, 10, 14, 15, 18, 35, 39, 40, 41, 49, 52, 57, 58, 62, 64]
const checks = {
  stableCriticalOrder: series[35].leaders[0].point === majorPoints[0] && series[35].leaders[1].point === majorPoints[1],
  continuousAcrossWindows: series[35].leaders[0].firstOffset === 10 &&
    series[35].leaders[0].durationSec === 25 && series[35].leaders[0].windowGroups === 3,
  recoveryExitsAndPromotes: series[40].leaders[0].point === majorPoints[1] &&
    series[40].active === series[39].active - 1 && series[40].historical === series[39].historical,
  retriggerCreatesNewLife: series[58].leaders.some(leader =>
    leader.point === majorPoints[0] && leader.firstOffset === 58 && leader.durationSec === 0),
  lifecycleInvariance: configurations.every(({ windows }) => {
    const output = compressAlarms(demo, { windows })
    const alternative = buildActivity(output.decisions)
    return series.every(({ second, active, leaders }) => {
      const frame = activityAt(alternative, demoStart + second * 1000)
      return frame.count === active && leaders.every((item, rank) => item.sourceLine === frame.active[rank].first.sourceLine)
    })
  }),
}
assert(Object.values(checks).every(Boolean), JSON.stringify(checks))
const stormDecisions = compressAlarms(simulated[1].run.events).decisions
const stormModel = buildPulse(stormDecisions)
const stormTrend = bucketTrends(stormDecisions)
const report = {
  schemaVersion: 1,
  measuredAt: new Date().toISOString(),
  environment: { platform: process.platform, release: release(), arch: process.arch, node: process.version,
    cpu: cpus()[0]?.model.trim() ?? null, logicalAvailable: availableParallelism(),
    memoryGiB: Math.round(totalmem() / 1024 ** 3 * 10) / 10, warmups, repetitions,
    scope: 'Node.js 单次 compressAlarms，包括排序、去重、恢复判定、追溯对象与统计。不含 CSV 解析、模拟生成、Worker 传输和 UI 渲染。' },
  configurations,
  scenarios,
  standardVerification: { matched: true, records: actual.length - 1, header: actual[0], rows: actual.slice(1).map(row => row.split(',')) },
  stormTrend: { ...stormTrend, stormRanges: stormRanges(stormModel) },
  lifecycle: { source: '三栏协同演示（虚构模拟）', seed: DEMO_SEED, stats: demoResult.stats, startMs: demoStart,
    points: majorPoints, checks, milestones: milestones.map(second => series[second]),
    pulseTransitions: pulse.transitions.map(item => ({ second: (item.time - demoStart) / 1000, mode: item.mode })),
    series },
}
mkdirSync(dirname(output), { recursive: true })
writeFileSync(output, JSON.stringify(report, null, 2) + '\n')
for (const row of scenarios) console.log(row.label, row.results.default.outputAlarms, row.timing.medianMs.toFixed(3), row.timing.p95Ms.toFixed(3))
console.log(JSON.stringify(checks), output)
