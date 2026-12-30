import { useEffect, useState } from 'react'
import { pieces } from '../lib/blocks'

/** One random part of a prompt. Its choices take turns, and all share the room of the longest so the text never jumps. */
function Spin({ options, beat }: { options: string[]; beat: number }) {
  const [at, setAt] = useState(0)
  useEffect(() => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return
    // Each one starts a little later than the one before it.
    let t = window.setTimeout(function turn() { setAt(n => n + 1); t = window.setTimeout(turn, 1900) }, 900 + beat * 260)
    return () => clearTimeout(t)
  }, [beat])
  const now = at % options.length, was = at ? (at - 1) % options.length : -1
  return <span className="spin" role="img" aria-label={`One of: ${options.join(', ')}`} title={options.join('  |  ')}>{options.map((o, i) => <i key={i} className={i === now ? 'now' : i === was ? 'was' : ''}>{o || '–'}</i>)}</span>
}

/** A prompt in which the random parts are alive. */
export function Rich({ text }: { text: string }) {
  let beat = 0
  return <>{pieces(text).map((p, i) => (typeof p === 'string' ? <span key={i}>{p}</span> : <Spin key={i} options={p} beat={beat++} />))}</>
}
