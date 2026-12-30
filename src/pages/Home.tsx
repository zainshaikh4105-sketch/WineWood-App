import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Composer } from '../components/Composer'
import { Name } from '../components/Logo'
import { SettingsPanel } from '../components/SettingsPanel'
import { Stage } from '../components/Stage'
import { useApp } from '../store'

export function Home() {
  const { job, menu } = useApp()
  const active = !!job
  // The panel starts open, and tucks itself away while there is a result to look at.
  const [idlePanel, setIdlePanel] = useState(true)
  const [workPanel, setWorkPanel] = useState(false)
  const panel = active ? workPanel : idlePanel
  const toggle = () => (active ? setWorkPanel(!workPanel) : setIdlePanel(!idlePanel))

  // The lists live in the panel, so asking for one opens it.
  useEffect(() => { if (menu) { setIdlePanel(true); setWorkPanel(true) } }, [menu])

  // The prompt box moves when a result appears or closes: slide it there from where it was.
  const row = useRef<HTMLDivElement>(null), last = useRef({ top: 0, active })
  useLayoutEffect(() => {
    const el = row.current!, top = el.getBoundingClientRect().top, was = last.current
    if (was.active !== active && !matchMedia('(prefers-reduced-motion: reduce)').matches)
      el.animate([{ transform: `translateY(${was.top - top}px)` }, { transform: 'none' }], { duration: 420, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' })
    last.current = { top, active }
  })

  return (
    <div className={active ? 'home active' : 'home'}>
      {job ? <Stage job={job} /> : (
        <div className="hero">
          <p className="tag"><span>Create</span> • <span>Explore</span> • <span>Enjoy</span><i /></p>
          <h1><Name /></h1>
          <p className="lead">Your Local AI Creation Studio</p>
        </div>
      )}
      <div className="desk-row" ref={row}>
        <Composer />
        <SettingsPanel open={panel} onToggle={toggle} />
      </div>
    </div>
  )
}
