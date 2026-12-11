import assert from 'node:assert/strict'
import { test } from 'node:test'
import { compressAlarms } from '../src/core/compress.ts'
import { exportEventsCsv, parseAlarmCsv } from '../src/core/csv.ts'
import { generateScenario } from '../src/core/simulate.ts'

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
