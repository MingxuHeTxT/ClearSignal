import { formatAlarmTime } from '../core/model.ts'
import type { AlarmEvent } from '../core/model.ts'
import { generateScenario } from '../core/simulate.ts'

export const DEMO_SEED = 20260425

export function generateReplayDemo(): AlarmEvent[] {
  const start = Date.UTC(2026, 4, 18, 10)
  const alpha = '清序甲站保护Ⅰ'
  const beta = '清序乙站保护Ⅱ'
  const link = '清序丁站远动终端'
  const feeder = '清序丙站母线'
  const sample = generateScenario('storm', { count: 42, stations: 42, repeatChance: 0, recoveryChance: 0, seed: DEMO_SEED }).events
  const burstStart = sample[0]!.timeMs
  const alarm = (second: number, point: string, level: AlarmEvent['level'], content: string, type: AlarmEvent['type'] = '告警') => {
    const timeMs = start + second * 1000
    return { point, level, content, type, timeMs, time: formatAlarmTime(timeMs), sourceLine: 0 }
  }
  const events = [
    alarm(0, link, '提示', '通信中断'), alarm(4, feeder, '一般', '电压超过上限'),
    alarm(10, alpha, '危急', '保护启动'), alarm(11, alpha, '危急', '保护启动'),
    alarm(12, beta, '危急', '保护启动'), alarm(14, alpha, '危急', '保护启动'),
    alarm(15, alpha, '危急', '保护启动'), alarm(18, alpha, '危急', '保护启动'),
    alarm(24, link, '提示', '通信恢复', '恢复'),
    ...sample.map(item => alarm(28 + (item.timeMs - burstStart) / 1000, item.point, item.level, item.content)),
    alarm(29, alpha, '危急', '保护启动'), alarm(31, alpha, '危急', '保护启动'), alarm(32, alpha, '危急', '保护启动'),
    alarm(40, alpha, '危急', '保护信号复归', '恢复'),
    ...sample.map((item, index) => alarm(45 + index % 5, item.point, item.level, item.content, '恢复')),
    alarm(53, feeder, '一般', '电压恢复正常', '恢复'), alarm(58, alpha, '危急', '保护启动'),
    alarm(64, link, '提示', '通信中断'),
  ]
  return events.sort((a, b) => a.timeMs - b.timeMs).map((event, index) => ({ ...event, sourceLine: index + 2 }))
}
