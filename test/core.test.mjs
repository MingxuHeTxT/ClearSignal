import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { exportEventsCsv, exportResultsCsv, parseAlarmCsv } from '../src/core/csv.ts'
import { compressAlarms, filterGroups } from '../src/core/compress.ts'

const header = '测点名称,告警级别,告警内容,时间,类型\n'
const fixture = (name) => readFileSync(new URL(`../data/${name}.csv`, import.meta.url), 'utf8')
const row = (seconds, { point = '虚构测点', level = '危急', content = '测试告警', type = '告警' } = {}) =>
  `${point},${level},${content},2026-04-25 10:00:${String(seconds).padStart(2, '0')},${type}`

function parse(text) {
  const result = parseAlarmCsv(text)
  assert.deepEqual(result.issues, [])
  assert.equal(result.ok, true)
  return result
}

const run = (rows, options) => compressAlarms(parse(header + rows.join('\n')).events, options)

test('matches all six official output records, in order, including both timestamps and repeat counts', () => {
  const input = parse(fixture('standard-input'))
  assert.equal(input.events.length, 15)
  assert.equal(input.reordered, true)
  assert.equal(exportEventsCsv(input.events).replaceAll('\r\n', '\n'), fixture('standard-input'))
  const result = compressAlarms(input.events)
  assert.equal(exportResultsCsv(result.groups).replaceAll('\r\n', '\n'), fixture('standard-expected'))
  assert.deepEqual(result.stats, {
    inputEvents: 15, alarmEvents: 12, recoveryEvents: 3, outputAlarms: 6,
    mergedAlarms: 6, reducedEvents: 9, compressionRate: 0.6, deduplicationRate: 0.5,
  })
  assert.deepEqual(result.decisions.filter(({ event }) => event.type === '恢复').map(({ action }) => action),
    ['recovery-cleared', 'recovery-cleared', 'recovery-cleared'])
})

test('anchors the window to the first alarm and starts a new group at the right edge', () => {
  const result = run([row(0), row(4), row(5), row(9), row(10)])
  assert.deepEqual(result.groups.map(g => g.repeatCount), [1, 1, 0])
  assert.deepEqual(result.decisions.map(d => d.reason),
    ['first-alarm', 'within-window', 'window-ended', 'within-window', 'window-ended'])
})

test('keeps point, level and content independent and applies level-specific windows', () => {
  const otherLevel = { level: '严重' }
  const result = run([
    row(0), row(0, { point: '其他测点' }), row(0, { content: '另一告警' }), row(0, otherLevel),
    row(5), row(5, otherLevel),
  ])
  assert.deepEqual(result.decisions.map(d => d.action), ['kept', 'kept', 'kept', 'kept', 'kept', 'merged'])
  assert.equal(run([row(0), row(0)], { windows: { 危急: 0, 严重: 10, 一般: 20, 提示: 60 } }).groups.length, 2)
  assert.throws(() => run([row(0)], { windows: { 危急: -1, 严重: 10, 一般: 20, 提示: 60 } }), RangeError)
})

test('clears only the uniquely matched active alarm and keeps its complete history', () => {
  const breaker = { content: '断路器分位动作' }
  const result = run([
    row(0, breaker), row(0), row(1, breaker), row(2, { type: '恢复', content: '断路器分位复归' }),
    row(2, breaker), row(3), row(3, { type: '恢复', content: '不明恢复' }),
  ])
  const original = result.groups[0]
  assert.deepEqual(original.decisionIndexes.map(index => result.decisions[index].action),
    ['kept', 'merged', 'recovery-cleared'])
  assert.equal(original.lastTime, '2026-04-25 10:00:01')
  assert.equal(result.groups.length, 3)
  assert.deepEqual(result.decisions.slice(4).map(d => d.reason),
    ['after-recovery', 'within-window', 'no-active-match'])
  assert.equal(result.decisions[6].groupId, null)
  assert.deepEqual(filterGroups(result.groups, { level: '危急', query: '断路器分位动作' }).map(g => g.repeatCount), [1, 0])
})

test('keeps both histories when a recovery alias can refer to two active alarms', () => {
  const result = run([row(0), row(0, { content: '备用告警' }), row(1, { content: '复归', type: '恢复' }), row(2)], {
    recoveryAliases: [{ recovery: '复归', alarm: '测试告警' }, { recovery: '复归', alarm: '备用告警' }],
  })
  assert.equal(result.decisions[2].reason, 'ambiguous-recovery')
  assert.equal(result.decisions[3].action, 'merged')
})

test('maintains source order at the same timestamp after sorting', () => {
  const result = run([row(2), row(1), row(2, { type: '恢复' }), row(2)])
  assert.deepEqual(result.decisions.map(d => [d.event.sourceLine, d.action]),
    [[3, 'kept'], [2, 'merged'], [4, 'recovery-cleared'], [5, 'kept']])
})

test('reports finite statistics for empty or recovery-only processing', () => {
  assert.equal(compressAlarms([]).stats.compressionRate, 0)
  const { stats } = run([row(0, { type: '恢复' })])
  assert.equal(stats.deduplicationRate, 0)
  assert.equal(stats.compressionRate, 1)
  assert.equal(stats.mergedAlarms, 0)
})

test('parses a UTF-8 BOM, reordered columns, quote escapes and multiline CSV with source lines', () => {
  const bytes = new TextEncoder().encode('\uFEFF类型,时间,告警内容,测点名称,告警级别\r\n' +
    '告警,2026-04-25 10:00:01,"电压,""高""\r\n复核",测试,一般\r\n' +
    '恢复,2026-04-25 10:00:02,复归,测试,一般\r\n')
  const { events } = parse(bytes)
  assert.deepEqual(events.map(e => [e.content, e.sourceLine]), [['电压,"高"\r\n复核', 2], ['复归', 4]])
  assert.equal(parse(exportEventsCsv(events)).events[0].content, events[0].content)
})

test('rejects empty data, invalid UTF-8, headers, row shape, dates, levels and types with diagnostics', () => {
  for (const [input, code] of [
    ['', 'empty'], [header, 'empty'], [new Uint8Array([0xc3, 0x28]), 'encoding'],
    ['测点名称,告警级别,告警内容,时间,时间\n', 'header'],
    [`${header}点,严重,内容`, 'field-count'],
    [header + row(1).replace('04-25', '02-30'), 'time'],
    [header + row(1, { level: '未知' }), 'level'], [header + row(1, { type: '未知' }), 'type'],
    [header + row(1, { content: '' }), 'required'],
    [`${header}点,严重,"未结束`, 'syntax'],
    [`${header}点,严重,"提前结束"多余,2026-04-25 10:00:01,告警`, 'syntax'],
  ]) {
    const result = parseAlarmCsv(input)
    assert.equal(result.ok, false)
    assert.equal(result.issues[0].code, code)
  }
  const result = parseAlarmCsv(header + [row(1), row(1, { level: '未知' }), row(2, { type: '未知' })].join('\n'))
  assert.deepEqual(result.issues.map(i => i.line), [3, 4])
  assert.equal('events' in result, false)
})

test('exports results with spreadsheet formula neutralization and proper quoting', () => {
  const result = run([row(0, { point: '=2+2', content: '"""引号,逗号"' })])
  assert.match(exportResultsCsv(result.groups), /'=2\+2,危急,"""引号,逗号"/)
})
