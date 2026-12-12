import { useMemo, useState } from 'react'
import { formatAlarmTime, LEVELS } from '../core/model.ts'
import type { AlarmLevel } from '../core/model.ts'
import type { Run } from './data.ts'
import { bucketTrends, buildReplay, eventsThrough, replayFrame } from './presentation.ts'
import { useClock } from './Replay.tsx'
import { activityAt } from './activity.ts'
import type { ActivityIndex } from './activity.ts'
import { buildPulse, pulseAt, stormRanges } from './pulse.ts'
import { SignalPulse } from './SignalPulse.tsx'
import { Button, DecisionLabel, Empty, Level, Metric, PageHead, PanelHead, levelClass, number, percent } from './ui.tsx'

function Trend({ trend, storms, selected, onSelect }: {
  trend: ReturnType<typeof bucketTrends>; storms: ReturnType<typeof stormRanges>;
  selected: number | undefined; onSelect: (index: number | undefined) => void
}) {
  const [hover, setHover] = useState<number>()
  const { buckets, step } = trend
  const labels = [...new Set([0, .25, .5, .75, 1].map(scale => Math.round((buckets.length - 1) * scale)))]
  const max = Math.max(4, Math.ceil(Math.max(...buckets.map(b => b.raw)) / 4) * 4)
  const width = 600
  const height = 176
  const x = (index: number) => buckets.length === 1 ? width / 2 : index / (buckets.length - 1) * width
  const y = (value: number) => height - value / max * (height - 8)
  const line = (type: 'raw' | 'kept') => buckets.map((bucket, index) => `${x(index)},${y(bucket[type])}`).join(' ')
  const focusedIndex = hover ?? selected
  const focus = focusedIndex === undefined ? undefined : buckets[focusedIndex]
  const selectedBucket = selected === undefined ? undefined : buckets[selected]
  const position = (left: number, width: number, clientX: number) => Math.max(0, Math.min(
    Math.round((clientX - left) / width * (buckets.length - 1)), buckets.length - 1))
  return <section className="panel trend-panel">
    <PanelHead title="事件与告警趋势" subtitle={`每 ${number(step / 1000)} 秒一个分桶`}>
      <div className="legend"><span className="key-raw">原始事件</span><span className="key-kept">压缩后告警</span></div>
    </PanelHead>
    <div className="chart" aria-label="原始事件与压缩后告警趋势图">
      <div className="chart-y digits" aria-hidden="true">{[4, 3, 2, 1, 0].map(i => <span key={i}>{max * i / 4}</span>)}</div>
      <div className="chart-plot" onPointerLeave={() => setHover(undefined)} onPointerMove={event => {
        const box = event.currentTarget.getBoundingClientRect()
        setHover(position(box.left, box.width, event.clientX))
      }} onClick={event => {
        const box = event.currentTarget.getBoundingClientRect()
        onSelect(position(box.left, box.width, event.clientX))
      }}>
        <svg viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="none" aria-hidden="true">
          {buckets.map((bucket, index) => storms.some(range => range.start < bucket.start + step && range.end > bucket.start) &&
            <rect className="chart-storm" key={bucket.start} x={Math.max(0, x(index) - width / Math.max(1, buckets.length - 1) / 2)}
              y={0} width={Math.min(width - x(index) + (index ? width / Math.max(1, buckets.length - 1) / 2 : 0),
                width / Math.max(1, buckets.length - 1) * (index === 0 ? .5 : 1))} height={height} />)}
          {[4, 3, 2, 1, 0].map(i => <line className="gridline" key={i} x1={0} x2={width} y1={y(max * i / 4)} y2={y(max * i / 4)} />)}
          <polyline className="series-raw" points={line('raw')} /><polyline className="series-kept" points={line('kept')} />
          {buckets.length === 1 && <><circle className="dot-raw" cx={x(0)} cy={y(buckets[0]!.raw)} r={4} />
            <circle className="dot-kept" cx={x(0)} cy={y(buckets[0]!.kept)} r={4} /></>}
          {focus && focusedIndex !== undefined && <><line className="crosshair" x1={x(focusedIndex)} x2={x(focusedIndex)} y1={0} y2={height} />
            <circle className="dot-raw" cx={x(focusedIndex)} cy={y(focus.raw)} r={4} />
            <circle className="dot-kept" cx={x(focusedIndex)} cy={y(focus.kept)} r={4} /></>}
        </svg>
        {hover !== undefined && focus && <span className="chart-tooltip digits" style={{ left: `${Math.min(76, Math.max(2, x(hover) / width * 100))}%` }}>
          {formatAlarmTime(focus.start).slice(11)} <b>原始 {focus.raw} · 保留 {focus.kept}</b>
        </span>}
      </div>
      <div className="chart-x digits" aria-hidden="true">{labels.map(i => <span key={i}>{formatAlarmTime(buckets[i]!.start).slice(11)}</span>)}</div>
    </div>
    <div className="trend-control">
      <label htmlFor="trend-window">查看时间片</label>
      <input id="trend-window" type="range" min={0} max={buckets.length} value={selected === undefined ? 0 : selected + 1}
        aria-valuetext={selectedBucket ? formatAlarmTime(selectedBucket.start) : '全部时间'}
        onChange={event => onSelect(Number(event.target.value) === 0 ? undefined : Number(event.target.value) - 1)} />
      {selectedBucket ? <output className="digits">{formatAlarmTime(selectedBucket.start)} · 原始 {selectedBucket.raw} · 保留 {selectedBucket.kept}</output> : <span>全部时间</span>}
    </div>
    <details className="trend-data"><summary>分桶数据表</summary><div className="table-wrap">
      <table><thead><tr><th>开始时间</th><th>原始事件</th><th>压缩后告警</th></tr></thead><tbody>
        {buckets.map(b => <tr key={b.start}><td className="digits">{formatAlarmTime(b.start)}</td><td>{b.raw}</td><td>{b.kept}</td></tr>)}
      </tbody></table>
    </div></details>
  </section>
}

