export type Kind = 'image' | 'music'
export type Sound = 'both' | 'music' | 'voice'
export type PhotoMode = 'edit' | 'merge' | 'reference'
export type Theme = 'light' | 'dark'

export interface Settings {
  /** Width × height in pixels, worked out from the two choices below. */
  resolution: string
  ratio: string
  size: '480p' | '720p' | '1080p' | '2K' | '4K'
  /** Voice and language are read from the prompt, see song.ts. */
  sound: Sound
  language: string
  length: number
  /** How many to make at once, 1 to 8. */
  count: number
  /** What Refine writes: one finished prompt, or one with random parts, see blocks.ts. */
  style: 'normal' | 'random'
  /** Show the refined prompt and wait before making anything. */
  check: boolean
  enhance: boolean
}

export interface Attachment { id: string; name: string; type: 'photo' | 'document'; file?: File; url?: string }

export interface Request {
  llm?: 'local' | 'api'
  provider?: string
  kind: Kind
  prompt: string
  agentId: string
  modelId: string
  settings: Settings
  photoMode?: PhotoMode
  attachments: Attachment[]
}

/** What the LLM hands back. `added` marks what the agent contributed. */
export interface Refined { parts: { text: string; added: boolean }[]; lyrics?: string }

/** What the backend says a running job is doing. `max` is 0 when there is nothing to count. */
export interface Progress { stage: string; value: number; max: number }

export interface Creation {
  mediaUrl?: string
  id: string
  kind: Kind
  prompt: string
  refined: string
  /** The prompt with its random parts still open, when it had any. */
  template?: string
  lyrics?: string
  agentId: string
  modelId: string
  settings: Settings
  seed: number
  requestedSeed?: number
  effectiveSeed?: number | null
  model?: string | null
  width?: number | null
  height?: number | null
  duration?: number | null
  at: number
  saved: boolean
}
