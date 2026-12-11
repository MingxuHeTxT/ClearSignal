import { readFileSync } from 'node:fs'
import { compressAlarms } from '../src/core/compress.ts'
import { parseAlarmCsv } from '../src/core/csv.ts'
import { generateScenario } from '../src/core/simulate.ts'

const args = process.argv.slice(2)
if (args.length && (args.length !== 1 || !/^\d+$/.test(args[0]))) {
  throw new Error('用法：node scripts/experiment.mjs [压力场景记录数]')
}

const input = parseAlarmCsv(readFileSync(new URL('../data/standard-input.csv', import.meta.url)))
if (!input.ok) throw new Error(JSON.stringify(input.issues))

const regular = generateScenario('regular')
const storm = generateScenario('storm')
const datasets = [
  { label: '标准赛题', events: input.events, source: '任务书原始样例' },
  { label: '常规运行', events: regular.events, source: `模拟 / ${regular.source.parameters.seed}` },
  { label: '告警风暴', events: storm.events, source: `模拟 / ${storm.source.parameters.seed}` },
]
if (args.length) {
  const pressure = generateScenario('pressure', { count: Number(args[0]) })
  datasets.push({ label: '压力场景', events: pressure.events, source: `模拟 / ${pressure.source.parameters.seed}` })
}

const percent = (ratio) => `${(100 * ratio).toFixed(2)}%`
const labels = ['场景', '来源 / 种子', '原始事件', '实际告警', '恢复', '压缩后', '合并重复', '减少展示', '综合压缩率', '纯告警去重率']
const rows = datasets.map(({ label, events, source }) => {
  const s = compressAlarms(events).stats
  return [label, source, s.inputEvents, s.alarmEvents, s.recoveryEvents, s.outputAlarms,
    s.mergedAlarms, s.reducedEvents, percent(s.compressionRate), percent(s.deduplicationRate)]
})
for (const row of [labels, ...rows]) console.log(row.join('\t'))
