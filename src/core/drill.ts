import { formatAlarmTime } from './model.ts'
import type { AlarmEvent } from './model.ts'
import { randomSource } from './simulate.ts'

export const DRILL_SEED = 20261212
export const DRILL_START = Date.UTC(2026, 4, 18, 11)
export const DRILL_END = DRILL_START + 120_000

const signals = [
  ['演练甲站保护Ⅰ', '危急', '保护启动', '保护信号复归'],
  ['演练乙站保护Ⅱ', '危急', '保护启动', '保护信号复归'],
  ['演练丙站断路器', '严重', '断路器分位动作', '断路器分位复归'],
  ['演练丁站Ⅰ母', '一般', '电压超过上限', '电压恢复正常'],
  ['演练戊站远动终端', '提示', '通信中断', '通信恢复'],
  ['演练己站保护Ⅲ', '危急', '保护启动', '保护信号复归'],
  ['演练庚站断路器', '严重', '断路器分位动作', '断路器分位复归'],
  ['演练辛站Ⅱ母', '一般', '电压超过上限', '电压恢复正常'],
] as const satisfies readonly [string, AlarmEvent['level'], string, string][]

export function generateLifecycleDrill(): AlarmEvent[] {
  const random = randomSource(DRILL_SEED)
  const events: AlarmEvent[] = []
  const emit = (second: number, index: number, type: AlarmEvent['type'] = '告警') => {
    const [point, level, alarm, recovery] = signals[index]!
    const timeMs = DRILL_START + second * 1000
    events.push({ point, level, content: type === '告警' ? alarm : recovery, type, timeMs,
      time: formatAlarmTime(timeMs), sourceLine: 0 })
  }

  // The observation starts before the first event and ends after traffic subsides.
  for (const [second, index] of [[24, 0], [26, 0], [28, 2], [30, 1], [31, 3], [32, 0], [34, 1], [37, 4], [40, 2]] as const) {
    emit(second, index)
  }
  for (let second = 42; second <= 70; second++) {
    // Scripted concurrent signals, with seeded variation in frequency.
    signals.forEach((_, index) => {
      if (second === 42 || random() < (index === 2 || index === 6 ? 0.9 : 0.6)) emit(second, index)
    })
  }
  for (const [second, index] of [[75, 4], [78, 0], [85, 2], [88, 1], [94, 3], [98, 5], [104, 7]] as const) {
    emit(second, index, '恢复')
  }
  emit(95, 0)
  emit(97, 0)
  emit(112, 6)
  return events.sort((a, b) => a.timeMs - b.timeMs).map((event, index) => ({ ...event, sourceLine: index + 2 }))
}
