import type { Catalog } from './models'
import type { Progress, Refined, Request } from './types'

const api = 'http://127.0.0.1:8000/api'

export class ApiError extends Error {
  constructor(readonly code: string, message: string) { super(message) }
}

type Schema = import('./api.generated').components['schemas']

export async function call<T>(path: string, signal: AbortSignal, body?: object, method?: string): Promise<T> {
  const response = await fetch(api + path, {
    signal, method: method ?? (body ? 'POST' : 'GET'),
    ...(body instanceof FormData ? { body } : body ? { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : {}),
  }).catch(e => {
    if (signal.aborted) throw e
    throw new ApiError('offline', 'Cannot reach WineWood. Start the FastAPI backend on port 8000.')
  })
  if (!response.ok) {
    const data = await response.json().catch(() => ({}))
    throw new ApiError(data.error?.code ?? 'request_failed', data.error?.message ?? data.detail ?? 'Request failed')
  }
  return response.status === 204 ? undefined as T : response.json()
}

export const localModels = (signal: AbortSignal, refresh = false) => call<Catalog>('/models/local?refresh=' + refresh, signal)
export const listModels = (signal: AbortSignal) => call<Schema['Models']>('/models', signal)

function payload(req: Omit<Request, 'attachments'>) {
  const { sound, length, language, enhance, resolution } = req.settings
  const [width, height] = resolution.split(' × ').map(Number)
  return { kind: req.kind, modelId: req.modelId, prompt: req.prompt, photoMode: req.photoMode,
    settings: { width, height, sound, length, language, enhance } }
}

export const engine = {
  demo: false,
  status: { title: 'WineWood', detail: 'FastAPI · ComfyUI' },

  async refine({ attachments, ...req }: Request, attempt: number, signal: AbortSignal) {
    const docs = attachments.filter(f => f.type === 'document')
    let context = ''
    for (const doc of docs) {
      if (!doc.file || !/\.(txt|md)$/i.test(doc.name)) throw new Error('Attach a TXT or Markdown document.')
      if (doc.file.size > 128000) throw new Error('Document too large')
      context += '\n' + await doc.file.text()
      if (context.length > 32000) throw new Error('Use up to 32,000 characters of document text.')
    }
    return call<Refined>('/refine', signal, { ...payload(req), llm: req.llm, provider: req.provider, attempt, context, style: req.settings.style })
  },

  async generate({ attachments, ...req }: Request, refined: string, lyrics: string | undefined, seed: number, jobId: string, signal: AbortSignal, report: (p: Progress) => void) {
    const photos = attachments.filter(f => f.type === 'photo')
    signal.throwIfAborted()
    const brief = { ...payload(req), refined, lyrics, seed, jobId }
    let body: object = brief
    if (photos.length) {
      const form = new FormData()
      form.append('brief', JSON.stringify(brief))
      for (const photo of photos) {
        if (!photo.file || photo.file.size > 10_000_000) throw new Error('Choose photos up to 10 MB each.')
        form.append('photos', photo.file)
      }
      body = form
    }
    const url = '/jobs/' + jobId
    const submit = () => call<Schema['Job']>(photos.length ? '/jobs/uploads' : '/jobs', AbortSignal.timeout(30_000), body)
    try {
      let job = await submit().catch(e => {
        if (signal.aborted || (e instanceof ApiError && e.code !== 'offline')) throw e
        return submit()
      })
      while (true) {
        signal.throwIfAborted()
        report({ stage: job.progress.stage, value: job.progress.value ?? 0, max: job.progress.max ?? 0 })
        if (job.result) return { ...job.result, mediaUrl: new URL(job.result.mediaUrl, api).href }
        if (job.error) throw new ApiError(job.error.code, job.error.message)
        if (job.state === 'cancelled') throw new Error('Generation cancelled.')
        await new Promise(done => setTimeout(done, 500))
        try { job = await call<Schema['Job']>(url, signal) }
        catch (e) { if (!(e instanceof ApiError && e.code === 'offline')) throw e }
      }
    } finally {
      if (signal.aborted) await call(url, AbortSignal.timeout(8000), undefined, 'DELETE').catch(() => {})
    }
  },
}
