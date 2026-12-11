import { useEffect, useRef, useState } from 'react'
import type { ButtonHTMLAttributes, ReactNode } from 'react'
import type { AlarmDecision } from '../core/compress.ts'
import type { AlarmLevel } from '../core/model.ts'

const paths = {
  overview: 'M5 18v-5m7 5V6m7 12V9M3 21h18',
  governance: 'M18 8a6 6 0 0 0-12 0c0 7-3 8-3 8h18s-3-1-3-8m-8 12a2 2 0 0 0 4 0',
  replay: 'M5 4h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2Zm5 4 5 4-5 4Z',
  rules: 'M4 6h16M4 12h16M4 18h16M8 4v4m8 2v4m-6 2v4',
  upload: 'M12 16V3m-5 5 5-5 5 5M4 16v4h16v-4',
  download: 'M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4',
  data: 'M4 7c0-2 4-3 8-3s8 1 8 3-4 3-8 3-8-1-8-3Zm0 0v10c0 2 4 3 8 3s8-1 8-3V7M4 12c0 2 4 3 8 3s8-1 8-3',
  plus: 'M12 5v14M5 12h14',
  filter: 'M4 6h16M7 12h10m-7 6h4',
  arrow: 'M5 12h14m-5-5 5 5-5 5',
  close: 'm6 6 12 12M18 6 6 18',
  play: 'm8 5 11 7-11 7Z',
  pause: 'M9 5v14m6-14v14',
  reset: 'M4 11a8 8 0 1 1 1.7 6M4 5v6h6',
  check: 'm5 12 4 4L19 6',
  clock: 'M12 7v5l3 2m6-2a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z',
  left: 'm15 5-7 7 7 7',
  right: 'm9 5 7 7-7 7',
} as const

export type IconName = keyof typeof paths
export function Icon({ name, size = 18 }: { name: IconName; size?: number }) {
  return <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor"
    strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round"><path d={paths[name]} /></svg>
}

export function Button({ children, icon, tone = 'plain', className = '', ...props }: ButtonHTMLAttributes<HTMLButtonElement> & {
  icon?: IconName; tone?: 'plain' | 'accent' | 'subtle'
}) {
  return <button type="button" className={`button button-${tone} ${className}`} {...props}>
    {icon && <Icon name={icon} />}{children}
  </button>
}

export function PageHead({ title, description, children }: { title: string; description: string; children?: ReactNode }) {
  return <div className="page-head"><div><h1>{title}</h1><p>{description}</p></div>
    {children && <div className="actions">{children}</div>}</div>
}

export function PanelHead({ title, subtitle, children }: { title: string; subtitle?: string; children?: ReactNode }) {
  return <div className="panel-head"><div><h2>{title}</h2>{subtitle && <p>{subtitle}</p>}</div>{children}</div>
}

const LEVEL_CLASS = { 危急: 'critical', 严重: 'severe', 一般: 'general', 提示: 'notice' }
export const levelClass = (level: AlarmLevel) => LEVEL_CLASS[level]
export function Level({ level }: { level: AlarmLevel }) {
  return <span className={`level level-${levelClass(level)}`}>{level}</span>
}

export const number = (value: number) => value.toLocaleString('zh-CN')
export const percent = (value: number) => `${(value * 100).toFixed(1)}%`

export function Metric({ label, value, detail, featured = false }: {
  label: string; value: string; detail: string; featured?: boolean
}) {
  return <div className={`metric${featured ? ' metric-featured' : ''}`}>
    <span>{label}</span><strong>{value}</strong><small>{detail}</small>
  </div>
}

const ACTION_LABEL = { kept: '保留', merged: '合并', 'recovery-cleared': '已恢复', 'recovery-unmatched': '恢复未匹配' }
export const REASONS: Record<AlarmDecision['reason'], string> = {
  'first-alarm': '同一身份首次告警', 'window-ended': '已到固定窗口右边界，建立新组',
  'after-recovery': '状态已恢复，本次重新触发', 'within-window': '同测点、级别及内容，仍在首报窗口内',
  'matched-recovery': '唯一匹配活动告警，清除压缩状态', 'no-active-match': '没有对应的活动告警',
  'ambiguous-recovery': '命中多个候选，保留各组状态',
}

export function DecisionLabel({ decision }: { decision: AlarmDecision }) {
  return <span className={`decision decision-${decision.action}`}>{ACTION_LABEL[decision.action]}</span>
}

export function Empty({ children }: { children: ReactNode }) { return <div className="empty">{children}</div> }

export function TablePager({ page, pages, total, onPage }: {
  page: number; pages: number; total: number; onPage: (page: number) => void
}) {
  return <div className="pager"><span>共 {number(total)} 条</span><div className="actions">
    <Button icon="left" aria-label="上一页" disabled={page <= 1} onClick={() => onPage(page - 1)} />
    <span className="digits">{page} / {pages}</span>
    <Button icon="right" aria-label="下一页" disabled={page >= pages} onClick={() => onPage(page + 1)} />
  </div></div>
}

export function usePage<T>(rows: readonly T[], size: number) {
  const [requested, setPage] = useState(1)
  const pages = Math.max(1, Math.ceil(rows.length / size))
  const page = Math.min(requested, pages)
  return { page, pages, setPage, visible: rows.slice((page - 1) * size, page * size) }
}

export function Modal({ title, onClose, children, closable = true, drawer = false }: {
  title: string; onClose: () => void; children: ReactNode; closable?: boolean; drawer?: boolean
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const trigger = document.activeElement
    dialog.current?.showModal()
    return () => {
      if (trigger instanceof HTMLElement && trigger.isConnected && !document.querySelector('dialog[open]')) {
        trigger.focus({ preventScroll: true })
      }
    }
  }, [])
  return <dialog ref={dialog} className={drawer ? 'detail-drawer' : undefined} aria-label={title} onCancel={event => { event.preventDefault(); if (closable) onClose() }}>
    <PanelHead title={title}><Button icon="close" aria-label="关闭" disabled={!closable} onClick={onClose} /></PanelHead>{children}
  </dialog>
}
