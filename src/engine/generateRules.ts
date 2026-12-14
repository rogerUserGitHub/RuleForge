/**
 * UI options → rule-file lines (case.rule, suffix.rule, prefix.rule). Pure functions.
 */

// ───────────────────────────── case.rule ─────────────────────────────

export interface LeetSub {
  id: string
  from: string
  to: string
}

/** Canonical order; generated lines always follow it. */
export const LEET_SUBS: readonly LeetSub[] = [
  { id: 'a@', from: 'a', to: '@' },
  { id: 'a4', from: 'a', to: '4' },
  { id: 'o0', from: 'o', to: '0' },
  { id: 'e3', from: 'e', to: '3' },
  { id: 'i1', from: 'i', to: '1' },
  { id: 'i!', from: 'i', to: '!' },
  { id: 's$', from: 's', to: '$' },
  { id: 's5', from: 's', to: '5' },
  { id: 't7', from: 't', to: '7' },
  { id: 'l1', from: 'l', to: '1' },
]

export type LeetMode = 'each' | 'eachPlusAll' | 'every'
export type LeetBase = 'capitalized' | 'asIs' | 'both'

export interface CaseOptions {
  keep: boolean // :
  capitalize: boolean // c
  upper: boolean // u
  lower: boolean // l
  invert: boolean // C
  toggle: boolean // t
  leet: string[] // LeetSub ids
  leetMode: LeetMode
  leetBase: LeetBase
  /** Extra hand-written rule lines, appended after the generated ones. */
  custom: string[]
}

export const DEFAULT_CASE: CaseOptions = {
  keep: true,
  capitalize: true,
  upper: false,
  lower: false,
  invert: false,
  toggle: false,
  leet: [],
  leetMode: 'eachPlusAll',
  leetBase: 'capitalized',
  custom: [],
}

/** Above this many lines, "every combination" gets a warning. */
export const LEET_WARN_LINES = 64

export interface GeneratedRules {
  lines: string[]
  warnings: string[]
}

function selectedSubsByLetter(ids: readonly string[]): LeetSub[][] {
  const picked = LEET_SUBS.filter((s) => ids.includes(s.id))
  const groups = new Map<string, LeetSub[]>()
  for (const s of picked) {
    const g = groups.get(s.from)
    if (g) g.push(s)
    else groups.set(s.from, [s])
  }
  return [...groups.values()]
}

/** All ways to pick one substitution from each group (a cartesian product). */
function oneFromEach(groups: readonly LeetSub[][]): LeetSub[][] {
  return groups.reduce<LeetSub[][]>(
    (acc, g) => acc.flatMap((prefix) => g.map((s) => [...prefix, s])),
    [[]],
  )
}

/** For each group pick nothing or exactly one substitution; drop the all-empty pick. */
function everyCombination(groups: readonly LeetSub[][]): LeetSub[][] {
  const all = groups.reduce<LeetSub[][]>(
    (acc, g) => acc.flatMap((prefix) => [prefix, ...g.map((s) => [...prefix, s])]),
    [[]],
  )
  return all.filter((c) => c.length > 0).sort((a, b) => a.length - b.length)
}

/**
 * Leet combinations (without the case prefix). Two substitutions for the same letter
 * (a→@ and a→4) are never put on the same line.
 */
export function leetCombos(ids: readonly string[], mode: LeetMode): LeetSub[][] {
  const groups = selectedSubsByLetter(ids)
  if (groups.length === 0) return []
  const singles = groups.flat().map((s) => [s])
  switch (mode) {
    case 'each':
      return singles
    case 'eachPlusAll':
      return [...singles, ...oneFromEach(groups)]
    case 'every':
      return everyCombination(groups)
  }
}

/** Number of lines "every combination" yields: ∏(subs per letter + 1) − 1. */
export function everyCombinationCount(ids: readonly string[]): number {
  return selectedSubsByLetter(ids).reduce((n, g) => n * (g.length + 1), 1) - 1
}

const subToken = (s: LeetSub): string => `s${s.from}${s.to}`

