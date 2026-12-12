import { useLayoutEffect, useRef, useState } from 'react'
import { formatAlarmTime } from '../core/model.ts'
import { activityAt, formatDuration, lifecycleAt } from './activity.ts'
import type { ActivityIndex, Lifecycle } from './activity.ts'
import { Button, Empty, Level, PanelHead, number } from './ui.tsx'

export function ActivityQueue({ activity, now, revision = 0, governance = false, onTrace }: {
  activity: ActivityIndex; now: number; revision?: number; governance?: boolean; onTrace: (row: Lifecycle) => void
}) {
  const feed = useRef<HTMLDivElement>(null)
  const [pageState, setPage] = useState({ revision, page: 0 })
  const previous = useRef({ revision, positions: new Map<string, number>() })
  const requestedPage = pageState.revision === revision ? pageState.page : 0
  const pageSize = governance ? 4 : 5
  const totals = activityAt(activity, now, 0, 0)
  const pages = Math.max(1, Math.ceil(totals.count / pageSize))
  const page = Math.min(requestedPage, pages - 1)
  const { active } = activityAt(activity, now, page * pageSize, pageSize)
  const orderedIds = active.map(row => row.id).join(',')
  const getLife = (row: Lifecycle) => lifecycleAt(row, activity.decisions, totals.countThrough, now)

  useLayoutEffect(() => {
    const next = new Map<string, number>()
    const animate = previous.current.revision === revision && !window.matchMedia('(prefers-reduced-motion: reduce)').matches
    for (const node of feed.current?.querySelectorAll<HTMLElement>('[data-life]') ?? []) {
      const key = node.dataset.life!
      const position = node.offsetTop
      const from = previous.current.positions.get(key)
      if (animate && from !== undefined && from !== position) node.animate([
        { transform: `translateY(${from - position}px)` }, { transform: 'translateY(0)' },
      ], { duration: 220, easing: 'cubic-bezier(.2,.7,.3,1)' })
      next.set(key, position)
    }
    previous.current = { revision, positions: next }
  }, [orderedIds, revision])

  return <section className="panel activity-lane" id="activity-lane" aria-label={governance ? '活动告警 · 优先关注' : '压缩后活动告警'}>
    <PanelHead title={governance ? '活动告警 · 优先关注' : '压缩后活动告警'} subtitle="等级优先，同等级首报早者在前">
      <span className="activity-total digits">{number(totals.count)} 条</span>
    </PanelHead>
    {governance && <p className="panel-note digits">观察截止 {formatAlarmTime(now)} · 持续时间按数据计算</p>}
    <div className="replay-feed activity-feed" ref={feed}>
      {active.map((row, index) => {
        const entry = getLife(row)
        return <article className={`activity-row${index === 0 && page === 0 ? ' priority-row' : ''}`} key={row.id} data-life={row.id}>
          <div className="activity-main"><div><Level level={row.first.level} /> <strong>{row.first.point}</strong></div><span>{row.first.content}</span>
            <small className="digits">首报 {row.first.time.slice(11)} · 末次 {entry.last.time.slice(11)}</small></div>
          <div className="activity-meta"><strong className="digits activity-duration" title="本轮活动持续时间">{formatDuration(entry.duration)}</strong>
            <small>活动中 · <span className="repeat" key={entry.merged}>合并 {entry.merged} 次</span></small>
            <button type="button" className="text-button" aria-label={`查看生命周期 ${row.first.point}`} onClick={() => onTrace(row)}>详情</button></div>
        </article>
      })}
      {active.length === 0 && <Empty>此时刻没有活动告警</Empty>}
    </div>
    <div className="queue-pager"><small>合并次数按本轮累计</small><div className="actions">
      <Button icon="left" aria-label="活动告警上一页" disabled={!page} onClick={() => setPage({ revision, page: page - 1 })} />
      <span className="digits">{page + 1} / {pages}</span>
      <Button icon="right" aria-label="活动告警下一页" disabled={page + 1 >= pages} onClick={() => setPage({ revision, page: page + 1 })} />
    </div></div>
    <RecoveryFlow totals={totals} getLife={getLife} onTrace={onTrace} />
  </section>
}

function RecoveryFlow({ totals, getLife, onTrace }: {
  totals: ReturnType<typeof activityAt>; getLife: (row: Lifecycle) => ReturnType<typeof lifecycleAt>; onTrace: (row: Lifecycle) => void
}) {
  return <section className="recovery-flow" aria-label="Recovery Flow 告警恢复动态">
    <h3>告警恢复动态 <span>Recovery Flow</span></h3>
    <dl className="recovery-counts digits">
      <div><dt>有效恢复</dt><dd>{number(totals.ended)}</dd></div>
      <div><dt>危急已恢复</dt><dd>{number(totals.endedCritical)}</dd></div>
      <div><dt>仍在活动</dt><dd>{number(totals.count)}</dd></div>
    </dl>
    {totals.recentClosures.length ? <ul aria-label="最近有效恢复" className="recovery-list">
      {totals.recentClosures.map(row => {
        const entry = getLife(row)
        return <li key={row.id} data-recovery={row.id}><Level level={row.first.level} />
          <button type="button" className="text-button" aria-label={`追溯已恢复生命周期 ${row.first.point}`} onClick={() => onTrace(row)}>
            {row.first.point}
          </button><small className="digits">{entry.recovery!.time.slice(11)} · {formatDuration(entry.duration)}</small></li>
      })}
    </ul> : <p className="muted">观察期间暂无有效恢复</p>}
  </section>
}
