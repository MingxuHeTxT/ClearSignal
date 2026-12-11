import { formatAlarmTime, LEVELS } from './model.ts'
import type { AlarmEvent, AlarmGroup, AlarmLevel } from './model.ts'

const INPUT_COLUMNS = ['测点名称', '告警级别', '告警内容', '时间', '类型'] as const
const RESULT_COLUMNS = ['测点名称', '告警级别', '告警内容', '首次告警时间', '最后发生时间', '重复次数']

export interface CsvIssue {
  code: 'encoding' | 'empty' | 'syntax' | 'header' | 'field-count' | 'required' | 'level' | 'time' | 'type'
  line: number
  message: string
}

export type CsvImport =
  | { ok: true; events: AlarmEvent[]; reordered: boolean; issues: [] }
  | { ok: false; issues: CsvIssue[] }

interface CsvRecord {
  line: number
  cells: string[]
}

function readRecords(text: string): { records: CsvRecord[]; issue?: CsvIssue } {
  const token = /"((?:[^\"]|"")*)"|([^",\r\n]*)/y
  const records: CsvRecord[] = []
  let cursor = 0
  let line = 1
  while (cursor < text.length) {
    const start = cursor
    const record = { line, cells: [] as string[] }
    while (true) {
      token.lastIndex = cursor
      const match = token.exec(text)!
      const tail = text[token.lastIndex]
      if (tail !== undefined && tail !== ',' && tail !== '\r' && tail !== '\n') {
        return { records, issue: { code: 'syntax', line: record.line, message: 'CSV 引号格式错误。' } }
      }
      const quoted = match[1]
      record.cells.push(quoted === undefined ? match[0] : quoted.replaceAll('""', '"'))
      if (quoted !== undefined) line += [...quoted.matchAll(/\r\n|\r|\n/g)].length
      cursor = token.lastIndex
      if (tail !== ',') break
      cursor++
    }
    if (cursor !== start) records.push(record)
    if (text[cursor] === '\r' && text[cursor + 1] === '\n') cursor++
    cursor++
    line++
  }
  return { records }
}

export function parseAlarmCsv(input: string | Uint8Array): CsvImport {
  let text: string
  try {
    text = typeof input === 'string' ? input : new TextDecoder('utf-8', { fatal: true }).decode(input)
  } catch {
    return { ok: false, issues: [{ code: 'encoding', line: 1, message: '文件必须使用有效的 UTF-8 编码。' }] }
  }
  const { records, issue } = readRecords(text.replace(/^\uFEFF/, ''))
  if (issue) return { ok: false, issues: [issue] }
  const [header] = records
  if (!header) {
    return { ok: false, issues: [{ code: 'empty', line: 1, message: '文件没有数据。' }] }
  }
  const columns = header.cells.map(cell => cell.trim())
  const [pointIndex, levelIndex, contentIndex, timeIndex, typeIndex] =
    INPUT_COLUMNS.map(column => columns.indexOf(column)) as [number, number, number, number, number]
  if (columns.length !== INPUT_COLUMNS.length || [pointIndex, levelIndex, contentIndex, timeIndex, typeIndex].includes(-1)) {
    return { ok: false, issues: [{ code: 'header', line: header.line, message: `表头必须包含且仅包含 ${INPUT_COLUMNS.join('、')}。` }] }
  }
  if (records.length === 1) {
    return { ok: false, issues: [{ code: 'empty', line: header.line, message: '表头之后没有事件记录。' }] }
  }

  const events: AlarmEvent[] = []
  const issues: CsvIssue[] = []
  let reordered = false
  let previousTime = -Infinity
  for (const { line, cells } of records.slice(1)) {
    if (cells.length !== INPUT_COLUMNS.length) {
      issues.push({ code: 'field-count', line, message: `应有 5 列，实际有 ${cells.length} 列。` })
      continue
    }
    const point = cells[pointIndex]!
    const level = cells[levelIndex]! as AlarmLevel
    const content = cells[contentIndex]!
    const time = cells[timeIndex]!
    const type = cells[typeIndex]!
    const timeMs = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(time)
      ? Date.parse(`${time.replace(' ', 'T')}Z`)
      : NaN
    if (!point.trim() || !content.trim()) {
      issues.push({ code: 'required', line, message: '测点名称和告警内容不能为空。' })
    } else if (!LEVELS.includes(level)) {
      issues.push({ code: 'level', line, message: '告警级别必须为危急、严重、一般或提示。' })
    } else if (!Number.isFinite(timeMs) || formatAlarmTime(timeMs) !== time) {
      issues.push({ code: 'time', line, message: '时间必须为有效的 YYYY-MM-DD HH:mm:ss。' })
    } else if (type !== '告警' && type !== '恢复') {
      issues.push({ code: 'type', line, message: '类型必须为告警或恢复。' })
    } else {
      if (timeMs < previousTime) reordered = true
      previousTime = timeMs
      events.push({ point, level, content, time, type, timeMs, sourceLine: line })
    }
  }
  if (issues.length) return { ok: false, issues }
  return { ok: true, events, reordered, issues: [] }
}

function csvLine(cells: readonly (string | number)[], spreadsheetSafe = false): string {
  return cells.map(cell => {
    let text = String(cell)
    if (spreadsheetSafe && typeof cell === 'string' && /^(?:[\t\r\n]|\s*[=+@\-])/u.test(text)) text = `'${text}`
    return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text
  }).join(',')
}

export function exportEventsCsv(events: readonly AlarmEvent[]): string {
  return [csvLine(INPUT_COLUMNS), ...events.map(e => csvLine([e.point, e.level, e.content, e.time, e.type])), ''].join('\r\n')
}

export function exportResultsCsv(groups: readonly AlarmGroup[]): string {
  return [csvLine(RESULT_COLUMNS), ...groups.map(group => csvLine([
    group.point, group.level, group.content, group.firstTime, group.lastTime, group.repeatCount,
  ], true)), ''].join('\r\n')
}
