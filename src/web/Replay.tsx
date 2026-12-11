import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { formatAlarmTime } from '../core/model.ts'
import type { Run } from './data.ts'
import { bucketTrends, buildReplay, replayFrame } from './presentation.ts'
import { activityAt, buildActivity, formatDuration, lifecycleAt, RECOVERY_DISPLAY_MS } from './activity.ts'
import type { Lifecycle } from './activity.ts'
import { buildPulse, pulseAt, stormRanges } from './pulse.ts'
import { SignalPulse } from './SignalPulse.tsx'
import { Button, DecisionLabel, Empty, Level, PageHead, PanelHead, REASONS, number } from './ui.tsx'

export function useClock(first: number, last: number, fromEnd = false, initialSpeed = 8) {
  const [now, setNow] = useState(fromEnd ? last : first - 1)
  const [playing, setPlaying] = useState(false)
  const [speed, setSpeed] = useState(initialSpeed)
  const [revision, setRevision] = useState(0)
  useEffect(() => {
    if (!playing) return
    let previous = performance.now()
    const id = window.setInterval(() => {
      const current = performance.now()
      const elapsed = current - previous
      previous = current
      setNow(time => Math.min(last, time + elapsed * speed))
    }, 80)
    return () => window.clearInterval(id)
  }, [last, playing, speed])
  useEffect(() => { if (playing && now >= last) setPlaying(false) }, [last, now, playing])
  return { now, playing, speed, setSpeed, revision,
    toggle() { if (!playing && now >= last) { setNow(first - 1); setRevision(value => value + 1) } setPlaying(!playing) },
    reset() { setPlaying(false); setNow(first - 1); setRevision(value => value + 1) },
    seek(time: number) { setPlaying(false); setNow(time); setRevision(value => value + 1) },
  }
}

