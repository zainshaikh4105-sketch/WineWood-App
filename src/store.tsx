import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { flushSync } from 'react-dom'
import { AGENTS } from './lib/agents'
import { hardware } from './lib/desktop'
import { engine, ApiError, call, localModels } from './lib/engine'
import { keep, type Format } from './lib/keep'
import { warning, details, type Catalog, type Model, isCloud } from './lib/models'
import { deal } from './lib/blocks'
import { newSeed } from './lib/rng'
import { sized } from './lib/sizes'
import { hasLyrics, heard, sungIn } from './lib/song'
import { askCloud, askHelper, looksLikeKey, missing as findMissing, type Cloud, type Helper } from './lib/setup'
import type { Attachment, Creation, Kind, PhotoMode, Progress, Refined, Request, Settings, Theme } from './lib/types'

export type Page = 'home' | 'library' | 'recent' | 'agents' | 'models' | 'settings' | 'about'

/** One of the things a single Generate makes. */
export interface Slot { id: string; text: string; seed: number; state: 'waiting' | 'making' | 'done' | 'failed'; progress: Progress; creation?: Creation }
/** The two buttons beside the prompt. */
export type Action = 'generate' | 'refine'

export type Job =
  | { stage: 'refining'; req: Request }
  | { stage: 'check'; req: Request; refined: Refined; attempt: number }
  | { stage: 'making'; req: Request; id: string; checked: boolean; slots: Slot[]; refined: string; lyrics?: string }
  | { stage: 'done'; creation: Creation; fresh?: boolean; /** Everything made together with it. */ batch?: string[] }
  | { stage: 'failed'; req: Request; message: string; refined?: string; lyrics?: string }

interface Prefs {
  theme: Theme
  kind: Kind
  agent: Record<Kind, string>
  model: Record<Kind, string>
  settings: Settings
  llm: 'local' | 'api'
  provider: string
  ollama: string
}

const DEFAULTS: Prefs = {
  theme: 'light', kind: 'image',
  agent: { image: 'travel', music: 'romantic' },
  model: { image: '', music: '' },
  settings: { resolution: '1080 × 1080', ratio: '1:1', size: '1080p', sound: 'both', language: 'English', length: 180, count: 1, style: 'normal', check: true, enhance: false },
  llm: 'api', provider: '', ollama: '',
}

const NOTHING: Catalog['device'] = { ram: null, gpu: null, vram: null }

function load<T>(key: string, fallback: T): T {
  try { const v = localStorage.getItem(key); return v ? JSON.parse(v) : fallback } catch { return fallback }
}
function save(key: string, value: unknown) {
  try { localStorage.setItem(key, JSON.stringify(value)) } catch { /* storage is full or blocked: keep working without it */ }
}
function loadPrefs(): Prefs {
  const p = load<Partial<Prefs>>('ww.prefs', {})
  // A key pasted where the cloud model's name goes is not kept.
  if (p.model?.image && looksLikeKey(p.model.image.replace(/^cloud:/, ''))) p.model.image = 'cloud:'
  if (p.model?.music && (p.model.music.startsWith('hf:') || looksLikeKey(p.model.music.replace(/^cloud:/, '')))) p.model.music = 'cloud:'
  return { ...DEFAULTS, ...p, provider: ['Claude', 'GPT', 'Gemini', 'Other'].includes(p.provider ?? '') ? '' : p.provider ?? '', agent: { ...DEFAULTS.agent, ...p.agent }, model: { ...DEFAULTS.model, ...p.model }, settings: sized({ ...DEFAULTS.settings, ...(p.settings && { ratio: undefined, size: undefined }), ...p.settings }) }
}

