import { useEffect, useMemo, useState } from 'react'
import { formatAlarmTime } from '../core/model.ts'
import type { Run } from './data.ts'
import { buildReplay, replayFrame } from './presentation.ts'
import { Button, DecisionLabel, Empty, Level, Metric, PageHead, PanelHead, REASONS, number } from './ui.tsx'

export function useClock(first: number, last: number, fromEnd = false) {
  const [now, setNow] = useState(fromEnd ? last : first - 1)
  const [playing, setPlaying] = useState(false)
  const [speed, setSpeed] = useState(8)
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
  return { now, playing, speed, setSpeed,
    toggle() { if (!playing && now >= last) setNow(first - 1); setPlaying(!playing) },
    reset() { setPlaying(false); setNow(first - 1) },
    seek(time: number) { setPlaying(false); setNow(time) },
  }
}

export function Replay({ run }: { run: Run }) {
  const { result, dataset } = run
  const replay = useMemo(() => buildReplay(result.decisions, result.groups), [result])
  const first = result.decisions[0]!.event.timeMs
  const last = result.decisions.at(-1)!.event.timeMs
  const clock = useClock(first, last)
  const frame = replayFrame(replay, clock.now)
  const totals = frame.totals
  const initial = first - 1
  const span = last - initial
  const divisions = Math.min(span, 1000)
  return <>
    <PageHead title="场景回放" description={`${dataset.name} · ${dataset.source}`} />
    <section className="panel replay-controls" aria-label="回放控制">
      <div className="replay-toolbar">
        <div className="actions"><Button tone="accent" icon={clock.playing ? 'pause' : 'play'} onClick={clock.toggle}>
          {clock.playing ? '暂停' : '播放'}
        </Button><Button icon="reset" onClick={clock.reset}>重置</Button>
          <label className="speed-control">倍速 <select aria-label="倍速" value={clock.speed}
            onChange={event => clock.setSpeed(Number(event.target.value))}>
            {[1, 4, 8, 16, 32, 64, 128].map(speed => <option value={speed} key={speed}>{speed}×</option>)}
          </select></label></div>
        <div className="clock digits">{formatAlarmTime(Math.max(first, clock.now))}</div>
      </div>
      <input className="timeline" type="range" aria-label="回放时间轴" min={0} max={divisions} step={1}
        value={Math.round((clock.now - initial) / span * divisions)} aria-valuetext={formatAlarmTime(Math.max(first, clock.now))}
        onChange={event => clock.seek(initial + Math.round(Number(event.target.value) / divisions * span))} />
      <div className="timeline-labels digits"><span>{formatAlarmTime(first)}</span><span>{formatAlarmTime(last)}</span></div>
    </section>
    <div className="metrics metrics-compact" aria-label="回放累计统计">
      <Metric label="已回放事件" value={number(totals.raw)} detail={`全场景 ${number(result.stats.inputEvents)} 条`} />
      <Metric label="已保留告警" value={number(totals.kept)} detail="累计首报" featured />
      <Metric label="已合并重复" value={number(totals.merged)} detail="仍保留原始记录" />
      <Metric label="已回放恢复" value={number(totals.recoveries)} detail="包含未匹配的恢复" />
    </div>
    <div className="two-col replay-grid">
      <section className="panel">
        <PanelHead title="原始信息流" subtitle="最近 6 条原始事件" />
        <div className="replay-feed">{frame.raw.length ? frame.raw.map(item => <div className="feed-card" key={item.event.sourceLine}>
          <div className="feed-card-main"><strong>{item.event.point}</strong><span>{item.event.content}</span>
            {item.groupId === null && <small title={REASONS[item.reason]}>{REASONS[item.reason]}</small>}
          </div>
          <div className="feed-card-end"><span className="digits muted">{item.event.time.slice(11)}</span>
            <Level level={item.event.level} /><span className="muted">{item.event.type}</span></div>
        </div>) : <Empty>播放或拖动时间轴以查看原始事件</Empty>}</div>
      </section>
      <section className="panel">
        <PanelHead title="压缩后信息流" subtitle="重复更新原卡片，恢复短暂保留" />
        <div className="replay-feed">{frame.compressed.length ? frame.compressed.map(row => <div className={`feed-card${row.recovered ? ' feed-recovered' : ''}`}
          key={row.group.id}>
          <div className="feed-card-main"><strong>{row.group.point}</strong><span>{row.group.content}</span>
            <small title={REASONS[row.update.reason]}>{REASONS[row.update.reason]}</small></div>
          <div className="feed-card-end"><Level level={row.group.level} /><DecisionLabel decision={row.update} />
            <span className="repeat" key={row.repeats}>重复 {row.repeats} 次</span></div>
        </div>) : <Empty>当前时刻没有展示中的告警组</Empty>}</div>
      </section>
    </div>
  </>
}
