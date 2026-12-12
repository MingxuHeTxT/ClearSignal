import { useDeferredValue, useMemo, useRef, useState } from 'react'
import { filterGroups } from '../core/compress.ts'
import type { AlarmDecision } from '../core/compress.ts'
import { exportResultsCsv } from '../core/csv.ts'
import type { CsvImport } from '../core/csv.ts'
import { LEVELS } from '../core/model.ts'
import type { AlarmEvent, AlarmLevel } from '../core/model.ts'
import { simulationDefaults } from '../core/simulate.ts'
import type { SimulationParameters, SimulationPreset } from '../core/simulate.ts'
import type { Dataset, Run } from './data.ts'
import type { ActivityIndex, Lifecycle } from './activity.ts'
import { ActivityQueue } from './ActivityQueue.tsx'
import { Button, DecisionLabel, Empty, Icon, Level, Modal, PageHead, PanelHead, REASONS, TablePager, number, percent, usePage } from './ui.tsx'

type Preview = { name: string; input: CsvImport }
const FIELDS: { key: keyof SimulationParameters; label: string; min: number; max: number; step: number }[] = [
  { key: 'count', label: '记录数量', min: 1, max: 100000, step: 1 },
  { key: 'stations', label: '场站数量', min: 1, max: 100, step: 1 },
  { key: 'repeatChance', label: '连续上报概率', min: 0, max: 1, step: 0.01 },
  { key: 'recoveryChance', label: '恢复概率（每持续区间）', min: 0, max: 1, step: 0.01 },
  { key: 'seed', label: '随机种子', min: 0, max: 4_294_967_295, step: 1 },
]

function downloadResults(name: string, csv: string) {
  const url = URL.createObjectURL(new Blob(['\uFEFF', csv], { type: 'text/csv;charset=utf-8' }))
  const link = document.createElement('a')
  link.href = url
  link.download = `ClearSignal-${name.replace(/[\\/:*?"<>|]/g, '-')}-压缩结果.csv`
  link.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}

function GenerateForm({ onClose, onGenerate }: {
  onClose: () => void; onGenerate: (preset: SimulationPreset, parameters: SimulationParameters) => Promise<boolean>
}) {
  const [preset, setPreset] = useState<SimulationPreset>('regular')
  const [form, setForm] = useState(() => simulationDefaults('regular'))
  const [pending, setPending] = useState(false)
  const [message, setMessage] = useState('')
  return <Modal title="生成模拟数据" onClose={onClose} closable={!pending}>
    <form className="modal-form" onSubmit={async event => {
      event.preventDefault()
      if (form.stations > form.count) { setMessage('场站数量不能超过记录数量。'); return }
      setMessage(''); setPending(true)
      const success = await onGenerate(preset, form)
      if (success) onClose()
      else { setPending(false); setMessage('生成失败，请检查参数后重试。') }
    }}>
      <label className="field">场景模板<select value={preset} onChange={event => {
        const next = event.target.value as SimulationPreset
        setPreset(next); setForm(simulationDefaults(next))
      }}><option value="regular">常规运行</option><option value="storm">告警风暴</option><option value="pressure">压力场景</option></select></label>
      <div className="form-grid">{FIELDS.map(field => <label className="field" key={field.key}>{field.label}
        <input type="number" min={field.min} max={field.max} step={field.step} value={Number.isNaN(form[field.key]) ? '' : form[field.key]}
          required onChange={event => setForm(previous => ({ ...previous, [field.key]: event.target.valueAsNumber }))} />
      </label>)}</div>
      <p className="muted">记录数量包含恢复事件。恢复速度随异常类型和已持续时间变化。相同模板与参数可复现同一组数据。</p>
      {message && <p className="notice error" role="alert">{message}</p>}
      <div className="actions form-actions"><Button disabled={pending} onClick={onClose}>取消</Button>
        <Button type="submit" tone="accent" icon="plus" disabled={pending}>{pending ? '正在生成…' : '生成并压缩'}</Button></div>
    </form>
  </Modal>
}

