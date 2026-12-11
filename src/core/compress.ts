import { LEVELS } from './model.ts'
import type { AlarmEvent, AlarmGroup, AlarmLevel } from './model.ts'

export type WindowSettings = Readonly<Record<AlarmLevel, number>>
export const DEFAULT_WINDOWS: WindowSettings = Object.freeze({ 危急: 5, 严重: 10, 一般: 20, 提示: 60 })

export interface RecoveryAlias {
  recovery: string
  alarm: string
}

export const DEFAULT_RECOVERY_ALIASES: readonly RecoveryAlias[] = [
  { recovery: '断路器分位复归', alarm: '断路器分位动作' },
  { recovery: '保护信号复归', alarm: '保护启动' },
  { recovery: '电压恢复正常', alarm: '电压超过上限' },
  { recovery: '通信恢复', alarm: '通信中断' },
]

export interface CompressionOptions {
  windows?: WindowSettings
  /** Additional exact mappings for imported datasets. Built-in rules remain available. */
  recoveryAliases?: readonly RecoveryAlias[]
}

type AlarmOutcome =
  | { action: 'kept'; reason: 'first-alarm' | 'window-ended' | 'after-recovery'; groupId: number }
  | { action: 'merged'; reason: 'within-window'; groupId: number }
  | { action: 'recovery-cleared'; reason: 'matched-recovery'; groupId: number }
  | { action: 'recovery-unmatched'; reason: 'no-active-match' | 'ambiguous-recovery'; groupId: null }

export type AlarmDecision = AlarmOutcome & { event: AlarmEvent }

export interface CompressionStats {
  inputEvents: number
  alarmEvents: number
  recoveryEvents: number
  outputAlarms: number
  mergedAlarms: number
  reducedEvents: number
  compressionRate: number
  deduplicationRate: number
}

export interface CompressionResult {
  groups: AlarmGroup[]
  decisions: AlarmDecision[]
  stats: CompressionStats
}

interface ActiveAlarm {
  group: AlarmGroup
  startMs: number
}

function identity(event: AlarmEvent, content = event.content): string {
  return JSON.stringify([event.point, event.level, content])
}

function recoveryTargets(rules: readonly RecoveryAlias[]): Map<string, Set<string>> {
  const targets = new Map<string, Set<string>>()
  for (const { recovery, alarm } of [...DEFAULT_RECOVERY_ALIASES, ...rules]) {
    const names = targets.get(recovery) ?? new Set([recovery])
    names.add(alarm)
    targets.set(recovery, names)
  }
  return targets
}

function summarize(inputEvents: number, recoveryEvents: number, outputAlarms: number): CompressionStats {
  const alarmEvents = inputEvents - recoveryEvents
  const mergedAlarms = alarmEvents - outputAlarms
  const reducedEvents = inputEvents - outputAlarms
  return {
    inputEvents, alarmEvents, recoveryEvents, outputAlarms, mergedAlarms, reducedEvents,
    compressionRate: inputEvents === 0 ? 0 : reducedEvents / inputEvents,
    deduplicationRate: alarmEvents === 0 ? 0 : mergedAlarms / alarmEvents,
  }
}

export function compressAlarms(events: readonly AlarmEvent[], options: CompressionOptions = {}): CompressionResult {
  const windows = options.windows ?? DEFAULT_WINDOWS
  for (const level of LEVELS) {
    if (!Number.isSafeInteger(windows[level] * 1000) || windows[level] < 0) {
      throw new RangeError(`${level}告警窗口必须为可精确换算成毫秒的非负秒数。`)
    }
  }
  const aliases = recoveryTargets(options.recoveryAliases ?? [])
  const active = new Map<string, ActiveAlarm>()
  const recovered = new Set<string>()
  const decisions: AlarmDecision[] = []
  const groupsByLevel = new Map<AlarmLevel, AlarmGroup[]>(LEVELS.map(level => [level, []]))
  const timeline = [...events].sort((a, b) => a.timeMs - b.timeMs || a.sourceLine - b.sourceLine)
  let recoveryEvents = 0

  for (const event of timeline) {
    const decisionIndex = decisions.length
    if (event.type === '恢复') {
      recoveryEvents++
      const matches = [...(aliases.get(event.content) ?? [event.content])]
        .map(content => identity(event, content)).filter(key => active.has(key))
      const [key] = matches
      if (key === undefined || matches.length > 1) {
        decisions.push({ event, action: 'recovery-unmatched', reason: key === undefined ? 'no-active-match' : 'ambiguous-recovery', groupId: null })
        continue
      }
      const { group } = active.get(key)!
      active.delete(key)
      recovered.add(key)
      group.decisionIndexes.push(decisionIndex)
      decisions.push({ event, action: 'recovery-cleared', reason: 'matched-recovery', groupId: group.id })
      continue
    }

    const key = identity(event)
    const previous = active.get(key)
    if (previous && event.timeMs - previous.startMs < windows[event.level] * 1000) {
      previous.group.lastTime = event.time
      previous.group.repeatCount++
      previous.group.decisionIndexes.push(decisionIndex)
      decisions.push({ event, action: 'merged', reason: 'within-window', groupId: previous.group.id })
      continue
    }
    const group: AlarmGroup = {
      id: event.sourceLine, point: event.point, level: event.level, content: event.content,
      firstTime: event.time, lastTime: event.time, repeatCount: 0, decisionIndexes: [decisionIndex],
    }
    groupsByLevel.get(event.level)!.push(group)
    active.set(key, { group, startMs: event.timeMs })
    const reason = recovered.delete(key) ? 'after-recovery' : previous ? 'window-ended' : 'first-alarm'
    decisions.push({ event, action: 'kept', reason, groupId: group.id })
  }
  const groups = [...groupsByLevel.values()].flat()
  return { groups, decisions, stats: summarize(events.length, recoveryEvents, groups.length) }
}

export function filterGroups(
  groups: readonly AlarmGroup[],
  { level, query = '' }: { level?: AlarmLevel; query?: string },
): AlarmGroup[] {
  const search = query.trim().toLowerCase()
  return groups.filter(group => (!level || group.level === level) &&
    (group.point.toLowerCase().includes(search) || group.content.toLowerCase().includes(search)))
}
