import { formatAlarmTime } from './model.ts'
import type { AlarmEvent, AlarmLevel } from './model.ts'

export interface SimulationParameters {
  count: number
  stations: number
  repeatChance: number
  recoveryChance: number
  seed: number
}

const PRESETS = {
  regular: { count: 200, stations: 5, repeatChance: 0.35, recoveryChance: 0.35, seed: 20260425 },
  storm: { count: 1800, stations: 8, repeatChance: 0.9, recoveryChance: 0.4, seed: 20260425 },
  pressure: { count: 10_000, stations: 24, repeatChance: 0.82, recoveryChance: 0.3, seed: 20260425 },
} satisfies Record<string, SimulationParameters>

export type SimulationPreset = keyof typeof PRESETS

export function simulationDefaults(preset: SimulationPreset): SimulationParameters {
  if (!Object.hasOwn(PRESETS, preset)) throw new RangeError('未知模拟场景。')
  return { ...PRESETS[preset] }
}

interface Signal {
  point: string
  level: AlarmLevel
  alarm: string
  recovery: string
}

const SIGNALS: readonly Signal[] = [
  { point: '断路器DL01', level: '严重', alarm: '断路器分位动作', recovery: '断路器分位复归' },
  { point: '断路器DL01', level: '严重', alarm: '机构储能异常', recovery: '机构储能异常' },
  { point: '断路器DL01', level: '危急', alarm: '保护启动', recovery: '保护信号复归' },
  { point: '保护装置PR02', level: '危急', alarm: '保护启动', recovery: '保护信号复归' },
  { point: 'I母电压', level: '一般', alarm: '电压超过上限', recovery: '电压恢复正常' },
  { point: 'II母电压', level: '一般', alarm: '电压超过上限', recovery: '电压恢复正常' },
  { point: '远动终端RT01', level: '提示', alarm: '通信中断', recovery: '通信恢复' },
]

const START_TIME = Date.UTC(2026, 4, 18, 9)

function randomSource(seed: number): () => number {
  // Mulberry32, with unsigned 32-bit state. All seeds including zero are supported.
  let state = seed
  return () => {
    state = (state + 0x6D2B79F5) >>> 0
    let mixed = Math.imul(state ^ (state >>> 15), state | 1)
    mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61)
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 0x1_0000_0000
  }
}

function validateParameters(parameters: SimulationParameters): void {
  const { count, stations, repeatChance, recoveryChance, seed } = parameters
  if (!Number.isInteger(count) || count < 1 || count > 100_000) throw new RangeError('记录数必须为 1–100,000 的整数。')
  if (!Number.isInteger(stations) || stations < 1 || stations > 100) throw new RangeError('场站数必须为 1–100 的整数。')
  if (stations > count) throw new RangeError('每个场站至少需要一条事件，场站数不能超过记录数。')
  if (!Number.isInteger(seed) || seed < 0 || seed > 0xFFFF_FFFF) throw new RangeError('随机种子必须为 0–4,294,967,295 的整数。')
  for (const probability of [repeatChance, recoveryChance]) {
    if (!Number.isFinite(probability) || probability < 0 || probability > 1) {
      throw new RangeError('重复与恢复参数必须为 0–1 之间的概率。')
    }
  }
}

export function generateScenario(preset: SimulationPreset, overrides: Partial<SimulationParameters> = {}) {
  const defaults = simulationDefaults(preset)
  const parameters = { ...defaults, ...overrides }
  parameters.stations = overrides.stations ?? Math.min(defaults.stations, parameters.count)
  validateParameters(parameters)
  const random = randomSource(parameters.seed)
  const whole = (limit: number) => Math.floor(random() * limit)
  const stationTimes = Array.from({ length: parameters.stations }, () => START_TIME + whole(8) * 1000)
  const events: AlarmEvent[] = []

  for (let episode = 0; events.length < parameters.count; episode++) {
    const station = episode % parameters.stations
    const signal = SIGNALS[whole(SIGNALS.length)]!
    const point = `模拟${String(station + 1).padStart(2, '0')}站${signal.point}`
    const slowerReports = random() < 0.18
    // Reserve one event per station that has yet to appear in the first cycle.
    const episodeLimit = parameters.count - Math.max(0, parameters.stations - episode - 1)
    const hasRecovery = random() < parameters.recoveryChance && events.length + 1 < episodeLimit
    const alarmLimit = episodeLimit - Number(hasRecovery)
    let timeMs = stationTimes[station]!

    for (let reports = 1; ; reports++) {
      events.push({ point, level: signal.level, content: signal.alarm, type: '告警', timeMs, time: formatAlarmTime(timeMs), sourceLine: 0 })
      if (events.length >= alarmLimit || reports === 12 || random() >= parameters.repeatChance) break
      timeMs += (slowerReports ? 6 + whole(9) : 1 + whole(2)) * 1000
    }
    if (hasRecovery) {
      timeMs += (1 + whole(4)) * 1000
      events.push({ point, level: signal.level, content: signal.recovery, type: '恢复', timeMs, time: formatAlarmTime(timeMs), sourceLine: 0 })
    }
    stationTimes[station] = timeMs + (preset === 'regular' ? 15 + whole(61) : 1 + whole(4)) * 1000
  }

  events.sort((a, b) => a.timeMs - b.timeMs)
  events.forEach((event, index) => { event.sourceLine = index + 2 })
  return { events, source: { kind: 'simulation' as const, preset, parameters } }
}