function EventTable({ events, decisions }: { events: readonly AlarmEvent[]; decisions?: ReadonlyMap<number, AlarmDecision> }) {
  return <div className="table-wrap"><table><thead><tr><th>原始行</th><th>测点名称</th><th>级别</th><th>告警内容</th><th>时间</th><th>类型</th>
    {decisions && <th>处理原因</th>}</tr></thead>
    <tbody>{events.map(event => {
      const decision = decisions?.get(event.sourceLine)
      return <tr key={event.sourceLine}><td className="digits">{event.sourceLine}</td><td>{event.point}</td>
        <td><Level level={event.level} /></td><td className="wrap-cell">{event.content}</td><td className="digits">{event.time}</td><td>{event.type}</td>
        {decision && <td className="wrap-cell event-reason"><DecisionLabel decision={decision} /><small>{REASONS[decision.reason]}</small></td>}
      </tr>
    })}</tbody>
  </table></div>
}

function CsvPreview({ preview, busy, onCancel, onApply }: {
  preview: Preview; busy: boolean; onCancel: () => void; onApply: (dataset: Dataset) => void
}) {
  const { input, name } = preview
  const rows = usePage(input.issues, 6)
  const validRows = usePage(input.ok ? input.events : [], 8)
  return <section className="panel">
    <PanelHead title="CSV 导入预览" subtitle={name}>
      <div className="actions"><Button onClick={onCancel}>关闭预览</Button>{input.ok && <Button tone="accent" disabled={busy}
        onClick={() => onApply({ id: 'csv', name, source: '本地导入 CSV', events: input.events, reordered: input.reordered })}>
        使用此数据并压缩</Button>}</div>
    </PanelHead>
    {input.ok ? <>
      <p className="notice" role="status">成功识别 {number(input.events.length)} 条记录。{input.reordered && '检测到乱序时间，压缩时按时间稳定排序。'}</p>
      <EventTable events={validRows.visible} />
      <TablePager page={validRows.page} pages={validRows.pages} total={input.events.length} onPage={validRows.setPage} />
    </> : <>
      <p className="notice error" role="alert">导入校验失败。请修正以下问题后重新选择文件。</p>
      <ul className="issue-list">{rows.visible.map((issue, index) => <li key={`${issue.line}-${index}`}>第 {issue.line} 行 · {issue.message}</li>)}</ul>
      <TablePager page={rows.page} pages={rows.pages} total={input.issues.length} onPage={rows.setPage} />
    </>}
  </section>
}

