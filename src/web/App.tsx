import { useCallback, useEffect, useRef, useState } from 'react'
import { DEFAULT_WINDOWS } from '../core/compress.ts'
import type { CompressionResult, WindowSettings } from '../core/compress.ts'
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

function Trace({ id, result, onClose }: { id: number; result: CompressionResult; onClose: () => void }) {
  const group = result.groups.find(row => row.id === id)!
  const page = usePage(group.decisionIndexes, 8)
  return <Modal title="原始告警追溯" onClose={onClose}>
    <div className="trace-context"><Level level={group.level} /><strong>{group.point}</strong><span>{group.content}</span>
      <span className="digits">首次 {group.firstTime} · 末次 {group.lastTime} · 重复 {group.repeatCount} 次</span></div>
    <div className="table-wrap"><table className="trace-table"><thead><tr><th>源行</th><th>时间</th><th>原始内容</th><th>判定及原因</th></tr></thead>
      <tbody>{page.visible.map(index => {
        const row = result.decisions[index]!
        return <tr key={index}><td className="digits">{row.event.sourceLine}</td><td className="digits">{row.event.time}</td>
          <td className="wrap-cell">{row.event.content}</td><td className="wrap-cell"><DecisionLabel decision={row} /><small>{REASONS[row.reason]}</small></td></tr>
      })}</tbody></table></div>
    <TablePager page={page.page} pages={page.pages} total={group.decisionIndexes.length} onPage={page.setPage} />
  </Modal>
}

export function App() {
  const [route, setRoute] = useState(currentRoute)
  const [state, setState] = useState<{ run: Run; revision: number }>()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [trace, setTrace] = useState<number>()
  const pending = useRef(false)
  const workingData = useRef<Partial<Record<'csv' | 'custom', Run>>>({})
  const run = state?.run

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
        setState(previous => ({ run: response.run, revision: (previous?.revision ?? 0) + 1 }))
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
        <span className="brand-mark" aria-hidden="true"><i /><i /><i /></span>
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
        {!run ? <section className="panel empty">{busy ? '正在准备常规运行场景…' : <Button onClick={() => select('regular')}>重新加载场景</Button>}</section> :
          <div className="page-stack" key={`${route}-${state?.revision}`}>
            {route === 'overview' && <Overview run={run} go={page => { location.hash = page }} onTrace={setTrace} />}
            {route === 'governance' && <Governance run={run} busy={busy} onTrace={setTrace}
              onPreview={async file => { const response = await execute({ kind: 'preview', file }); return response?.kind === 'preview' ? response.preview : undefined }}
              onApply={async dataset => (await execute({ kind: 'compress', dataset, windows: run.windows }))?.kind === 'run'}
              onGenerate={async (preset, parameters) => (await execute({ kind: 'simulate', preset, parameters, windows: run.windows }))?.kind === 'run'} />}
            {route === 'replay' && <Replay run={run} />}
            {route === 'rules' && <Rules run={run} busy={busy} onApply={applyWindows} />}
          </div>}
        {run && trace !== undefined && <Trace id={trace} result={run.result} onClose={() => setTrace(undefined)} />}
      </main>
    </div>
  </div>
}
