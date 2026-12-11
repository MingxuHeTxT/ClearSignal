import { useMemo, useState } from 'react'
import { DEFAULT_WINDOWS } from '../core/compress.ts'
import type { CompressionStats, WindowSettings } from '../core/compress.ts'
import { LEVELS } from '../core/model.ts'
import type { AlarmLevel } from '../core/model.ts'
import { buildActivity } from './activity.ts'
import type { Run } from './data.ts'
import { Button, Empty, Level, PageHead, PanelHead, number, percent } from './ui.tsx'

const ROWS = [
  ['outputAlarms', '压缩后告警'], ['mergedAlarms', '合并重复告警'], ['recoveryEvents', '恢复事件'],
  ['compressionRate', '综合压缩率'], ['deduplicationRate', '纯告警去重率'],
] as const

function WindowExample({ run }: { run: Run }) {
  const [level, setLevel] = useState<AlarmLevel | ''>('')
  const { decisions } = run.result
  const activity = useMemo(() => buildActivity(decisions), [decisions])
  const candidates = level ? activity.rows.filter(row => row.first.level === level) : activity.rows
  const sample = candidates.find(row => row.groups.length > 1 && row.merges.length > 0) ??
    candidates.find(row => row.groups.length > 1 || row.merges.length > 0) ?? candidates[0]
  const first = sample?.first
  const start = first?.timeMs ?? 0
  const windowSeconds = first ? run.windows[first.level] : 0
  const boundary = start + windowSeconds * 1000
  const next = sample?.groups[1]?.index
  const repeat = sample?.merges[0]
  const firstMerge = repeat !== undefined && (next === undefined || repeat < next) ? decisions[repeat]!.event : undefined
  const nextGroup = next === undefined ? undefined : decisions[next]!.event
  const recovery = sample?.end !== undefined && next === undefined ? decisions[sample.end]!.event : undefined
  const end = Math.max(boundary, nextGroup?.timeMs ?? start, recovery?.timeMs ?? start)
  const position = (value: number) => `${4 + 92 * (value - start) / Math.max(1000, end - start)}%`
  return <section className="panel window-example">
    <PanelHead title="实际窗口示例" subtitle={first ? `${first.point} · ${first.content}` : '按当前配置查看告警时间与窗口边界'}>
      <select aria-label="窗口示例级别" value={level} onChange={event => setLevel(event.target.value as AlarmLevel | '')}>
        <option value="">自动选例</option>{LEVELS.map(item => <option key={item}>{item}</option>)}
      </select>
    </PanelHead>
    {first ? <div className="window-example-body">
      <div className="window-track" aria-hidden="true">
        <span className="window-zone" style={{ left: position(start), right: `calc(100% - ${position(boundary)})` }} />
        <span className="window-edge" style={{ left: position(boundary) }} />
        <i className="window-first" style={{ left: position(start) }} />
        {firstMerge && <i className="window-merge" style={{ left: position(firstMerge.timeMs) }} />}
        {(nextGroup || recovery) && <i className={nextGroup ? 'window-next' : 'window-recovered'} style={{ left: position((nextGroup ?? recovery)!.timeMs) }} />}
      </div>
      <ul className="window-events digits">
        <li className="window-first">首次保留 {first.time.slice(11)}</li>
        {firstMerge && <li className="window-merge">窗口内合并 {firstMerge.time.slice(11)}</li>}
        <li className="window-edge">窗口边界 +{windowSeconds} 秒{boundary <= 8.64e15 ? ` · ${new Date(boundary).toISOString().slice(-13, -5)}` : ''}</li>
        {nextGroup && <li className="window-next">跨窗新组 {nextGroup.time.slice(11)}</li>}
        {recovery && <li className="window-recovered">收到恢复 {recovery.time.slice(11)}</li>}
      </ul>
    </div> : <Empty>此级别没有可用于展示的告警</Empty>}
  </section>
}

