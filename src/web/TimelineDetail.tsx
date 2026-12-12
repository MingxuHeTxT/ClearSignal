import { useEffect, useMemo, useState, type ReactNode } from 'react'
import type { AlarmDecision } from '../core/compress.ts'
import { formatAlarmTime } from '../core/model.ts'
import { timelineDetails, type Timeline } from './timeline.ts'
import { Level, number } from './ui.tsx'

type Trace = (id: number) => void

function Point({ point }: { point: string }) {
  const split = point.indexOf('站') + 1
  if (split === point.length) return <strong>{point}</strong>
  return <strong>{split ? point.slice(0, split) : '场站未标明'} · {point.slice(split) || point}</strong>
}

function Paged<T>({ items, children }: { items: T[]; children: (item: T) => ReactNode }) {
  const [limit, setLimit] = useState(30)
  return <>{items.slice(0, limit).map(children)}
    {limit < items.length && <button type="button" className="text-button" onClick={() => setLimit(limit + 30)}>
      继续显示（还剩 {number(items.length - limit)} 条）</button>}</>
}

function RawEvents({ rows, onTrace }: { rows: AlarmDecision[]; onTrace: Trace }) {
  return <Paged items={rows}>{({ event, groupId }) =>
    <div key={event.sourceLine} className="slot-source">
      <div>第 {event.sourceLine} 行 · {event.time} · {event.type}
        {groupId !== null && <button type="button" className="text-button" onClick={() => onTrace(groupId)}>追溯压缩组</button>}
      </div>
      {event.point} · {event.level} · {event.content}
    </div>}
  </Paged>
}

export function TimelineDetail({ model, now, index, first, pinned, anchor, onClose, onSeek, onTrace }: {
  model: Timeline; now: number; index: number; first: number; pinned: boolean; anchor: number
  onClose: () => void; onSeek: (time: number) => void; onTrace: Trace
}) {
  const cutoff = Math.min(now, model.origin + (index + 1) * model.step - 1)
  const { bin, alarms, recoveries } = useMemo(() => timelineDetails(model, index, cutoff), [model, index, cutoff])
  const [expanded, setExpanded] = useState<number>()
  useEffect(() => {
    const escape = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !document.querySelector('dialog[open], [role="dialog"]')) onClose()
    }
    document.addEventListener('keydown', escape)
    return () => document.removeEventListener('keydown', escape)
  }, [onClose])
  return <aside className="slot-detail digits" data-pinned={pinned} role={pinned ? 'region' : 'tooltip'}
    aria-label={pinned ? '固定时间片详情' : '时间片预览'}
    style={{ left: `clamp(0px, calc(${anchor * 100}% - 201px), max(0px, 100% - 402px))` }}>
    <header><strong>{formatAlarmTime(bin.start)}</strong><span>{pinned ? '已固定' : '单击固定'}</span>
      {pinned && <button type="button" className="text-button" onClick={onClose}>关闭</button>}</header>
    <div className="slot-counts"><b>告警 {number(bin.total)}</b><span>危急 {bin.critical}</span>严重 {bin.severe}　一般 {bin.general}　提示 {bin.notice}</div>
    <div className="slot-list">
      <Paged items={pinned ? alarms : alarms.slice(0, 3)}>{({ first: event, rows }) => {
        const open = expanded === event.sourceLine
        return <div className="slot-event" key={event.sourceLine}>
          <div><Level level={event.level} /><Point point={event.point} /><b>×{number(rows.length)}</b></div>
          <div><time>{event.time.slice(11)}</time><span>{event.content}</span>
            {pinned && <button type="button" className="text-button" aria-expanded={open}
              onClick={() => setExpanded(open ? undefined : event.sourceLine)}>{open ? '收起' : '展开原始事件'}</button>}
          </div>
          {open && <RawEvents rows={rows} onTrace={onTrace} />}
        </div>
      }}</Paged>
      {!pinned && alarms.length > 3 && <div className="muted">另有 {alarms.length - 3} 种告警，固定后查看全部</div>}
      {recoveries.length > 0 && <div className="slot-recovered">同期恢复 {recoveries.length} 条 · 不计入告警
        {pinned && <RawEvents rows={recoveries} onTrace={onTrace} />}</div>}
    </div>
    {pinned && <footer>本片首条告警 · {formatAlarmTime(first).slice(11)}
      <button className="text-button" type="button" onClick={() => onSeek(first)}>跳转至此时刻</button></footer>}
  </aside>
}
