import { ApiError, call, listModels } from './engine'
import { isCloud, type Catalog } from './models'
import type { Kind } from './types'

/** What the API found on this computer. Missing when the API is off or older than this page. */
export interface Helper {
  gateway: { state: 'ok' | 'empty' | 'badkey' | 'nokey' | 'closed'; key: boolean; end: string; found: string | null }
  comfy: { ok: boolean; found: string | null }
}
export type Cloud = 'unknown' | 'ok' | 'empty' | 'closed' | 'badkey' | 'error'

export const askHelper = (signal: AbortSignal) => call<Helper>('/setup', signal).catch(() => null)
/** Saves a key or address, which the API uses at once. Returns what went wrong, or '' when it is saved. */
export const tellHelper = (body: { operation: 'set_gateway_key'; key: string; destination?: string } | { operation: 'remove_gateway_key' | 'connect_comfy' }) =>
  call<Helper>('/setup', AbortSignal.timeout(20_000), body).then(() => '', (e: Error) => e.message)

/** Asks the API whether FreeLLMAPI answers it. */
export const askCloud = (signal: AbortSignal): Promise<{ cloud: Cloud; list: string[] }> =>
  listModels(signal).then(({ models, entries }) => {
    const list = (entries ?? models.map(id => ({id, capabilities: []}))).filter(e => !e.capabilities?.length || e.capabilities.some(c => c === 'chat' || c === 'structured_output')).map(e => e.id).filter(id => id !== 'auto')
    return { cloud: models.some(m => !/^(auto|fusion)\b/.test(m)) ? 'ok' as const : 'empty' as const, list }
  }, (e: unknown) => {
    const states: Record<string, Cloud> = { provider_unavailable: 'closed', provider_auth: 'badkey', provider_denied: 'badkey', offline: 'unknown' }
    return { list: [], cloud: e instanceof ApiError ? states[e.code] ?? 'error' : 'error' }
  })

/** Keys sometimes get pasted where a model name belongs. */
export const looksLikeKey = (s: string) => /^(cf[a-z]{2}_|sk-|freellmapi-|hf_|gsk_|AIza|bearer\s)/i.test(s.trim())

/** The API version these screens need. Raise it together with VERSION in backend/fresh.py. */
const API = 7
const outdated = ({ catalog, off }: Known) => !off && (catalog.version ?? 0) < API

export type ServiceId = 'api' | 'ollama' | 'gateway' | 'comfy'
export interface Step { text: string; done: boolean; links?: [string, string][]; copy?: string; part?: 'key' | 'comfy' }
export interface Service { id: ServiceId; name: string; does: string; ok: boolean; now: string; steps: Step[] }
export type Missing = Service | { id: 'refiner' | 'model'; kind: Kind }

export interface Known { catalog: Catalog; off: boolean; cloud: Cloud; helper: Helper | null }

const some = (n: number, what: string) => `${n} ${what}${n === 1 ? '' : 's'}`

