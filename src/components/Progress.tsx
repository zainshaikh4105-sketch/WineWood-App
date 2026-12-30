import { Check, X } from 'lucide-react'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { isCloud } from '../lib/models'
import type { Kind } from '../lib/types'
import { useApp, type Job, type Slot } from '../store'
import { usePresence } from './usePresence'

interface View { steps: string[]; at: number; part: number | null; note: string }

const ORDER = ['loading', 'reading', 'creating', 'finishing']
const thing: Record<Kind, string> = { image: 'Creating image', music: 'Creating music' }

/** Where a running job stands. `part` is how far through the current step it is, when that is really known. */
function read(job: Job): View | null {
  if (job.stage !== 'refining' && job.stage !== 'check' && job.stage !== 'making') return null
  const cloud = isCloud(job.req.modelId)
  const first = job.stage !== 'making' || job.checked ? ['Refining prompt', ...(job.req.settings.check || job.stage === 'check' ? ['Your check'] : [])] : []
  const steps = [...first, ...(cloud ? ['Creating in the cloud'] : ['Loading model', 'Reading prompt', thing[job.req.kind], 'Finishing']), 'Ready']
  const n = job.stage === 'making' ? job.slots.length : job.req.settings.count
  const batch = [...first, `Creating ${n} ${job.req.kind === 'image' ? 'images' : 'songs'}`, 'Ready'], plan = n > 1 ? batch : steps
  if (job.stage === 'refining') return { steps: plan, at: 0, part: null, note: '' }
  if (job.stage === 'check') return { steps: plan, at: 1, part: null, note: 'Waiting for you' }
  if (n > 1) {
    const share = ({ state, progress: p }: Slot) => (state === 'done' || state === 'failed' ? 1 : p.stage === 'finishing' ? 0.95 : p.stage === 'creating' && p.max ? 0.1 + 0.8 * (p.value / p.max) : 0)
    return {
      steps: batch, at: first.length,
      part: job.slots.reduce((sum, s) => sum + share(s), 0) / n, note: `${job.slots.filter(s => s.state === 'done').length} of ${n} ready`,
    }
  }
  const { stage, value, max } = job.slots[0].progress
  return {
    steps, at: first.length + Math.max(0, ORDER.indexOf(stage)), part: max ? value / max : null,
    note: stage === 'waiting' ? 'Waiting to start' : max ? `Step ${value} of ${max}` : '',
  }
}

const clock = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`

/** The bar down the right side. It slides in when something is being made, and away again shortly after. */
export function Progress() {
  const { job, page, setPage } = useApp()
  const now = job && read(job), failed = job?.stage === 'failed'
  const last = useRef<View | null>(null), from = useRef(0)
  const [ready, setReady] = useState(false), [secs, setSecs] = useState(0)
  const running = !!now, working = job?.stage === 'refining' || job?.stage === 'making'

  useLayoutEffect(() => {
    if (running) { setReady(false); return }
    // Only something just made ends in Done. Opening an older creation simply puts the bar away.
    if (job?.stage !== 'done' || !job.fresh || !last.current) { if (job?.stage !== 'failed') { last.current = null; setReady(false) } return }
    setReady(true)
    const t = setTimeout(() => { setReady(false); last.current = null }, 2600)
    return () => clearTimeout(t)
  }, [running, job])
  useEffect(() => {
    if (!working) return
    from.current = Date.now(); setSecs(0)
    const t = setInterval(() => setSecs(Math.floor((Date.now() - from.current) / 1000)), 500)
    return () => clearInterval(t)
  }, [working])

  if (now) last.current = now
  const { shown, leaving } = usePresence(running || ready || (failed && !!last.current), 460)
  // Hold the final picture while the bar slides out.
  const frozen = useRef<View | null>(null)
  if (last.current) frozen.current = last.current
  const v = frozen.current
  if (!shown || !v) return null

  const at = ready || (leaving && job?.stage === 'done' && job.fresh) ? v.steps.length - 1 : v.at
  const waiting = job?.stage === 'check'
  return (
    <aside className={`rail${leaving ? ' leaving' : ''}${failed ? ' failed' : ''}${waiting ? ' waiting' : ''}`} aria-label="Progress">
      <div className="card rail-card">
        <header><b>{failed ? 'Stopped' : ready ? 'Done' : 'Progress'}</b>{!waiting && <time>{clock(secs)}</time>}</header>
        <ol role="progressbar" aria-valuemin={0} aria-valuemax={v.steps.length - 1} aria-valuenow={at} aria-valuetext={[v.steps[at], v.note].filter(Boolean).join(', ')}>
          {v.steps.map((name, i) => {
            const state = i < at || (i === at && i === v.steps.length - 1) ? 'past' : i === at ? 'now' : 'next'
            return (
              <li key={name} className={state}>
                <span className="node">{state === 'past' ? <Check size={12} strokeWidth={3.4} /> : failed && state === 'now' ? <X size={12} strokeWidth={3.4} /> : <i />}</span>
                {i < v.steps.length - 1 && <span className={state === 'now' && v.part == null && !failed ? 'pipe flow' : 'pipe'}><i style={{ scale: `1 ${state === 'past' ? 1 : state === 'now' ? v.part ?? 0 : 0}` }} /></span>}
                <span className="what"><b>{name}</b>{state === 'now' && v.note && !failed && <small>{v.note}</small>}</span>
                {state === 'now' && v.part != null && !failed && <em>{Math.round(v.part * 100)}%</em>}
              </li>
            )
          })}
        </ol>
        {page !== 'home' && !leaving && <button className="pill" onClick={() => setPage('home')}>Show it</button>}
      </div>
    </aside>
  )
}
