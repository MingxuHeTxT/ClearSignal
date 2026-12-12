import assert from 'node:assert/strict'
import { test } from 'node:test'
import { compressAlarms } from '../src/core/compress.ts'
import { formatAlarmTime } from '../src/core/model.ts'
import { buildActivity, activityAt, lifecycleAt } from '../src/web/activity.ts'
import { buildPulse, pulseAt } from '../src/web/pulse.ts'
import { generateReplayDemo } from '../src/web/replay-demo.ts'

const start = Date.UTC(2026, 4, 18, 9)
const at = seconds => start + seconds * 1000
function events(rows) {
  return rows.map(([seconds, point, level = '危急', content = '保护启动', type = '告警'], index) => ({
    time: formatAlarmTime(at(seconds)), timeMs: at(seconds), point, level, content, type, sourceLine: index + 2,
  }))
}

test('priority is severity, then lifecycle start, then stable row; repeats and later windows never reorder', () => {
  const input = events([[0, '提示先到', '提示'], [1, '甲站'], [1, '乙站'], [2, '丙站'], [3, '甲站'], [8, '甲站']])
  const result = compressAlarms(input)
  const activity = buildActivity(result.decisions)
  const frame = activityAt(activity, at(10))
  assert.deepEqual(frame.active.map(item => item.first.point), ['甲站', '乙站', '丙站', '提示先到'])
  assert.deepEqual(activityAt(activity, at(10), 1, 2).active.map(item => item.first.point), ['乙站', '丙站'])
  assert.equal(frame.count, 4)
  const top = lifecycleAt(frame.active[0], result.decisions, frame.countThrough, at(10))
  assert.deepEqual([top.duration, top.last.timeMs, top.merged, top.windows], [9000, at(8), 1, 2])
  assert.equal(result.groups.length, 5)
})

test('recovery retains history, exits active count immediately, and retrigger starts a distinct lifecycle', () => {
  const input = events([[0, '甲站'], [8, '甲站'], [12, '甲站', '危急', '保护信号复归', '恢复'], [15, '甲站']])
  const result = compressAlarms(input)
  const activity = buildActivity(result.decisions)
  const recovered = activityAt(activity, at(12))
  assert.equal(recovered.count, 0)
  assert.deepEqual([recovered.ended, recovered.endedCritical], [1, 1])
  const prior = recovered.recovered[0]
  assert.deepEqual(prior.events, [0, 1, 2])
  assert.deepEqual(prior.groups.map(group => group.id), [2, 3])
  assert.equal(lifecycleAt(prior, result.decisions, recovered.countThrough, at(14)).duration, 12000)
  const renewed = activityAt(activity, at(15))
  assert.equal(renewed.active[0].first.timeMs, at(15))
  assert.equal(activityAt(activity, at(8)).active[0].first.timeMs, at(0))
  assert.equal(activityAt(activity, at(20)).recovered.length, 0)
  assert.equal(activityAt(activity, at(20)).recentClosures[0].id, prior.id)
})

test('conservative recovery and lifecycle boundaries are independent of compression windows', () => {
  const input = events([[0, '甲站'], [0, '甲站', '危急', '保护信号复归'],
    [5, '甲站', '危急', '保护信号复归', '恢复'], [6, '甲站'], [7, '乙站', '危急', '保护信号复归', '恢复']])
  const long = compressAlarms(input)
  const short = compressAlarms(input, { windows: { 危急: 0, 严重: 0, 一般: 0, 提示: 0 } })
  for (const result of [long, short]) {
    const frame = activityAt(buildActivity(result.decisions), at(9))
    assert.deepEqual(frame.active.map(item => item.first.sourceLine), [2, 3])
    assert.equal(frame.recovered.length, 0)
    assert.deepEqual([frame.ended, frame.endedCritical], [0, 0])
  }
})

test('density uses raw alarm events, applies a ten-second exit delay, and seeking is deterministic', () => {
  const input = events([[0, '甲站'], ...Array.from({ length: 4 }, () => [1, '甲站']),
    ...Array.from({ length: 25 }, () => [3, '甲站']), ...Array.from({ length: 40 }, () => [5, '乙站', '提示', '恢复文案', '恢复'])])
  const pulse = buildPulse(compressAlarms(input).decisions)
  assert.deepEqual([0, 1, 3, 5, 13, 22, 23, 1].map(second => pulseAt(pulse, at(second)).mode),
    ['steady', 'active', 'storm', 'storm', 'storm', 'storm', 'steady', 'active'])
  assert.equal(pulseAt(pulse, at(11)).alarms, 25)
  assert.equal(pulseAt(pulse, at(13)).alarms, 0)
})

test('demo traverses quiet, active, storm and exit with same-level ordering and retrigger', () => {
  const sample = generateReplayDemo()
  assert.deepEqual(sample, generateReplayDemo())
  const result = compressAlarms(sample)
  const pulse = buildPulse(result.decisions)
  const first = sample[0].timeMs
  assert.deepEqual([0, 15, 35, 62].map(sec => pulseAt(pulse, first + sec * 1000).mode), ['steady', 'active', 'storm', 'steady'])
  const activity = buildActivity(result.decisions)
  const frame = activityAt(activity, first + 62_000)
  assert(frame.active.some(item => item.first.point === '清序甲站保护Ⅰ' && item.first.timeMs === first + 58_000))
  assert(frame.active.some(item => item.first.point === '清序乙站保护Ⅱ'))
})
