import type { AlarmDecision } from '../core/compress.ts'
import { LEVELS, type AlarmLevel } from '../core/model.ts'
import { upperBound } from './presentation.ts'

export function buildTimeline(decisions: readonly AlarmDecision[], origin: number, end: number) {
  const step = 1000 * Math.max(1, Math.ceil((end - origin) / 7_200_000))
  const times: Record<AlarmLevel | '恢复', number[]> = { 危急: [], 严重: [], 一般: [], 提示: [], 恢复: [] }
  const slots: { index: number; first: number }[] = []
  for (const { event } of decisions) {
    times[event.type === '恢复' ? '恢复' : event.level].push(event.timeMs)
    const index = Math.floor((event.timeMs - origin) / step)
    if (event.type === '告警' && slots.at(-1)?.index !== index) slots.push({ index, first: event.timeMs })
  }
  return { origin, step, times, slots, decisions }
}

export type Timeline = ReturnType<typeof buildTimeline>

// Positions on screen are dense. Bucket IDs and boundaries stay in simulation time.
export function observedSlots({ slots }: Timeline, now: number) {
  return upperBound(slots.length, i => slots[i]!.first, now)
}

export function timelineBucket({ origin, step, times }: Timeline, index: number, now: number) {
  const start = origin + index * step
  const through = Math.min(start + step - 1, now)
  const count = (level: keyof typeof times) => {
    const stream = times[level]
    return through < start ? 0 : upperBound(stream.length, i => stream[i]!, through) - upperBound(stream.length, i => stream[i]!, start - 1)
  }
  const critical = count('危急')
  const severe = count('严重')
  const general = count('一般')
  const notice = count('提示')
  return { index, start, critical, severe, general, notice, recoveries: count('恢复'), total: critical + severe + general + notice }
}

export function timelineDetails(model: Timeline, index: number, now: number) {
  const { decisions, step } = model
  const bin = timelineBucket(model, index, now)
  const bound = (time: number) => upperBound(decisions.length, i => decisions[i]!.event.timeMs, time)
  const end = bound(Math.min(now, bin.start + step - 1))
  const groups = new Map<string, { first: AlarmDecision['event']; rows: AlarmDecision[] }>()
  const recoveries: AlarmDecision[] = []
  for (let i = bound(bin.start - 1); i < end; i++) {
    const decision = decisions[i]!
    const { event } = decision
    if (event.type === '恢复') {
      recoveries.push(decision)
      continue
    }
    const key = JSON.stringify([event.point, event.level, event.content])
    const group = groups.get(key)
    if (group) group.rows.push(decision)
    else groups.set(key, { first: event, rows: [decision] })
  }
  const alarms = [...groups.values()].sort(({ first: a }, { first: b }) =>
    LEVELS.indexOf(a.level) - LEVELS.indexOf(b.level) || a.timeMs - b.timeMs || a.sourceLine - b.sourceLine)
  return { bin, alarms, recoveries }
}

export function timelineScale(max: number) {
  const magnitude = 10 ** Math.floor(Math.log10(Math.max(1, max)))
  return ([1, 2, 5, 10].find(n => n * magnitude >= max) ?? 10) * magnitude
}
