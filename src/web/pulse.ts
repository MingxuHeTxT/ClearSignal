import type { AlarmDecision } from '../core/compress.ts'
import { upperBound } from './presentation.ts'

export const PULSE_WINDOW_MS = 10_000
const EXIT_DELAY_MS = 10_000
const ACTIVE_ENTRY = 5
const STORM_ENTRY = 30
const ACTIVE_EXIT = 3
const STORM_EXIT = 22
export type PulseMode = 'steady' | 'active' | 'storm'

export function buildPulse(decisions: readonly AlarmDecision[]) {
  const alarms: number[] = []
  const merges: number[] = []
  for (const decision of decisions) {
    if (decision.event.type === '告警') alarms.push(decision.event.timeMs)
    if (decision.action === 'merged') merges.push(decision.event.timeMs)
  }
  const transitions: { time: number; mode: PulseMode }[] = []
  let mode: PulseMode = 'steady'
  let next = 0
  let expired = 0
  let exitAt = Infinity
  while (next < alarms.length || expired < alarms.length || exitAt < Infinity) {
    const time = Math.min(alarms[next] ?? Infinity, (alarms[expired] ?? Infinity) + PULSE_WINDOW_MS, exitAt)
    while (alarms[next] === time) next++
    while ((alarms[expired] ?? Infinity) + PULSE_WINDOW_MS === time) expired++
    const count = next - expired
    const before: PulseMode = mode
    if (count >= STORM_ENTRY) mode = 'storm'
    else if (mode === 'steady' && count >= ACTIVE_ENTRY) mode = 'active'
    else if (exitAt === time) {
      if (mode === 'storm' && count < STORM_EXIT) mode = count >= ACTIVE_ENTRY ? 'active' : 'steady'
      if (mode === 'active' && count < ACTIVE_EXIT) mode = 'steady'
    }

    const belowExit = mode === 'storm' ? count < STORM_EXIT : mode === 'active' && count < ACTIVE_EXIT
    exitAt = belowExit ? (before === mode && exitAt > time && Number.isFinite(exitAt) ? exitAt : time + EXIT_DELAY_MS) : Infinity
    if (mode !== before) transitions.push({ time, mode })
  }
  return { alarms, merges, transitions }
}

export function pulseAt(model: ReturnType<typeof buildPulse>, now: number) {
  const range = (times: readonly number[]) => upperBound(times.length, i => times[i]!, now) -
    upperBound(times.length, i => times[i]!, now - PULSE_WINDOW_MS)
  const index = upperBound(model.transitions.length, i => model.transitions[i]!.time, now)
  return { mode: model.transitions[index - 1]?.mode ?? 'steady', alarms: range(model.alarms), merges: range(model.merges) }
}

export function stormRanges(model: ReturnType<typeof buildPulse>) {
  return model.transitions.flatMap((transition, index) => transition.mode === 'storm'
    ? [{ start: transition.time, end: model.transitions[index + 1]?.time ?? Infinity }] : [])
}
