import { Bookmark, Check, Pencil, Play, RefreshCw, RotateCcw, TriangleAlert, X, Wrench } from 'lucide-react'
import { useEffect, useState, type CSSProperties, type ReactNode } from 'react'
import { parts } from '../lib/blocks'
import { modelName } from '../lib/models'
import type { Attachment, Creation, Kind, Refined, Settings } from '../lib/types'
import { useApp, useCreation, type Job } from '../store'
import { Art, useTrueSize } from './Art'
import { Made, Making, Thumbs } from './Batch'
import { Player } from './Player'
import { Save } from './Save'
import { Rich } from './Spin'

const ratio = (s: Settings) => { const [w, h] = s.resolution.split(' × ').map(Number); return w / h }
const plain = (r: Refined) => r.parts.map(p => p.text).join('')

/** The one layout every step shares: the picture or the sound on the left, the words that make it on the right. */
function Frame({ name, label, view, caption, words, foot, onClose, role, live }: {
  name: string; label: string; view: ReactNode; caption?: ReactNode; words: ReactNode; foot: ReactNode; onClose: () => void; role?: string; live?: CSSProperties
}) {
  return (
    <section className={`card stage work ${name}`} aria-label={label} role={role} style={live}>
      <div className="view"><div className="canvas">{view}</div>{caption && <div className="caption" role="status">{caption}</div>}</div>
      <div className="about">
        <button className="icon" aria-label="Close" onClick={onClose}><X size={18} /></button>
        <div className="words">{words}</div>
        <footer>{foot}</footer>
      </div>
    </section>
  )
}

function Yours({ prompt, files = [] }: { prompt: string; files?: Attachment[] }) {
  // A long prompt folds, so the refined one stays in view below it.
  const [all, setAll] = useState(false), long = prompt.length > 170 || prompt.split('\n').length > 3
  return (
    <div className="said"><h3>Your prompt</h3><p className={long && !all ? 'yours short' : 'yours'}>{prompt}</p>
      {long && <button className="link" aria-expanded={all} onClick={() => setAll(!all)}>{all ? 'Show less' : 'Show all'}</button>}
      {files.length > 0 && <div className="sent">{files.map(f => f.url ? <img key={f.id} src={f.url} alt={f.name} title={f.name} /> : <span key={f.id}>{f.name}</span>)}</div>}</div>
  )
}
function Told({ text, lyrics }: { text?: string; lyrics?: string }) {
  return <>
    {text && <div className="told"><h3>Refined prompt</h3><p className="new"><Rich text={text} /></p></div>}
    {lyrics && <div className="sung"><h3>Lyrics</h3><p className="lyrics">{lyrics}</p></div>}
  </>
}

/** A picture coming into focus, or a sound taking shape. It rests until the making starts. */
function Dream({ kind, settings, awake }: { kind: Kind; settings: Settings; awake: boolean }) {
  if (kind === 'music') return (
    <div className={awake ? 'bars' : 'bars rest'} aria-hidden="true">{Array.from({ length: 30 }, (_, i) => <i key={i} style={{ animationDuration: `${0.8 + ((i * 7) % 9) / 10}s`, animationDelay: `-${((i * 13) % 17) / 10}s`, height: `${34 + 66 * Math.abs(Math.sin(i * 0.55))}%` }} />)}</div>
  )
  return <div className={awake ? 'dream sized' : 'dream sized rest'} style={{ '--r': ratio(settings) } as CSSProperties} aria-hidden="true"><i /><i /><i /><i /><span /></div>
}