export function generateCaseRules(o: CaseOptions): GeneratedRules {
  const warnings: string[] = []
  const out: string[] = []
  if (o.keep) out.push(':')
  if (o.capitalize) out.push('c')
  if (o.upper) out.push('u')
  if (o.lower) out.push('l')
  if (o.invert) out.push('C')
  if (o.toggle) out.push('t')

  const prefixes = o.leetBase === 'capitalized' ? ['c'] : o.leetBase === 'asIs' ? [''] : ['', 'c']
  const combos = leetCombos(o.leet, o.leetMode)
  for (const prefix of prefixes) {
    for (const combo of combos) {
      out.push([prefix, ...combo.map(subToken)].filter(Boolean).join(' '))
    }
  }
  if (o.leetMode === 'every' && combos.length * prefixes.length > LEET_WARN_LINES) {
    warnings.push(
      `"Every combination" makes ${combos.length * prefixes.length} leet lines; the list multiplies by that.`,
    )
  }

  for (const line of o.custom) {
    const t = line.trim()
    if (t !== '') out.push(t)
  }
  return { lines: dedupe(out), warnings }
}

// ─────────────────────────── suffix / prefix ───────────────────────────

export type NumberPad = 'none' | 'padded' | 'both'
export type YearDigits = 'four' | 'two' | 'both'
export type Position = 'append' | 'prepend' | 'both'
export type DateFormat = 'DDMM' | 'MMDD' | 'DDMMYY' | 'YYYY' | 'DDMMYYYY' | 'MMDDYYYY'

export const DATE_FORMATS: readonly DateFormat[] = [
  'DDMM',
  'MMDD',
  'DDMMYY',
  'YYYY',
  'DDMMYYYY',
  'MMDDYYYY',
]

export interface DateEntry {
  /** ISO date, `YYYY-MM-DD` */
  date: string
  formats: DateFormat[]
}

export interface SuffixOptions {
  /** Emit a `:` line so the word without anything added stays in the list. */
  includeNothing: boolean
  /** Single printable ASCII characters, in the order the user picked them. */
  symbols: string[]
  numbers: { enabled: boolean; from: number; to: number; pad: NumberPad }
  years: { enabled: boolean; from: number; to: number; digits: YearDigits }
  /** Each year also followed by each symbol. */
  yearSymbol: boolean
  /** Each number also followed by each symbol. */
  numberSymbol: boolean
  dates: DateEntry[]
  /** Free strings, one per entry; each becomes one line. */
  custom: string[]
  position: Position
}

export const ALL_SYMBOLS = ['!', '@', '#', '$', '?', '*', '.', '_', '-'] as const

export function defaultSuffix(currentYear: number): SuffixOptions {
  return {
    includeNothing: true,
    symbols: ['!'],
    numbers: { enabled: true, from: 0, to: 99, pad: 'none' },
    years: { enabled: true, from: 1990, to: currentYear, digits: 'four' },
    yearSymbol: true,
    numberSymbol: false,
    dates: [],
    custom: [],
    position: 'append',
  }
}

/** Append a string: each byte → `$X`. */
export function appendRule(s: string): string {
  return [...s].map((ch) => `$${ch}`).join(' ')
}

/** Prepend a string: `^` inserts at the front, so characters go in reverse order. */
export function prependRule(s: string): string {
  return [...s]
    .reverse()
    .map((ch) => `^${ch}`)
    .join(' ')
}

const PRINTABLE_ASCII = /^[\x20-\x7e]*$/

/** Format an ISO date. Returns null for an invalid date. */
export function formatDate(iso: string, fmt: DateFormat): string | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso)
  if (!m) return null
  const [, yyyy, mm, dd] = m as unknown as [string, string, string, string]
  const month = Number(mm)
  const day = Number(dd)
  if (month < 1 || month > 12 || day < 1 || day > 31) return null
  const yy = yyyy.slice(2)
  switch (fmt) {
    case 'DDMM':
      return dd + mm
    case 'MMDD':
      return mm + dd
    case 'DDMMYY':
      return dd + mm + yy
    case 'YYYY':
      return yyyy
    case 'DDMMYYYY':
      return dd + mm + yyyy
    case 'MMDDYYYY':
      return mm + dd + yyyy
  }
}

