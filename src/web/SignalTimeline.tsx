import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { formatAlarmTime } from '../core/model.ts'
import { buildTimeline, timelineFrame, timelineScale } from './timeline.ts'
import { Button, number } from './ui.tsx'

export function SignalTimeline({ model, now, revision, onSeek }: {
  model: ReturnType<typeof buildTimeline>; now: number; revision: number; onSeek: (time: number) => void
}) {
  const [capacity, setCapacity] = useState(30)
  const [historyState, setHistory] = useState<{ revision: number; index: number }>()
  const [selected, setSelected] = useState<number>()
  const [hovered, setHovered] = useState<number>()
  const [scaleState, setScale] = useState({ revision, value: 1 })
  const plot = useRef<HTMLDivElement>(null)
  const drag = useRef<{ x: number; right: number; pointer: number }>(null)
  const previousRight = useRef({ revision, right: -1 })
  const history = historyState?.revision === revision ? historyState.index : undefined
  const second = Math.floor(now / 1000) * 1000
  const { bins, latest, right } = useMemo(() => timelineFrame(model, second, capacity, history), [model, second, capacity, history])
  const target = timelineScale(Math.max(0, ...bins.map(bin => bin.total)))
  const scale = scaleState.revision === revision ? Math.max(target, scaleState.value) : target
  useEffect(() => {
    if (scaleState.revision !== revision || target > scaleState.value) {
      setScale({ revision, value: target })
      return
    }
    if (target < scaleState.value) {
      const timeout = window.setTimeout(() => setScale({ revision, value: target }), 850)
      return () => window.clearTimeout(timeout)
    }
  }, [revision, scaleState, target])

  useLayoutEffect(() => {
    const previous = previousRight.current
    const delta = right - previous.right
    if (previous.revision === revision && history === undefined && delta > 0 && delta <= 3 &&
      right >= capacity && !window.matchMedia('(prefers-reduced-motion: reduce)').matches && plot.current) {
      plot.current.animate([{ transform: `translateX(${delta * 100 / capacity}%)` }, { transform: 'translateX(0)' }],
        { duration: 175, easing: 'ease-out' })
    }
    previousRight.current = { revision, right }
  }, [capacity, history, revision, right])

  const detail = bins.find(bin => bin.index === (hovered ?? selected)) ?? bins.at(-1)
  const browse = (index: number) => setHistory({ revision, index: Math.max(0, Math.min(latest, index)) })
  const latestLabel = history === undefined ? '自动跟随' : '历史浏览'
  return <section className="signal-timeline" aria-label="Signal Timeline 告警动态脉冲轴" data-mode={history === undefined ? 'follow' : 'history'}>
    <div className="signal-timeline-head">
      <h2>告警动态脉冲轴 <span>Signal Timeline</span></h2>
      <div className="actions"><span className="timeline-mode">{latestLabel}</span>
        <select aria-label="趋势显示范围" value={capacity} onChange={event => setCapacity(Number(event.target.value))}>
          {[15, 30, 60].map(size => <option value={size} key={size}>{size} 片</option>)}
        </select>
        <Button icon="left" aria-label="向前浏览历史" disabled={right < 1} onClick={() => browse(right - Math.ceil(capacity / 2))} />
        <Button icon="right" aria-label="向后浏览历史" disabled={history === undefined || right >= latest} onClick={() => browse(right + Math.ceil(capacity / 2))} />
        <Button disabled={history === undefined} onClick={() => setHistory(undefined)}>返回最新</Button>
      </div>
    </div>
    <div className="signal-chart">
      <div className="signal-scale digits" aria-label={`纵轴上限 ${scale}`}><span>{number(scale)}</span><span>0</span></div>
      <div className="signal-plot-viewport" onPointerDown={event => {
        if (!event.isPrimary || event.button !== 0 || latest < 1) return
        drag.current = { x: event.clientX, right, pointer: event.pointerId }
      }} onPointerMove={event => {
        const start = drag.current
        if (!start || start.pointer !== event.pointerId || Math.abs(event.clientX - start.x) < 5) return
        if (!event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.setPointerCapture(event.pointerId)
        const delta = (event.clientX - start.x) / (event.currentTarget.clientWidth / capacity)
        browse(start.right - Math.round(delta))
      }} onPointerUp={() => { drag.current = null }} onPointerCancel={() => { drag.current = null }}
      onPointerLeave={event => {
        setHovered(undefined)
        if (!event.currentTarget.hasPointerCapture(event.pointerId)) drag.current = null
      }}>
        <div className="signal-plot" ref={plot} style={{ gridTemplateColumns: `repeat(${capacity}, minmax(0, 1fr))` }}>
          {Array.from({ length: capacity - bins.length }, (_, index) => <span aria-hidden="true" key={`gap-${index}`} />)}
          {bins.map(bin => (
            <button type="button" key={bin.index} className="signal-bin"
              aria-label={`${formatAlarmTime(bin.start)}，告警 ${bin.total}，危急 ${bin.critical}，恢复 ${bin.recoveries}`}
              data-index={bin.index} data-total={bin.total} data-critical={bin.critical} data-recoveries={bin.recoveries}
              aria-pressed={detail?.index === bin.index} onPointerEnter={() => setHovered(bin.index)}
              onFocus={() => setSelected(bin.index)} onClick={() => setSelected(bin.index)}>
              <i className="signal-total" style={{ height: `${bin.total / scale * 100}%` }} />
              <i className="signal-critical" style={{ height: `${bin.critical / scale * 100}%` }} />
              {bin.recoveries > 0 && <i className="signal-recovery" />}
            </button>
          ))}
        </div>
      </div>
    </div>
    <div className="signal-timeline-foot">
      <span className="signal-legend"><i />全部告警 <i />其中危急 <i />恢复事件 · {model.step / 1000} 秒/片</span>
      {detail ? <span className="signal-reading digits">
        {formatAlarmTime(detail.start)} · 告警 {detail.total} / 危急 {detail.critical} / 严重 {detail.severe} / 一般 {detail.general} / 提示 {detail.notice} · 恢复 {detail.recoveries}
      </span> : <span className="muted">播放后显示已观测时间片</span>}
      {history !== undefined && detail && <button type="button" className="text-button" onClick={() => onSeek(detail.start)}>跳转至此时刻</button>}
    </div>
  </section>
}
