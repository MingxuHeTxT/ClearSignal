import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { DEFAULT_WINDOWS } from '../core/compress.ts'
import type { CompressionStats, WindowSettings } from '../core/compress.ts'
import { formatAlarmTime } from '../core/model.ts'
import { buildActivity, lifecycleAt, formatDuration } from './activity.ts'
import type { ActivityIndex, Lifecycle } from './activity.ts'
import { eventsThrough, upperBound } from './presentation.ts'
import { SCENARIOS } from './data.ts'
import type { Run, ScenarioId, Work, WorkResult } from './data.ts'
import { Governance } from './Governance.tsx'
import { Overview } from './Overview.tsx'
import { Replay } from './Replay.tsx'
import { Rules } from './Rules.tsx'
import { Button, DecisionLabel, Icon, Level, Modal, REASONS, TablePager, usePage } from './ui.tsx'

const ROUTES = { overview: '运行总览', governance: '告警治理', replay: '场景回放', rules: '规则配置' } as const
type Route = keyof typeof ROUTES

function currentRoute(): Route {
  const route = location.hash.slice(1)
  return Object.hasOwn(ROUTES, route) ? route as Route : 'overview'
}

function perform(work: Work): Promise<WorkResult> {
  return new Promise(resolve => {
    const worker = new Worker(new URL('./processing.worker.ts', import.meta.url), { type: 'module' })
    const finish = (result: WorkResult) => { worker.terminate(); resolve(result) }
    worker.onmessage = (event: MessageEvent<WorkResult>) => finish(event.data)
    worker.onerror = () => finish({ kind: 'error', message: '无法启动本地处理模块，请重新加载页面后重试。' })
    worker.onmessageerror = () => finish({ kind: 'error', message: '无法读取处理结果，请重试。' })
    try {
      worker.postMessage(work)
    } catch {
      finish({ kind: 'error', message: '无法将数据交给本地处理模块。' })
    }
  })
}

type TraceTarget = { id: number; now?: number } | { row: Lifecycle; now: number }

function Trace({ target, run, activity, onTarget, onClose }: {
  target: TraceTarget; run: Run; activity: ActivityIndex; onTarget: (target: TraceTarget) => void; onClose: () => void
}) {
  const { result, windows } = run
  const now = target.now ?? result.decisions.at(-1)!.event.timeMs
  const live = 'row' in target
  const lifecycle = 'row' in target ? target.row : activity.history.get(target.id)!
  const group = 'id' in target ? result.groups.find(row => row.id === target.id) : undefined
  const at = eventsThrough(result.decisions, now)
  const summary = lifecycleAt(lifecycle, result.decisions, at, now)
  const [showCycle, setShowCycle] = useState(live)
  const allIndexes = showCycle ? lifecycle.events : group!.decisionIndexes
  const indexes = allIndexes.slice(0, upperBound(allIndexes.length, index => allIndexes[index]!, at - 1))
  const page = usePage(indexes, 8)
  const lastGroupEvent = !showCycle && indexes.findLast(index => result.decisions[index]!.event.type === '告警')
  return <Modal title={live ? '活动告警生命周期' : '原始告警追溯'} onClose={onClose} drawer>
    <div className="trace-context"><Level level={lifecycle.first.level} /><strong>{lifecycle.first.point}</strong><span>{lifecycle.first.content}</span>
      <span className="digits">本轮首报 {lifecycle.first.time} · 末次 {summary.last.time}</span>
      <span className="digits">本轮合并 {summary.merged} 次 · 压缩窗口 {windows[lifecycle.first.level]} 秒 · {summary.recovery ? '已恢复' : '活动中'} {formatDuration(summary.duration)}</span>
      <span className="digits">观察时点 {formatAlarmTime(now)}{summary.recovery ? ` · 恢复 ${summary.recovery.time}` : ''}</span>
      {group && typeof lastGroupEvent === 'number' && <span className="digits">本组首报 {group.firstTime} · 末次 {result.decisions[lastGroupEvent]!.event.time} · 重复 {indexes.filter(index => result.decisions[index]!.action === 'merged').length} 次</span>}
    </div>
    <div className="trace-groups"><p>关联压缩组</p><span className="digits">{summary.windows} 组</span>
      {live ? <button type="button" className="text-button" onClick={() => onTarget({ id: lifecycle.groups[summary.windows - 1]!.id, now })}>查看最近压缩组</button> :
        <span>{lifecycle.groups.slice(0, Math.min(summary.windows, 6)).map(item => `源行 ${item.id}`).join(' · ')}{summary.windows > 6 ? ' …' : ''}</span>}</div>
    {!live && <div className="trace-tabs actions"><Button tone={!showCycle ? 'accent' : 'plain'} onClick={() => { page.setPage(1); setShowCycle(false) }}>当前压缩组</Button>
      <Button tone={showCycle ? 'accent' : 'plain'} onClick={() => { page.setPage(1); setShowCycle(true) }}>完整生命周期</Button></div>}
    <div className="table-wrap"><table className="trace-table"><thead><tr><th>源行</th><th>时间</th><th>原始内容</th><th>判定及原因</th></tr></thead>
      <tbody>{page.visible.map(index => {
        const row = result.decisions[index]!
        return <tr key={index}><td className="digits">{row.event.sourceLine}</td><td className="digits">{row.event.time}</td>
          <td className="wrap-cell">{row.event.content}</td><td className="wrap-cell"><DecisionLabel decision={row} /><small>{REASONS[row.reason]}</small></td></tr>
      })}</tbody></table></div>
    <TablePager page={page.page} pages={page.pages} total={indexes.length} onPage={page.setPage} />
  </Modal>
}