function CheckPrompt({ job }: { job: Extract<Job, { stage: 'check' }> }) {
  const { refine, make, cancel, settings: { count } } = useApp()
  const { req, refined, attempt } = job, original = plain(refined)
  const [text, setText] = useState(original)
  const [lyrics, setLyrics] = useState(refined.lyrics)
  const [editing, setEditing] = useState(false)
  const mix = parts(text), many = count > 1, what = req.kind === 'image' ? (many ? `${count} images` : 'image') : many ? `${count} songs` : 'music'
  return (
    <Frame name={`check ${req.kind}`} label="Check your prompt" onClose={cancel}
      view={<Dream kind={req.kind} settings={req.settings} awake={false} />}
      caption={<><h2>Check your prompt</h2><p>{mix ? `${mix} ${mix === 1 ? 'part changes' : 'parts change'} by chance, ${many ? `so your ${what} all differ` : 'every time you generate'}` : `Your ${what} ${many ? 'start' : 'starts'} when you say so`}</p></>}
      words={<>
        <Yours prompt={req.prompt} files={req.attachments} />
        <div className="told"><h3>Refined prompt</h3>
          {editing ? <textarea id="refined" aria-label="Refined prompt" value={text} autoFocus onChange={e => setText(e.target.value)} />
            : <p className="new fresh">{text === original && !mix ? refined.parts.map((p, i) => (p.added ? <mark key={i}>{p.text}</mark> : <span key={i}>{p.text}</span>)) : <Rich text={text} />}</p>}
          {editing && mix > 0 && <small className="tip">One choice between {'{ }'} is used each time. Separate them with |</small>}
          {req.settings.style === 'random' && !mix && !editing && <small className="tip">The AI added no random parts this time. Try again for some.</small>}
        </div>
        {refined.lyrics != null && <div className="sung"><h3>Lyrics</h3>{editing ? <textarea id="lyrics" aria-label="Lyrics" value={lyrics} onChange={e => setLyrics(e.target.value)} /> : <p className="lyrics">{lyrics}</p>}</div>}
      </>}
      foot={<>
        <button className="pill" onClick={() => refine(req, attempt + 1)}><RefreshCw size={15} />Try again</button>
        <button className="pill" onClick={() => setEditing(!editing)}>{editing ? <Check size={15} /> : <Pencil size={15} />}{editing ? 'Done editing' : 'Edit'}</button>
        <button className="primary" disabled={!text.trim()} onClick={() => make(req, text.trim(), lyrics)}><Play size={16} fill="currentColor" />Looks good, generate{many && <b className="times">×{count}</b>}</button>
      </>} />
  )
}

function Result({ creation, batch }: { creation: Creation; batch?: string[] }) {
  const app = useApp()
  const list = (batch ?? []).flatMap(id => app.creations.find(c => c.id === id) ?? []), many = list.length > 1
  // Pictures are compared side by side first. Songs have to be heard one by one.
  const [chosen, setChosen] = useState<string | null>(many && creation.kind === 'image' ? null : creation.id)
  const all = many && !list.some(c => c.id === chosen)
  const picked = list.find(c => c.id === chosen)?.id ?? list[0]?.id ?? creation.id
  const c = useCreation(picked) ?? creation, { w, h, onLoadCapture } = useTrueSize(c), r = w / h
  useEffect(() => {
    if (!many || all) return
    const key = (e: KeyboardEvent) => {
      if (document.querySelector('dialog[open]') || (e.target instanceof HTMLElement && e.target.closest('input, textarea, select, [role=dialog]'))) return
      const step = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0
      if (step) setChosen(list[(list.findIndex(x => x.id === c.id) + step + list.length) % list.length].id)
    }
    addEventListener('keydown', key)
    return () => removeEventListener('keydown', key)
  })
  const again = <button className="primary" onClick={() => app.again(c)}><RotateCcw size={16} />Generate again{app.settings.count > 1 && <b className="times">×{app.settings.count}</b>}</button>
  const change = <button className="pill" onClick={() => app.reuse(c)}><Pencil size={15} />Change</button>
  if (all) return (
    <Frame name={`result batch ${c.kind}`} label="Results" onClose={app.cancel}
      view={<Made list={list} ratio={ratio(c.settings)} onOpen={x => setChosen(x.id)} />}
      words={<><Yours prompt={c.prompt} /><Told text={(c.template ?? c.refined) === c.prompt && !c.template ? undefined : c.template ?? c.refined} lyrics={c.lyrics} />
        <p className="meta">{list.length} {c.kind === 'image' ? 'images' : 'songs'} by {c.model ?? modelName(c.modelId)}. Open one to {c.kind === 'image' ? 'see it large' : 'hear it'} and save it.</p></>}
      foot={<>{change}{again}</>} />
  )
  return (
    <Frame name={`result ${many ? 'batch ' : ''}${c.kind}`} label="Result" onClose={app.cancel}
      view={c.kind === 'image' ? <div key={c.id} className="pic sized" onLoadCapture={onLoadCapture} style={{ '--r': r } as CSSProperties}><Art c={c} w={Math.round(900 * Math.min(1, r))} h={Math.round(900 / Math.max(1, r))} /></div>
        : <Dream kind="music" settings={c.settings} awake={false} />}
      caption={(c.kind === 'music' || many) && <>{c.kind === 'music' && <Player key={c.id} c={c} />}{many && <Thumbs list={list} now={c.id} onPick={x => setChosen(x.id)} onAll={() => setChosen(null)} />}</>}
      words={<><Yours prompt={c.prompt} /><Told text={c.refined === c.prompt ? undefined : c.refined} lyrics={c.lyrics} />
        <p className="meta">{c.model ?? modelName(c.modelId)}{c.kind === 'image' && `, ${w} × ${h}`}{!c.mediaUrl && <i>Sample result</i>}</p></>}
      foot={<>
        <button className="icon" title={c.saved ? 'Remove from library' : 'Keep in library'} aria-label={c.saved ? 'Remove from library' : 'Keep in library'} aria-pressed={c.saved} onClick={() => app.toggleSaved(c.id)}><Bookmark size={17} fill={c.saved ? 'currentColor' : 'none'} /></button>
        <Save c={c} />{change}{again}
      </>} />
  )
}

