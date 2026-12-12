import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { compressAlarms } from '../src/core/compress.ts'
import { parseAlarmCsv } from '../src/core/csv.ts'
import { bucketTrends, buildReplay, replayFrame } from '../src/web/presentation.ts'
import { buildTimeline, timelineFrame, timelineScale } from '../src/web/timeline.ts'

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

test('timeline preserves idle bins, clips the current bucket, and separates alarm and recovery counts', () => {
  const origin = at('09:59:59')
  const end = at('10:01:40')
  const chart = buildTimeline(decisions, origin, end)
  assert.equal(chart.step, 1000)
  assert.deepEqual(timelineFrame(chart, origin - 1, 30).bins, [])
  assert.equal(timelineFrame(chart, origin, 30).bins[0].total, 0)
  const endFrame = timelineFrame(chart, end, 150)
  assert.equal(endFrame.bins.reduce((sum, bin) => sum + bin.total, 0), 12)
  assert.equal(endFrame.bins.reduce((sum, bin) => sum + bin.recoveries, 0), 3)
  assert(endFrame.bins.every(bin => bin.total === bin.critical + bin.severe + bin.general + bin.notice))
  const rolling = timelineFrame(chart, end, 30)
  assert.equal(rolling.bins.length, 30)
  const historical = timelineFrame(chart, end, 30, 11)
  assert.equal(historical.right, 11)
  assert.equal(historical.latest, rolling.right)
  assert.equal(historical.bins.at(-1).recoveries, 1)
  const aggregate = buildTimeline(decisions, origin, origin + 36_000_000)
  assert.equal(aggregate.step, 5000)
  assert(timelineFrame(aggregate, at('10:00:01'), 30).bins[0].total < timelineFrame(aggregate, at('10:00:03'), 30).bins[0].total)
  assert.deepEqual([0, 1, 3, 9, 21].map(timelineScale), [1, 1, 5, 10, 50])
})
