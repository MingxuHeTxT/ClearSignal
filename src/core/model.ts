export const LEVELS = ['危急', '严重', '一般', '提示'] as const
export type AlarmLevel = typeof LEVELS[number]

export interface AlarmEvent {
  point: string
  level: AlarmLevel
  content: string
  time: string
  /** SCADA wall-clock time encoded on a UTC scale for timezone-independent arithmetic. */
  timeMs: number
  type: '告警' | '恢复'
  sourceLine: number
}

export interface AlarmGroup {
  /** The CSV line of the event that opened this group. */
  id: number
  point: string
  level: AlarmLevel
  content: string
  firstTime: string
  lastTime: string
  repeatCount: number
  /** Indices into the result's chronological decisions, including a matching recovery. */
  decisionIndexes: number[]
}

export function formatAlarmTime(timeMs: number): string {
  return new Date(timeMs).toISOString().slice(0, 19).replace('T', ' ')
}
