import { LANGUAGES } from './models'
import type { Settings, Sound } from './types'

const SCRIPTS: [RegExp, string][] = [
  [/\p{sc=Devanagari}/u, 'Hindi'], [/\p{sc=Gurmukhi}/u, 'Punjabi'], [/\p{sc=Bengali}/u, 'Bengali'], [/\p{sc=Tamil}/u, 'Tamil'], [/\p{sc=Telugu}/u, 'Telugu'],
  [/[ٹڈڑںےہ]/u, 'Urdu'], [/[پچژگ]/u, 'Persian'], [/\p{sc=Arabic}/u, 'Arabic'], [/[\p{sc=Hiragana}\p{sc=Katakana}]/u, 'Japanese'], [/\p{sc=Hangul}/u, 'Korean'], [/\p{sc=Han}/u, 'Chinese'],
  [/[іїєґ]/iu, 'Ukrainian'], [/\p{sc=Cyrillic}/u, 'Russian'], [/\p{sc=Greek}/u, 'Greek'], [/\p{sc=Hebrew}/u, 'Hebrew'], [/\p{sc=Thai}/u, 'Thai'],
]
const byScript = (text: string) => SCRIPTS.find(([letters]) => letters.test(text))?.[1]
// "in Hindi" and "a Hindi love song" name the language. "Spanish guitar" does not.
const named = (text: string) => LANGUAGES.find(l => new RegExp(`\\bin ${l}\\b|\\b${l}(?: \\w+){0,2} (?:song|lyrics|lullaby|ballad|anthem|rap|ghazal|bhajan|qawwali|vocals|words|language)`, 'i').test(text))

const NO_VOICE = /\binstrumental\b|\b(?:no|without)(?: any)? (?:vocals?|voices?|singing|singer|lyrics|words)\b|\b(?:only|just) (?:the )?music\b|\bmusic only\b|\bbackground music\b/i
const VOICE_ONLY = /\ba ?cappella\b|\b(?:vocals?|voice) only\b|\b(?:only|just) (?:the )?(?:vocals?|voice)\b/i

/** What the prompt itself says about voice and language, so nobody has to choose them. */
export function heard(prompt: string): Pick<Settings, 'sound' | 'language'> {
  const sound: Sound = NO_VOICE.test(prompt) ? 'music' : VOICE_ONLY.test(prompt) ? 'voice' : 'both'
  return { sound, language: named(prompt) ?? byScript(prompt) ?? 'English' }
}
/** Lyrics written in the prompt itself: marked with [verse] or the like, or simply several lines. */
export const hasLyrics = (prompt: string) => /\[(?:intro|verse|pre-?chorus|chorus|hook|bridge|outro)[^\]]*\]/i.test(prompt) || prompt.split('\n').filter(l => l.trim()).length >= 4
/** The language of finished lyrics, when their letters show it. */
export const sungIn = (lyrics: string | undefined, language: string) => {
  const seen = lyrics && byScript(lyrics)
  return !seen || (seen === 'Hindi' && ['Nepali', 'Sanskrit'].includes(language)) || (seen === 'Arabic' && ['Urdu', 'Persian'].includes(language)) || (seen === 'Chinese' && ['Cantonese', 'Japanese'].includes(language)) || (seen === 'Russian' && ['Bulgarian', 'Serbian', 'Ukrainian'].includes(language)) ? language : seen
}
