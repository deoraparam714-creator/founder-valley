/**
 * Text hygiene for anything one player shows another (chat, names) and for AI keeper replies.
 *
 *  - links, e-mail addresses, @handles and phone numbers are removed (students, strangers: no contact swapping)
 *  - a small profanity and slur mask: English plus common romanised Hindi and Kannada abuse, and a few in
 *    Devanagari and Kannada script. Catches simple disguises (f*ck → no, fuuuck / fvck / sh1t → yes).
 *    It is a speed bump, not a moderator: anyone determined can spell around it.
 *  - control, zero-width and direction-override characters are dropped, whitespace collapsed, length capped.
 *
 * Pure TypeScript, runs in the browser, the Vite dev server and Vercel Edge.
 */

// ────────────────────────────────────────────────────────────── word lists

/** Whole words (after normalising: lower case, leetspeak undone, stretched letters squeezed). */
const WORDS = [
  // English
  'ass', 'asses', 'arse', 'arses', 'asshole', 'arsehole', 'dick', 'dickhead', 'cock', 'cunt', 'twat', 'prick', 'wank', 'wanker',
  'tits', 'titty', 'titties', 'boobs', 'slut', 'whore', 'bastard', 'bitch', 'fuck', 'fck', 'fuk', 'fuq', 'phuck', 'stfu', 'shit',
  'shitty', 'shithead', 'bullshit', 'jackass', 'dumbass', 'mofo', 'motherfucker', 'fag', 'faggot', 'retard', 'retarded', 'porn',
  'porno', 'nudes', 'xxx', 'horny',
  // Hindi / Hinglish
  'chutiya', 'chutiye', 'chutia', 'chootiya', 'choot', 'chut', 'madarchod', 'maderchod', 'madarjaat', 'bhenchod', 'behenchod',
  'benchod', 'bhencho', 'behnchod', 'bsdk', 'bhosdike', 'bhosdi', 'bhosda', 'bhosadi', 'bhosdiwala', 'gaand', 'gand', 'gaandu',
  'gandu', 'lund', 'lauda', 'lawda', 'lavda', 'loda', 'lodu', 'laude', 'lavde', 'lawde', 'randi', 'randwa', 'raand', 'harami',
  'haramzada', 'haramkhor', 'haraamkhor', 'kutiya', 'jhaat', 'jhaatu', 'jhant', 'chodu', 'chudai', 'bkl', 'mkc', 'bkc', 'tmkc',
  'tmkb', 'bhadwa', 'bhadwe',
  // Kannada
  'sule', 'soole', 'sooley', 'suley', 'sulemaga', 'soolemaga', 'bolimaga', 'bolimagane', 'bevarsi', 'bewarsi', 'tunne', 'tunni',
  'tullu', 'thullu', 'lowde', 'loude', 'ninamman', 'ninnamman', 'nimmamman',
]

/** Words that also hide behind endings ("bitches", "fucking", "fucker"). */
const INFLECT = new Set(['fuck', 'bitch', 'slut', 'whore', 'bastard', 'cunt', 'wank', 'twat', 'prick', 'dick', 'cock', 'retard', 'fag', 'faggot', 'shit', 'boob', 'nude', 'porn', 'chutiya', 'madarchod', 'bhenchod', 'randi', 'harami', 'gandu', 'sule', 'bolimaga', 'bevarsi'])

/** Fragments that are abusive wherever they appear inside a word. */
const ROOTS = ['fuck', 'motherf', 'bitch', 'whore', 'slut', 'madarchod', 'maderchod', 'bhenchod', 'behenchod', 'benchod', 'bhosd', 'chutiy', 'chootiy', 'gaandu', 'faggot', 'dickhead', 'asshole']

/** Patterns over the normalised word (slurs with spelling games). */
const PATTERNS = [/^n+[iy]+g{2,}(?:a+|e+r+|u+h|a+h|a+z|er+s|az)s?$/, /^n+[iy]+g+a+s?$/]

/** Abuse in Devanagari and Kannada script (matched inside words). */
const SCRIPT_ROOTS = ['चूतिया', 'चुतिया', 'मादरचोद', 'भेनचोद', 'बहनचोद', 'भोसड', 'गांडू', 'गांड', 'रंडी', 'लौड़', 'लोडा', 'हरामी', 'ಸೂಳೆ', 'ಬೋಳಿಮಗ', 'ಬೋಳಿ ಮಗ', 'ತುಣ್ಣೆ', 'ತುಲ್ಲು', 'ಬೇವರ್ಸಿ', 'ಲೌಡ']

/** Multi-word abuse (romanised). */
const PHRASES = [
  /\bteri\s+maa?\s+k[iy]\b/gi,
  /\bmaa?\s+ki\s+aankh\b/gi,
  /\bmaa?\s+chod\w*/gi,
  /\bbehen\s+ke\s+(?:lod|lau|takk)\w*/gi,
  /\bs(?:u|oo)le\s+maga\w*/gi,
  /\bboli\s+maga\w*/gi,
  /\bnin+a?\s+amm?an\w*/gi,
  /\bf\s*u\s*c\s*k\b/gi,
  /\bs\s+h\s+i\s+t\b/gi,
]

const LEET: Record<string, string> = { '0': 'o', '1': 'i', '3': 'e', '4': 'a', '5': 's', '7': 't', '8': 'b', '@': 'a', $: 's', '!': 'i', '|': 'i', '+': 't' }

const WORD_SET = new Set(WORDS)

