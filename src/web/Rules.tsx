import { useState } from 'react'
import { DEFAULT_WINDOWS } from '../core/compress.ts'
import type { WindowSettings } from '../core/compress.ts'
import { LEVELS } from '../core/model.ts'
import type { Run } from './data.ts'
import { Button, Level, PageHead, PanelHead, number, percent } from './ui.tsx'

const ROWS = [
  ['outputAlarms', '压缩后告警'], ['mergedAlarms', '合并重复告警'], ['recoveryEvents', '恢复事件'],
  ['compressionRate', '综合压缩率'], ['deduplicationRate', '纯告警去重率'],
] as const

export function Rules({ run, busy, onApply }: { run: Run; busy: boolean; onApply: (windows: WindowSettings) => void }) {
  const [draft, setDraft] = useState(run.windows)
  const changed = LEVELS.some(level => draft[level] !== run.windows[level])
  const isDefault = LEVELS.every(level => run.windows[level] === DEFAULT_WINDOWS[level])
  return <>
    <PageHead title="规则配置" description={`${run.dataset.name} · ${run.dataset.source}`} />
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
        <PanelHead title="窗口效果对比" subtitle={`${run.dataset.name} · 同一份 ${number(run.result.stats.inputEvents)} 条记录`} />
        <div className="table-wrap"><table className="comparison-table"><thead><tr><th>统计项</th><th>默认窗口</th><th>当前窗口</th><th>变化</th></tr></thead>
          <tbody>{ROWS.map(([key, label]) => {
            const isRate = key.endsWith('Rate')
            const format = isRate ? percent : number
            const before = run.baseline[key]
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
    <section className="panel rule-explanation"><PanelHead title="压缩规则" />
      <ol><li>按测点、告警级别和内容独立识别同一告警。</li>
        <li>窗口内保留首报，累计重复次数和最后发生时间。</li>
        <li>同测点、同级别的恢复事件唯一匹配时，清除活动状态并保留原始记录。</li></ol>
    </section>
  </>
}
