import type { AlarmDecision } from '../core/compress.ts'
import type { AlarmLevel } from '../core/model.ts'
import { upperBound } from './presentation.ts'

export function buildTimeline(decisions: readonly AlarmDecision[], origin: number, end: number) {
  const step = 1000 * Math.max(1, Math.ceil((end - origin) / 7_200_000))
  const times: Record<AlarmLevel | '恢复', number[]> = { 危急: [], 严重: [], 一般: [], 提示: [], 恢复: [] }
  for (const { event } of decisions) times[event.type === '恢复' ? '恢复' : event.level].push(event.timeMs)
  return { origin, step, times }
}

export function timelineFrame(model: ReturnType<typeof buildTimeline>, now: number, capacity: number, history?: number) {
  const { origin, step, times } = model
  const latest = Math.floor((now - origin) / step)
  const right = Math.min(history ?? latest, latest)
  const left = Math.max(0, right - capacity + 1)
  const bins = Array.from({ length: Math.max(0, right - left + 1) }, (_, offset) => {
    const index = left + offset
    const start = origin + index * step
    const through = Math.min(start + step - 1, now)
    const count = (level: keyof typeof times) => {
      const stream = times[level]
      return upperBound(stream.length, i => stream[i]!, through) - upperBound(stream.length, i => stream[i]!, start - 1)
    }
    const critical = count('危急')
    const severe = count('严重')
    const general = count('一般')
    const notice = count('提示')
    return { index, start, critical, severe, general, notice, recoveries: count('恢复'), total: critical + severe + general + notice }
  })
  return { bins, latest, right }
}

export function timelineScale(max: number) {
  const magnitude = 10 ** Math.floor(Math.log10(Math.max(1, max)))
  return ([1, 2, 5, 10].find(n => n * magnitude >= max) ?? 10) * magnitude
}