function useStore() {
  const [prefs, setPrefs] = useState(loadPrefs)
  const [page, setPage] = useState<Page>('home')
  const [prompt, setPrompt] = useState<string>(() => load('ww.draft', ''))
  const [files, setFiles] = useState<Attachment[]>([])
  const [mode, setMode] = useState<PhotoMode>('edit')
  const [job, setJob] = useState<Job | null>(null)
  const [creations, setCreations] = useState<Creation[]>(() => load<Creation[]>('ww.creations', []))
  const [notice, setNotice] = useState('')
  const [catalog, setCatalog] = useState<Catalog>({ models: [], errors: [], device: NOTHING })
  const [scanning, setScanning] = useState(true)
  const [cloud, setCloud] = useState<Cloud>('unknown')
  const [cloudModels, setCloudModels] = useState<string[]>([])
  const [helper, setHelper] = useState<Helper | null>(null)
  const [again, setAgain] = useState(0)
  /** What was pressed while something is missing. */
  const [blocked, setBlocked] = useState<Action | null>(null)
  /** A list in Generation Settings that something else asked to open. */
  const [menu, setMenu] = useState<'refiner' | 'model' | null>(null)
  const [pending, setPending] = useState<Model | null>(null)
  const [approved, setApproved] = useState<string[]>([])
  const abort = useRef<AbortController | null>(null)

  const set = useCallback((p: Partial<Prefs>) => setPrefs(o => ({ ...o, ...p })), [])
  const setSettings = useCallback((s: Partial<Settings>) => setPrefs(o => ({ ...o, settings: sized({ ...o.settings, ...s }) })), [])

  /** Cross-fades the whole window between light and dark where the browser can. */
  const setTheme = useCallback((theme: Theme) => {
    const apply = () => { flushSync(() => set({ theme })); document.documentElement.dataset.ww = theme }
    if (document.documentElement.dataset.ww === theme) return
    if (!document.startViewTransition || matchMedia('(prefers-reduced-motion: reduce)').matches) apply()
    else document.startViewTransition(apply)
  }, [set])

  useEffect(() => { save('ww.prefs', prefs); document.documentElement.dataset.ww = prefs.theme }, [prefs])
  useEffect(() => save('ww.creations', creations), [creations])
  // The prompt leaves the box while it is being worked on, but a reload should still find it.
  const draft = prompt || (job && job.stage !== 'done' ? job.req.prompt : '')
  useEffect(() => save('ww.draft', draft), [draft])
  useEffect(() => {
    if (!notice) return
    const t = setTimeout(() => setNotice(''), 5000)
    return () => clearTimeout(t)
  }, [notice])

  const { kind, settings } = prefs
  const photos = kind === 'image' ? files.filter(f => f.type === 'photo') : []
  const photoMode: PhotoMode | undefined = photos.length === 0 ? undefined : photos.length === 1 ? 'edit' : mode === 'edit' ? 'merge' : mode

  const device = catalog.device
  const spec = [device.gpu ?? 'GPU unknown', device.vram ? device.vram.toFixed(1)+' GB VRAM' : 'VRAM unknown',
    device.ram ? device.ram.toFixed(1)+' GB RAM' : 'RAM unknown'].join(' · ')
  const off = !scanning && !!catalog.offline
  const known = { catalog, off, cloud, helper }
  /** What each button still needs. Refining alone needs no image or music model. */
  const lacks = (action: Action) => scanning ? [] : findMissing(known, { kind, refine: action === 'refine', llm: prefs.llm, ollama: prefs.ollama, model: action === 'refine' && settings.check ? undefined : prefs.model[kind] })
  const missing = lacks('generate')
  const link: 'checking' | 'on' | 'partly' | 'off' = scanning ? 'checking' : off ? 'off' : missing.length ? 'partly' : 'on'

  // Models, services and hardware are looked up again and again, so nothing ever needs a refresh by hand.
  // Quickly while the API is starting or the lists are on screen, slowly once all is well, never during a job.
  const looking = page === 'settings' || page === 'models' || !!blocked
  const pace = useRef({ wait: 0, busy: false })
  pace.current = { wait: link === 'off' ? 2000 : looking ? 4000 : link === 'on' ? 20000 : 8000, busy: job?.stage === 'refining' || job?.stage === 'making' }
  useEffect(() => {
    const c = new AbortController()
    let timer = 0, running = false, last = 0, refresh = again > 0
    const look = async () => {
      if (running) return
      clearTimeout(timer)
      if (!document.hidden && !pace.current.busy) {
        running = true
        const signal = AbortSignal.any([c.signal, AbortSignal.timeout(20000)])
        const [data, h, web, found] = await Promise.all([
          localModels(signal, refresh).catch((e: Error): Catalog => ({ models: [], errors: [e.message], offline: e instanceof ApiError && e.code === 'offline', device: NOTHING })),
          hardware(), askCloud(signal), looking ? askHelper(signal) : null,
        ])
        running = false; refresh = false; last = Date.now()
        if (c.signal.aborted) return
        if (h && !data.device.vram) data.device = { gpu: h.gpu, ram: h.ram_gb, vram: h.vram_gb }
        setCatalog(old => {
          if (data.device === NOTHING) data.device = old.device
          return JSON.stringify(old) === JSON.stringify(data) ? old : data
        })
        setCloud(web.cloud); setCloudModels(old => (old.join() === web.list.join() ? old : web.list))
        if (looking) setHelper(old => (JSON.stringify(old) === JSON.stringify(found) ? old : found))
        setScanning(false)
      }
      timer = window.setTimeout(look, pace.current.wait)
    }
    const back = () => { if (!document.hidden && Date.now() - last > 2000) void look() }
    void look()
    addEventListener('focus', back); document.addEventListener('visibilitychange', back)
    return () => { c.abort(); clearTimeout(timer); removeEventListener('focus', back); document.removeEventListener('visibilitychange', back) }
  }, [looking, again])
  const recheck = useCallback(() => setAgain(n => n + 1), [])

  const accept = (m: Model) => {
    setApproved(a => [...a, m.kind + ':' + m.id])
    if (m.kind === 'llm') set({ llm: 'local', ollama: m.id })
    else setPrefs(o => ({ ...o, model: { ...o.model, [m.kind]: m.id } }))
    setPending(null)
  }
  const pick = (m: Model) => {
    if (scanning || m.workflow === 'unsupported') return
    if (warning(m, device)) setPending(m)
    else accept(m)
  }
  /** Chooses a model that is not on this computer. */
  const useModel = (k: Kind, id: string) => setPrefs(o => ({ ...o, model: { ...o.model, [k]: id } }))
  const ready = (id: string, k: Model['kind'], photos = false) => {
    if (k !== 'llm' && isCloud(id)) return true
    if (scanning) { setNotice('Checking local hardware and models. Please wait.'); return false }
    const m = catalog.models.find(x => x.kind === k && x.id === id)
    if (!m || m.workflow === 'unsupported' || (photos && !m.photos)) {
      setNotice(k === 'llm' && !id ? 'Select an Ollama model first.' : m?.why ? `${m.name} cannot run yet. ${m.why}.` : photos ? 'This model cannot use photos. Remove the photo, or choose HiDream O1.' : 'Choose an available ' + (k === 'llm' ? 'Ollama' : k) + ' model.')
      if (k === 'llm') { setPage('home'); setMenu('refiner') } else setPage('models')
      return false
    }
    if (!approved.includes(k + ':' + id) && warning(m, device)) { setPending(m); return false }
    return true
  }

  const start = () => { abort.current?.abort(); const c = new AbortController(); abort.current = c; return c.signal }
  /** Hands an unfinished prompt back to the box, unless something new is already typed there. */
  const putBack = () => {
    if (!job || job.stage === 'done') return
    setPrompt(p => p || job.req.prompt)
    setFiles(f => (f.length ? f : job.req.attachments))
  }
  const cancel = () => {
    abort.current?.abort()
    if (job?.stage === 'making' && job.req.modelId.startsWith('cloud:'))
      setNotice('Cancellation requested. The cloud provider may finish a request it already received.')
    putBack()
    setJob(null)
  }
  const failed = (req: Request, signal: AbortSignal, refined?: string, lyrics?: string) => (e: unknown) => {
    if (signal.aborted) return
    recheck()
    setJob({ stage: 'failed', req, refined, lyrics, message: e instanceof Error ? e.message : String(e) })
  }

  /** Ends the work. What is already finished stays and is shown. */
  const stop = () => {
    const made = job?.stage === 'making' ? job.slots.flatMap(s => s.creation ?? []) : []
    if (job?.stage !== 'making' || !made.length) return cancel()
    abort.current?.abort()
    setJob({ stage: 'done', creation: made[0], batch: made.map(c => c.id) })
    setNotice(`Stopped. ${made.length} of ${job.slots.length} ${made.length === 1 ? 'is' : 'are'} ready.`)
  }

  /** Size, length and number always follow Generation Settings as they are now, also for something made or stopped earlier. */
  const current = (req: Request): Request => {
    const { ratio, size, resolution, length, count } = settings
    return { ...req, settings: { ...req.settings, ratio, size, resolution, length, count } }
  }
  /** Makes as many as Generation Settings say, each with its own random parts and seed. A given seed repeats one exactly. */
  const make = async (asked: Request, refined: string, lyrics?: string, seed?: number) => {
    const req = current(asked)
    if (req.kind === 'music') req.settings.language = sungIn(lyrics, req.settings.language)
    if (!ready(req.modelId, req.kind, !!req.photoMode)) return
    const signal = start()
    setPage('home')
    const id = crypto.randomUUID(), count = seed === undefined ? Math.min(8, Math.max(1, req.settings.count)) : 1
    const slots = deal(refined, count).map((text): Slot => ({ id: crypto.randomUUID(), text, seed: seed ?? newSeed(), state: 'waiting', progress: { stage: 'waiting', value: 0, max: 0 } }))
    const tell = (slot: Slot, news: Partial<Slot>) => setJob(j => (j?.stage === 'making' && j.id === id ? { ...j, slots: j.slots.map(s => (s.id === slot.id ? { ...s, ...news } : s)) } : j))
    setJob(j => ({ stage: 'making', req, id, checked: j?.stage === 'check' || j?.stage === 'refining', slots, refined, lyrics }))
    const made: (Creation | undefined)[] = [], wrong: Error[] = []
    let next = 0, halt = false
    const work = async () => {
      while (next < count && !halt && !signal.aborted) {
        const n = next++, slot = slots[n], words = lyrics === refined ? slot.text : lyrics
        tell(slot, { state: 'making' })
        try {
          const output = await engine.generate(req, slot.text, words, slot.seed, slot.id, signal, progress => tell(slot, { progress }))
          if (signal.aborted) return
          const creation: Creation = { ...output, kind: req.kind, prompt: req.prompt, refined: slot.text, template: slot.text === refined ? undefined : refined, lyrics: words, agentId: req.agentId, modelId: req.modelId, settings: req.settings, seed: slot.seed, at: Date.now(), saved: false }
          made[n] = creation
          setCreations(c => [creation, ...c])
          tell(slot, { state: 'done', creation })
        } catch (e) {
          if (signal.aborted) return
          const error = e instanceof Error ? e : new Error(String(e))
          // The rest would fail the same way, for example when a free limit is used up.
          halt = !made.some(Boolean) || wrong.some(w => w.message === error.message)
          wrong.push(error); tell(slot, { state: 'failed' })
        }
      }
    }
    // One at a time on this computer. The cloud takes two.
    await Promise.all(Array.from({ length: Math.min(count, isCloud(req.modelId) ? 2 : 1) }, work))
    if (signal.aborted) return
    const good = made.filter(c => c !== undefined)
    if (!good.length) { failed(req, signal, refined, lyrics)(wrong[0]); return }
    setJob({ stage: 'done', creation: good[0], fresh: true, batch: count > 1 ? good.map(c => c.id) : undefined })
    if (good.length < count) setNotice(`${good.length} of ${count} ${good.length === 1 ? 'is' : 'are'} ready. ${wrong[0].message}`)
  }
  const refine = async (asked: Request, attempt: number) => {
    const req = current(asked)
    if (req.llm === 'local' && !ready(req.provider ?? '', 'llm')) return
    const signal = start()
    setJob({ stage: 'refining', req })
    try {
      const refined = await engine.refine(req, attempt, signal)
      if (signal.aborted) return
      if (settings.check || !ready(req.modelId, req.kind, !!req.photoMode)) setJob({ stage: 'check', req, refined, attempt })
      else await make(req, refined.parts.map(p => p.text).join('').trim(), refined.lyrics)
    } catch (e) { failed(req, signal)(e) }
  }
  /** The two buttons. Generate uses the prompt as it is written, Refine lets the AI improve it first. */
  const act = (action: Action, style = settings.style) => {
    if (!prompt.trim() || job?.stage === 'refining' || job?.stage === 'making') return
    if (style !== settings.style) setSettings({ style })
    if (lacks(action).length) { setBlocked(action); return }
    if ((action === 'generate' || !settings.check) && !ready(prefs.model[kind], kind, !!photoMode)) return
    if (action === 'refine' && prefs.llm === 'local' && !ready(prefs.ollama, 'llm')) return
    const req: Request = { kind, prompt, llm: prefs.llm, provider: prefs.llm === 'local' ? prefs.ollama : prefs.provider, agentId: prefs.agent[kind], modelId: prefs.model[kind], settings: { ...settings, style, ...(kind === 'music' && heard(prompt)) }, photoMode, attachments: files }
    setPrompt(''); setFiles([])
    if (action === 'refine') void refine(req, 0)
    else void make(req, prompt.trim(), kind === 'music' && req.settings.sound !== 'music' && hasLyrics(prompt) ? prompt.trim() : undefined)
  }

  /** Goes on from the step that failed. */
  const retry = ({ req: { ...req }, refined, lyrics }: Extract<Job, { stage: 'failed' }>) => {
    // With the models chosen now, in case the failed one was the reason.
    Object.assign(req, { modelId: prefs.model[req.kind], llm: prefs.llm, provider: prefs.llm === 'local' ? prefs.ollama : prefs.provider })
    void (refined ? make(req, refined, lyrics) : refine(req, 0))
  }

  return {
    ...prefs, set, setTheme, setSettings, page, setPage, prompt, setPrompt, files, setFiles, setMode, photoMode, job, creations, notice, setNotice,
    catalog, spec, link, scanning, known, missing, lacks, cloud, cloudModels, helper, recheck, blocked, setBlocked, menu, setMenu: (m: 'refiner' | 'model' | null) => { if (m) setPage('home'); setMenu(m) }, pending, setPending, accept, pick, useModel,
    pendingText: pending ? [warning(pending, device), details(pending), spec].join(' ') : '',
    act, refine, make, retry, cancel, stop,
    pickAgent: (id: string) => {
      const a = AGENTS.find(x => x.id === id)!
      setPrefs(o => ({ ...o, kind: a.kind, agent: { ...o.agent, [a.kind]: id } }))
    },
    again: (c: Creation, seed?: number) => make({ kind: c.kind, prompt: c.prompt, agentId: c.agentId, modelId: c.modelId.startsWith('hf:') ? prefs.model.music : c.modelId, settings: c.settings, attachments: [] }, seed === undefined ? c.template ?? c.refined : c.refined, c.lyrics, seed),
    /** Puts an earlier creation back into the prompt box to change it. */
    reuse: (c: Creation) => {
      cancel(); setPrompt(c.prompt); setFiles([]); setPage('home')
      setPrefs(o => ({ ...o, kind: c.kind, settings: sized({ ...o.settings, ...c.settings, count: o.settings.count, style: o.settings.style, check: o.settings.check }), agent: { ...o.agent, [c.kind]: c.agentId }, model: { ...o.model, [c.kind]: c.modelId.startsWith('hf:') ? 'cloud:' : c.modelId } }))
    },
    open: (c: Creation) => { abort.current?.abort(); putBack(); setJob({ stage: 'done', creation: c }); setPage('home') },
    toggleSaved: (id: string) => setCreations(cs => cs.map(c => (c.id === id ? { ...c, saved: !c.saved } : c))),
    /** Saves the file on this computer and keeps the creation in the library. */
    saveFile: async (c: Creation, format: Format) => {
      try {
        const said = await keep(c, format)
        if (!said) return
        setCreations(cs => cs.map(x => (x.id === c.id ? { ...x, saved: true } : x)))
        setNotice(said)
      } catch (e) { setNotice((e as Error).message) }
    },
    deleteFile: async (id: string) => {
      try {
        await call('/media/' + id, AbortSignal.timeout(10000), undefined, 'DELETE')
        setCreations(cs => cs.filter(c => c.id !== id))
        setNotice('Local output deleted.')
      } catch (e) { setNotice((e as Error).message) }
    },
    remove: (id: string) => {
      setCreations(cs => cs.filter(c => c.id !== id))
      setJob(j => (j?.stage === 'done' && j.creation.id === id ? null : j))
    },
  }
}

type Store = ReturnType<typeof useStore>
const Ctx = createContext<Store | null>(null)
export function StoreProvider({ children }: { children: ReactNode }) {
  return <Ctx value={useStore()}>{children}</Ctx>
}
export const useApp = () => useContext(Ctx)!
export const useCreation = (id: string) => { const { creations } = useApp(); return useMemo(() => creations.find(c => c.id === id), [creations, id]) }
