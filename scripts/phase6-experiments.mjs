import assert from 'node:assert/strict'
import { readFileSync, writeFileSync } from 'node:fs'
import { cpus, availableParallelism } from 'node:os'
import { performance } from 'node:perf_hooks'
import { compressAlarms, DEFAULT_WINDOWS } from '../src/core/compress.ts'
import { exportResultsCsv, parseAlarmCsv } from '../src/core/csv.ts'
import { DRILL_START, DRILL_END, DRILL_SEED, generateLifecycleDrill } from '../src/core/drill.ts'
import { generateScenario } from '../src/core/simulate.ts'
import { activityAt, buildActivity, lifecycleAt } from '../src/web/activity.ts'
import { buildPulse, pulseAt } from '../src/web/pulse.ts'
import { buildReplay, replayFrame } from '../src/web/presentation.ts'
import { buildTimeline, timelineFrame } from '../src/web/timeline.ts'

const standard = parseAlarmCsv(readFileSync(new URL('../data/standard-input.csv', import.meta.url)))
assert(standard.ok)
const expected = readFileSync(new URL('../data/standard-expected.csv', import.meta.url), 'utf8').trimEnd()
const baseline = compressAlarms(standard.events)
const actual = exportResultsCsv(baseline.groups).trimEnd()
assert.equal(actual.replaceAll('\r\n', '\n'), expected.replaceAll('\r\n', '\n'))
const configurations = [
  { id: 'zero', label: '关闭合并', windows: { 危急: 0, 严重: 0, 一般: 0, 提示: 0 } },
  { id: 'short', label: '短窗口', windows: { 危急: 2, 严重: 5, 一般: 10, 提示: 30 } },
  { id: 'default', label: '默认窗口', windows: DEFAULT_WINDOWS },
  { id: 'wide', label: '宽窗口', windows: { 危急: 10, 严重: 20, 一般: 40, 提示: 120 } },
]
const drill = generateLifecycleDrill()
const cases = [
  { id: 'standard', label: '标准赛题', source: '任务书原始样例', events: standard.events },
  ...[
    ['regular', '常规运行', 'regular'],
    ['storm', '告警风暴', 'storm'],
    ['pressure10k', '压力 1 万', 'pressure', 10_000],
    ['pressure100k', '压力 10 万', 'pressure', 100_000],
  ].map(([id, label, preset, count]) => {
    const generated = generateScenario(preset, count === undefined ? undefined : { count })
    return { id, label, source: '虚构模拟', events: generated.events, parameters: generated.source.parameters }
  }),
  { id: 'drill', label: '完整告警治理演练', source: '固定种子预设虚构演练', seed: DRILL_SEED, events: drill, observationEnd: DRILL_END },
]
const repetitions = 15
function measure(events) {
  for (let i = 0; i < 3; i++) compressAlarms(events)
  const samplesMs = Array.from({ length: repetitions }, () => {
    const start = performance.now()
    compressAlarms(events)
    return performance.now() - start
  })
  const sorted = samplesMs.toSorted((a, b) => a - b)
  return { samplesMs, medianMs: sorted[7], p95Ms: sorted[14] }
}

function summarize(result, now) {
  const activity = buildActivity(result.decisions)
  const frame = activityAt(activity, now)
  const durations = activity.closed.map(row => lifecycleAt(row, result.decisions, frame.countThrough, now).duration / 1000)
    .toSorted((a, b) => a - b)
  return { active: frame.count, recovered: frame.ended, criticalRecovered: frame.endedCritical,
    durationsSeconds: durations.length ? { min: durations[0], median: durations[Math.floor((durations.length - 1) / 2)],
      p95: durations[Math.ceil(durations.length * .95) - 1], max: durations.at(-1) } : null }
}
const scenarios = cases.map(({ events, ...scenario }) => {
  const now = scenario.observationEnd ?? events.at(-1).timeMs
  const normal = compressAlarms(events)
  const results = Object.fromEntries(configurations.map(({ id, windows }) => [id, compressAlarms(events, { windows }).stats]))
  return { ...scenario, results, observationEnd: now, lifecycle: summarize(normal, now), timing: measure(events) }
})

const drillResult = compressAlarms(drill)
const activity = buildActivity(drillResult.decisions)
const pulse = buildPulse(drillResult.decisions)
const timeline = buildTimeline(drillResult.decisions, DRILL_START, DRILL_END)
const replay = buildReplay(drillResult.decisions, drillResult.groups)
const series = Array.from({ length: 121 }, (_, second) => {
  const now = DRILL_START + second * 1000
  const frame = activityAt(activity, now)
  const bucket = timelineFrame(timeline, now, 1).bins[0]
  const leaders = frame.active.map(row => {
    const info = lifecycleAt(row, drillResult.decisions, frame.countThrough, now)
    return { point: row.first.point, level: row.first.level, firstOffset: (row.first.timeMs - DRILL_START) / 1000,
      durationSec: info.duration / 1000, windowGroups: info.windows, sourceLine: row.id }
  })
  return { second, active: frame.count, recovered: frame.ended, criticalRecovered: frame.endedCritical,
    pulse: pulseAt(pulse, now), totals: replayFrame(replay, now).totals, bucket, leaders }
})
assert.equal(series[77].leaders[0].firstOffset, 24)
assert.equal(series[77].leaders[0].durationSec, 53)
assert.equal(series[78].leaders[0].firstOffset, 30)
assert.equal(series[95].leaders.find(row => row.point === series[77].leaders[0].point).firstOffset, 95)
assert.equal(series.reduce((sum, s) => sum + s.bucket.total, 0), drillResult.stats.alarmEvents)
assert.equal(series.reduce((sum, s) => sum + s.bucket.recoveries, 0), drillResult.stats.recoveryEvents)
for (const { windows } of configurations) {
  const alternate = buildActivity(compressAlarms(drill, { windows }).decisions)
  for (const sample of series) {
    const frame = activityAt(alternate, DRILL_START + sample.second * 1000)
    assert.deepEqual(frame.active.map(row => row.id), sample.leaders.map(row => row.sourceLine))
    assert.deepEqual([frame.count, frame.ended, frame.endedCritical], [sample.active, sample.recovered, sample.criticalRecovered])
  }
}
const milestones = [0, 24, 36, 60, 77, 78, 88, 95, 98, 120]
const report = { schemaVersion: 1, version: '1.1', measuredAt: new Date().toISOString(),
  environment: { platform: process.platform, arch: process.arch, node: process.version, cpu: cpus()[0]?.model.trim(),
    logicalAvailable: availableParallelism(), warmups: 3, repetitions,
    scope: '仅 compressAlarms 核心耗时，含排序、去重、恢复匹配、追溯和统计。' },
  standardVerification: { records: actual.split(/\r?\n/).length - 1, matched: true },
  configurations, scenarios, drill: { seed: DRILL_SEED, start: DRILL_START, end: DRILL_END,
    milestones: milestones.map(second => series[second]), series } }
writeFileSync(process.argv[2] ?? 'data/results/phase6-experiments.json', JSON.stringify(report, null, 2) + '\n')
console.table(scenarios.map(({ label, results, lifecycle, timing }) => ({
  场景: label, 原始: results.default.inputEvents, 压缩后: results.default.outputAlarms, 合并: results.default.mergedAlarms,
  综合压缩率: (results.default.compressionRate * 100).toFixed(2) + '%', 活动: lifecycle.active, 有效恢复: lifecycle.recovered,
  危急恢复: lifecycle.criticalRecovered, 耗时中位毫秒: timing.medianMs.toFixed(2),
})))
