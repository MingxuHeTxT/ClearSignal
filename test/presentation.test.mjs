import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { compressAlarms } from '../src/core/compress.ts'
import { parseAlarmCsv } from '../src/core/csv.ts'
import { bucketTrends, buildReplay, replayFrame } from '../src/web/presentation.ts'
import { buildTimeline, observedSlots, timelineBucket, timelineDetails, timelineScale } from '../src/web/timeline.ts'

const { events } = parseAlarmCsv(readFileSync(new URL('../data/standard-input.csv', import.meta.url)))
const { decisions, groups } = compressAlarms(events)
const at = (time) => Date.parse(`2026-04-25T${time}Z`)

test('aggregation preserves raw events, first alarms and severity filters', () => {
  const totals = (buckets) => buckets.reduce(([raw, kept], b) => [raw + b.raw, kept + b.kept], [0, 0])
  const trend = bucketTrends(decisions)
  assert.deepEqual(totals(trend.buckets), [15, 6])
  assert(trend.buckets.length <= 40)
  assert.deepEqual(totals(bucketTrends(decisions, '危急').buckets), [3, 1])
  assert.deepEqual(bucketTrends(decisions, '危急').buckets.map(b => b.start), trend.buckets.map(b => b.start))
  assert.deepEqual(bucketTrends([]).buckets, [])
})

test('replay never reveals future repeat counts or recoveries when seeking', () => {
  const replay = buildReplay(decisions, groups)
  const before = replayFrame(replay, at('10:00:02'))
  assert.deepEqual(before.totals, { raw: 4, kept: 4, merged: 0, recoveries: 0 })
  assert.equal(before.compressed.find(row => row.group.level === '危急').repeats, 0)
  const after = replayFrame(replay, at('10:00:10'))
  const protection = after.compressed.find(row => row.group.level === '危急')
  assert.equal(protection.repeats, 1)
  assert.equal(protection.recovered, true)
  assert.equal(after.totals.recoveries, 1)
  const end = replayFrame(replay, at('10:01:40'))
  assert.deepEqual(end.totals, { raw: 15, kept: 6, merged: 6, recoveries: 3 })
  assert.equal(end.compressed.some(row => row.group.level === '危急'), false)
})

test('only observed alarm slots appear, retaining mixed and recovery-only source events', () => {
  const origin = at('09:59:59')
  const end = at('10:01:40')
  const chart = buildTimeline(decisions, origin, end)
  assert.equal(chart.step, 1000)
  assert.equal(observedSlots(chart, origin), 0)
  assert.equal(observedSlots(chart, at('10:00:01')), 1)
  assert.deepEqual(chart.slots.map(slot => slot.index), [2, 3, 4, 5, 6, 9, 11, 31, 51, 101])
  const bins = chart.slots.map(({ index }) => timelineBucket(chart, index, end))
  assert.equal(bins.reduce((sum, bin) => sum + bin.total, 0), 12)
  assert(bins.every(bin => bin.total > 0 && bin.total === bin.critical + bin.severe + bin.general + bin.notice))
  assert.equal(timelineDetails(chart, 11, end).recoveries[0].event.point, '甲站DL1保护信号')
  assert.equal(timelineBucket(chart, 16, end).recoveries, 1)
  assert.equal(chart.times.恢复.length, 3)
  assert.equal(timelineDetails(chart, 3, end).alarms[0].first.content, '保护启动')
  assert.deepEqual([0, 1, 3, 9, 21].map(timelineScale), [1, 1, 5, 10, 50])
})

test('wide slots grow at event time, group repeats by identity and preserve every source line', () => {
  const origin = at('10:00:00')
  const chart = buildTimeline(decisions, origin, origin + 36_000_000)
  assert.equal(chart.step, 5000)
  assert.equal(observedSlots(chart, origin), 0)
  const early = timelineDetails(chart, 0, at('10:00:01'))
  assert.equal(early.bin.total, 3)
  assert.equal(early.bin.critical, 0)
  const full = timelineDetails(chart, 0, at('10:01:40'))
  assert.equal(full.bin.total, 6)
  assert.deepEqual(full.alarms.map(a => [a.first.level, a.rows.length]), [['危急', 2], ['严重', 2], ['一般', 1], ['提示', 1]])
  assert.deepEqual(full.alarms.flatMap(a => a.rows.map(d => d.event.sourceLine)).sort(),
    decisions.slice(0, 6).map(d => d.event.sourceLine).sort())
  assert.equal(timelineDetails(chart, 2, at('10:00:09')).recoveries.length, 0)
})