export function Overview({ run, activity, go, onTrace }: {
  run: Run; activity: ActivityIndex; go: (page: 'governance' | 'replay') => void; onTrace: (id: number, now: number) => void
}) {
  const { result, dataset } = run
  const { decisions, stats } = result
  const [level, setLevel] = useState<AlarmLevel>()
  const [bucket, setBucket] = useState<number>()
  const [following, setFollowing] = useState(false)
  const first = dataset.observation?.start ?? decisions[0]!.event.timeMs
  const last = dataset.observation?.end ?? decisions.at(-1)!.event.timeMs
  const clock = useClock(first, last, true, dataset.id === 'drill' ? 1 : 8)
  const trend = useMemo(() => bucketTrends(decisions, level), [decisions, level])
  const replay = useMemo(() => buildReplay(decisions, result.groups), [decisions, result.groups])
  const pulse = useMemo(() => buildPulse(decisions), [decisions])
  const storms = useMemo(() => stormRanges(pulse), [pulse])
  const scoped = useMemo(() => level ? decisions.filter(item => item.event.level === level) : decisions, [decisions, level])
  const counts = useMemo(() => {
    const counts = { 危急: 0, 严重: 0, 一般: 0, 提示: 0 }
    for (const group of result.groups) counts[group.level]++
    return counts
  }, [result.groups])
  const focus = bucket === undefined ? undefined : trend.buckets[bucket]
  const pulseNow = following ? clock.now : Math.min(last, focus ? focus.start + trend.step - 1 : Infinity)
  const pulseActivity = activityAt(activity, pulseNow, 0, 1)
  const pulseFrame = replayFrame(replay, pulseNow)
  const end = eventsThrough(scoped, focus ? focus.start + trend.step - 1 : Infinity)
  const recent = following ? replayFrame(replay, clock.now, level).compressed.slice(0, 5).map(row => ({
    item: row.update, key: row.group.id, repeats: row.repeats,
  })) : scoped.slice(Math.max(0, end - 5), end).reverse()
    .filter(item => !focus || item.event.timeMs >= focus.start)
    .map(item => ({ item, key: item.event.sourceLine, repeats: undefined }))
  return <>
    <PageHead title="运行总览" description={`${dataset.name} · ${dataset.source}`}>
      <Button icon="governance" onClick={() => go('governance')}>告警治理</Button>
      <Button tone="accent" icon="play" onClick={() => go('replay')}>场景回放</Button>
    </PageHead>
    <div className="metrics">
      <Metric label="原始事件" value={number(stats.inputEvents)} detail={`${number(stats.alarmEvents)} 条告警 · ${number(stats.recoveryEvents)} 条恢复`} />
      <Metric label="压缩后告警" value={number(stats.outputAlarms)} detail="保留首报" featured />
      <Metric label="减少展示记录" value={number(stats.reducedEvents)} detail={`${number(stats.mergedAlarms)} 条重复 · ${number(stats.recoveryEvents)} 条恢复`} />
      <Metric label="综合压缩率" value={percent(stats.compressionRate)} detail={`纯告警去重率 ${percent(stats.deduplicationRate)}`} />
    </div>
    <div className="overview-grid">
      <Trend trend={trend} selected={bucket} storms={storms} onSelect={index => { setBucket(index); setFollowing(false); clock.seek(clock.now) }} />
      <section className="panel distribution">
        <PanelHead title="告警级别分布" subtitle={`压缩后 ${number(stats.outputAlarms)} 条`}>
          {level && <Button tone="subtle" onClick={() => setLevel(undefined)}>清除筛选</Button>}
        </PanelHead>
        <div className="severity-list">
          {LEVELS.map(row => {
            const fraction = stats.outputAlarms === 0 ? 0 : counts[row] / stats.outputAlarms
            return <button type="button" className="severity-row" key={row} aria-pressed={row === level}
              onClick={() => setLevel(level === row ? undefined : row)}>
              <Level level={row} /><span className="bar-track"><span className={`bar-fill level-${levelClass(row)}`} style={{ width: percent(fraction) }} /></span>
              <span className="digits severity-value">{number(counts[row])} 条 <small>{percent(fraction)}</small></span>
            </button>
          })}
        </div>
        <p className="panel-note">选中一个级别，联动趋势和信息流。</p>
      </section>
    </div>
    <SignalPulse snapshot={pulseAt(pulse, pulseNow)} now={pulseNow} running={following && clock.playing} revision={clock.revision}
      sourceMode={following ? '模拟回放' : '历史预览'} rotationStart={following ? first : undefined}
      top={pulseActivity.active[0]} recent={pulseFrame.raw.find(row => pulseNow - row.event.timeMs <= 8000)} windowSeconds={run.windows.危急}
      compressionRate={pulseFrame.totals.raw ? (pulseFrame.totals.raw - pulseFrame.totals.kept) / pulseFrame.totals.raw : 0}
      action={() => go('replay')} />
    <section className="panel">
      <PanelHead title="场景信息流" subtitle={following ? `压缩后 · ${formatAlarmTime(Math.max(first, clock.now))}` :
        `${level ?? '全部级别'} · ${focus ? '所选时间片' : '最近 5 条事件'}`}>
        <Button icon={clock.playing ? 'pause' : 'play'} onClick={() => { setBucket(undefined); setFollowing(true); clock.toggle() }}>
          {clock.playing ? '暂停信息流' : '播放信息流'}
        </Button>
      </PanelHead>
      <div className="table-wrap overview-feed">
        <table><thead><tr><th>发生时间</th><th>测点</th><th>级别</th><th>事件内容</th><th>处理</th></tr></thead>
          <tbody>{recent.map(({ item, key, repeats }) => <tr key={key}>
            <td className="digits">{item.event.time}</td><td>{item.event.point}</td><td><Level level={item.event.level} /></td>
            <td className="wrap-cell">{item.event.content}</td><td>{item.groupId === null ? <DecisionLabel decision={item} /> :
              <button className="text-button" type="button" onClick={() => { if (following) clock.seek(pulseNow); onTrace(item.groupId!, pulseNow) }}><DecisionLabel decision={item} /><IconArrow /></button>}
              {repeats !== undefined && <small className="repeat overview-repeat" key={repeats}>重复 {repeats} 次</small>}</td>
          </tr>)}</tbody></table>
        {!recent.length && <Empty>当前范围没有事件</Empty>}
      </div>
    </section>
  </>
}

function IconArrow() { return <span aria-hidden="true"> ↗</span> }