function range(from: number, to: number): number[] {
  const lo = Math.min(from, to)
  const hi = Math.max(from, to)
  const out: number[] = []
  for (let n = lo; n <= hi; n++) out.push(n)
  return out
}

function numberStrings(n: SuffixOptions['numbers']): string[] {
  const width = String(Math.max(n.from, n.to)).length
  const out: string[] = []
  for (const v of range(n.from, n.to)) {
    const plain = String(v)
    const padded = plain.padStart(width, '0')
    if (n.pad === 'none') out.push(plain)
    else if (n.pad === 'padded') out.push(padded)
    else out.push(...new Set([plain, padded]))
  }
  return out
}

function yearStrings(y: SuffixOptions['years']): string[] {
  const out: string[] = []
  for (const v of range(y.from, y.to)) {
    const four = String(v)
    const two = four.slice(-2)
    if (y.digits === 'four') out.push(four)
    else if (y.digits === 'two') out.push(two)
    else out.push(four, two)
  }
  return out
}

/**
 * The strings to add, in output order:
 * nothing · symbols · numbers (each optionally + symbols) · years (each optionally + symbols)
 * · dates · custom strings. This order reproduces the cheat-sheet suffix.rule.
 */
export function suffixStrings(o: SuffixOptions): { strings: string[]; warnings: string[] } {
  const warnings: string[] = []
  const symbols = dedupe(o.symbols.filter((s) => s.length > 0))
  const strings: string[] = []
  if (o.includeNothing) strings.push('')
  strings.push(...symbols)
  if (o.numbers.enabled) {
    for (const n of numberStrings(o.numbers)) {
      strings.push(n)
      if (o.numberSymbol) for (const s of symbols) strings.push(n + s)
    }
  }
  if (o.years.enabled) {
    for (const y of yearStrings(o.years)) {
      strings.push(y)
      if (o.yearSymbol) for (const s of symbols) strings.push(y + s)
    }
  }
  for (const d of o.dates) {
    for (const f of d.formats) {
      const s = formatDate(d.date, f)
      if (s === null) warnings.push(`Invalid date "${d.date}" skipped.`)
      else strings.push(s)
    }
  }
  for (const c of o.custom) if (c !== '') strings.push(c)

  const valid: string[] = []
  for (const s of dedupe(strings)) {
    if (!PRINTABLE_ASCII.test(s)) {
      warnings.push(`"${s}" has non-ASCII characters; skipped (rules add single bytes).`)
      continue
    }
    valid.push(s)
  }
  if (valid.some((s) => s.includes(' '))) {
    warnings.push('A rule adds a space (`$ `). Legal, but rarely useful and easy to miss.')
  }
  return { strings: valid, warnings: dedupe(warnings) }
}

export interface PositionalRules {
  /** Lines with `$X` (null when position is prepend only). */
  suffix: string[] | null
  /** Lines with `^X` (null when position is append only). */
  prefix: string[] | null
  warnings: string[]
}

const toRule = (s: string, f: (s: string) => string): string => (s === '' ? ':' : f(s))

export function generateSuffixRules(o: SuffixOptions): PositionalRules {
  const { strings, warnings } = suffixStrings(o)
  const suffix = o.position === 'prepend' ? null : dedupe(strings.map((s) => toRule(s, appendRule)))
  const prefix = o.position === 'append' ? null : dedupe(strings.map((s) => toRule(s, prependRule)))
  if (o.position === 'both') {
    warnings.push(
      `Prefix and suffix are stacked: every prefix × every suffix (${strings.length}² lines per case rule).`,
    )
  }
  return { suffix, prefix, warnings }
}

// ──────────────────────────────── utils ────────────────────────────────

export function dedupe<T>(xs: readonly T[]): T[] {
  return [...new Set(xs)]
}
