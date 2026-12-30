import { ChevronRight, LayoutGrid, TriangleAlert } from 'lucide-react'
import { useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import type { Creation, Kind } from '../lib/types'
import type { Slot } from '../store'
import { Art, Wave } from './Art'

const GAP = 10
/** Tiles as large as they can be: tries every number of columns and keeps the best. */
function Tiles({ n, ratio, children }: { n: number; ratio: number; children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null), [fit, setFit] = useState({ cols: Math.ceil(Math.sqrt(n)), wide: 0 })
  useLayoutEffect(() => {
    const el = box.current!
    const measure = () => {
      const { clientWidth: W, clientHeight: H } = el
      let best = { cols: 1, wide: 0 }
      for (let cols = 1; cols <= n; cols++) {
        const rows = Math.ceil(n / cols), wide = Math.min((W - (cols - 1) * GAP) / cols, ((H - (rows - 1) * GAP) / rows) * ratio)
        if (wide > best.wide) best = { cols, wide: Math.floor(wide) }
      }
      setFit(old => (old.cols === best.cols && old.wide === best.wide ? old : best))
    }
    const watch = new ResizeObserver(measure)
    watch.observe(el); measure()
    return () => watch.disconnect()
  }, [n, ratio])
  return <div className="tiles" ref={box}><div style={{ gridTemplateColumns: `repeat(${fit.cols}, ${fit.wide}px)`, '--r': ratio } as CSSProperties}>{children}</div></div>
}
/** Songs have no shape of their own. */
const shape = (kind: Kind, ratio: number) => (kind === 'image' ? ratio : 1.5)

const Face = ({ c }: { c: Creation }) => (c.kind === 'image' ? <Art c={c} w={400} h={400} /> : <Wave seed={c.seed} bars={16} />)

/** All of them being made: a tile fills up, and turns into the finished thing. */
export function Making({ kind, slots, ratio }: { kind: Kind; slots: Slot[]; ratio: number }) {
  return (
    <Tiles n={slots.length} ratio={shape(kind, ratio)}>
      {slots.map((s, i) => {
        const { stage, value, max } = s.progress, part = s.state === 'done' || stage === 'finishing' ? 1 : stage === 'creating' && max ? value / max : 0
        return (
          <div key={s.id} className={`tile-slot ${kind} ${s.state}`} style={{ '--done': part, '--i': i } as CSSProperties}>
            {s.creation ? <div className="got"><Face c={s.creation} /></div>
              : s.state === 'failed' ? <TriangleAlert size={20} />
              : kind === 'image' ? <div className={s.state === 'making' ? 'dream' : 'dream rest'} aria-hidden="true"><i /><i /><i /><i /><span /></div>
              : <div className={s.state === 'making' ? 'bars' : 'bars rest'} aria-hidden="true">{Array.from({ length: 12 }, (_, b) => <i key={b} style={{ animationDelay: `-${((b * 13) % 17) / 10}s`, height: `${34 + 66 * Math.abs(Math.sin(b * 0.7 + i))}%` }} />)}</div>}
            <em>{s.state === 'making' && part > 0 && part < 1 ? `${Math.round(part * 100)}%` : i + 1}</em>
          </div>
        )
      })}
    </Tiles>
  )
}

/** All finished ones side by side. */
export function Made({ list, ratio, onOpen }: { list: Creation[]; ratio: number; onOpen: (c: Creation) => void }) {
  return (
    <Tiles n={list.length} ratio={shape(list[0].kind, ratio)}>
      {list.map((c, i) => <button key={c.id} className={`tile-slot ${c.kind} done`} style={{ '--i': i } as CSSProperties} aria-label={`Open ${c.kind === 'image' ? 'image' : 'song'} ${i + 1}`} title={c.refined} onClick={() => onOpen(c)}>
        <div className="got"><Face c={c} /></div><em>{i + 1}</em><span className="go"><ChevronRight size={17} /></span></button>)}
    </Tiles>
  )
}

/** Goes from one to another while a single one is large. */
export function Thumbs({ list, now, onPick, onAll }: { list: Creation[]; now: string; onPick: (c: Creation) => void; onAll: () => void }) {
  return (
    <div className="thumbs">
      <button className="all" title="See all" aria-label="See all" onClick={onAll}><LayoutGrid size={17} /></button>
      {list.map((c, i) => <button key={c.id} className={`${c.kind}${c.id === now ? ' on' : ''}`} aria-label={`${c.kind === 'image' ? 'Image' : 'Song'} ${i + 1}`} aria-current={c.id === now} onClick={() => onPick(c)}>{c.kind === 'image' ? <Art c={c} w={90} h={90} /> : i + 1}</button>)}
    </div>
  )
}
