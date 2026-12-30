import { shuffle } from './ideas'

/** Random parts of a prompt are written as {snowy|misty|sunny}. Every generation gets one choice from each. */
const BLOCK = /\{([^{}]*\|[^{}]*)\}/g
const choices = (inside: string) => inside.split('|').map(x => x.trim())

export type Piece = string | string[]
/** The prompt cut into plain text and lists of choices. */
export function pieces(text: string): Piece[] {
  const out: Piece[] = []
  let at = 0
  for (const m of text.matchAll(BLOCK)) { if (m.index > at) out.push(text.slice(at, m.index)); out.push(choices(m[1])); at = m.index + m[0].length }
  if (at < text.length) out.push(text.slice(at))
  return out
}
export const parts = (text: string) => pieces(text).filter(Array.isArray).length

/** Finished prompts for `count` generations. Choices are dealt like cards, so they repeat as late as possible. */
export function deal(text: string, count: number): string[] {
  const decks = new Map<string, string[]>()
  const draw = (_: string, inside: string) => {
    let deck = decks.get(inside)
    if (!deck?.length) decks.set(inside, deck = shuffle(choices(inside)))
    return deck.pop()!
  }
  return Array.from({ length: count }, () => {
    let one = text
    // Inner parts first, for a block inside a block.
    for (let i = 0; i < 8 && parts(one); i++) one = one.replace(BLOCK, draw)
    return one === text ? one : one.replace(/ {2,}/g, ' ').replace(/ ([,.])/g, '$1').trim()
  })
}
