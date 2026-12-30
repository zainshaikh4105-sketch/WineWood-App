import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react'
import { usePresence } from './usePresence'

const GAP = 9

/** A small menu that opens on the roomier side, animates both ways, and closes on an outside click or Escape. */
export function usePopover(float = false) {
  const [open, setOpen] = useState(false)
  const [place, setPlace] = useState<{ side: 'up' | 'down'; style: CSSProperties }>({ side: 'up', style: {} })
  const ref = useRef<HTMLDivElement>(null)
  const { shown, leaving } = usePresence(open)
  useLayoutEffect(() => {
    if (!open || !ref.current) return
    const pop = ref.current.querySelector<HTMLElement>('.menu')
    if (!float || !pop) {
      // The menu hangs off its positioned parent.
      const host = pop?.offsetParent ?? ref.current
      const me = host.getBoundingClientRect(), room = (ref.current.closest('.page') ?? document.documentElement).getBoundingClientRect()
      const above = me.top - room.top - GAP - 4, below = room.bottom - me.bottom - GAP - 10
      const side = above >= below ? 'up' : 'down'
      setPlace({ side, style: { maxHeight: Math.min(400, Math.max(150, side === 'up' ? above : below)), right: Math.min(0, Math.round(me.right - (pop?.offsetWidth ?? 0) - room.left - 10)) } })
      return
    }
    // Drawn above everything, because the card it opens from cuts off what leaves it. It follows its button while the card moves.
    if (!pop.matches(':popover-open')) pop.showPopover()
    const button = ref.current.querySelector('button')!
    let frame = 0, last = ''
    const follow = () => {
      const me = button.getBoundingClientRect(), wide = pop.offsetWidth, now = [me.left, me.top, me.width, wide, innerWidth, innerHeight].map(Math.round).join()
      if (now !== last) {
        last = now
        const above = me.top - GAP - 10, below = innerHeight - me.bottom - GAP - 10, side = above >= below ? 'up' : 'down'
        setPlace({ side, style: { position: 'fixed', margin: 0, right: 'auto', left: Math.max(10, Math.min(innerWidth - wide - 10, me.left)), maxWidth: 'calc(100vw - 20px)', maxHeight: Math.min(400, Math.max(150, side === 'up' ? above : below)),
          ...(side === 'up' ? { top: 'auto', bottom: innerHeight - me.top + GAP } : { bottom: 'auto', top: me.bottom + GAP }) } })
      }
      frame = requestAnimationFrame(follow)
    }
    follow()
    return () => cancelAnimationFrame(frame)
  }, [open, float])
  useEffect(() => {
    if (!open) return
    const down = (e: PointerEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false) }
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') { setOpen(false); ref.current?.querySelector('button')?.focus() } }
    addEventListener('pointerdown', down); addEventListener('keydown', key)
    return () => { removeEventListener('pointerdown', down); removeEventListener('keydown', key) }
  }, [open])
  return { open, setOpen, ref, shown, menu: { ...(float && { popover: 'manual' as const }), className: `pop menu ${place.side}${leaving ? ' leaving' : ''}`, style: place.style, inert: leaving } }
}
