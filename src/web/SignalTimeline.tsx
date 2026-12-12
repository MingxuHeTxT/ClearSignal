import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type PointerEvent } from 'react'
import { formatAlarmTime } from '../core/model.ts'
import { observedSlots, timelineBucket, timelineScale, type Timeline } from './timeline.ts'
import { TimelineDetail } from './TimelineDetail.tsx'
import { Button, number } from './ui.tsx'

type Selection = { index: number; first: number; anchor: number }
type HistoryView = { left: number; seen: number }

function useScale(target: number, dragging: boolean) {
  const [held, setHeld] = useState(target)
  useEffect(() => {
    if (target > held) setHeld(target)
    if (target < held && !dragging) {
      const timeout = window.setTimeout(() => setHeld(target), 850)
      return () => window.clearTimeout(timeout)
    }
  }, [target, held, dragging])
  return Math.max(held, target)
}

export function SignalTimeline({ model, now, onSeek, onTrace }: {
  model: Timeline; now: number; onSeek: (time: number) => void; onTrace: (id: number) => void
}) {
  const viewport = useRef<HTMLDivElement>(null)
  const plot = useRef<HTMLDivElement>(null)
  const drag = useRef<{ x: number; left: number; pointer: number; pitch: number; moved: boolean }>(null)
  const [dragging, setDragging] = useState(false)
  const [capacity, setCapacity] = useState(16)
  const [pitch, setPitch] = useState(68)
  const [history, setHistory] = useState<HistoryView>()
  const [pinned, setPinned] = useState<Selection>()
  const [hover, setHover] = useState<Selection>()
  const close = useCallback(() => { setPinned(undefined); setHover(undefined) }, [])
  const second = Math.floor(now / 1000) * 1000
  const count = observedSlots(model, second)
  const latest = Math.max(0, count - capacity)
  const left = Math.min(history?.left ?? latest, latest)
  const start = Math.floor(left)
  const end = Math.min(count, Math.ceil(left + capacity))
  const bins = useMemo(() => model.slots.slice(start, end).map(slot => timelineBucket(model, slot.index, second)),
    [model, start, end, second])
  const scale = useScale(timelineScale(Math.max(0, ...bins.map(bin => bin.total))), dragging)
  const hovered = bins.findIndex(bin => bin.index === hover?.index)
  const detail = pinned ?? (hover && !dragging && hovered >= 0 ? { ...hover, anchor: (hovered + .5) / capacity } : undefined)
  const previous = useRef({ left, capacity })

  useLayoutEffect(() => {
    const node = viewport.current!
    const resize = () => setCapacity(Math.max(1, Math.floor(node.clientWidth / pitch)))
    const observer = new ResizeObserver(resize)
    resize()
    observer.observe(node)
    return () => observer.disconnect()
  }, [pitch])

  useLayoutEffect(() => {
    const delta = previous.current.capacity === capacity ? left - previous.current.left : 0
    previous.current = { left, capacity }
    const node = plot.current!
    if (delta <= 0 || dragging || history || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    // Keep outgoing bars in the clipping area during the short follow animation.
    const offset = Math.min(delta, capacity)
    const slide = node.animate([
      { transform: `translateX(${offset * 100 / capacity}%)`, opacity: delta > capacity ? .3 : 1 },
      { transform: 'translateX(0)', opacity: 1 },
    ], { duration: delta > 1 ? 300 : 170, easing: 'ease-out' })
    return () => slide.cancel()
  }, [left, capacity, dragging, history])

  function browse(position: number) {
    setHover(undefined)
    setHistory(current => position >= latest ? undefined : { left: Math.max(0, position), seen: current?.seen ?? count })
  }
  function follow() { close(); setHistory(undefined) }
  function finish(event: PointerEvent<HTMLDivElement>) {
    const gesture = drag.current
    if (!gesture || gesture.pointer !== event.pointerId) return
    drag.current = null
    if (gesture.moved) {
      setDragging(false)
      browse(Math.round(left))
    }
  }

  const lead = history || dragging ? 0 : Math.min(start, capacity)
  const outgoing = useMemo(() => model.slots.slice(start - lead, start).map(slot =>
    timelineBucket(model, slot.index, model.origin + (slot.index + 1) * model.step - 1)), [model, start, lead])
  const multiDay = count > 0 && Math.floor(model.origin / 86400000) !== Math.floor(second / 86400000)
  return <section className="signal-timeline" aria-label="Signal Timeline 告警动态脉冲轴"
    data-mode={history ? 'history' : 'follow'} data-capacity={capacity}>
    <div className="signal-timeline-head">
      <h2>告警动态脉冲轴 <span>Signal Timeline</span></h2>
      <div className="actions"><span className="timeline-mode">
        {history ? `正在浏览历史 · 新增 ${count - history.seen} 片` : '自动跟随'}</span>
        <select aria-label="时间片密度" value={pitch} onChange={event => setPitch(Number(event.target.value))}>
          <option value={68}>标准间距</option><option value={90}>宽松间距</option>
        </select>
        <Button icon="left" aria-label="向前浏览历史" disabled={left <= 0} onClick={() => browse(left - Math.ceil(capacity / 2))} />
        <Button icon="right" aria-label="向后浏览历史" disabled={!history} onClick={() => browse(left + Math.ceil(capacity / 2))} />
        <Button disabled={!history} onClick={follow}>返回最新</Button>
      </div>
    </div>
    <div className="signal-chart">
      <div className="signal-scale digits" aria-label={`纵轴上限 ${scale}`}><span>{number(scale)}</span><span>0</span></div>
      <div className="signal-plot-viewport" ref={viewport} data-dragging={dragging}
        onDragStart={event => event.preventDefault()}
        onPointerDown={event => {
          if (!event.isPrimary || event.button !== 0) return
          drag.current = { x: event.clientX, left, pointer: event.pointerId, pitch: event.currentTarget.clientWidth / capacity, moved: false }
        }}
        onPointerMove={event => {
          const gesture = drag.current
          if (!gesture || gesture.pointer !== event.pointerId) return
          const dx = event.clientX - gesture.x
          if (!gesture.moved) {
            if (Math.abs(dx) < 5) return
            gesture.moved = true
            event.currentTarget.setPointerCapture(event.pointerId)
            setDragging(true)
          }
          browse(gesture.left - dx / gesture.pitch)
        }}
        onPointerUp={finish} onPointerCancel={finish} onLostPointerCapture={finish}
        onPointerLeave={() => {
          setHover(undefined)
          if (!drag.current?.moved) drag.current = null
        }}>
        <div className="signal-plot" ref={plot} style={{ transform: `translateX(${(start - left) * 100 / capacity}%)` }}>
          {[...outgoing, ...bins].map((bin, i) => {
            const position = i - lead
            const time = formatAlarmTime(bin.start)
            const selection = { ...model.slots[start + position]!, anchor: (position + .5) / capacity }
            const preview = () => { if (!drag.current && !pinned) setHover(selection) }
            return <button type="button" key={bin.index} className={position < 0 ? 'signal-tail' : 'signal-bin'}
              inert={position < 0} style={{ left: `${position * 100 / capacity}%`, width: `${100 / capacity}%` }}
              aria-label={`${time}，告警 ${bin.total}，危急 ${bin.critical}，恢复 ${bin.recoveries}`}
              data-index={bin.index} data-total={bin.total} data-critical={bin.critical} data-recoveries={bin.recoveries}
              data-highlight={detail?.index === bin.index} aria-pressed={pinned?.index === bin.index}
              onPointerEnter={preview} onPointerLeave={() => setHover(undefined)}
              onFocus={event => { if (event.currentTarget.matches(':focus-visible')) preview() }}
              onBlur={() => setHover(undefined)}
              onClick={() => { setHover(undefined); setPinned(selection) }}>
              <i className="signal-total" style={{ height: `${Math.min(1, bin.total / scale) * 100}%` }} />
              <i className="signal-critical" style={{ height: `${Math.min(1, bin.critical / scale) * 100}%` }} />
              {bin.recoveries > 0 && <i className="signal-recovery" />}
              <time className="digits">{multiDay && <small>{time.slice(5, 10)}</small>}{time.slice(11)}</time>
            </button>
          })}
        </div>
      </div>
      {detail && <TimelineDetail key={detail.index} {...detail} pinned={!!pinned} model={model} now={second}
        onClose={close} onSeek={onSeek} onTrace={onTrace} />}
    </div>
    <div className="signal-timeline-foot">
      <span className="signal-legend"><i />全部告警 <i />其中危急 <i />同期恢复 · {model.step / 1000} 秒/片</span>
      <span>按有效告警时间片展示，空闲时段不占用横轴空间。</span>
      <span>{count ? '悬浮预览 · 单击固定 · 左右拖动浏览' : '等待首条告警'}</span>
    </div>
  </section>
}