export function Governance({ run, activity, busy, onPreview, onApply, onGenerate, onTrace, onLifecycle }: {
  run: Run; activity: ActivityIndex; busy: boolean; onPreview: (file: File) => Promise<CsvImport | undefined>
  onApply: (dataset: Dataset) => Promise<boolean>
  onGenerate: (preset: SimulationPreset, parameters: SimulationParameters) => Promise<boolean>
  onTrace: (id: number) => void
  onLifecycle: (row: Lifecycle, now: number) => void
}) {
  const { dataset, result } = run
  const cutoff = dataset.observation?.end ?? result.decisions.at(-1)!.event.timeMs
  const fileInput = useRef<HTMLInputElement>(null)
  const [preview, setPreview] = useState<Preview>()
  const [generating, setGenerating] = useState(false)
  const [tab, setTab] = useState<'groups' | 'raw'>('groups')
  const [level, setLevel] = useState<AlarmLevel>()
  const [query, setQuery] = useState('')
  const deferredQuery = useDeferredValue(query)
  const groups = useMemo(() => filterGroups(result.groups, { level, query: deferredQuery }), [result.groups, level, deferredQuery])
  const groupPage = usePage(groups, 10)
  const rawPage = usePage(dataset.events, 10)
  const rawDecisions = useMemo(() => tab === 'raw' ? new Map(result.decisions.map(row => [row.event.sourceLine, row])) : undefined,
    [tab, result.decisions])
  const [exportMessage, setExportMessage] = useState('')

  async function previewFile(file?: File) {
    if (!file || busy) return
    setPreview(undefined)
    const input = await onPreview(file)
    if (input) setPreview({ name: file.name, input })
  }

  return <>
    <PageHead title="告警治理" description={`${dataset.name} · ${dataset.source}`}>
      <input type="file" accept=".csv,text/csv" aria-label="CSV 文件" ref={fileInput} className="sr-only" tabIndex={-1} disabled={busy}
        onChange={event => { void previewFile(event.target.files?.[0]); event.target.value = '' }} />
      <Button icon="upload" disabled={busy} onClick={() => fileInput.current?.click()}>导入 CSV</Button>
      <Button tone="accent" icon="plus" disabled={busy} onClick={() => setGenerating(true)}>生成模拟数据</Button>
    </PageHead>
    {preview && <CsvPreview preview={preview} busy={busy} onCancel={() => setPreview(undefined)} onApply={async next => {
      if (await onApply(next)) setPreview(undefined)
    }} />}
    {dataset.reordered && <p className="notice"><Icon name="clock" /> 已按时间稳定排序。原始记录页保留 CSV 行序。</p>}
    {dataset.parameters && <details className="source-details"><summary>模拟参数</summary>
      <p>记录 {number(dataset.parameters.count)} 条 · {dataset.parameters.stations} 站 · 连续上报概率 {dataset.parameters.repeatChance} · 恢复概率 {dataset.parameters.recoveryChance} · 种子 {dataset.parameters.seed}</p>
    </details>}
    <div className="governance-workspace">
    <section className="panel governance-history" aria-label="历史压缩记录与原始事件">
      <PanelHead title="历史压缩记录" subtitle={`${number(result.stats.inputEvents)} 条原始事件 · 综合压缩率 ${percent(result.stats.compressionRate)}`} />
      <div className="table-toolbar">
        <div className="segmented" aria-label="数据视图">
          <button type="button" aria-pressed={tab === 'groups'} onClick={() => setTab('groups')}>压缩结果 <span>{number(result.groups.length)}</span></button>
          <button type="button" aria-pressed={tab === 'raw'} onClick={() => setTab('raw')}>原始记录 <span>{number(dataset.events.length)}</span></button>
        </div>
        {tab === 'groups' && <Button icon="download" disabled={!groups.length || query !== deferredQuery} onClick={() => {
          downloadResults(dataset.name, exportResultsCsv(groups)); setExportMessage(`已发起 ${number(groups.length)} 条结果的 CSV 下载。`)
        }}>导出结果 CSV</Button>}
      </div>
      {exportMessage && <p className="panel-note" role="status">{exportMessage}</p>}
      {tab === 'groups' ? <>
        <div className="filters"><Icon name="filter" /><label className="sr-only" htmlFor="alarm-search">搜索测点或内容</label>
          <input id="alarm-search" type="search" placeholder="搜索测点或内容" value={query} onChange={event => {
            setQuery(event.target.value); groupPage.setPage(1); setExportMessage('')
          }} />
          <select aria-label="告警级别" value={level ?? ''} onChange={event => {
            setLevel((event.target.value || undefined) as AlarmLevel | undefined); groupPage.setPage(1); setExportMessage('')
          }}><option value="">全部级别</option>{LEVELS.map(item => <option key={item}>{item}</option>)}</select>
        </div>
        <div className="table-wrap"><table><thead><tr><th>测点名称</th><th>级别</th><th>告警内容</th><th>首次告警</th><th>最后发生</th><th>重复</th><th>追溯</th></tr></thead>
          <tbody>{groupPage.visible.map(group => <tr key={group.id}><td>{group.point}</td><td><Level level={group.level} /></td>
            <td className="wrap-cell">{group.content}</td><td className="digits">{group.firstTime}</td>
            <td className="digits">{group.lastTime}</td><td className="digits">{group.repeatCount}</td>
            <td><button type="button" className="text-button" aria-label={`查看追溯 ${group.point} ${group.firstTime}`} onClick={() => onTrace(group.id)}>查看 <Icon name="arrow" size={15} /></button></td></tr>)}</tbody>
        </table>{!groups.length && <Empty>没有符合条件的压缩结果</Empty>}</div>
        <TablePager page={groupPage.page} pages={groupPage.pages} total={groups.length} onPage={groupPage.setPage} />
      </> : <><EventTable events={rawPage.visible} decisions={rawDecisions} />
        <TablePager page={rawPage.page} pages={rawPage.pages} total={dataset.events.length} onPage={rawPage.setPage} /></>}
    </section>
    <ActivityQueue activity={activity} now={cutoff} governance onTrace={row => onLifecycle(row, cutoff)} />
    </div>
    {generating && <GenerateForm onClose={() => setGenerating(false)} onGenerate={onGenerate} />}
  </>
}