/** lower case, accents and leetspeak undone, only letters left ("Sh1t!" → "shit", "fvck" stays) */
function norm(token: string): string {
  let out = ''
  for (const ch of token.normalize('NFKD').toLowerCase()) {
    const c = LEET[ch] ?? ch
    if (c >= 'a' && c <= 'z') out += c
  }
  return out.replace(/v(?=ck)/g, 'u') // fvck
}

/** "fuuuuck" → "fuck" */
const squeeze = (s: string) => s.replace(/(.)\1+/g, '$1')

function badWord(token: string): boolean {
  const lower = token.toLowerCase()
  if (SCRIPT_ROOTS.some((r) => lower.includes(r))) return true
  const n = norm(token)
  if (n.length < 2) return false
  const s = squeeze(n)
  const forms = [n]
  if (s !== n) forms.push(s)
  for (const f of forms) {
    if (WORD_SET.has(f)) return true
    // plurals and simple endings: "bitches", "fucking", "fucker"
    for (const end of ['s', 'es', 'ing', 'in', 'er', 'ers', 'ed', 'y', 'ty']) if (f.length > end.length + 2 && f.endsWith(end) && INFLECT.has(f.slice(0, -end.length))) return true
    if (PATTERNS.some((p) => p.test(f))) return true
  }
  // fragments: on the plain form, and on the squeezed form only for fragments without double letters
  return ROOTS.some((r) => n.includes(r) || (squeeze(r) === r && s.includes(r)))
}

/** "fuck" → "f***": keep the first letter so the sentence still reads, hide the rest. */
function maskWord(w: string): string {
  const chars = [...w]
  return chars.map((c, i) => (i === 0 || /\s/.test(c) ? c : '*')).join('')
}

const TOKEN = /[\p{L}\p{M}\p{N}@$!|+*]+/gu

/** Mask profanity and slurs. Returns the text with each bad word as "f***". */
export function maskProfanity(text: string): string {
  let out = text
  for (const p of PHRASES) out = out.replace(p, (m) => maskWord(m))
  return out.replace(TOKEN, (tok) => (badWord(tok) ? maskWord(tok) : tok))
}

/** true when the text contains anything the mask would hide */
export function hasProfanity(text: string): boolean {
  return maskProfanity(text) !== text
}

// ────────────────────────────────────────────────────────────── contact details

const TLD = 'com|in|net|org|io|co|app|dev|xyz|me|ly|gg|tv|info|biz|site|online|link|to|ai|club|shop|store|live|page|gl|be|us|uk|ru|cn|tk|ml|ga|cf|gq|top|icu|click|fun|vip|chat'

const URL_RE = new RegExp(
  [
    String.raw`\b(?:https?|ftp)\s*:\s*\/\/\S+`,
    String.raw`\bwww\s*\.\s*\S+`,
    String.raw`\b[a-z0-9][a-z0-9-]*(?:\s*\.\s*[a-z0-9-]+)*\s*\.\s*(?:${TLD})\b(?:\/\S*)?`,
  ].join('|'),
  'gi',
)
const EMAIL_RE = /[\w.+-]+\s*@\s*[\w-]+(?:\s*\.\s*[\w-]+)+/g
const HANDLE_RE = /(^|\s)@[\w.]{3,}/g
/** 10 or more digits, allowing spaces, dots and dashes between them (phone numbers, account numbers) */
const LONG_NUMBER_RE = /\+?\d(?:[\s.-]?\d){9,}/g

/** Remove links, e-mail addresses, @handles and long numbers. */
export function stripContacts(text: string): string {
  return text
    .replace(EMAIL_RE, '[email removed]')
    .replace(URL_RE, '[link removed]')
    .replace(HANDLE_RE, '$1[handle removed]')
    .replace(LONG_NUMBER_RE, '[number removed]')
}

// ────────────────────────────────────────────────────────────── cleaning

/** control characters and line separators (become spaces) */
const CONTROL = /[\p{Cc}\u2028\u2029]/gu
/** zero-width characters, direction overrides, private-use and unassigned code points (removed, so they can't split a word) */
const INVISIBLE = /[\p{Cf}\p{Co}\p{Cn}]/gu

function cap(s: string, max: number) {
  const chars = [...s]
  return chars.length > max ? chars.slice(0, max).join('').trimEnd() : s
}

/** A chat message as other players will see it. Empty string: nothing left to send. */
export function cleanText(raw: unknown, max = 280): string {
  if (typeof raw !== 'string') return ''
  const s = raw.normalize('NFC').replace(CONTROL, ' ').replace(INVISIBLE, '').replace(/\s+/g, ' ').trim()
  return cap(maskProfanity(stripContacts(cap(s, max * 2))).replace(/\s+/g, ' ').trim(), max)
}

/** A display name: letters in any script, digits, spaces and . ' -; at most 24 characters. */
export function cleanName(raw: unknown, max = 24): string {
  if (typeof raw !== 'string') return 'Founder'
  const s = raw
    .normalize('NFC')
    .replace(CONTROL, ' ')
    .replace(INVISIBLE, '')
    .replace(/[^\p{L}\p{M}\p{N} .'-]/gu, '')
    .replace(/\s+/g, ' ')
    .trim()
  const name = cap(s, max)
  if (!name || hasProfanity(name) || hasProfanity(name.replace(/[\s.'-]/g, ''))) return 'Founder'
  return name
}

/** For 3D text (basic Latin only): "Aarav Šarma #3FA" → "Aarav Sarma #3FA"; nothing Latin left → "Player". */
export function latinName(name: string, tag?: string): string {
  const base = name
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .replace(/[^A-Za-z0-9 .'-]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 24)
  return `${base || 'Player'}${tag ? ` #${tag}` : ''}`
}
