import { useEffect, useEffectEvent, useRef, useState } from 'react'
import type { AlarmDecision } from '../core/compress.ts'
import type { Lifecycle } from './activity.ts'
import { formatDuration } from './activity.ts'
import { Icon, Modal, REASONS, number, percent } from './ui.tsx'
import type { pulseAt } from './pulse.ts'

type PulseSnapshot = ReturnType<typeof pulseAt>
const MODE = { steady: '平稳', active: '活跃', storm: '风暴' }

export function SignalPulse({ snapshot, now, running, revision, top, recent, compressionRate, windowSeconds, action,
  sourceMode = '历史预览', rotationStart }: {
  snapshot: PulseSnapshot; now: number; running: boolean; revision: number; top?: Lifecycle | undefined;
  recent?: AlarmDecision | undefined; compressionRate: number; windowSeconds: number; action: () => void
  sourceMode?: string; rotationStart?: number | undefined
}) {
  const [paused, setPaused] = useState(false)
  const [hovered, setHovered] = useState(false)
  const [focused, setFocused] = useState(false)
  const [heldRecent, setHeldRecent] = useState<AlarmDecision>()
  const [heldSlot, setHeldSlot] = useState(0)
  const [index, setIndex] = useState(0)
  const [detail, setDetail] = useState(false)
  const [sample, setSample] = useState(snapshot)
  const [leaving, setLeaving] = useState<readonly string[]>()
  const previous = useRef<readonly string[]>([])
  const { mode } = snapshot
  const engaged = hovered || focused
  const freeze = paused || engaged || detail
  const displayedRecent = freeze ? heldRecent : recent
  const slot = rotationStart === undefined ? 0 : Math.max(0, Math.floor((now - rotationStart) / 6000))
  const tipIndex = index + (freeze ? heldSlot : slot)
  function holdRecent() { if (!freeze) { setHeldRecent(recent); setHeldSlot(slot) } }
  useEffect(() => { setHeldRecent(undefined); setIndex(0); setHeldSlot(slot) }, [revision])
  const sampleLatest = useEffectEvent(() => setSample(snapshot))
  useEffect(() => {
    sampleLatest()
    if (!running || mode === 'steady') return
    const timer = window.setInterval(() => sampleLatest(), mode === 'storm' ? 2500 : 5000)
    return () => window.clearInterval(timer)
  }, [mode, revision, running])

  const high = top?.first.level === '危急' || top?.first.level === '严重'
  const urgent = mode === 'storm' || top?.first.level === '危急'
  const important = mode !== 'steady' || high
  useEffect(() => {
    if (important || freeze || rotationStart !== undefined) return
    const timer = window.setInterval(() => setIndex(current => current + 1), 6000)
    return () => window.clearInterval(timer)
  }, [important, freeze, rotationStart])

  const values = running && sample.mode === mode ? sample : snapshot
  const summaries = [
    ['SCADA 知识', '监控中心集中采集现场站点信息，可用于呈现告警、趋势和报告。'],
    ['操作提示', '在时间轴上定位异常发生时刻，可以同时比对原始上报、处理过程和活动队列。'],
    ['业务提示', '恢复信号只结束唯一匹配的异常生命周期，源记录仍可追溯。'],
    ['压缩规则', `危急窗口 ${windowSeconds} 秒。连续未恢复的异常跨窗口时仍沿用本轮首报时间。`],
    ['治理摘要', `当前观察片段综合压缩率 ${percent(compressionRate)}。`],
  ] as const
  const focus = top ? `${top.first.point} · ${top.first.content}` : ''
  const showRecent = displayedRecent !== undefined
  const priority = urgent ? 'P0' : high ? 'P1' : mode === 'active' || showRecent ? 'P2' : 'P3'
  const [label, message] = mode === 'storm' ? ['风暴摘要', `近 10 模拟秒 ${number(values.alarms)} 条告警，合并 ${number(values.merges)} 条。${top ? `重点关注 ${focus}。` : ''}`]
    : high ? [`${top.first.level}关注`, `${focus}，已持续 ${formatDuration(now - top.first.timeMs)}。${mode === 'steady' ? '当前频率平稳，异常仍活动。' : ''}`]
    : mode === 'active' ? ['告警动态', `近 10 模拟秒 ${number(values.alarms)} 条告警，合并 ${number(values.merges)} 条。${top ? `优先关注 ${focus}。` : ''}`]
    : displayedRecent ? [displayedRecent.event.type === '恢复' ? '恢复动态' : '处理动态', `${displayedRecent.event.point} · ${displayedRecent.event.content}。${REASONS[displayedRecent.reason]}。`]
    : summaries[tipIndex % summaries.length]!
  const itemKey = `${label}-${important ? top?.id ?? mode : displayedRecent?.event.sourceLine ?? tipIndex}`
  const trackMessage = useEffectEvent(() => {
    previous.current = [label, message]
  })
  useEffect(() => {
    const last = previous.current
    setLeaving(last.length ? last : undefined)
    const timeout = window.setTimeout(() => setLeaving(undefined), 360)
    return () => window.clearTimeout(timeout)
  }, [itemKey])
  useEffect(() => { trackMessage() })
  const tone = urgent ? 'urgent' : high ? 'severe' : mode
  return <>
    <section className={`signal-pulse pulse-${tone}`} aria-label="Signal Pulse 告警呼吸带" data-mode={mode} data-priority={priority}
      onPointerEnter={() => { holdRecent(); setHovered(true) }} onPointerLeave={() => setHovered(false)}
      onFocus={() => { holdRecent(); setFocused(true) }} onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) setFocused(false) }}>
      <span className="pulse-brand"><i aria-hidden="true" />Signal Pulse</span>
      <span className="pulse-state" title={`${sourceMode} · ${MODE[mode]} · ${priority}`}><span>{MODE[mode]}</span>{urgent && <Icon name="governance" size={15} />}</span>
      <div className="pulse-slot" aria-live="off">{leaving && <span key={`old-${itemKey}`} className="pulse-message pulse-exiting" aria-hidden="true">
        <strong>{leaving[0]}</strong><span>{leaving[1]}</span></span>}<span key={itemKey} className="pulse-message">
        <strong>{label}</strong><span title={message}>{message}</span>
      </span></div>
      <div className="pulse-controls">
        <button type="button" onClick={() => { holdRecent(); setDetail(true) }} aria-label="查看呼吸带完整信息" title="完整信息"><Icon name="arrow" size={15} /></button>
        <button type="button" onClick={() => { if (!paused) holdRecent(); setPaused(value => !value) }} aria-label={paused ? '继续普通提示' : '暂停普通提示'}
          title={paused ? '继续普通提示' : '暂停普通提示'}><Icon name={paused ? 'play' : 'pause'} size={15} /></button>
        <button type="button" onClick={() => { setHeldRecent(undefined); setIndex(value => value + 1) }} disabled={important} aria-label="下一条提示" title="下一条提示"><Icon name="right" size={15} /></button>
      </div>
    </section>
    {detail && <Modal title="Signal Pulse · 告警呼吸带" onClose={() => setDetail(false)}>
      <div className="pulse-detail"><p><strong>{MODE[mode]} · {priority} · {label}</strong></p><p>{message}</p>
        <p className="muted">{sourceMode} · 此处展示所选数据场景的观察结果。</p>
        <button type="button" className="text-button" onClick={() => { setDetail(false); action() }}>查看回放与活动告警 <Icon name="arrow" size={16} /></button></div>
    </Modal>}
  </>
}
