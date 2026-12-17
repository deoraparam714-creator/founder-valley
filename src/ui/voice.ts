import { create } from 'zustand'

/**
 * Read-aloud narration through the browser's built-in speech (Web Speech API).
 * No network, no key. Prefers an Indian English voice when the device has one.
 * Everything degrades silently: no voices, or speech unsupported, means text only.
 */
export type Speaker = 'mentor' | 'vc'

const synth: SpeechSynthesis | undefined = typeof window !== 'undefined' && 'speechSynthesis' in window ? window.speechSynthesis : undefined
export const voiceSupported = !!synth

const KEY = 'fv-voice'
const initialOn = (() => {
  try {
    return localStorage.getItem(KEY) !== 'off'
  } catch {
    return true
  }
})()

export const useVoice = create<{ on: boolean; speaking: Speaker | null; toggle: () => void }>((set, get) => ({
  on: initialOn,
  speaking: null,
  toggle: () => {
    const on = !get().on
    try {
      localStorage.setItem(KEY, on ? 'on' : 'off')
    } catch {
      /* private mode */
    }
    if (!on) stopSpeaking()
    set({ on })
  },
}))

let voices: SpeechSynthesisVoice[] = []
const loadVoices = () => {
  voices = synth?.getVoices() ?? []
}
if (synth) {
  loadVoices()
  synth.addEventListener?.('voiceschanged', loadVoices)
}

const FEMALE = /female|woman|heera|veena|lekha|kalpana|aditi|raveena|neerja|swara|priya|zira|samantha|karen|moira|tessa|serena|fiona/i
const MALE = /\bmale\b|ravi|hemant|rishi|prabhat|madhur|daniel|alex|fred|aaron|arthur|guy/i

function pickVoice(who: Speaker): SpeechSynthesisVoice | null {
  const en = voices.filter((v) => /^en/i.test(v.lang))
  const india = en.filter((v) => /^en[-_]IN/i.test(v.lang))
  const want = who === 'mentor' ? FEMALE : MALE
  for (const pool of [india, en]) {
    const hit = pool.find((v) => want.test(v.name) && !(who === 'mentor' ? MALE : FEMALE).test(v.name))
    if (hit) return hit
  }
  const pool = india.length ? india : en
  if (!pool.length) return null
  // Same voice for both? Pitch tells them apart (see speak()).
  return who === 'vc' && pool.length > 1 ? pool[1] : pool[0]
}

/** Turn on-screen text into something a speech engine says naturally. */
export function spoken(text: string): string {
  return text
    .replace(/−/g, 'minus ')
    .replace(/₹\s?([\d.,]+)\s?Cr\b/g, '$1 crore rupees')
    .replace(/₹\s?([\d.,]+)\s?L\b/g, '$1 lakh rupees')
    .replace(/₹\s?([\d.,]+)\s?K\b/g, '$1 thousand rupees')
    .replace(/₹\s?([\d.,]+)/g, '$1 rupees')
    .replace(/(\d)\s?LPA\b/g, '$1 lakh a year')
    .replace(/\/\s?mo(nth)?\b/g, ' a month')
    .replace(/\bMRR\b/g, 'M.R.R.')
    .replace(/\bCAC\b/g, 'C.A.C.')
    .replace(/[“”"*_]/g, '')
    .replace(/\s?[—–]\s?/g, ', ')
    .replace(/\s+/g, ' ')
    .trim()
}

let current = 0

export function stopSpeaking() {
  current++
  try {
    if (synth && (synth.speaking || synth.pending)) synth.cancel()
  } catch {
    /* ignore */
  }
  if (useVoice.getState().speaking) useVoice.setState({ speaking: null })
}

/**
 * Speak a line. By default it interrupts whatever is playing; `queue` appends instead
 * (used for a VC's back-to-back lines). Sentences are queued separately: long single
 * utterances get cut off on some Chrome voices.
 */
export function speak(text: string, who: Speaker, opts: { queue?: boolean } = {}) {
  if (!synth || !useVoice.getState().on || !text.trim()) return
  try {
    speakNow(text, who, opts)
  } catch (e) {
    // Narration is a nice-to-have: a broken speech engine must never break the game.
    console.warn('[voice] speech failed', e)
    useVoice.setState({ speaking: null })
  }
}

function speakNow(text: string, who: Speaker, opts: { queue?: boolean }) {
  if (!synth) return
  if (!opts.queue) stopSpeaking()
  const run = current
  const voice = pickVoice(who)
  // split at sentence ends only (not inside 8.8 or ₹1.52), so long text isn't cut off by the engine
  const parts = spoken(text).split(/(?<=[.!?])\s+(?=[A-Z0-9"'‘“(])/).filter(Boolean)
  synth.resume()
  parts.forEach((p, i) => {
    const u = new SpeechSynthesisUtterance(p.trim())
    if (voice) u.voice = voice
    u.lang = voice?.lang ?? 'en-IN'
    u.rate = who === 'vc' ? 1.04 : 1
    u.pitch = who === 'vc' ? 0.82 : 1.08
    if (i === 0) u.onstart = () => run === current && useVoice.setState({ speaking: who })
    if (i === parts.length - 1) {
      const done = () => {
        if (run === current && !synth.pending) useVoice.setState({ speaking: null })
      }
      u.onend = done
      u.onerror = done
    }
    synth.speak(u)
  })
}