export function services(known: Known): Record<ServiceId, Service> {
  const { catalog, off, cloud, helper } = known, old = outdated(known)
  const count = (k: Kind | 'llm') => catalog.models.filter(m => m.kind === k && m.workflow !== 'unsupported').length
  const down = (name: string) => off || catalog.services?.[name] === false
  const llms = count('llm'), images = count('image'), songs = count('music')
  const ollamaUp = !down('ollama'), comfyUp = !down('comfy')
  const open = cloud === 'ok' || cloud === 'empty' || cloud === 'badkey' || !!helper?.gateway.found
  const accepted = cloud === 'ok' || cloud === 'empty'
  return {
    api: {
      id: 'api', name: 'WineWood API', does: 'Runs everything behind this window', ok: !off && !old, now: off ? 'Not running' : old ? 'Out of date' : 'Running',
      steps: old ? [{ text: 'WineWood was updated, but the old API is still running. Double-click Run WineWood.bat again and it is replaced for you.', done: false }] : [
        { text: 'Close WineWood and its black windows, then double-click Run WineWood.bat. The first start takes a few minutes.', done: !off },
        { text: 'If its window says Python was not found, install Python 3.12, tick “Add python.exe to PATH”, and start again.', done: !off, links: [['Get Python', 'https://www.python.org/downloads/']] },
      ],
    },
    ollama: {
      id: 'ollama', name: 'Ollama', does: 'Refines prompts on this computer', ok: ollamaUp && llms > 0, now: !ollamaUp ? 'Not running' : llms ? some(llms, 'model') : 'No model yet',
      steps: [
        { text: 'Install Ollama and open it.', done: ollamaUp, links: [['Get Ollama', 'https://ollama.com/download']] },
        { text: 'Download a model that writes well and fits a 4 GB card: open Command Prompt and run this.', done: llms > 0, copy: 'ollama pull qwen3:4b-instruct' },
      ],
    },
    gateway: {
      id: 'gateway', name: 'FreeLLMAPI', does: 'Images, music and refining in the cloud', ok: cloud === 'ok',
      now: { ok: 'Connected', empty: 'No provider added yet', badkey: helper?.gateway.key ? 'Key not accepted' : 'Needs its key', closed: helper?.gateway.found ? 'Open, not connected yet' : 'Not running', error: 'Not answering properly', unknown: 'Not checked yet' }[cloud],
      steps: [
        { text: 'Install FreeLLMAPI, open it and leave it open.', done: open, links: [['Microsoft Store', 'https://apps.microsoft.com/detail/9PBN6G8K2B7F'], ['Other downloads', 'https://github.com/tashfeenahmed/freellmapi/releases/latest']] },
        { text: 'On its Keys page, add a provider. For Cloudflare that is your Account ID and a Workers AI token.', done: cloud === 'ok', links: [...(helper?.gateway.found ? [['Open its Keys page', helper.gateway.found + '/keys'] as [string, string]] : []), ['Get a Cloudflare token', 'https://dash.cloudflare.com/?to=/:account/ai/workers-ai']] },
        { text: 'Copy the key at the top of that page, the one that starts with freellmapi-, and paste it here.', done: accepted, part: 'key' },
      ],
    },
    comfy: {
      id: 'comfy', name: 'ComfyUI', does: 'Makes images and music on this computer', ok: comfyUp && images + songs > 0,
      now: !comfyUp ? (helper?.comfy.found ? 'Open, not connected yet' : 'Not running') : images + songs ? [images && some(images, 'image model'), songs && some(songs, 'music model')].filter(Boolean).join(', ') : 'No model yet',
      steps: [
        { text: 'Install ComfyUI, open it and leave it open.', done: comfyUp || !!helper?.comfy.found, links: [['Get ComfyUI', 'https://www.comfy.org/download']] },
        ...(!comfyUp && helper?.comfy.found ? [{ text: 'WineWood found it running. Connect to it.', done: false, part: 'comfy' as const }] : []),
        { text: 'Put a model file in the ComfyUI folder, under models, then checkpoints. It appears here on its own.', done: images + songs > 0, links: [['Image model, 2 GB', 'https://huggingface.co/Comfy-Org/stable-diffusion-1.5/tree/main'], ['Music model, 10 GB', 'https://huggingface.co/Comfy-Org/ACE-Step-1.5/tree/main/checkpoints']] },
      ],
    },
  }
}

/** Everything that would stop this prompt from becoming an image or a song, in the order to fix it. */
export function missing(known: Known, want: { kind: Kind; refine: boolean; llm: 'local' | 'api'; ollama: string; /** Left out when nothing is made yet. */ model?: string }): Missing[] {
  const all = services(known), has = (k: Kind | 'llm', id: string) => known.catalog.models.some(m => m.kind === k && m.id === id)
  if (known.off || outdated(known)) return [all.api]
  const list: Missing[] = [], cloudBad = known.cloud !== 'ok' && known.cloud !== 'unknown'
  if (want.refine && want.llm === 'local') {
    if (!all.ollama.ok) list.push(all.ollama)
    else if (!has('llm', want.ollama)) list.push({ id: 'refiner', kind: want.kind })
  }
  const cloudModel = want.model !== undefined && isCloud(want.model)
  if (cloudBad && (cloudModel || (want.refine && want.llm === 'api'))) list.push(all.gateway)
  if (want.model !== undefined && !cloudModel && !has(want.kind, want.model)) {
    if (known.catalog.models.some(m => m.kind === want.kind && m.workflow !== 'unsupported')) list.push({ id: 'model', kind: want.kind })
    else list.push({ ...all.comfy, ok: false, now: all.comfy.ok ? `No ${want.kind} model yet` : all.comfy.now, steps: all.comfy.steps.map((s, i, a) => (i === a.length - 1 ? { ...s, done: false, links: s.links?.filter(([l]) => l.toLowerCase().startsWith(want.kind)) } : s)) })
  }
  return list
}
