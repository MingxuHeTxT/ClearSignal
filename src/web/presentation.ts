import type { AlarmDecision } from '../core/compress.ts'
import type { AlarmGroup, AlarmLevel } from '../core/model.ts'

export function bucketTrends(decisions: readonly AlarmDecision[], level?: AlarmLevel) {
  const first = decisions[0]?.event.timeMs
  const last = decisions.at(-1)?.event.timeMs
  if (first === undefined || last === undefined) return { buckets: [], step: 1000 }
  const step = Math.max(1, Math.ceil((last - first + 1) / 36_000)) * 1000
  const buckets = Array.from({ length: Math.floor((last - first) / step) + 1 }, (_, index) =>
    ({ start: first + index * step, raw: 0, kept: 0 }))
  for (const decision of decisions) {
    if (level && decision.event.level !== level) continue
    const bucket = buckets[Math.floor((decision.event.timeMs - first) / step)]!
    bucket.raw++
    if (decision.action === 'kept') bucket.kept++
  }
  return { buckets, step }
}

export function upperBound(length: number, valueAt: (index: number) => number, max: number): number {
  let low = 0
  let high = length
  while (low < high) {
    const mid = Math.floor((low + high) / 2)
    if (valueAt(mid) <= max) low = mid + 1
    else high = mid
  }
  return low
}

export function eventsThrough(decisions: readonly AlarmDecision[], time: number): number {
  return upperBound(decisions.length, index => decisions[index]!.event.timeMs, time)
}

export function buildReplay(decisions: readonly AlarmDecision[], groups: readonly AlarmGroup[]) {
  const kept: number[] = []
  const merged: number[] = []
  const recoveries: number[] = []
  decisions.forEach((decision, index) => {
    if (decision.action === 'kept') kept.push(index)
    else if (decision.action === 'merged') merged.push(index)
    else recoveries.push(index)
  })
  return { decisions, kept, merged, recoveries, groups: new Map(groups.map(group => [group.id, group])) }
}

export function replayFrame(replay: ReturnType<typeof buildReplay>, now: number, level?: AlarmLevel) {
  const { decisions } = replay
  const count = eventsThrough(decisions, now)
  const seen = new Set<number>()
  const compressed: { group: AlarmGroup; repeats: number; recovered: boolean; update: AlarmDecision; lastTime: string }[] = []
  for (let index = count - 1; index >= Math.max(0, count - 160) && compressed.length < 6; index--) {
    const decision = decisions[index]!
    const { groupId } = decision
    if (groupId === null || seen.has(groupId) || (level && decision.event.level !== level)) continue
    seen.add(groupId)
    if (decision.action === 'recovery-cleared' && now - decision.event.timeMs >= 6000) continue
    const group = replay.groups.get(groupId)!
    const hits = upperBound(group.decisionIndexes.length, i => group.decisionIndexes[i]!, index)
    const recovered = decision.action === 'recovery-cleared'
    const lastTime = decisions[group.decisionIndexes[hits - (recovered ? 2 : 1)]!]!.event.time
    compressed.push({ group, repeats: hits - (recovered ? 2 : 1), recovered, update: decision, lastTime })
  }
  const countThrough = (indexes: number[]) => upperBound(indexes.length, index => indexes[index]!, count - 1)
  return {
    compressed,
    raw: decisions.slice(Math.max(0, count - 6), count).reverse(),
    totals: { raw: count, kept: countThrough(replay.kept), merged: countThrough(replay.merged), recoveries: countThrough(replay.recoveries) },
  }
}