export function Replay({ run, onDemo, onGroup, onLifecycle }: {
  run: Run; onDemo: () => void; onGroup: (id: number, now: number) => void; onLifecycle: (row: Lifecycle, now: number) => void
}) {
  const { result, dataset } = run
  const replay = useMemo(() => buildReplay(result.decisions, result.groups), [result])
  const activity = useMemo(() => buildActivity(result.decisions), [result])
  const pulse = useMemo(() => buildPulse(result.decisions), [result])
  const trend = useMemo(() => bucketTrends(result.decisions), [result])
  const trendMax = Math.max(1, ...trend.buckets.map(bucket => bucket.raw))
  const stormBins = useMemo(() => {
    const ranges = stormRanges(pulse)
    return trend.buckets.map(bucket => ranges.some(range => range.start < bucket.start + trend.step && range.end > bucket.start))
  }, [pulse, trend])
  const first = result.decisions[0]!.event.timeMs
  const last = result.decisions.at(-1)!.event.timeMs
  const clock = useClock(first, last, false, dataset.id === 'demo' ? 2 : 8)
  const frame = replayFrame(replay, clock.now)
  const totals = frame.totals
  const initial = first - 1
  const span = last - initial
  const divisions = Math.min(span, 1000)
  const top = activityAt(activity, clock.now, 0, 1)
  const [requestedPage, setPage] = useState(0)
  const pageSize = 5
  const pages = Math.max(1, Math.ceil(top.count / pageSize))
  const currentPage = Math.min(requestedPage, pages - 1)
  const queue = activityAt(activity, clock.now, currentPage * pageSize, pageSize)
  const density = pulseAt(pulse, clock.now)
  const getLife = (row: Lifecycle) => lifecycleAt(row, result.decisions, queue.countThrough, clock.now)
  const traceLife = (row: Lifecycle) => { clock.seek(clock.now); onLifecycle(row, clock.now) }
  const entries = [...frame.compressed.map(row => ({ decision: row.update, row })),
    ...frame.raw.filter(decision => decision.groupId === null).map(decision => ({ decision, row: undefined }))]
    .sort((a, b) => b.decision.event.timeMs - a.decision.event.timeMs || b.decision.event.sourceLine - a.decision.event.sourceLine).slice(0, 6)
  const queueNode = useRef<HTMLDivElement>(null)
  const positions = useRef(new Map<string, number>())
  const orderedIds = queue.active.map(row => row.id).join(',')
  useLayoutEffect(() => {
    const previous = positions.current
    const next = new Map<string, number>()
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    for (const node of queueNode.current?.querySelectorAll<HTMLElement>('[data-life]') ?? []) {
      const key = node.dataset.life!
      const position = node.offsetTop
      const from = previous.get(key)
      if (!reduce && from !== undefined && from !== position) node.animate([
        { transform: `translateY(${from - position}px)` }, { transform: 'translateY(0)' },
      ], { duration: 200, easing: 'cubic-bezier(.2,.7,.3,1)' })
      next.set(key, position)
    }
    positions.current = next
  }, [orderedIds])
  return <>
    <PageHead title="场景回放" description={`${dataset.name} · ${dataset.source}`}>
      {dataset.id !== 'demo' && <Button icon="replay" onClick={onDemo}>载入三栏演示</Button>}
    </PageHead>
    <section className="panel replay-controls" aria-label="回放控制">
      <div className="replay-toolbar">
        <div className="actions"><Button tone="accent" icon={clock.playing ? 'pause' : 'play'} onClick={clock.toggle}>
          {clock.playing ? '暂停' : '播放'}
        </Button><Button icon="reset" onClick={() => { setPage(0); clock.reset() }}>重置</Button>
          <label className="speed-control">倍速 <select aria-label="倍速" value={clock.speed}
            onChange={event => clock.setSpeed(Number(event.target.value))}>
            {[1, 2, 4, 8, 16, 32, 64, 128].map(speed => <option value={speed} key={speed}>{speed}×</option>)}
          </select></label></div>
        <div className="clock digits">{formatAlarmTime(Math.max(first, clock.now))}</div>
      </div>
      <div className="timeline-density" aria-label="各时间片原始事件与压缩输出密度">
        {trend.buckets.map((bucket, index) => <span key={bucket.start} className={stormBins[index] ? 'storm-bin' : ''}
          title={`${formatAlarmTime(bucket.start)} · 原始 ${bucket.raw} · 压缩 ${bucket.kept}`}>
          <i style={{ height: `${bucket.raw / trendMax * 100}%` }} />
          <b style={{ height: `${bucket.kept / trendMax * 100}%` }} />
        </span>)}
      </div>
      <input className="timeline" type="range" aria-label="回放时间轴" min={0} max={divisions} step={1}
        value={Math.round((clock.now - initial) / span * divisions)} aria-valuetext={formatAlarmTime(Math.max(first, clock.now))}
        onChange={event => clock.seek(initial + Math.round(Number(event.target.value) / divisions * span))} />
      <div className="timeline-labels digits"><span>{formatAlarmTime(first)}</span><span>{formatAlarmTime(last)}</span></div>
    </section>
    <div className="panel replay-metrics" aria-label="回放累计统计与当前活动">
      {([['已回放事件', totals.raw], ['已保留告警', totals.kept], ['已合并重复', totals.merged],
        ['已回放恢复', totals.recoveries], ['当前活动告警', queue.count]] as const).map(([label, value]) =>
        <div className="metric" key={label}><span>{label}</span><strong>{number(value)}</strong></div>)}
    </div>
    <SignalPulse snapshot={density} now={clock.now} running={clock.playing} revision={clock.revision} top={top.active[0]}
      recent={frame.raw.find(item => clock.now - item.event.timeMs <= 8000)} windowSeconds={run.windows.危急}
      compressionRate={totals.raw ? (totals.raw - totals.kept) / totals.raw : 0}
      action={() => { if (top.active[0]) traceLife(top.active[0]); else document.getElementById('activity-lane')?.scrollIntoView({ block: 'nearest' }) }} />
    <div className="panel replay-grid replay-workspace">
      <section className="panel">
        <PanelHead title="原始告警信息流" subtitle="最近 6 条源事件 · 历史完整保留" />
        <div className="replay-feed">{frame.raw.length ? frame.raw.map(item => <div className="feed-card" key={item.event.sourceLine}>
          <div className="feed-card-main"><strong>{item.event.point}</strong><span>{item.event.content}</span>
            {item.groupId === null && <small title={REASONS[item.reason]}>{REASONS[item.reason]}</small>}
          </div>
          <div className="feed-card-end"><span className="digits muted">{item.event.time.slice(11)}</span>
            <Level level={item.event.level} /><span className="muted">{item.event.type}</span></div>
        </div>) : <Empty>播放或拖动时间轴以查看原始事件</Empty>}</div>
      </section>
      <section className="panel">
        <PanelHead title="告警压缩处理过程" subtitle="窗口判断、恢复与压缩组历史" />
        <div className="replay-feed process-feed">{entries.length ? entries.map(({ row, decision }) => <div className={`feed-card${row?.recovered ? ' feed-recovered' : ''}`}
          key={row ? `group-${row.group.id}` : `event-${decision.event.sourceLine}`}>
          <div className="feed-card-main">{row ? <button type="button" className="text-button" onClick={() => {
            clock.seek(clock.now); onGroup(row.group.id, clock.now)
          }}>{row.group.point}</button> : <strong>{decision.event.point}</strong>}
            <span>{row?.group.content ?? decision.event.content}</span>
            <small title={REASONS[decision.reason]}>{REASONS[decision.reason]}</small>
            {row && <small className="digits">窗口 {run.windows[row.group.level]} 秒 · 末次 {row.lastTime.slice(11)}</small>}
          </div>
          <div className="feed-card-end"><span className="digits">{decision.event.time.slice(11)}</span><div className="feed-tags"><Level level={decision.event.level} /><DecisionLabel decision={decision} /></div>
            {row && <span className="repeat" key={row.repeats}>重复 {row.repeats} 次</span>}</div>
        </div>) : <Empty>当前时刻没有展示中的告警组</Empty>}</div>
      </section>
      <section className="panel activity-lane" id="activity-lane" aria-label="压缩后活动告警">
        <PanelHead title="压缩后活动告警" subtitle="等级优先，同等级首报早者在前">
          <span className="activity-total digits">{number(queue.count)} 条</span>
        </PanelHead>
        <div className="replay-feed activity-feed" ref={queueNode}>
          {queue.active.map((row, index) => {
            const entry = getLife(row)
            return <article className={`activity-row${index === 0 && currentPage === 0 ? ' priority-row' : ''}`} key={row.id} data-life={row.id}>
              <div className="activity-main"><div><Level level={row.first.level} /> <strong>{row.first.point}</strong></div><span>{row.first.content}</span>
                <small className="digits">首报 {row.first.time.slice(11)} · 末次 {entry.last.time.slice(11)}</small></div>
              <div className="activity-meta"><strong className="digits activity-duration" title="本轮活动持续时间">{formatDuration(entry.duration)}</strong>
                <small>活动中 · <span className="repeat" key={entry.merged}>合并 {entry.merged} 次</span></small>
                <button type="button" className="text-button" aria-label={`查看生命周期 ${row.first.point}`} onClick={() => traceLife(row)}>详情</button></div>
            </article>
          })}
          {queue.active.length === 0 && <Empty>此时刻没有活动告警</Empty>}
          {queue.recovered.length > 0 && <div className="recent-recoveries" aria-label="刚恢复的历史告警">
            {queue.recovered.map(row => {
              const recovery = getLife(row).recovery!
              const remaining = RECOVERY_DISPLAY_MS - (clock.now - recovery.timeMs)
              return <div key={row.id} style={{ opacity: Math.min(1, remaining / 1800) }}><span>已恢复</span>
                <button type="button" className="text-button" onClick={() => traceLife(row)}>{row.first.point}</button>
                <small className="digits">{recovery.time.slice(11)}</small></div>
            })}
          </div>}
        </div>
        <div className="queue-pager"><small>合并次数按本轮累计</small><div className="actions">
          <Button icon="left" aria-label="活动告警上一页" disabled={!currentPage} onClick={() => setPage(currentPage - 1)} />
          <span className="digits">{currentPage + 1} / {pages}</span>
          <Button icon="right" aria-label="活动告警下一页" disabled={currentPage + 1 >= pages} onClick={() => setPage(currentPage + 1)} />
        </div></div>
      </section>
    </div>
    <p className="replay-footnote">收到唯一匹配的恢复信号后退出活动队列，历史仍可追溯。查看或确认告警与恢复信号含义不同，优先级仅供关注，调度处置以现场规程为准。</p>
  </>
}
