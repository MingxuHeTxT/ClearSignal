import sample from '../../data/standard-input.csv?raw'
import { compressAlarms, DEFAULT_WINDOWS } from '../core/compress.ts'
import type { CompressionStats, WindowSettings } from '../core/compress.ts'
import { parseAlarmCsv } from '../core/csv.ts'
import { DRILL_START, DRILL_END, DRILL_SEED, generateLifecycleDrill } from '../core/drill.ts'
import { LEVELS } from '../core/model.ts'
import { generateScenario } from '../core/simulate.ts'
import { SCENARIOS } from './data.ts'
import type { Dataset, Work, WorkResult } from './data.ts'
import { DEMO_SEED, generateReplayDemo } from './replay-demo.ts'

function run(dataset: Dataset, windows: WindowSettings, baseline?: CompressionStats): WorkResult {
  const result = compressAlarms(dataset.events, { windows })
  const defaults = LEVELS.every(level => windows[level] === DEFAULT_WINDOWS[level])
  return { kind: 'run', run: { dataset, windows, result,
    baseline: baseline ?? (defaults ? result.stats : compressAlarms(dataset.events).stats) } }
}

async function processWork(work: Work): Promise<WorkResult> {
  if (work.kind === 'preview') return { kind: 'preview', preview: parseAlarmCsv(new Uint8Array(await work.file.arrayBuffer())) }
  if (work.kind === 'compress') return run(work.dataset, work.windows, work.baseline)
  const preset = work.kind === 'simulate' ? work.preset : work.id
  if (preset === 'standard') {
    const input = parseAlarmCsv(sample)
    if (!input.ok) return { kind: 'error', message: '内置赛题样例校验失败。' }
    return run({ id: 'standard', name: '标准赛题', source: '任务书原始样例', events: input.events,
      reordered: input.reordered }, work.windows)
  }
  if (preset === 'demo') return run({ id: 'demo', name: SCENARIOS.demo, source: `虚构模拟 · 种子 ${DEMO_SEED}`,
    events: generateReplayDemo(), reordered: false }, work.windows)
  if (preset === 'drill') return run({ id: 'drill', name: SCENARIOS.drill, source: `预设虚构演练 · 种子 ${DRILL_SEED}`,
    events: generateLifecycleDrill(), reordered: false, observation: { start: DRILL_START, end: DRILL_END } }, work.windows)
  const simulation = generateScenario(preset, work.kind === 'simulate' ? work.parameters : undefined)
  const parameters = simulation.source.parameters
  return run({ id: work.kind === 'simulate' ? 'custom' : work.id,
    name: work.kind === 'simulate' ? '自定义模拟' : SCENARIOS[work.id],
    source: `虚构模拟 · ${parameters.stations} 站 · 种子 ${parameters.seed}`,
    events: simulation.events, reordered: false, parameters }, work.windows)
}

self.addEventListener('message', async (event: MessageEvent<Work>) => {
  let result: WorkResult
  try {
    result = await processWork(event.data)
  } catch (error) {
    result = { kind: 'error', message: error instanceof Error ? error.message : '数据处理失败。' }
  }
  self.postMessage(result)
})
