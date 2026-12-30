import { Shuffle, Sparkles, WandSparkles, type LucideIcon } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import type { Settings } from '../lib/types'
import { useApp } from '../store'
import { Rich } from './Spin'

type Style = Settings['style']
const STYLES: { id: Style; name: string; note: string; icon: LucideIcon; demo: Record<'image' | 'music', string> }[] = [
  { id: 'normal', name: 'Normal prompt', note: 'One finished prompt, rich in detail', icon: Sparkles,
    demo: { image: 'A fox in a snowy forest at dawn, soft light, frost in the air', music: 'Warm acoustic ballad, soft guitar, gentle voice, slow tempo' } },
  { id: 'random', name: 'Random mix', note: 'Parts that change with every generation', icon: Shuffle,
    demo: { image: 'A fox in a {snowy|misty|sunny|rainy} forest at {dawn|noon|dusk|midnight}', music: '{Warm|Dreamy|Bright} ballad with {soft guitar|piano|strings|flute}, {slow|swaying|lively}' } },
]

/** Asks how the AI should refine the prompt, and starts it. */
export function RefineDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { kind, prompt, setPrompt, settings, act, llm, ollama, provider } = useApp()
  const ref = useRef<HTMLDialogElement>(null), box = useRef<HTMLTextAreaElement>(null)
  const [style, setStyle] = useState<Style>(settings.style)
  useEffect(() => {
    if (!open) { ref.current?.close(); return }
    setStyle(settings.style); ref.current?.showModal()
    const el = box.current
    el?.focus(); el?.setSelectionRange(el.value.length, el.value.length)
  }, [open]) // eslint-disable-line react-hooks/exhaustive-deps
  const go = () => { if (prompt.trim()) { onClose(); act('refine', style) } }
  return (
    <dialog ref={ref} className="card refine-box" aria-labelledby="refine-title" onClose={onClose} onPointerDown={e => { if (e.target === e.currentTarget) onClose() }}>
      {open && <div className="refine-in">
        <header><span className="face"><WandSparkles size={21} /></span><div><h2 id="refine-title">Refine your prompt</h2><p>Give a few words or a whole idea. The AI writes the full prompt{kind === 'music' && ' and the lyrics'}.</p></div></header>
        <textarea ref={box} aria-label="Your ideas" rows={4} value={prompt} placeholder="Keywords, ideas or instructions" onChange={e => setPrompt(e.target.value)}
          onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); go() } }} />
        <div className="styles" role="radiogroup" aria-label="What the AI writes">
          {STYLES.map(s => (
            <button key={s.id} role="radio" aria-checked={style === s.id} className={style === s.id ? 'style on' : 'style'} onClick={() => setStyle(s.id)} tabIndex={style === s.id ? 0 : -1}
              onKeyDown={e => { if (e.key.startsWith('Arrow')) { e.preventDefault(); setStyle(s.id === 'normal' ? 'random' : 'normal'); ((e.currentTarget.nextElementSibling ?? e.currentTarget.previousElementSibling) as HTMLElement).focus() } }}>
              <span className="style-name"><s.icon size={17} /><b>{s.name}</b><i className="tick" /></span>
              <small>{s.note}</small>
              <span className="demo" aria-hidden="true"><Rich text={s.demo[kind]} /></span>
            </button>
          ))}
        </div>
        <footer>
          <small>Refined by {llm === 'local' ? ollama || 'an Ollama model' : provider || 'FreeLLMAPI'}</small>
          <button className="pill" onClick={onClose}>Cancel</button>
          <button className="primary refine" disabled={!prompt.trim()} onClick={go}><WandSparkles size={16} />Refine</button>
        </footer>
      </div>}
    </dialog>
  )
}