export function Stage({ job }: { job: Job }) {
  const { cancel, stop, retry, lacks, setBlocked } = useApp()
  if (job.stage === 'check') return <CheckPrompt key={job.attempt} job={job} />
  if (job.stage === 'done') return <Result key={job.creation.id} creation={job.creation} batch={job.batch} />
  const { req } = job, image = req.kind === 'image'
  const refined = job.stage === 'refining' || job.refined === req.prompt ? undefined : job.refined
  const yours = <Yours prompt={req.prompt} files={req.attachments} />
  const slots = job.stage === 'making' ? job.slots : [], many = slots.length > 1, some = slots.some(s => s.creation)
  const halt = <button className="pill" onClick={stop}>{some ? 'Stop here' : 'Cancel'}</button>

  if (job.stage === 'failed') return (
    <Frame name={`failed ${req.kind}`} label="That did not work" role="alert" onClose={cancel}
      view={<TriangleAlert className="oops" size={46} strokeWidth={1.6} />} caption={<><h2>That did not work</h2><p>{job.message}</p></>}
      words={<>{yours}<Told text={refined} lyrics={job.lyrics} /></>}
      foot={<><button className="pill" onClick={cancel}>Close</button>{lacks(job.refined ? 'generate' : 'refine').length > 0 && <button className="pill" onClick={() => setBlocked(job.refined ? 'generate' : 'refine')}><Wrench size={15} />See what is missing</button>}<button className="primary" onClick={() => retry(job)}><RotateCcw size={16} />Try again</button></>} />
  )
  if (job.stage === 'refining') return (
    <Frame name={`refining ${req.kind}`} label="Refining your prompt" onClose={cancel}
      view={<Dream kind={req.kind} settings={req.settings} awake={false} />} caption={<h2>Refining your prompt</h2>}
      words={<>{yours}<div className="told"><h3>Refined prompt</h3><div className="hush" aria-hidden="true"><i /><i /><i /></div></div></>} foot={halt} />
  )
  const { stage, value, max } = slots[0].progress, ready = slots.filter(s => s.creation).length
  const title = `Creating your ${image ? (many ? `${slots.length} images` : 'image') : many ? `${slots.length} songs` : 'music'}`
  return (
    <Frame name={`making ${many ? 'batch ' : ''}${req.kind}`} label={title} onClose={stop}
      live={{ '--done': stage === 'finishing' ? 1 : stage === 'creating' && max ? value / max : 0 } as CSSProperties}
      view={many ? <Making kind={req.kind} slots={slots} ratio={ratio(req.settings)} /> : <Dream kind={req.kind} settings={req.settings} awake />}
      caption={<><h2>{title}</h2>{many && <p>{ready} of {slots.length} ready</p>}</>}
      words={<>{yours}<Told text={many || refined === undefined ? refined : slots[0].text} lyrics={job.lyrics} /></>} foot={halt} />
  )
}
