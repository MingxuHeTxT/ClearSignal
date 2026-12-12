import type { AlarmDecision } from '../core/compress.ts'
import { LEVELS } from '../core/model.ts'
import type { AlarmEvent } from '../core/model.ts'
import { eventsThrough, upperBound } from './presentation.ts'

export interface Lifecycle {
  id: number
  first: AlarmEvent
  events: number[]
  alarms: number[]
  merges: number[]
  groups: { id: number; index: number }[]
  end?: number
}

export const RECOVERY_DISPLAY_MS = 4500

// Index closed intervals inside each severity so stale entries can be skipped during long replays.
function queueIndex(rows: readonly Lifecycle[]) {
  const size = 2 ** Math.ceil(Math.log2(Math.max(rows.length, 1)))
  const ends = new Float64Array(size * 2).fill(-Infinity)
  rows.forEach((row, i) => { ends[size + i] = row.end ?? Infinity })
  for (let i = size - 1; i > 0; i--) ends[i] = Math.max(ends[i * 2]!, ends[i * 2 + 1]!)
  return { rows, ends, size }
}

export function buildActivity(decisions: readonly AlarmDecision[]) {
  const rows: Lifecycle[] = []
  const closed: Lifecycle[] = []
  const active = new Map<string, Lifecycle>()
  const history = new Map<number, Lifecycle>()

  decisions.forEach((decision, index) => {
    const { event, action, groupId } = decision
    if (groupId === null) return
    if (action === 'recovery-cleared') {
      // Use the engine's exact match, including its conservative ambiguity handling.
      const lifecycle = history.get(groupId)!
      lifecycle.events.push(index)
      lifecycle.end = index
      active.delete(identity(lifecycle.first))
      closed.push(lifecycle)
      return
    }
    const key = identity(event)
    let lifecycle = active.get(key)
    if (!lifecycle) {
      lifecycle = { id: event.sourceLine, first: event, events: [], alarms: [], merges: [], groups: [] }
      active.set(key, lifecycle)
      rows.push(lifecycle)
    }
    lifecycle.events.push(index)
    lifecycle.alarms.push(index)
    if (action === 'merged') lifecycle.merges.push(index)
    if (action === 'kept') {
      lifecycle.groups.push({ id: groupId, index })
      history.set(groupId, lifecycle)
    }
  })

  return { decisions, rows, closed, history, closedCritical: closed.filter(row => row.first.level === '危急'),
    queues: LEVELS.map(level => queueIndex(rows.filter(row => row.first.level === level))) }
}

export type ActivityIndex = ReturnType<typeof buildActivity>

function identity(event: AlarmEvent) {
  return JSON.stringify([event.point, event.level, event.content])
}

export function activityAt(activity: ActivityIndex, now: number, offset = 0, limit = 5) {
  const { decisions, rows, closed, closedCritical, queues } = activity
  const countThrough = eventsThrough(decisions, now)
  const lastIndex = countThrough - 1
  const started = upperBound(rows.length, i => rows[i]!.events[0]!, lastIndex)
  const ended = upperBound(closed.length, i => closed[i]!.end!, lastIndex)
  const active: Lifecycle[] = []

  for (const { rows, ends, size } of queues) {
    function append(node: number, left: number, right: number) {
      if (active.length >= limit || ends[node]! <= lastIndex || (rows[left]?.events[0] ?? Infinity) > lastIndex) return
      if (right - left === 1) {
        if (offset > 0) offset--
        else active.push(rows[left]!)
        return
      }
      const middle = (left + right) / 2
      append(node * 2, left, middle)
      append(node * 2 + 1, middle, right)
    }
    append(1, 0, size)
  }

  const recovered = closed.slice(Math.max(0, ended - 2), ended)
    .filter(row => decisions[row.end!]!.event.timeMs > now - RECOVERY_DISPLAY_MS).reverse()
  return { active, recovered, count: started - ended, countThrough, ended,
    endedCritical: upperBound(closedCritical.length, i => closedCritical[i]!.end!, lastIndex),
    recentClosures: closed.slice(Math.max(0, ended - 4), ended).reverse() }
}

export function lifecycleAt(row: Lifecycle, decisions: readonly AlarmDecision[], countThrough: number, now: number) {
  const lastIndex = countThrough - 1
  const alarmCount = upperBound(row.alarms.length, i => row.alarms[i]!, lastIndex)
  const merged = upperBound(row.merges.length, i => row.merges[i]!, lastIndex)
  const windows = upperBound(row.groups.length, i => row.groups[i]!.index, lastIndex)
  const recovery = row.end !== undefined && row.end <= lastIndex ? decisions[row.end]!.event : undefined
  const last = decisions[row.alarms[alarmCount - 1]!]!.event
  return { row, last, recovery, duration: Math.max(0, (recovery?.timeMs ?? now) - row.first.timeMs), alarmCount, merged, windows }
}

export function formatDuration(milliseconds: number) {
  const seconds = Math.floor(milliseconds / 1000)
  return [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60].map(n => String(n).padStart(2, '0')).join(':')
}