export function Rules({ run, previous, busy, onApply }: {
  run: Run; previous?: CompressionStats | undefined; busy: boolean; onApply: (windows: WindowSettings) => void
}) {
  const [draft, setDraft] = useState(run.windows)
  const [comparePrevious, setComparePrevious] = useState(false)
  const baseline = comparePrevious && previous ? previous : run.baseline
  const changed = LEVELS.some(level => draft[level] !== run.windows[level])
  const isDefault = LEVELS.every(level => run.windows[level] === DEFAULT_WINDOWS[level])
  return <>
    <PageHead title="规则配置" description={`${run.dataset.name} · ${run.dataset.source}`} />
    {previous && <p className="notice" role="status">已按当前窗口重新计算，同一数据集的调整前结果可供对照。</p>}
    <div className="rules-grid">
      <section className="panel">
        <PanelHead title="分级压缩窗口" subtitle="以首报为起点，达到窗口边界时建立新组。" />
        <form className="rules-form" onSubmit={event => { event.preventDefault(); onApply(draft) }}>
          {LEVELS.map(level => <div className="window-row" key={level}>
            <div><label htmlFor={`window-${level}`}><Level level={level} /><span className="sr-only">压缩窗口</span></label>
              <small>默认 {DEFAULT_WINDOWS[level]} 秒 · 当前 {run.windows[level]} 秒</small></div>
            <label className="window-input"><input id={`window-${level}`} type="number" min={0} step={1} required
              value={Number.isNaN(draft[level]) ? '' : draft[level]} onChange={event => setDraft({ ...draft, [level]: event.target.valueAsNumber })} /> 秒</label>
          </div>)}
          <div className="actions form-actions">
            <Button icon="reset" disabled={busy || (isDefault && !changed)} onClick={() => { setDraft(DEFAULT_WINDOWS); if (!isDefault) onApply(DEFAULT_WINDOWS) }}>
              恢复默认
            </Button>
            <Button type="submit" tone="accent" icon="check" disabled={busy || !changed}>应用并重新压缩</Button>
          </div>
          <p className="muted">0 秒时，该级别的每一条告警均独立保留。</p>
        </form>
      </section>
      <section className="panel">
        <PanelHead title="窗口效果对比" subtitle={`${run.dataset.name} · 同一份 ${number(run.result.stats.inputEvents)} 条记录`}>
          {previous && <select aria-label="比较基线" value={comparePrevious ? 'previous' : 'default'} onChange={event => setComparePrevious(event.target.value === 'previous')}>
            <option value="default">默认窗口</option><option value="previous">调整前窗口</option>
          </select>}
        </PanelHead>
        <div className="table-wrap"><table className="comparison-table"><thead><tr><th>统计项</th><th>{comparePrevious ? '调整前' : '默认窗口'}</th><th>当前窗口</th><th>变化</th></tr></thead>
          <tbody>{ROWS.map(([key, label]) => {
            const isRate = key.endsWith('Rate')
            const format = isRate ? percent : number
            const before = baseline[key]
            const after = run.result.stats[key]
            const delta = after - before
            const sign = delta > 0 ? '+' : ''
            return <tr key={key}><th scope="row">{label}</th><td className="digits">{format(before)}</td>
              <td className="digits selected-value">{format(after)}</td><td className="digits">
                {delta === 0 ? '—' : isRate ? `${sign}${(delta * 100).toFixed(1)} 个百分点` : `${sign}${number(delta)} 条`}
              </td></tr>
          })}</tbody></table></div>
        <p className="panel-note">综合压缩率使用原始事件作分母，纯告警去重率使用实际告警作分母。</p>
      </section>
    </div>
    <WindowExample run={run} />
    <section className="panel rule-explanation"><PanelHead title="压缩规则" />
      <ol><li>按测点、告警级别和内容独立识别同一告警。</li>
        <li>窗口内保留首报，累计重复次数和最后发生时间。</li>
        <li>同测点、同级别的恢复事件唯一匹配时，清除活动状态并保留原始记录。</li></ol>
    </section>
  </>
}
