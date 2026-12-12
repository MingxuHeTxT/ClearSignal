import type { CompressionResult, CompressionStats, WindowSettings } from '../core/compress.ts'
import type { CsvImport } from '../core/csv.ts'
import type { AlarmEvent } from '../core/model.ts'
import type { SimulationParameters, SimulationPreset } from '../core/simulate.ts'

export const SCENARIOS = { regular: '常规运行', storm: '告警风暴', standard: '标准赛题',
  drill: '完整告警治理演练', demo: '三栏协同演示' } as const
export type ScenarioId = keyof typeof SCENARIOS

export interface Dataset {
  id: ScenarioId | 'custom' | 'csv'
  name: string
  source: string
  events: AlarmEvent[]
  reordered: boolean
  observation?: { start: number; end: number }
  parameters?: SimulationParameters
}

export interface Run {
  dataset: Dataset
  windows: WindowSettings
  result: CompressionResult
  baseline: CompressionStats
}

export type Work =
  | { kind: 'built-in'; id: ScenarioId; windows: WindowSettings }
  | { kind: 'simulate'; preset: SimulationPreset; parameters: SimulationParameters; windows: WindowSettings }
  | { kind: 'preview'; file: File }
  | { kind: 'compress'; dataset: Dataset; windows: WindowSettings; baseline?: CompressionStats }

export type WorkResult = { kind: 'run'; run: Run } | { kind: 'preview'; preview: CsvImport } | { kind: 'error'; message: string }
