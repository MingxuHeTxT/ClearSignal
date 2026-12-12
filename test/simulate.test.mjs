import assert from 'node:assert/strict'
import { test } from 'node:test'
import { compressAlarms } from '../src/core/compress.ts'
import { exportEventsCsv, parseAlarmCsv } from '../src/core/csv.ts'
import { generateScenario } from '../src/core/simulate.ts'
import { DRILL_START, DRILL_END, generateLifecycleDrill } from '../src/core/drill.ts'
import { activityAt, buildActivity, lifecycleAt } from '../src/web/activity.ts'
import { buildPulse, pulseAt } from '../src/web/pulse.ts'

test('reproduces event sequences and parameter labels from the same seed', () => {
  const regular = generateScenario('regular')
  assert.deepEqual(regular, generateScenario('regular'))
  assert.notDeepEqual(regular.events, generateScenario('regular', { seed: 42 }).events)
  assert.equal(regular.source.kind, 'simulation')
  assert.equal(regular.events.length, 200)
  assert(regular.events.some(e => e.type === '恢复'))
  assert(regular.events.every(e => e.point.startsWith('模拟')))
  assert.equal(new Set(regular.events.map(e => e.level)).size, 4)
})

test('storm emits valid CSV and actual decisions include repeats, recoveries and new windows', () => {
  const { events } = generateScenario('storm')
  assert.equal(events.length, 1800)
  const imported = parseAlarmCsv(exportEventsCsv(events))
  assert.equal(imported.ok, true)
  assert.deepEqual(imported.events, events)
  const result = compressAlarms(events)
  const reasons = new Set(result.decisions.map(d => d.reason))
  for (const reason of ['within-window', 'window-ended', 'after-recovery', 'matched-recovery']) {
    assert(reasons.has(reason), reason)
  }
  assert.equal(result.stats.mergedAlarms + result.stats.outputAlarms + result.stats.recoveryEvents, events.length)
  const change = compressAlarms(events, { windows: { 危急: 0, 严重: 0, 一般: 0, 提示: 0 } })
  assert.equal(change.stats.mergedAlarms, 0)
  assert(change.stats.outputAlarms > result.stats.outputAlarms)
})

test('honors exact size, station count, repetition and recovery controls', () => {
  const params = { count: 30, stations: 1, repeatChance: 0, recoveryChance: 1, seed: 0 }
  const { events, source } = generateScenario('regular', params)
  assert.deepEqual(source.parameters, params)
  assert.equal(events.length, 30)
  assert(events.every(e => e.point.startsWith('模拟01站')))
  assert.equal(events.filter(e => e.type === '恢复').length, 15)
  assert.equal(compressAlarms(events).stats.mergedAlarms, 0)
})

test('covers every requested station when repeated reports compete for the event budget', () => {
  const tight = generateScenario('storm', { count: 100, stations: 100 })
  assert.equal(new Set(tight.events.map(e => e.point.match(/^模拟\d+站/)[0])).size, 100)
  const small = generateScenario('pressure', { count: 3 })
  assert.equal(small.source.parameters.stations, 3)
  assert.throws(() => generateScenario('storm', { count: 3, stations: 4 }), RangeError)
})

test('supports maximum scale on demand and rejects unsupported parameters', () => {
  const { events } = generateScenario('pressure', { count: 100_000 })
  assert.equal(events.length, 100_000)
  assert.equal(events.at(-1).sourceLine, 100_001)
  for (const params of [{ count: 0 }, { count: 100_001 }, { stations: 0 }, { seed: -1 }, { recoveryChance: NaN }, { repeatChance: 1.01 }]) {
    assert.throws(() => generateScenario('storm', params), RangeError)
  }
})

test('simulated recovery occurs after a typed minimum lifetime and never extends a closed episode', () => {
  for (const preset of ['regular', 'storm', 'pressure']) {
    const { events } = generateScenario(preset, { count: 1800 })
    const result = compressAlarms(events)
    const activity = buildActivity(result.decisions)
    const closed = activity.closed.map(row => lifecycleAt(row, result.decisions, events.length, events.at(-1).timeMs))
    assert.equal(closed.length, result.stats.recoveryEvents)
    assert(closed.every(row => row.duration >= 5000 && row.last.timeMs < row.recovery.timeMs))
    assert(new Set(closed.map(row => row.duration)).size > 10)
    assert(activityAt(activity, events.at(-1).timeMs).count > 0)
  }
  assert(generateScenario('storm', { recoveryChance: 0 }).events.every(event => event.type === '告警'))
})

test('fixed drill progresses from silence to storm, recovery, resequencing and retrigger', () => {
  const input = generateLifecycleDrill()
  assert.deepEqual(input, generateLifecycleDrill())
  assert.equal(input[0].timeMs, DRILL_START + 24_000)
  const result = compressAlarms(input)
  const activity = buildActivity(result.decisions)
  const pulse = buildPulse(result.decisions)
  const at = seconds => activityAt(activity, DRILL_START + seconds * 1000)
  assert.equal(at(23).count, 0)
  assert.equal(pulseAt(pulse, DRILL_START + 36_000).mode, 'active')
  assert.equal(pulseAt(pulse, DRILL_START + 60_000).mode, 'storm')
  const first = at(77).active[0]
  assert.match(first.first.point, /甲站/)
  assert.equal(first.first.timeMs, DRILL_START + 24_000)
  assert.match(at(78).active[0].first.point, /乙站/)
  assert.match(at(88).active[0].first.point, /己站/)
  assert.equal(result.decisions[first.end].event.timeMs, DRILL_START + 78_000)
  const triggered = at(98).active.find(row => row.first.point === first.first.point)
  assert.notEqual(triggered.id, first.id)
  assert.equal(triggered.first.timeMs, DRILL_START + 95_000)
  assert.equal(pulseAt(pulse, DRILL_END).mode, 'steady')
  assert(activityAt(activity, DRILL_END).count > 0)
})
