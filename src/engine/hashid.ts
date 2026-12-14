/**
 * Client-side hash identification (cheat-sheet table) and hash-file format detection.
 */

export interface Identified {
  /** null when ambiguous */
  mode: number | null
  /** Candidate modes when ambiguous (32 hex = MD5 or NTLM). */
  candidates: number[]
}

const one = (mode: number): Identified => ({ mode, candidates: [mode] })

const PATTERNS: readonly [RegExp, number][] = [
  [/^[a-f0-9]{40}$/i, 100],
  [/^[a-f0-9]{64}$/i, 1400],
  [/^[a-f0-9]{128}$/i, 1700],
  [/^\$2[abxy]\$\d{2}\$/, 3200],
  [/^\$1\$/, 500],
  [/^\$5\$/, 7400],
  [/^\$6\$/, 1800],
  [/^\$y\$/, 36100],
  [/^\$[PH]\$/, 400],
  [/^\*[A-F0-9]{40}$/i, 300],
  [/^\$krb5tgs\$23\$/, 13100],
  [/^\$krb5asrep\$23\$/, 18200],
  [/^\$DCC2\$/i, 2100],
  [/^WPA\*0[12]\*/, 22000],
  // NetNTLMv1: user::domain:lm(48):nt(48):challenge(16)
  [/^[^:]+::[^:]*:[a-f0-9]{48}:[a-f0-9]{48}:[a-f0-9]{16}$/i, 5500],
  // NetNTLMv2: user::domain:challenge(16):ntproofstr(32):blob
  [/^[^:]+::[^:]*:[a-f0-9]{16}:[a-f0-9]{32}:[a-f0-9]{32,}$/i, 5600],
]

/** Identify one hash (no username prefix). */
export function identifyHash(hash: string): Identified | null {
  const h = hash.trim()
  if (/^[a-f0-9]{32}$/i.test(h)) return { mode: null, candidates: [0, 1000] }
  for (const [re, mode] of PATTERNS) if (re.test(h)) return one(mode)
  return null
}

export type HashFormat = 'plain' | 'username' | 'shadow' | 'secretsdump'

export interface HashLine {
  raw: string
  format: HashFormat
  user?: string
  hash: string
  id: Identified
}

// user:rid:lmhash:nthash::: (secretsdump / pwdump / hashdump)
const SECRETSDUMP = /^([^:]+):(\d+):([a-f0-9]{32}):([a-f0-9]{32}):::/i
const LOCKED = /^(\*|!|!!|!\*|x|)$/

export function analyzeLine(raw: string): HashLine | { raw: string; locked: true } | null {
  const line = raw.trim()
  const sd = SECRETSDUMP.exec(line)
  if (sd) return { raw: line, format: 'secretsdump', user: sd[1], hash: sd[4]!, id: one(1000) }

  const whole = identifyHash(line)
  if (whole) return { raw: line, format: 'plain', hash: line, id: whole }

  const parts = line.split(':')
  if (parts.length >= 7) {
    const h = parts[1]!
    if (LOCKED.test(h) || h.startsWith('!')) return { raw: line, locked: true }
    const id = identifyHash(h)
    if (id) return { raw: line, format: 'shadow', user: parts[0], hash: h, id }
  }

  const i = line.indexOf(':')
  if (i > 0) {
    const id = identifyHash(line.slice(i + 1))
    if (id)
      return { raw: line, format: 'username', user: line.slice(0, i), hash: line.slice(i + 1), id }
  }
  return null
}

export interface HashAnalysis {
  /** Lines that were recognised, in input order, all of `format`. */
  lines: HashLine[]
  format: HashFormat | null
  /** Distinct modes detected (ambiguous lines contribute nothing). */
  modes: number[]
  /** At least one line is 32 hex without context (MD5 or NTLM). */
  ambiguous: boolean
  /** Detected mode when all recognised lines agree. */
  suggested: number | null
  unknown: string[]
  locked: number
  /** Lines in another format than the first recognised one (skipped). */
  otherFormat: string[]
  /** Hash file needs `--username`. */
  needsUsername: boolean
}

export function analyzeHashes(text: string): HashAnalysis {
  const raws = text
    .replace(/\r/g, '')
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l !== '' && !l.startsWith('#') && !l.startsWith('[*]'))
  const lines: HashLine[] = []
  const unknown: string[] = []
  const otherFormat: string[] = []
  let locked = 0
  let format: HashFormat | null = null
  for (const raw of raws) {
    const r = analyzeLine(raw)
    if (r === null) unknown.push(raw)
    else if ('locked' in r) locked++
    else if (format === null || r.format === format) {
      format = r.format
      lines.push(r)
    } else otherFormat.push(raw)
  }
  const modes = [...new Set(lines.map((l) => l.id.mode).filter((m): m is number => m !== null))]
  const ambiguous = lines.some((l) => l.id.mode === null)
  const suggested = !ambiguous && modes.length === 1 ? modes[0]! : null
  return {
    lines,
    format,
    modes,
    ambiguous,
    suggested,
    unknown,
    locked,
    otherFormat,
    needsUsername: format === 'username' || format === 'shadow' || format === 'secretsdump',
  }
}