export function App() {
  const [route, setRoute] = useState(currentRoute)
  const [state, setState] = useState<{ run: Run; revision: number; previous?: CompressionStats }>()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [trace, setTrace] = useState<TraceTarget>()
  const pending = useRef(false)
  const workingData = useRef<Partial<Record<'csv' | 'custom', Run>>>({})
  const run = state?.run
  const activity = useMemo(() => run ? buildActivity(run.result.decisions) : undefined, [run])

  useEffect(() => {
    function onHashChange() { setRoute(currentRoute()); setTrace(undefined); window.scrollTo(0, 0) }
    window.addEventListener('hashchange', onHashChange)
    return () => window.removeEventListener('hashchange', onHashChange)
  }, [])

  const execute = useCallback(async (work: Work) => {
    if (pending.current) return undefined
    pending.current = true
    setBusy(true); setError('')
    try {
      const response = await perform(work)
      if (response.kind === 'error') setError(response.message)
      if (response.kind === 'run') {
        const id = response.run.dataset.id
        if (id === 'csv' || id === 'custom') workingData.current[id] = response.run
        setTrace(undefined)
        setState(previous => ({ run: response.run, revision: (previous?.revision ?? 0) + 1,
          previous: work.kind === 'compress' && work.dataset === previous?.run.dataset ? previous.run.result.stats : undefined }))
      }
      return response
    } catch {
      setError('无法完成本地处理，请重试。')
      return undefined
    } finally {
      pending.current = false
      setBusy(false)
    }
  }, [])

  useEffect(() => { void execute({ kind: 'built-in', id: 'regular', windows: DEFAULT_WINDOWS }) }, [execute])

  function select(id: Run['dataset']['id']) {
    const windows = run?.windows ?? DEFAULT_WINDOWS
    if (id === 'custom' || id === 'csv') {
      const stored = workingData.current[id]
      if (stored) void execute({ kind: 'compress', dataset: stored.dataset, windows, baseline: stored.baseline })
      return
    }
    void execute({ kind: 'built-in', id, windows })
  }

  function applyWindows(windows: WindowSettings) {
    if (run) void execute({ kind: 'compress', dataset: run.dataset, windows, baseline: run.baseline })
  }

  return <div className="app-shell">
    <aside className="sidebar">
      <a className="brand" href="#overview" aria-label="清序 ClearSignal 运行总览">
        <img className="brand-mark" src="/clearsignal.svg" width="40" height="40" alt="" />
        <span><strong>清序<small>ClearSignal</small></strong></span>
      </a>
      <div className="sidebar-body">
        <div className="workspace"><Icon name="data" /><span><strong>SCADA 工作台</strong><small>告警压缩与治理</small></span></div>
        <nav aria-label="主导航">{(Object.keys(ROUTES) as Route[]).map(key => <a href={`#${key}`} key={key}
          aria-current={route === key ? 'page' : undefined}><Icon name={key} />{ROUTES[key]}</a>)}</nav>
      </div>
      <div className="sidebar-footer"><span className="status-dot" /> 本地运行</div>
    </aside>
    <div className="workspace-layout">
      <header className="topbar"><div className="breadcrumb"><span>运行工作台</span><span aria-hidden="true">/</span><strong>{ROUTES[route]}</strong></div>
        <div className="global-tools"><span className="processing" role="status">{busy ? '正在处理数据…' : ''}</span>
          <label htmlFor="global-scenario">数据场景</label><select id="global-scenario" value={run?.dataset.id ?? 'regular'} disabled={busy}
            onChange={event => select(event.target.value as ScenarioId | 'csv' | 'custom')}>
            {Object.entries(SCENARIOS).map(([id, label]) => <option value={id} key={id}>{label}</option>)}
            {(['csv', 'custom'] as const).map(id => workingData.current[id] &&
              <option value={id} key={id}>{workingData.current[id]?.dataset.name}</option>)}
          </select>
        </div>
      </header>
      <main className="main-content">
        {error && <div className="notice error" role="alert">{error} <Button tone="subtle" onClick={() => setError('')}>关闭提示</Button></div>}
        {!run || !activity ? <section className="panel empty">{busy ? '正在准备常规运行场景…' : <Button onClick={() => select('regular')}>重新加载场景</Button>}</section> :
          <div className="page-stack" key={`${route}-${state?.revision}`}>
            {route === 'overview' && <Overview run={run} activity={activity} go={page => { location.hash = page }} onTrace={(id, now) => setTrace({ id, now })} />}
            {route === 'governance' && <Governance run={run} activity={activity} busy={busy} onTrace={id => setTrace({ id })}
              onLifecycle={(row, now) => setTrace({ row, now })}
              onPreview={async file => { const response = await execute({ kind: 'preview', file }); return response?.kind === 'preview' ? response.preview : undefined }}
              onApply={async dataset => (await execute({ kind: 'compress', dataset, windows: run.windows }))?.kind === 'run'}
              onGenerate={async (preset, parameters) => (await execute({ kind: 'simulate', preset, parameters, windows: run.windows }))?.kind === 'run'} />}
            {route === 'replay' && <Replay run={run} activity={activity} onDemo={() => select('demo')} onDrill={() => select('drill')}
              onGroup={(id, now) => setTrace({ id, now })} onLifecycle={(row, now) => setTrace({ row, now })} />}
            {route === 'rules' && <Rules run={run} previous={state?.previous} busy={busy} onApply={applyWindows} />}
          </div>}
        {run && activity && trace !== undefined && <Trace key={'row' in trace ? `life-${trace.row.id}` : `group-${trace.id}`}
          target={trace} run={run} activity={activity} onTarget={setTrace} onClose={() => setTrace(undefined)} />}
      </main>
    </div>
  </div>
}
